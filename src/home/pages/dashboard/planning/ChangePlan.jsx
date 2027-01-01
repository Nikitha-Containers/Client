import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { Button, MenuItem, TextField } from "@mui/material";
import server from "../../../../server/server";
import useLeaveGuard from "../../../components/useLeaveGuard";
import { busyOn, daysLate, kinds, makePlan, teams } from "./makePlan";
import {
  PLATE,
  bookingsOf,
  clash,
  clock,
  dayName,
  toMinutes,
  toStamp,
} from "./schedule";

const reasons = ["Breakdown", "Urgent order", "Sheets not ready", "Other"];
const span = ([a, b]) =>
  `${dayName(a)}, ${clock(a)} to ${dayName(a) === dayName(b) ? "" : dayName(b) + ", "}${clock(b)}`;
const ends = (pieces) => [pieces[0].from, Math.max(...pieces.map((p) => p.to))];
const when = (v) =>
  new Date(v)
    .toLocaleString("en-GB", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .replace(/[ap]m$/, (x) => x.toUpperCase());

// New times for the work of a completed plan that no team has started.
export default function ChangePlan({
  design,
  parts,
  machines,
  load,
  stages: saved,
  onClose,
  onSaved,
}) {
  const old = Object.fromEntries(saved.map((s) => [s.kind, s]));
  const { general, wash, plate, ...before } =
    design.planning_work_details?.schedule || {};
  const [form, setForm] = useState(() => ({
    general: Boolean(general),
    wash: String(wash ?? 30),
    plate: String(plate ?? PLATE),
    stages: Object.fromEntries(
      kinds.map(([kind]) => {
        const { pieces, machine } = old[kind];
        const blocked = pieces.length && clash(pieces, busyOn(load, machine));
        return [
          kind,
          {
            // Keep the machine, unless it is not free at this time any more.
            machine: blocked ? null : machine,
            start: null,
            since: pieces[0]?.from ?? null,
            perRun: blocked ? null : (before[kind]?.perRun ?? null),
            forced: Boolean(before[kind]?.forced),
            grouped: Boolean(before[kind]?.grouped),
          },
        ];
      }),
    ),
  }));
  const [why, setWhy] = useState("");
  const [other, setOther] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  useLeaveGuard(dirty && !busy);

  const stages = useMemo(() => {
    const fixed = {};
    for (const s of saved) {
      const team = teams[s.kind];
      const done = design[team + "_status"] === 2;
      if (done || design[team + "_started_at"] || !s.pieces.length)
        fixed[s.kind] = {
          ...s,
          state: !s.pieces.length
            ? "Not needed"
            : done
              ? "Finished"
              : "Started",
        };
    }
    return makePlan({ parts, machines, load, form, fixed });
  }, [saved, design, parts, machines, load, form]);

  const change = (kind, value) => {
    setDirty(true);
    setForm((f) => ({
      ...f,
      stages: { ...f.stages, [kind]: { ...f.stages[kind], ...value } },
    }));
  };
  const planned = stages.filter((s) => s.pieces.length);
  const finish = planned.length
    ? Math.max(...planned.map((s) => ends(s.pieces)[1]))
    : null;
  const late = daysLate(finish, design.due_date);
  const problem = stages.find((s) => s.error);
  const moved = stages.filter((s) => {
    if (s.fixed || !s.pieces.length) return false;
    const [a, b] = ends(s.pieces);
    const [c, d] = ends(old[s.kind].pieces);
    return a !== c || b !== d || s.machine !== old[s.kind].machine;
  });

  async function save() {
    if (problem) return toast.error(`${problem.title}: ${problem.error}`);
    if (!moved.length) return toast.info("Nothing has changed yet.");
    const reason = why === "Other" ? other.trim() : why;
    if (!reason) return toast.error("Choose why the plan changes.");
    const early = moved.find((s) => s.warning);
    if (early && !window.confirm(early.warning + " Save it like this?")) return;
    setBusy(true);
    try {
      await server.post("/design/replan", {
        unique_id: design.unique_id,
        planVersion: design.planVersion ?? 0,
        reason,
        plans: Object.fromEntries(
          moved.map((s) => [
            s.kind,
            bookingsOf(s.runs, s.pieces, s.machine, form.general),
          ]),
        ),
      });
      setDirty(false);
      onSaved();
    } catch (error) {
      setBusy(false);
      toast.error(
        error.response?.data?.message || "Could not save the plan. Try again.",
      );
    }
  }

  return (
    <>
      <section className="ss-panel pb-list pb-change" aria-label="Change plan">
        <header>
          <h2>Change plan</h2>
          <p>Work that a team has started stays as it is.</p>
        </header>
        {stages.map((s) => (
          <div key={s.kind}>
            <p className="pb-what">
              <b>{s.title}</b>
              <span className={s.state === "Finished" ? "good" : ""}>
                {s.state || "Not started"}
              </span>
            </p>
            {s.fixed ? (
              <span>{s.machine}</span>
            ) : (
              <>
                <TextField
                  select
                  size="small"
                  label="Machine"
                  value={s.machine || ""}
                  inputProps={{ "aria-label": s.title + " machine" }}
                  onChange={(e) =>
                    change(s.kind, {
                      machine: e.target.value,
                      start: null,
                      perRun: null,
                    })
                  }
                >
                  {s.machines.map((m) => (
                    <MenuItem key={m.name} value={m.name}>
                      {m.name}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  type="datetime-local"
                  size="small"
                  label="Start"
                  value={
                    s.pieces.length
                      ? toStamp(s.start ?? s.pieces[0].from).slice(0, 16)
                      : ""
                  }
                  inputProps={{ "aria-label": s.title + " start" }}
                  InputLabelProps={{ shrink: true }}
                  onChange={(e) =>
                    e.target.value &&
                    change(s.kind, {
                      machine: s.machine,
                      start: toMinutes(e.target.value + ":00"),
                    })
                  }
                />
              </>
            )}
            {s.pieces.length > 0 && (
              <p className="pb-when">
                {moved.includes(s) && <s>{span(ends(old[s.kind].pieces))}</s>}
                <b>{span(ends(s.pieces))}</b>
              </p>
            )}
            {(s.error || s.warning) && (
              <div
                className={"pb-note" + (s.error ? " bad" : "")}
                role={s.error ? "alert" : "status"}
              >
                {s.error || s.warning}
              </div>
            )}
            {s.breaks?.map((b) => (
              <div key={b.id} className="pb-note">
                Stops on {dayName(b.from)}, {clock(b.from)} ({b.reason}) and
                goes on {dayName(b.to)}, {clock(b.to)}.
              </div>
            ))}
            {s.start != null && s.free !== s.pieces[0]?.from && (
              <Button onClick={() => change(s.kind, { start: s.free })}>
                Use {dayName(s.free)}, {clock(s.free)}
              </Button>
            )}
          </div>
        ))}
        <div>
          <div className="pb-per">
            <span>Why does the plan change?</span>
            <span role="group" aria-label="Why does the plan change?">
              {reasons.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={why === r}
                  onClick={() => {
                    setDirty(true);
                    setWhy(r);
                  }}
                >
                  {r}
                </button>
              ))}
            </span>
          </div>
          {why === "Other" && (
            <TextField
              size="small"
              label="Enter the reason"
              value={other}
              inputProps={{ maxLength: 300 }}
              onChange={(e) => setOther(e.target.value)}
            />
          )}
        </div>
      </section>
      {design.planEvents?.length > 0 && (
        <section className="ss-panel pb-list" aria-label="Earlier changes">
          <header>
            <h2>Earlier changes</h2>
          </header>
          <ol>
            {[...design.planEvents].reverse().map((e, i) => (
              <li key={i}>
                <b>{when(e.at)}</b>
                <span>
                  {e.reason || "First plan"}
                  {e.finish &&
                    `, finish ${dayName(toMinutes(e.finish))}, ${clock(toMinutes(e.finish))}`}
                </span>
                <em>{e.name}</em>
              </li>
            ))}
          </ol>
        </section>
      )}
      <footer className="d7-foot">
        <p>
          {problem ? (
            <span className="d7-bad">Check the times marked in red</span>
          ) : (
            finish != null && (
              <>
                <b className="good">
                  {moved.length ? "New finish" : "Finish"}: {dayName(finish)},{" "}
                  {clock(finish)}
                </b>
                {late > 0 && (
                  <small className="pb-total d7-bad">
                    {late} {late === 1 ? "day" : "days"} after the due date
                  </small>
                )}
              </>
            )
          )}
        </p>
        <div>
          <Button variant="outlined" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="contained" disabled={busy} onClick={save}>
            {busy ? "Saving…" : "Save new plan"}
          </Button>
        </div>
      </footer>
    </>
  );
}
