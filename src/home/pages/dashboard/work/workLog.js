// What the team at the machine did, from its list of clicks. The server has
// the same rules in routes/design/workLog.js.
import { sheetHost } from "../components";
import { hasWork, sheetsBefore } from "../processes";
import { readStops, stopsOn } from "../planning/makePlan";
import { PLATE, at, runsOf, savedRuns } from "../planning/schedule";

export const teams = {
  coating: { kind: "coating", title: "Coating" },
  printingteam: { kind: "printing", title: "Printing" },
  varnish: { kind: "varnish", title: "Varnish" },
};
// Where the order goes from here. Departments without work are skipped.
const order = [
  ["coating", "Coating"],
  ["printingteam", "Printing"],
  ["varnish", "Varnish"],
];
export function nextOf(design, team) {
  const parts = Object.values(design.components || {});
  const at = order.findIndex(([k]) => k === team);
  return (
    order
      .slice(at + 1)
      .find(([k]) =>
        parts.some((c) => c?.selected !== false && hasWork(c, k)),
      )?.[1] || "Fabrication"
  );
}
export const factory = (ms) => ms / 60000 + 330; // India, like the plan.
const keyOf = (component, process) => component + "/" + process;
// Two colours in one run are one step.
const AND = " + ";

export function replay(events) {
  const steps = {};
  for (const e of events || []) {
    const t = +new Date(e.at);
    const s = (steps[e.step] ??= {
      status: "new",
      wash: 0,
      run: 0,
      idle: 0,
      washed: null,
      started: null,
      ended: null,
    });
    // Time counts for what was going on until this click.
    if (s.since && (s.status === "wash" || s.status === "run"))
      s[s.status] += t - s.since;
    if (s.since && s.status === "stop") s.idle += t - s.since;
    s.since = t;
    if (e.action === "wash") {
      s.status = "wash";
      s.washed = t;
    } else if (e.action === "run") {
      s.status = "run";
      s.started = t;
    } else if (e.action === "stop") {
      s.was = s.status;
      s.status = "stop";
      s.reason = e.reason;
    } else if (e.action === "go") s.status = s.was;
    else if (e.action === "finish") {
      s.status = "count";
      s.ended = t;
    } else if (e.action === "count") {
      s.status = "done";
      s.good = e.good;
      s.rejected = e.rejected;
    }
  }
  return steps;
}

export const colours = (name) => [
  ...new Set(
    name.split(AND).map((n) => n.replace(/^(In|Out) - | - \d+$/g, "")),
  ),
];
const same = (a, b) =>
  colours(a.name).sort().join() === colours(b.name).sort().join();
// What has to be done on the machine before this step.
const setupOf = (s, before, kind) =>
  !before || !same(s, before)
    ? "wash"
    : kind === "printing" && before.component !== s.component
      ? "plate"
      : "";
function setSetups(steps, kind, times) {
  steps.forEach((s, i) => {
    if (s.status !== "new") return;
    s.setup = setupOf(s, steps[i - 1], kind);
    s.planWash = times[s.setup] || 0;
  });
}
export const washesOf = (steps, kind) =>
  steps.filter((s, i) => setupOf(s, steps[i - 1], kind) === "wash").length;
// Any order is fine. Only coats 1 and 2 of the same colour on the same side
// keep their numbers, because they are the same work.
const coat = (s) => s.component + "/" + s.name.replace(/ - \d+/g, "");
export const sameCoat = (a, b) => coat(a) === coat(b);
export const tidy = (steps) => {
  const sorted = [...steps].sort((a, b) => a.rank - b.rank);
  return steps.map((s) => {
    const i = sorted.findIndex((x) => sameCoat(x, s));
    return sorted.splice(i, 1)[0];
  });
};

// The steps of an order in the order Planning gave them, with what was done.
export function readWork(design, team) {
  const { kind } = teams[team];
  const parts = Object.entries(design.components || {}).filter(
    ([, c]) => c && c.selected !== false,
  );
  const saved =
    design.planning_work_details?.[kind + "_machine_plan"]?.bookings || [];
  const { runs, pieces } = savedRuns(saved);
  const machines = new Map(
    saved.map((b) => [keyOf(b.component, b.process), b.machine]),
  );
  const minutes = (i, type) =>
    pieces
      .filter((p) => p.run === i && p.kind === type)
      .reduce((n, p) => n + p.to - p.from, 0);
  const events = design[team + "_log"] || [];
  const done = replay(events);
  const old = design[team + "_work_details"]?.components || {};
  // Colours that no plan has, for older orders.
  const wanted = runsOf(kind, parts);
  const exact = saved.some((b) => b.exact);
  const steps = [
    ...runs.map((r, i) => {
      const name = r.names.join(AND);
      const mine = pieces.filter((p) => p.run === i);
      const rule = wanted.find(
        (w) => w.component === r.component && w.names[0] === r.names[0],
      );
      return {
        component: r.component,
        name,
        setup: (exact ? mine[0]?.kind === "wash" : rule?.wash || rule?.setup)
          ? r.setup || rule?.setup || "wash"
          : "",
        planWash: minutes(i, "wash"),
        planRun: minutes(i, "run"),
        from: mine[0]?.from ?? null,
        to: mine.length ? Math.max(...mine.map((p) => p.to)) : null,
      };
    }),
    ...wanted
      .filter(
        (w) =>
          !runs.some(
            (r) => r.component === w.component && r.names.includes(w.names[0]),
          ),
      )
      .map((w) => ({
        component: w.component,
        name: w.names[0],
        setup: w.wash ? "wash" : w.setup || "",
        planWash: 0,
        planRun: 0,
        from: null,
        to: null,
      })),
  ].map((s) => {
    const key = keyOf(s.component, s.name);
    const process = old[s.component]?.[team + "_process"] || {};
    // The page before this one had "Normal" or "Special" in the names.
    const pages = s.name
      .split(AND)
      .map(
        (n) =>
          process[n] || process["Normal - " + n] || process["Special - " + n],
      );
    const before = pages.every((p) => p?.end_time) ? pages.at(-1) : null;
    const state = done[key] || {
      status: "new",
      wash: 0,
      run: 0,
      idle: 0,
    };
    return {
      ...s,
      key,
      machine: machines.get(keyOf(s.component, s.name.split(AND)[0])) || "",
      // Work saved with the page before this one.
      ...(!done[key] && before
        ? {
            ...state,
            status: "done",
            started: +new Date(before.start_time),
            ended: +new Date(before.end_time),
            run: (before.total_time || 0) * 1000,
            idle: (before.co_time || 0) * 1000,
            saved: before,
          }
        : state),
    };
  });
  const wash = Number(design.planning_work_details?.schedule?.wash ?? 30);
  steps.sort((a, b) => Boolean(b.saved) - Boolean(a.saved));
  steps.forEach((s, i) => (s.rank = i));
  // The team can put its steps in another order. Then the washes change too:
  // the same colour after itself needs none.
  const own = design[team + "_order"];
  const changed = Boolean(own?.length);
  if (changed) {
    const place = (s) => {
      const i = own.indexOf(s.key);
      return i < 0 ? own.length + s.rank : i;
    };
    steps.sort((a, b) => place(a) - place(b));
    setSetups(steps, kind, {
      wash,
      plate: Number(design.planning_work_details?.schedule?.plate ?? PLATE),
    });
  }
  // The page before this one counted the sheets once for each component.
  for (const [name, c] of Object.entries(old)) {
    const last = steps.findLast((s) => s.component === name && s.saved);
    if (!last) continue;
    const { good_sheets, rejected_sheets } = last.saved;
    const good = good_sheets ?? c.printed_sheets;
    if (good == null || good === "") continue;
    last.good = Number(good);
    last.rejected = Number(rejected_sheets ?? c.rejected_sheets) || 0;
  }
  // Good sheets go on to the next step. The lid and Lid Inner are one sheet.
  const host = sheetHost("Lid Inner", design.components || {});
  const sheet = (n) => (n === "Lid Inner" && host ? host : n);
  const good = {};
  // What the department before has left of this sheet.
  const arrived = (group) =>
    Math.min(
      ...parts
        .filter(([n]) => sheet(n) === group)
        .map(([n]) => Number(sheetsBefore(design, n, team)) || 0),
    );
  for (const s of steps) {
    s.sheets = good[sheet(s.component)] ?? arrived(sheet(s.component));
    if (s.status === "done" && s.good != null)
      good[sheet(s.component)] = s.good;
  }
  const active = steps.find((s) => ["wash", "run", "count"].includes(s.status));
  return {
    steps,
    events,
    active,
    all: steps.length > 0 && steps.every((s) => s.status === "done"),
    started: events.length > 0,
    machine: steps.find((s) => s.machine)?.machine || "",
    from: steps.reduce(
      (n, s) => (s.from == null ? n : Math.min(n, s.from)),
      Infinity,
    ),
    to: steps.reduce(
      (n, s) => (s.to == null ? n : Math.max(n, s.to)),
      -Infinity,
    ),
    general: Boolean(design.planning_work_details?.schedule?.general),
    wash,
    changed,
  };
}

const spent = (s, type, ms) =>
  (s[type] + (s.status === type ? ms - s.since : 0)) / 60000;
export const elapsed = (s, ms) =>
  s.status === "wash" || s.status === "run"
    ? s[s.status] + ms - s.since
    : s.status === "stop"
      ? s[s.was]
      : 0;

// When the order will finish, if the rest takes as long as planned.
export function forecast(work, ms, stops, ready = 0) {
  if (work.all || !Number.isFinite(work.to)) return null;
  const now = factory(ms);
  const left = work.steps
    .filter((s) => s.status !== "done" && s.status !== "count")
    .map((s) => {
      const washing = s.status === "wash" || s.was === "wash";
      const wash =
        s.status === "new" || (washing && s.status !== "run")
          ? Math.max(0, s.planWash - spent(s, "wash", ms))
          : 0;
      return {
        wash: Math.ceil(wash),
        run: Math.ceil(Math.max(0, s.planRun - spent(s, "run", ms))),
        again: work.wash,
      };
    });
  const start = work.started ? now : Math.max(now, work.from, ready);
  // An order that has not started and is not due yet keeps its time.
  if (!work.started && start <= work.from)
    return { from: work.from, to: work.to, late: 0 };
  const pieces = at(
    left,
    Math.floor(start),
    work.general,
    stopsOn(stops, work.machine),
  );
  const to = pieces.length ? pieces.at(-1).to : now;
  return { from: start, to, late: Math.round(to - work.to) };
}
export const stateOf = (work, guess) => {
  const stopped = work.steps.find((s) => s.status === "stop");
  if (work.all) return { text: "Finished", tone: "good" };
  if (!work.active && stopped)
    return { text: "Stopped: " + stopped.reason, tone: "bad" };
  if (guess?.late > 5) return { text: late(guess.late) + " late", tone: "bad" };
  if (work.active) return { text: "Running", tone: "on" };
  return work.started
    ? { text: "Started", tone: "on" }
    : { text: "Next", tone: "" };
};
export function late(minutes) {
  if (minutes >= 2880) return Math.floor(minutes / 1440) + " days";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return [h && h + " hr", (m || !h) && m + " min"].filter(Boolean).join(" ");
}

// The details that the other pages read, from the clicks.
export function detailsOf(design, team, crew) {
  const { steps, events } = readWork(design, team);
  const old = design[team + "_work_details"] || {};
  const general = design.planning_work_details?.schedule?.general;
  const seconds = (ms) => Math.floor((ms || 0) / 1000);
  const components = {};
  for (const s of steps) {
    const c = (components[s.component] ??= {
      [team + "_process"]: {},
      printed_sheets: old.components?.[s.component]?.printed_sheets ?? "",
      rejected_sheets: old.components?.[s.component]?.rejected_sheets ?? "",
    });
    if (s.status !== "done") continue;
    if (s.saved) {
      c[team + "_process"][s.name] = {
        ...s.saved,
        ...(s.good != null && {
          good_sheets: s.good,
          rejected_sheets: s.rejected,
        }),
      };
      continue;
    }
    c[team + "_process"][s.name] = {
      start_time: new Date(s.started),
      end_time: new Date(s.ended),
      co_time: seconds(s.idle),
      wash_time: seconds(s.wash),
      total_time: seconds(s.run),
      good_sheets: s.good,
      rejected_sheets: s.rejected,
      status: 1,
    };
  }
  for (const [name, c] of Object.entries(components)) {
    const counted = steps.filter((s) => s.component === name && s.good != null);
    if (!counted.length) continue;
    c.printed_sheets = String(counted.at(-1).good);
    c.rejected_sheets = String(
      counted.reduce((n, s) => n + (s.rejected || 0), 0),
    );
  }
  // Who worked in which shift.
  const people = { ...old.operator_map };
  for (const e of events) {
    const day = new Date(+new Date(e.at) + 19800000).toISOString();
    const m = Number(day.slice(11, 13));
    const shift = general
      ? "General"
      : m >= 6 && m < 14
        ? "Shift 1"
        : m >= 14 && m < 22
          ? "Shift 2"
          : "Shift 3";
    const date = day.slice(0, 10).split("-").reverse().join("-");
    if (e.operator) people[date + "_" + shift] = e.operator;
  }
  return {
    instructor_name:
      events.at(-1)?.instructor ||
      old.instructor_name ||
      crew?.instructor ||
      "",
    operator_map: people,
    components,
  };
}
export { readStops };
