import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { Button, MenuItem, TextField } from "@mui/material";
import { usePlanningData } from "../../../../API/usePlanningData";
import server from "../../../../server/server";
import { shortDate } from "../Due";
import { dayOf, daysLate, kinds, readStops, stopsOn } from "./makePlan";
import LateWork from "../work/LateWork";
import { Board } from "./PlanBoard";
import { readStages, reflow } from "./reflow";
import {
  DAY,
  bookingsOf,
  clock,
  dayName,
  toMinutes,
  toStamp,
  waitsFor,
} from "./schedule";
import "./soSync.css";
import "../desigining/designTable.css";
import "./planBoard.css";

const reasons = ["Breakdown", "Service", "Holiday"];
const none = { machine: "", reason: "Breakdown", from: null, to: null };
const span = (a, b) =>
  `${dayName(a)}, ${clock(a)} to ${dayName(a) === dayName(b) ? "" : dayName(b) + ", "}${clock(b)}`;
const orders = (n) => n + (n === 1 ? " order" : " orders");
const nameOf = (machine) => (machine === "*" ? "All machines" : machine);

// The day of every machine. A stop shows at once which orders have to move.
export default function MachineStops({ children }) {
  const load = usePlanningData("/design/machine-stops");
  const config = usePlanningData("/machine/all");
  const [draft, setDraft] = useState(none);
  const [picks, setPicks] = useState({});
  const [day, setDay] = useState(null);
  const [busy, setBusy] = useState(false);
  const may = sessionStorage
    .getItem("sidemenus")
    ?.split(",")
    .some((x) => x.trim() === "Dashboard");

  const known = load.data && config.data;
  const now = known ? toMinutes(load.data.now) : 0;
  const stages = useMemo(
    () => (load.data?.orders || []).flatMap(readStages),
    [load.data],
  );
  const stops = useMemo(() => readStops(load.data?.stops), [load.data]);
  const valid = Boolean(
    draft.machine && draft.to > draft.from && draft.to > now,
  );
  const result = useMemo(
    () =>
      known
        ? reflow({
            stages,
            stops: valid ? [...stops, { ...draft, stop: true }] : stops,
            picks,
            machines: config.data.data || [],
            now: Math.ceil(now / 5) * 5,
          })
        : [],
    [known, stages, stops, valid, draft, picks, config.data, now],
  );

  if (load.error || config.error)
    return (
      <div className="ss-page d7 pb-form">
        {children}
        <section className="ss-panel pb-none" role="alert">
          Could not load the machine times.
          <Button
            variant="outlined"
            onClick={() => {
              load.retry();
              config.retry();
            }}
          >
            Retry
          </Button>
        </section>
      </div>
    );
  if (!known)
    return (
      <div className="ss-page d7 pb-form">
        {children}
        <section className="ss-panel pb-none" role="status">
          Loading the machine times…
        </section>
      </div>
    );

  const machines = config.data.data || [];
  const moves = result.filter(
    (r) =>
      picks[r.old.key] ||
      r.now.machine !== r.old.machine ||
      r.now.from !== r.old.from ||
      r.now.to !== r.old.to,
  );
  const real = moves.filter(
    (r) =>
      r.now.machine !== r.old.machine ||
      r.now.from !== r.old.from ||
      r.now.to !== r.old.to,
  );
  const count = new Set(real.map((r) => r.old.order.id)).size;
  const places = new Map(real.map((r) => [r.old.key, r.now]));
  const allStops = valid
    ? [...stops, { ...draft, stop: true, id: "new" }]
    : stops;
  const show = (s, extra) => ({
    id: s.key,
    so: s.order.so,
    line: s.order.line,
    customer: s.order.customer,
    from: s.from,
    to: s.to,
    exact: true,
    ...extra,
  });
  const lanes = kinds.map(([kind, title]) => ({
    kind,
    title,
    pieces: [],
    machines: machines
      .filter((m) => m.machine_type === kind)
      .map((m) => {
        const name = m.machine_name;
        return {
          name,
          busy: [
            ...stopsOn(allStops, name),
            ...stages.flatMap((s) => {
              const at = places.get(s.key) || s;
              return at.machine === name
                ? [show(at, { moved: places.has(s.key) })]
                : [];
            }),
          ],
          old: real
            .filter((r) => r.old.machine === name)
            .map((r) => show(r.old)),
        };
      }),
  }));

  function change(value) {
    const next = { ...draft, ...value };
    if (next.machine && next.from == null) {
      next.from = Math.floor(now / 15) * 15;
      next.to = next.from + 240;
    }
    setDraft(next);
    setPicks({});
    if (next.from != null) setDay(dayOf(next.from));
  }
  function choose(reason) {
    if (reason === "Holiday") {
      const from = dayOf(now) + DAY;
      return change({ reason, machine: "*", from, to: from + DAY });
    }
    change(draft.reason === "Holiday" ? { ...none, reason } : { reason });
  }
  async function save() {
    if (draft.machine && !valid)
      return toast.error("The machine must run again after it stops.");
    const changes = new Map();
    for (const { old, now: at } of real) {
      const { id, planVersion } = old.order;
      if (!changes.has(id))
        changes.set(id, { unique_id: id, planVersion, plans: {} });
      changes.get(id).plans[old.kind] = bookingsOf(
        at.runs,
        at.pieces,
        at.machine,
        at.general,
      );
    }
    setBusy(true);
    try {
      const { data } = await server.post("/design/machine-stops", {
        stop: valid
          ? {
              machine: draft.machine,
              reason: draft.reason,
              from: toStamp(draft.from),
              to: toStamp(draft.to),
            }
          : null,
        changes: [...changes.values()],
      });
      if (data.failed.length)
        toast.warning(
          `SO ${data.failed.join(", ")} changed meanwhile and still needs a new time.`,
        );
      else
        toast.success(
          data.moved ? orders(data.moved) + " moved" : "Stop saved",
        );
      setDraft(none);
      setPicks({});
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Could not save. Try again.",
      );
    }
    load.retry();
    setBusy(false);
  }
  async function remove(stop) {
    if (
      !window.confirm(
        `Remove the stop of ${nameOf(stop.machine)}? Orders that were moved keep their new time.`,
      )
    )
      return;
    try {
      await server.delete("/design/machine-stops/" + stop.id);
      toast.success("Stop removed");
    } catch {
      toast.error("Could not remove the stop. Try again.");
    }
    load.retry();
  }
  const coming = stops.filter((s) => s.to > now);
  const time = (name, key) => (
    <TextField
      type="datetime-local"
      size="small"
      label={name}
      value={draft[key] == null ? "" : toStamp(draft[key]).slice(0, 16)}
      InputLabelProps={{ shrink: true }}
      onChange={(e) => {
        const v = toMinutes(e.target.value + ":00");
        // While a year is being typed the date is far away.
        if (e.target.value && Math.abs(v - now) < 800 * DAY)
          change({ [key]: v });
      }}
    />
  );

  return (
    <div className="ss-page d7 d7-form pb-form">
      {children}
      <div className={may ? "pb-cal" : ""}>
        <Board
          stages={lanes}
          day={day ?? dayOf(now)}
          first={dayOf(now)}
          now={now}
          onDay={setDay}
          locked
          hint="Red is the time a machine is stopped."
          names={["New time", null, "Old time", "Planned"]}
        />
        {may && (
          <section className="ss-panel pb-add" aria-label="Add a stop">
            <h2>Add a stop</h2>
            <div className="pb-per">
              <span>Reason</span>
              <span role="group" aria-label="Reason">
                {reasons.map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={draft.reason === r}
                    onClick={() => choose(r)}
                  >
                    {r}
                  </button>
                ))}
              </span>
            </div>
            <TextField
              select
              size="small"
              label="Machine"
              value={draft.machine}
              onChange={(e) => change({ machine: e.target.value })}
            >
              {machines.map((m) => (
                <MenuItem key={m._id || m.machine_name} value={m.machine_name}>
                  {m.machine_name}
                </MenuItem>
              ))}
              <MenuItem value="*">All machines</MenuItem>
            </TextField>
            {time("Stops from", "from")}
            {time("Runs again from", "to")}
            {draft.machine && !valid && (
              <p className="d7-bad" role="alert">
                {draft.to > draft.from
                  ? "This time has already passed."
                  : "The machine must run again after it stops."}
              </p>
            )}
          </section>
        )}
      </div>
      {(valid || moves.length > 0) && (
        <section className="ss-panel pb-list" aria-label="Orders to move">
          <header>
            <h2>
              {count
                ? `${orders(count)} ${count === 1 ? "needs" : "need"} a new time`
                : "No planned order is in this time"}
            </h2>
            <p>
              {count
                ? "The app found the next free time. You can choose another machine."
                : "New plans will skip this time."}
            </p>
          </header>
          {moves.length > 0 && (
            <div>
              <table className="pb-moves">
                <thead>
                  <tr>
                    {[
                      "Order",
                      "Process",
                      "Planned time",
                      "Machine",
                      "New time",
                      "Due date",
                    ].map((h) => (
                      <th key={h} scope="col">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {moves.map(({ old, now: at }) => {
                    const { order } = old;
                    const last = !stages.some(
                      (s) => s.order === order && s.from > old.from,
                    );
                    const late = last ? daysLate(at.to, order.due) : 0;
                    return (
                      <tr key={old.key}>
                        <th scope="row" className="wide">
                          SO {order.so} / {order.line}
                          <small>{order.customer}</small>
                        </th>
                        <td data-name="Process">{old.title}</td>
                        <td data-name="Planned time">
                          <s>{span(old.from, old.to)}</s>
                        </td>
                        <td data-name="Machine" className="wide">
                          {old.started ? (
                            <>
                              {old.machine}
                              <small>Running. Goes on after the stop.</small>
                            </>
                          ) : may ? (
                            <TextField
                              select
                              size="small"
                              value={at.machine}
                              inputProps={{
                                "aria-label": `Machine for SO ${order.so} ${old.title}`,
                              }}
                              onChange={(e) =>
                                setPicks({
                                  ...picks,
                                  [old.key]: e.target.value,
                                })
                              }
                            >
                              {machines
                                .filter(
                                  (m) =>
                                    m.machine_type === old.kind &&
                                    Number(m.sheets_per_hour) > 0,
                                )
                                .map((m) => (
                                  <MenuItem
                                    key={m.machine_name}
                                    value={m.machine_name}
                                  >
                                    {m.machine_name}
                                  </MenuItem>
                                ))}
                            </TextField>
                          ) : (
                            at.machine
                          )}
                        </td>
                        <td data-name="New time">
                          <b>{span(at.from, at.to)}</b>
                          {waitsFor(at.pieces, stopsOn(allStops, at.machine))
                            .length > 0 && (
                            <small>Waits during the stop, then goes on</small>
                          )}
                        </td>
                        <td data-name="Due date">
                          {shortDate(order.due)}
                          {late > 0 && (
                            <small className="d7-bad">
                              {late} {late === 1 ? "day" : "days"} late
                            </small>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      <LateWork
        orders={load.data.orders}
        stops={stops}
        at={(now - 330) * 60000}
      />
      <section className="ss-panel pb-list" aria-label="Coming stops">
        <header>
          <h2>Coming stops</h2>
          {!coming.length && <p>No stops are planned.</p>}
        </header>
        {coming.length > 0 && (
          <div>
            <table className="pb-stops">
              <thead>
                <tr>
                  {[
                    "Machine",
                    "Reason",
                    "Stops from",
                    "Runs again from",
                    "",
                  ].map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {coming.map((s) => (
                  <tr key={s.id}>
                    <th scope="row">{nameOf(s.machine)}</th>
                    <td data-name="Reason">{s.reason}</td>
                    <td data-name="Stops from">
                      {dayName(s.from)}, {clock(s.from)}
                    </td>
                    <td data-name="Runs again from">
                      {dayName(s.to)}, {clock(s.to)}
                    </td>
                    <td>
                      {may && <Button onClick={() => remove(s)}>Remove</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {may && (draft.machine || count > 0) && (
        <footer className="d7-foot">
          <p>
            {valid ? (
              <b className="good">
                {nameOf(draft.machine)}{" "}
                {draft.machine === "*" ? "stop" : "stops"}{" "}
                {span(draft.from, draft.to)}
              </b>
            ) : (
              draft.machine && <b className="d7-bad">Check the times</b>
            )}
          </p>
          <div>
            <Button
              variant="outlined"
              disabled={busy}
              onClick={() => {
                setDraft(none);
                setPicks({});
              }}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              disabled={busy || (Boolean(draft.machine) && !valid)}
              onClick={save}
            >
              {busy
                ? "Saving…"
                : count
                  ? `${valid ? "Save and move" : "Move"} ${orders(count)}`
                  : "Save"}
            </Button>
          </div>
        </footer>
      )}
    </div>
  );
}
