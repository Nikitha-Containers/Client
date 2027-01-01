import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { Button, MenuItem, TextField } from "@mui/material";
import DragIndicator from "@mui/icons-material/DragIndicator";
import { useEmployee } from "../../../../API/Employee_API";
import server from "../../../../server/server";
import { clock, dayName } from "../planning/schedule";
import { named } from "../processes";
import {
  elapsed,
  factory,
  forecast,
  late,
  nextOf,
  readWork,
  sameCoat,
  teams,
  tidy,
  washesOf,
} from "./workLog";
import useDrag from "./useDrag";
import "./work.css";

const reasons = [
  "Breakdown",
  "No sheets",
  "Colour change",
  "Break",
  "Shift over",
  "Other",
];
const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
const two = (n) => String(n).padStart(2, "0");
const timer = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return (
    (s >= 3600 ? Math.floor(s / 3600) + ":" : "") +
    two(Math.floor(s / 60) % 60) +
    ":" +
    two(s % 60)
  );
};
const span = (a, b) =>
  `${dayName(a)}, ${clock(a)} to ${dayName(a) === dayName(b) ? "" : dayName(b) + ", "}${clock(b)}`;

// The operator and instructor stay chosen on this computer.
export function useCrew(team) {
  const { getByType } = useEmployee();
  const store = "crew-" + team;
  const [crew, setCrew] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(store)) || {};
    } catch {
      return {};
    }
  });
  const lists = {
    operator: getByType("operator", teams[team].kind),
    instructor: getByType("instructor", teams[team].kind),
  };
  const chosen = Object.fromEntries(
    Object.entries(lists).map(([k, list]) => [
      k,
      list.some((e) => e.emp_id === crew[k]) ? crew[k] : "",
    ]),
  );
  function choose(k, v) {
    const next = { ...crew, [k]: v };
    setCrew(next);
    try {
      localStorage.setItem(store, JSON.stringify(next));
    } catch {
      // It is asked again next time.
    }
  }
  return { ...chosen, lists, choose };
}
export function Crew({ crew }) {
  return ["Operator", "Instructor"].map((label) => {
    const k = label.toLowerCase();
    return (
      <TextField
        key={k}
        select
        size="small"
        label={label}
        className="wk-person"
        value={crew[k]}
        helperText={crew.lists[k].length ? "" : "Admin adds the names"}
        onChange={(e) => crew.choose(k, e.target.value)}
      >
        {crew.lists[k].map((e) => (
          <MenuItem key={e.emp_id} value={e.emp_id}>
            {e.name}
          </MenuItem>
        ))}
      </TextField>
    );
  });
}
// The time of the server, second by second.
export function useClock(at, on = true) {
  const [ms, setMs] = useState(at);
  const base = useRef([at, performance.now()]);
  useEffect(() => {
    const start = performance.now();
    base.current = [at, start];
    const tick = () =>
      setMs(base.current[0] + performance.now() - base.current[1]);
    tick();
    if (!on) return;
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [at, on]);
  return ms;
}

function Sheets({ step, busy, onSave }) {
  const [good, setGood] = useState("");
  const [bad, setBad] = useState("");
  const [sure, setSure] = useState(false);
  const full = good !== "" && bad !== "";
  const sum = Number(good) + Number(bad);
  const gap = step.sheets - sum;
  // A big difference is mostly a typing mistake, and the next team gets it.
  const far = full && Math.abs(gap) > step.sheets * 0.1;
  const set = (f) => (e) => {
    if (!/^\d{0,8}$/.test(e.target.value)) return;
    setSure(false);
    f(e.target.value);
  };
  return (
    <form
      className="wk-count"
      onSubmit={(e) => {
        e.preventDefault();
        if (!full) return toast.error("Enter the good and rejected sheets");
        if (far && !sure) return setSure(true);
        onSave(Number(good), Number(bad));
      }}
    >
      <TextField
        label="Good sheets"
        value={good}
        autoFocus
        inputProps={{ inputMode: "numeric" }}
        InputLabelProps={{ shrink: true }}
        onChange={set(setGood)}
      />
      <TextField
        label="Rejected sheets"
        value={bad}
        inputProps={{ inputMode: "numeric" }}
        InputLabelProps={{ shrink: true }}
        onChange={set(setBad)}
      />
      {!sure && (
        <Button type="submit" variant="contained" disabled={busy}>
          Save sheets
        </Button>
      )}
      <p className={!full ? "" : gap ? "d7-short" : "good"}>
        {!full
          ? fmt(step.sheets) + " sheets came in."
          : !gap
            ? `Matches the ${fmt(step.sheets)} sheets that came in.`
            : `${fmt(Math.abs(gap))} ${Math.abs(gap) === 1 ? "sheet" : "sheets"} ${gap > 0 ? "missing" : "too many"}.${far ? "" : " You can still save."}`}
      </p>
      {sure && (
        <div className="wk-sure" role="alert">
          <b>
            {fmt(step.sheets)} sheets came in, but you entered {fmt(good)} good
            and {fmt(bad)} rejected. Is this right?
          </b>
          <p>The next team gets {fmt(good)} sheets.</p>
          <div>
            <Button variant="contained" onClick={() => setSure(false)}>
              Correct it
            </Button>
            <Button type="submit" variant="outlined" disabled={busy}>
              Yes, save it
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}

// The work of one order: the step that runs now, and all of its steps.
export default function WorkPanel({
  design,
  team,
  at,
  stops,
  crew,
  ready,
  blocked,
  locked,
  onChanged,
  children,
}) {
  const work = readWork(design, team);
  const { steps, events, active, all, changed } = work;
  const [picked, setPicked] = useState(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const ms = useClock(at, !locked && !all);
  const { title, kind } = teams[team];
  const next = nextOf(design, team);
  const step =
    active ||
    steps.find((s) => s.key === picked && s.status !== "done") ||
    steps.find((s) => s.status === "stop") ||
    steps.find((s) => s.status === "new");
  const guess = forecast(work, ms, stops, ready);
  const last = events.at(-1);
  const moves = design[team + "_moves"] || [];
  const undo = last && ms - new Date(last.at) < 15 * 60000;
  const when = (at) => {
    const m = factory(+new Date(at));
    return dayName(m) + ", " + clock(m);
  };
  // The operator, and the login that was used.
  const who = (m) => {
    const person = crew.lists.operator.find((e) => e.emp_id === m.operator);
    return person ? `${person.name} (${m.name})` : m.name || m.user;
  };
  const name = (s) =>
    s.name
      .split(" + ")
      .map((n) => named(n, design.components[s.component]))
      .join(" + ");

  async function click(action, extra) {
    if (action !== "undo" && !(crew.operator && crew.instructor))
      return toast.error("Choose the operator and the instructor first");
    setBusy(true);
    try {
      await server.post("/design/work", {
        unique_id: design.unique_id,
        action,
        step: step?.key,
        count: events.length,
        operator: crew.operator,
        instructor: crew.instructor,
        ...extra,
      });
      setAsking(false);
      setPicked(null);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          "Not saved. Check the network and click again.",
      );
    }
    await onChanged();
    setBusy(false);
  }
  const waiting = steps.filter((s) => s.status === "new");
  const moving = !locked && waiting.length > 1;
  async function move(keys, step) {
    const rest = steps.filter((s) => s.status !== "new");
    const next = [
      ...rest,
      ...tidy(keys.map((k) => steps.find((s) => s.key === k))),
    ];
    if (next.every((s, i) => s === [...rest, ...waiting][i])) return;
    const less = washesOf([...rest, ...waiting], kind) - washesOf(next, kind);
    setBusy(true);
    try {
      await server.post("/design/work/order", {
        unique_id: design.unique_id,
        count: events.length,
        order: next.map((s) => s.key),
        step,
        operator: crew.operator,
      });
      setPicked(null);
      const count = Math.abs(less);
      toast.success(
        "Order changed" +
          (count
            ? `. ${count} machine ${count === 1 ? "wash" : "washes"} ${less > 0 ? "less" : "more"}`
            : ""),
      );
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          "Not saved. Check the network and try again.",
      );
    }
    await onChanged();
    setBusy(false);
  }
  const drag = useDrag(
    waiting.map((s) => s.key),
    move,
  );
  const plate = step?.setup === "plate";
  const main = {
    new: step?.setup
      ? ["wash", plate ? "Start plate change" : "Start machine wash"]
      : ["run", "Start " + title.toLowerCase()],
    wash: [
      "run",
      (plate ? "Plate is ready, start " : "Wash finished, start ") +
        title.toLowerCase(),
    ],
    run: ["finish", title + " finished"],
    stop: ["go", "Start again"],
  }[step?.status];
  const text = !step
    ? ""
    : {
        new: "Not started",
        wash: plate ? "Plate change" : "Machine wash",
        run: title + " is running",
        stop: "Stopped: " + step.reason,
        count: "Enter the sheets",
      }[step.status];
  const plan =
    step?.status === "wash" || (step?.status === "stop" && step.was === "wash")
      ? step.planWash
      : step?.planRun;

  return (
    <>
      {!locked && (
        <div className="wk-now">
          {all ? (
            <>
              <p className="good">
                <b>Finished</b>
              </p>
              <h3>All steps are finished</h3>
              <p>Send the order to {next}.</p>
            </>
          ) : step ? (
            <>
              <div className="wk-title">
                <div>
                  <p className={step.status === "stop" ? "d7-bad" : "wk-on"}>
                    {text}
                  </p>
                  <h3>{name(step)}</h3>
                  <p>
                    {step.component}, {fmt(step.sheets)} sheets
                    {kind === "printing" &&
                      design.components[step.component]?.filmPlateNo &&
                      ", plate " +
                        design.components[step.component].filmPlateNo}
                  </p>
                </div>
                {step.status !== "new" && step.status !== "count" && (
                  <div className="wk-timer">
                    <b role="timer">{timer(elapsed(step, ms))}</b>
                    {plan > 0 && <span>Plan {late(plan)}</span>}
                  </div>
                )}
              </div>
              {guess &&
                (work.started || guess.late > 5) &&
                step.status !== "count" && (
                  <p
                    className={"wk-when" + (guess.late > 5 ? " late" : "")}
                    role="status"
                  >
                    {guess.late > 5 ? "" : "On time. "}Finishes about{" "}
                    {dayName(guess.to) === dayName(factory(ms))
                      ? ""
                      : dayName(guess.to) + ", "}
                    {clock(guess.to)}
                    {guess.late > 5 &&
                      `, ${late(guess.late)} late.${work.started ? ` Planning and ${next} see this.` : ""}`}
                    {guess.late <= 5 && "."}
                  </p>
                )}
              {blocked && !work.started ? (
                <p className="wk-wait">{blocked}</p>
              ) : step.status === "count" ? (
                <Sheets
                  key={step.key}
                  step={step}
                  busy={busy}
                  onSave={(good, rejected) =>
                    click("count", { good, rejected })
                  }
                />
              ) : asking ? (
                <div
                  className="wk-why"
                  role="group"
                  aria-label="Why does it stop?"
                >
                  <b>Why does it stop?</b>
                  <div>
                    {[
                      ...(kind === "printing" ? ["Plate damage"] : []),
                      ...reasons,
                    ].map((r) => (
                      <button
                        key={r}
                        type="button"
                        disabled={busy}
                        onClick={() => click("stop", { reason: r })}
                      >
                        {r}
                      </button>
                    ))}
                    <Button onClick={() => setAsking(false)}>Go back</Button>
                  </div>
                </div>
              ) : (
                <Button
                  className="wk-main"
                  variant="contained"
                  disabled={busy}
                  onClick={() => click(main[0])}
                >
                  {main[1]}
                </Button>
              )}
            </>
          ) : (
            <p>There are no steps for this order.</p>
          )}
          <div className="wk-more">
            {!asking && ["wash", "run"].includes(step?.status) && (
              <Button
                variant="outlined"
                disabled={busy}
                onClick={() => setAsking(true)}
              >
                Stop for now
              </Button>
            )}
            {!blocked && step?.status === "new" && step.setup && (
              <Button disabled={busy} onClick={() => click("run")}>
                {plate ? "No plate change needed" : "No wash needed"}
              </Button>
            )}
            {!blocked &&
              step?.status === "new" &&
              step.setup !== "wash" &&
              !plate && (
                <Button disabled={busy} onClick={() => click("wash")}>
                  Wash the machine first
                </Button>
              )}
            {undo && !asking && (
              <Button disabled={busy} onClick={() => click("undo")}>
                Undo last click
              </Button>
            )}
            {children?.(all)}
          </div>
        </div>
      )}
      {(moving || moves.length > 0) && (
        <div className="wk-hint">
          {moving && <p>Drag the steps that wait to change their order.</p>}
          {moves.length > 0 && (
            <details>
              <summary>
                Order changed {moves.length}{" "}
                {moves.length === 1 ? "time" : "times"}, last by{" "}
                {who(moves.at(-1))}, {when(moves.at(-1).at)}
              </summary>
              <ul>
                {[...moves].reverse().map((m) => {
                  const s = steps.find((x) => x.key === m.step);
                  return (
                    <li key={m.at}>
                      {when(m.at)}, {who(m)}
                      {s && `: moved ${name(s)}, ${s.component}`}
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
        </div>
      )}
      <ol className="wk-steps" ref={drag.list}>
        {steps.map((s, i) => {
          const on = s === step && !locked;
          const free =
            !locked &&
            !active &&
            !on &&
            (s.status === "stop" ||
              (s.status === "new" &&
                !steps.some(
                  (x) =>
                    sameCoat(x, s) && x.rank < s.rank && x.status !== "done",
                )));
          const done = s.status === "done";
          const body = (
            <>
              <i className={done ? "done" : on ? "on" : ""} aria-hidden="true">
                {done ? "✓" : i + 1}
              </i>
              <span>
                <b>{name(s)}</b>
                <small>
                  {s.component}
                  {changed
                    ? s.planRun > 0 && ". Plan " + late(s.planWash + s.planRun)
                    : s.from != null && ". Planned " + span(s.from, s.to)}
                </small>
                {(done || s.started || s.wash > 0) && (
                  <small>
                    {s.wash > 0 &&
                      `${s.setup === "plate" ? "Plate change" : "Wash"} ${late(s.wash / 60000)} (plan ${late(s.planWash)}). `}
                    {s.run > 0 &&
                      `Running ${late(s.run / 60000)}${s.planRun ? ` (plan ${late(s.planRun)})` : ""}. `}
                    {s.idle > 30000 && `Stopped ${late(s.idle / 60000)}.`}
                  </small>
                )}
              </span>
              <span>
                <b
                  className={
                    done
                      ? "good"
                      : s.status === "stop"
                        ? "d7-bad"
                        : on
                          ? "wk-on"
                          : ""
                  }
                >
                  {done
                    ? "Finished"
                    : s.status === "stop"
                      ? "Stopped: " + s.reason
                      : s === active
                        ? text
                        : on
                          ? "Next"
                          : "Waiting"}
                </b>
                <small>
                  {done && s.good != null
                    ? `${fmt(s.good)} good, ${fmt(s.rejected)} rejected`
                    : done
                      ? ""
                      : fmt(s.sheets) + " sheets"}
                </small>
              </span>
            </>
          );
          return (
            <li
              key={s.key}
              data-step={s.key}
              className={[on && "on", drag.classOf(s.key)]
                .filter(Boolean)
                .join(" ")}
              style={drag.styleOf(s.key)}
            >
              {free ? (
                <button
                  type="button"
                  title="Do this step now"
                  onClick={() => setPicked(s.key)}
                >
                  {body}
                </button>
              ) : (
                <div>{body}</div>
              )}
              {moving && s.status === "new" && (
                <button
                  type="button"
                  className="wk-grip"
                  disabled={busy}
                  aria-label={`Move ${name(s)}, ${s.component}. Use the arrow keys.`}
                  {...drag.grip(s.key)}
                >
                  <DragIndicator />
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
