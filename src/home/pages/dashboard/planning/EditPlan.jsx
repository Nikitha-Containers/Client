import { useMemo, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "@mui/material";
import { usePlanningData } from "../../../../API/usePlanningData";
import useLeaveGuard, { canLeave } from "../../../components/useLeaveGuard";
import { ArtworkNotice, useArtwork, useDrawing } from "../Artwork";
import { componentNames, sheetHost } from "../components";
import { departments } from "../departments";
import OrderTop, { OrderFoot, OrderHead } from "../OrderTop";
import PendingDialog from "../PendingDialog";
import { hasWork, named } from "../processes";
import useNextOrder from "../useNextOrder";
import useWorkflow from "../useWorkflow";
import WorkflowNotice from "../WorkflowNotice";
import { Board, StageCard } from "./PlanBoard";
import {
  busyOn,
  dayOf,
  daysLate,
  kinds,
  makePlan,
  readLoad,
  teams,
} from "./makePlan";
import ChangePlan from "./ChangePlan";
import {
  PLATE,
  bookingsOf,
  clash,
  clock,
  dayName,
  length,
  savedRuns,
  toMinutes,
  toStamp,
} from "./schedule";
import "./planBoard.css";

const place = departments.Planning;
const reasons = [
  "Material Not Available",
  "Machine Breakdown - Mechanical",
  "Machine Breakdown - Electrical",
  "No Man Power",
  "Film Plate Damage",
];
const whole = /^\d{0,9}$/;

function Planning({ design }) {
  const navigate = useNavigate();
  const flow = useWorkflow(design, "planning");
  const artwork = useArtwork(design.unique_id);
  const drawing = useDrawing(design);
  const openNext = useNextOrder(place);
  const load = usePlanningData(
    "/design/machine-load?exclude=" + encodeURIComponent(design.unique_id),
  );
  const config = usePlanningData("/machine/all");
  const complete = design.planning_status === 2;
  const saved = useMemo(() => design.planning_work_details || {}, [design]);
  const [form, setForm] = useState(() => {
    const old = saved.schedule || {};
    return {
      wash: String(old.wash ?? 30),
      plate: String(old.plate ?? PLATE),
      general: Boolean(old.general),
      available: Object.fromEntries(
        Object.entries(saved.availableSheets || {}).map(([k, v]) => [
          k,
          String(v ?? ""),
        ]),
      ),
      stages: Object.fromEntries(
        kinds.map(([kind]) => {
          const s = old[kind] || {};
          const first = saved[kind + "_machine_plan"]?.bookings?.[0];
          return [
            kind,
            {
              machine: s.machine ?? first?.machine ?? null,
              start: s.start ? toMinutes(s.start) : null,
              perRun: s.perRun ?? null,
              forced: Boolean(s.forced),
              grouped: Boolean(s.grouped),
            },
          ];
        }),
      ),
    };
  });
  const [day, setDay] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [ask, setAsk] = useState(null);
  const [changing, setChanging] = useState(false);
  const locked = flow.disabled;
  useLeaveGuard(dirty && !flow.busy);

  const parts = useMemo(
    () =>
      componentNames
        .filter((n) => design.components?.[n])
        .map((n) => [n, design.components[n]])
        .filter(([, c]) => c.selected !== false),
    [design],
  );
  const inner = sheetHost("Lid Inner", design.components || {});
  const known = load.data && config.data;
  const times = useMemo(() => load.data && readLoad(load.data), [load.data]);
  const stages = useMemo(() => {
    if (!known) return null;
    const machines = config.data.data || [];
    if (!complete) return makePlan({ parts, machines, load: times, form });
    return kinds.map(([kind, title]) => {
      const bookings = saved[kind + "_machine_plan"]?.bookings || [];
      const { runs, pieces } = savedRuns(bookings);
      return {
        kind,
        title,
        runs,
        pieces,
        machine: bookings[0]?.machine,
        machines: runs.length
          ? machines
              .filter((m) => m.machine_type === kind)
              .map((m) => ({
                name: m.machine_name,
                busy: busyOn(times, m.machine_name),
              }))
          : [],
      };
    });
  }, [known, config.data, times, parts, form, complete, saved]);

  const change = (value) => {
    setDirty(true);
    setForm((f) => ({ ...f, ...value }));
  };
  function changeStage(kind, value) {
    if (value.start != null) setDay(dayOf(value.start));
    else if ("start" in value) setDay(null);
    change({
      stages: {
        ...form.stages,
        [kind]: { ...form.stages[kind], ...value },
      },
    });
  }

  const ends = (stages || []).filter((s) => s.pieces.length);
  const first = ends.length
    ? Math.min(...ends.map((s) => s.pieces[0].from))
    : null;
  const finish = ends.length
    ? Math.max(...ends.map((s) => s.pieces.at(-1).to))
    : null;
  const working = ends
    .flatMap((s) => s.pieces)
    .reduce((n, p) => n + p.to - p.from, 0);
  const now = known ? toMinutes(load.data.now) : 0;
  const problem = stages?.find((s) => s.error);
  const short = parts
    .filter(
      ([n, c]) =>
        !(inner && n === "Lid Inner") &&
        form.available[n] &&
        Number(form.available[n]) < Number(c.sheets),
    )
    .map(
      ([n, c]) =>
        `${n}: only ${Number(form.available[n]).toLocaleString("en-IN")} of ${Number(c.sheets).toLocaleString("en-IN")} sheets are available.`,
    );
  const late = daysLate(finish, design.due_date);
  const overdue = daysLate(now, design.due_date) > 0;
  const lateText = `${late} ${late === 1 ? "day" : "days"} after the due date`;
  // Work that no team has started can still move.
  const movable = complete
    ? ends.filter(
        (s) =>
          design[teams[s.kind] + "_status"] !== 2 &&
          !design[teams[s.kind] + "_started_at"],
      )
    : [];
  const stopped = movable
    .map((s) => ({
      ...s,
      stop: clash(
        s.pieces,
        busyOn(times, s.machine).filter((b) => b.stop),
      ),
    }))
    .find((s) => s.stop);
  const reason = String(
    design.planning_pending_details?.pending_reason ?? "",
  ).replace("Flim Plate Damage", reasons[4]); // An older spelling.

  async function save(status, why, next) {
    setAsk(null);
    try {
      const done = await flow.save({
        unique_id: design.unique_id,
        planning_status: status,
        planning_work_details: {
          availableSheets: Object.fromEntries(
            Object.entries(form.available)
              .filter(([n, v]) => v !== "" && design.components?.[n])
              .map(([n, v]) => [n, Number(v)]),
          ),
          ...Object.fromEntries(
            kinds.map(([kind]) => {
              const s = stages?.find((x) => x.kind === kind);
              return [
                kind + "_machine_plan",
                {
                  bookings: s?.pieces.length
                    ? bookingsOf(s.runs, s.pieces, s.machine, form.general)
                    : [],
                },
              ];
            }),
          ),
          schedule: {
            wash: Number(form.wash) || 0,
            plate: Number(form.plate) || 0,
            general: form.general,
            ...Object.fromEntries(
              kinds.map(([kind]) => {
                const s = form.stages[kind];
                return [
                  kind,
                  { ...s, start: s.start == null ? null : toStamp(s.start) },
                ];
              }),
            ),
          },
        },
        planning_pending_details: { pending_reason: why },
      });
      if (!done) return;
      setDirty(false);
      toast.success(status === 1 ? "Saved as pending" : "Plan saved");
      if (next) return openNext(design.unique_id);
      navigate(place.list, { replace: true });
    } catch (error) {
      load.retry();
      toast.error(
        error.response?.data?.message || "Could not save the plan. Try again.",
      );
    }
  }
  function submit(next) {
    if (!stages) return toast.error("The machine times are not loaded yet.");
    if (problem) return toast.error(`${problem.title}: ${problem.error}`);
    const warnings = [
      ...stages.filter((s) => s.warning).map((s) => `${s.title}: ${s.warning}`),
      ...stages
        .filter((s) => s.unchosen)
        .map((s) => `${s.title}: no colour was chosen, so it is not planned.`),
      ...short,
      // An order that is late already says so at the top.
      ...(late > 0 && !overdue ? [`The plan finishes ${lateText}.`] : []),
    ];
    if (warnings.length) return setAsk({ warnings, next });
    save(2, reason, next);
  }

  return (
    <div className="ss-page d7 d7-form pb-form">
      <OrderHead title="Production planning" home={place.list}>
        {movable.length > 0 && !changing && (
          <Button variant="outlined" onClick={() => setChanging(true)}>
            Change plan
          </Button>
        )}
      </OrderHead>
      <WorkflowNotice flow={flow} />
      <ArtworkNotice artwork={artwork} />
      <OrderTop
        order={design}
        status={design.planning_status}
        artwork={artwork}
      />
      {stopped && (
        <div className="pb-alert" role="alert">
          {stopped.machine} is stopped ({stopped.stop.reason}) from{" "}
          {dayName(stopped.stop.from)}, {clock(stopped.stop.from)} to{" "}
          {dayName(stopped.stop.to)}, {clock(stopped.stop.to)}. {stopped.title}{" "}
          of this order needs a new time.
        </div>
      )}
      <section className="ss-panel pb-job" aria-label="Sheets">
        <ul>
          {parts.map(([n, c]) => (
            <li key={n}>
              <div>
                <h2>{n}</h2>
                <p>
                  {[c.length, c.breadth, c.thickness]
                    .filter(Boolean)
                    .join(" × ")}
                  ,{" "}
                  <b>{Number(c.sheets || 0).toLocaleString("en-IN")} sheets</b>{" "}
                  needed
                </p>
                {c.file && (
                  <button
                    type="button"
                    className="ss-link"
                    onClick={() => drawing.view(c.file, n)}
                  >
                    View file
                  </button>
                )}
              </div>
              {inner && n === "Lid Inner" ? (
                <p>Same sheet as {inner}</p>
              ) : (
                <TextField
                  size="small"
                  label="Available sheets"
                  disabled={locked}
                  InputLabelProps={{ shrink: true }}
                  value={form.available[n] ?? ""}
                  error={short.some((x) => x.startsWith(n + ":"))}
                  inputProps={{
                    inputMode: "numeric",
                    "aria-label": n + " available sheets",
                  }}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (!whole.test(v)) return;
                    change({
                      available: {
                        ...form.available,
                        [n]: v,
                        ...(n === inner && { "Lid Inner": v }),
                      },
                    });
                  }}
                />
              )}
            </li>
          ))}
        </ul>
        {!complete && (
          <div>
            <TextField
              size="small"
              label="Wash time (min)"
              disabled={locked}
              value={form.wash}
              inputProps={{ inputMode: "numeric" }}
              onChange={(e) =>
                /^\d{0,3}$/.test(e.target.value) &&
                change({ wash: e.target.value })
              }
            />
            {parts.filter(([, c]) => hasWork(c, "printingteam")).length > 1 && (
              <TextField
                size="small"
                label="Plate change (min)"
                className="pb-wide"
                disabled={locked}
                value={form.plate}
                inputProps={{ inputMode: "numeric" }}
                onChange={(e) =>
                  /^\d{0,3}$/.test(e.target.value) &&
                  change({ plate: e.target.value })
                }
              />
            )}
            <div className="pb-per">
              <span>Working hours</span>
              <span role="group" aria-label="Working hours">
                {[
                  ["3 shifts", false],
                  ["General shift", true],
                ].map(([name, value]) => (
                  <button
                    key={name}
                    type="button"
                    disabled={locked}
                    aria-pressed={form.general === value}
                    onClick={() => change({ general: value })}
                  >
                    {name}
                  </button>
                ))}
              </span>
            </div>
          </div>
        )}
      </section>
      {load.error || config.error ? (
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
      ) : !stages ? (
        <section className="ss-panel pb-none" role="status">
          Loading the machine times…
        </section>
      ) : changing ? (
        <ChangePlan
          design={design}
          parts={parts}
          machines={config.data.data || []}
          load={times}
          stages={stages}
          onClose={() => setChanging(false)}
          onSaved={() => {
            toast.success("New plan saved");
            navigate(place.list, { replace: true });
          }}
        />
      ) : (
        <>
          <Board
            stages={stages}
            day={day ?? dayOf(first ?? now)}
            first={dayOf(Math.min(now, first ?? now))}
            now={now}
            locked={locked}
            onDay={setDay}
            onPlace={(kind, machine, start) =>
              changeStage(kind, {
                machine,
                start,
                ...(machine !== stages.find((s) => s.kind === kind).machine && {
                  perRun: null,
                }),
              })
            }
          />
          <div className="pb-stages">
            {stages.map((s) => (
              <StageCard
                key={s.kind}
                stage={s}
                many={parts.length > 1}
                locked={locked}
                label={(process, part) =>
                  named(process, design.components[part])
                }
                onChange={changeStage}
              />
            ))}
          </div>
        </>
      )}
      {!changing && (
        <OrderFoot
          flow={flow}
          disabled={!stages}
          note={
            problem ? (
              <span className="d7-bad">Check the times marked in red</span>
            ) : finish == null ? (
              ""
            ) : (
              <>
                <b className="good">
                  Finishes {dayName(finish)}, {clock(finish)}
                </b>
                <small className="pb-total">
                  Machine time {length(working)}, with wash
                  {late > 0 && <span className="d7-bad">. {lateText}</span>}
                </small>
              </>
            )
          }
          onCancel={() =>
            canLeave() && navigate(place.list, { replace: dirty })
          }
          onPending={() => setAsk({ pending: true })}
          onSubmit={() => submit(false)}
          onNext={locked && !flow.busy ? undefined : () => submit(true)}
        />
      )}
      {drawing.viewer}
      {ask?.warnings && (
        <Dialog
          open
          onClose={() => setAsk(null)}
          className="ss-dialog"
          maxWidth="xs"
          fullWidth
          aria-labelledby="pb-warn"
        >
          <DialogTitle id="pb-warn">Submit with these problems?</DialogTitle>
          <DialogContent>
            <ul className="d7-warnings">
              {ask.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
            <p>You cannot change the plan after you submit it.</p>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setAsk(null)}>Go back</Button>
            <Button
              variant="contained"
              onClick={() => save(2, reason, ask.next)}
            >
              Submit anyway
            </Button>
          </DialogActions>
        </Dialog>
      )}
      {ask?.pending && (
        <PendingDialog
          reasons={reasons}
          value={reason}
          onClose={() => setAsk(null)}
          onSave={(why) => save(1, why)}
        />
      )}
    </div>
  );
}

export default function EditPlan() {
  const { state } = useLocation();
  if (!state?.design) return <Navigate to={place.list} replace />;
  return <Planning key={state.design.unique_id} design={state.design} />;
}
