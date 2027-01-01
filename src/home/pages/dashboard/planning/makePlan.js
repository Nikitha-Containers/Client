import {
  DAY,
  OPEN,
  at,
  clash,
  clock,
  dayName,
  earliest,
  runsOf,
  toMinutes,
  waitsFor,
  withTimes,
} from "./schedule";

export const kinds = [
  ["coating", "Coating", "coating"],
  ["printing", "Printing", "printingColor"],
  ["varnish", "Varnish", "varnish"],
];
export const teams = {
  coating: "coating",
  printing: "printingteam",
  varnish: "varnish",
};
export const dayOf = (m) => Math.floor((m - OPEN) / DAY) * DAY + OPEN;

const minutes = (x) => ({ ...x, from: toMinutes(x.from), to: toMinutes(x.to) });
export const readStops = (stops) =>
  (stops || []).map((x) => ({ ...minutes(x), id: x._id, stop: true }));
export const readLoad = (data) => ({
  now: data.now,
  blocks: data.blocks.map(minutes),
  stops: readStops(data.stops),
});
export const stopsOn = (stops, machine) =>
  stops.filter((x) => x.machine === "*" || x.machine === machine);
export const busyOn = (load, machine) => [
  ...load.blocks.filter((b) => b.machine === machine),
  ...stopsOn(load.stops, machine),
];
// How many days after the due date the plan finishes.
const india = (v) => Math.floor((+new Date(v) + 19800000) / 86400000);
export const daysLate = (finish, due) =>
  due && finish != null ? Math.floor(finish / DAY) - india(due) : 0;

// Plan coating, printing and varnish one after the other. A process without a
// start time chosen by the planner takes the first free time.
export function makePlan({ parts, machines, load, form, fixed = {} }) {
  const now = toMinutes(load.now);
  const wash = Number(form.wash) || 0;
  const plate = Number(form.plate) || 0;
  const { general } = form;
  let ready = Math.ceil(now / 5) * 5;
  let after = "";
  return kinds.map(([kind, title, field]) => {
    // Finished or running work stays where it is.
    if (fixed[kind]) {
      const { pieces } = fixed[kind];
      if (pieces.length) {
        ready = Math.max(ready, pieces.at(-1).to);
        after = title.toLowerCase();
      }
      return { kind, title, machines: [], fixed: true, ...fixed[kind] };
    }
    const {
      machine: chosen,
      start,
      perRun,
      forced,
      since,
      grouped = false,
    } = form.stages[kind];
    const open = Math.max(ready, since ?? 0);
    const lanes = machines
      .filter((m) => m.machine_type === kind)
      .map((m) => ({
        name: m.machine_name,
        speed: Number(m.sheets_per_hour),
        perRun: kind === "printing" && m.colours_per_run === 2 ? 2 : 1,
        busy: busyOn(load, m.machine_name),
      }));
    const spare = (c) => forced && !c[field]?.none && title;
    const runsOn = (m) =>
      withTimes(
        runsOf(kind, parts, (m === lane && perRun) || m.perRun, spare, grouped),
        wash,
        m.speed,
        plate,
      );
    let lane = lanes.find((m) => m.name === chosen);
    const stage = {
      kind,
      title,
      machines: lanes,
      start,
      pieces: [],
      runs: runsOf(kind, parts, 1, spare),
      unchosen: false,
    };
    if (!stage.runs.length) {
      stage.unchosen = parts.some(([, c]) => !c[field]?.none);
      stage.machines = [];
      return stage;
    }
    const usable = lanes.filter((m) => m.speed > 0);
    if (!usable.length)
      return {
        ...stage,
        error: `Ask the Admin to add a ${kind} machine with its sheets per hour.`,
      };
    // Suggest the machine that finishes first.
    if (!lane) {
      let best = Infinity;
      for (const m of usable) {
        const end = earliest(runsOn(m), m.busy, open, general).at(-1).to;
        if (end < best) [lane, best] = [m, end];
      }
    }
    stage.machine = lane.name;
    stage.perRun = perRun || lane.perRun;
    if (!(lane.speed > 0))
      return {
        ...stage,
        error: "Ask the Admin to enter the sheets per hour of this machine.",
      };
    const runs = (stage.runs = runsOn(lane));
    // How many washes it saves to run the same colours one after the other.
    const [apart, together] = [false, true].map((x) => {
      const list = runsOf(kind, parts, stage.perRun, spare, x);
      return {
        washes: list.filter((r) => r.wash).length,
        time: withTimes(list, wash, 1, plate).reduce((n, r) => n + r.wash, 0),
      };
    });
    stage.grouped = grouped;
    stage.saves = apart.washes - together.washes;
    stage.savedTime = apart.time - together.time;
    const odd = start != null && Math.abs(start - now) > 400 * DAY;
    const manual = start != null && !odd;
    stage.pieces = manual
      ? at(runs, start, general, lane.busy)
      : earliest(runs, lane.busy, open, general);
    const from = stage.pieces[0].from;
    const hit = manual && clash(stage.pieces, lane.busy);
    stage.breaks = hit ? [] : waitsFor(stage.pieces, lane.busy);
    const early = manual && after && from < ready;
    stage.free = earliest(
      runs,
      lane.busy,
      manual ? Math.max(ready, start) : open,
      general,
    )[0].from;
    stage.first = earliest(runs, lane.busy, open, general)[0].from;
    if (odd) stage.error = "Check the start date.";
    else if (hit)
      stage.error = `${hit.stop ? `Stopped (${hit.reason})` : `Busy with SO ${hit.so}`} from ${dayName(hit.from)}, ${clock(hit.from)} to ${dayName(hit.to)}, ${clock(hit.to)}.`;
    else if (early)
      stage.warning = `${title} starts before ${after} finishes on ${dayName(ready)}, ${clock(ready)}.`;
    else if (manual && from < now - 5)
      stage.warning = "This start time has already passed.";
    if (!hit && !early && after && !since) {
      stage.waits = from - ready;
      stage.after = after;
    }
    ready = Math.max(early ? ready : 0, stage.pieces.at(-1).to);
    after = title.toLowerCase();
    return stage;
  });
}
