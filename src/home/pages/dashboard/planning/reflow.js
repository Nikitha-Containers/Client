// Find new times when a machine stops: which orders are in the way, where
// they go, and what has to follow them.
import {
  PLATE,
  clash,
  earliest,
  runsOf,
  savedRuns,
  withTimes,
} from "./schedule";
import { kinds, stopsOn } from "./makePlan";

// The planned work of an order, one entry for each process still to do.
export function readStages(order) {
  const parts = Object.entries(order.components);
  const general = Boolean(order.schedule.general);
  return kinds.flatMap(([kind, title]) => {
    const { bookings, done, started } = order.stages[kind];
    if (done || !bookings.length) return [];
    const { runs, pieces } = savedRuns(bookings);
    if (!pieces.length) return [];
    const again = Number(order.schedule.wash ?? 30);
    const total = (i, type) =>
      pieces
        .filter((p) => p.run === i && p.kind === type)
        .reduce((n, p) => n + p.to - p.from, 0);
    return [
      {
        key: order.id + "/" + kind,
        order,
        parts,
        kind,
        title,
        started,
        general,
        machine: bookings[0].machine,
        runs: runs.map((r, i) => ({
          ...r,
          sheets: Number(order.components[r.component]?.sheets) || 0,
          // Without the extra wash after a holiday, which is added again.
          wash:
            pieces.find((p) => p.run === i)?.kind === "wash"
              ? Math.min(
                  total(i, "wash"),
                  r.setup === "plate"
                    ? Number(order.schedule.plate ?? PLATE)
                    : again,
                )
              : 0,
          again,
          run: total(i, "run") || 1,
        })),
        pieces,
        from: pieces[0].from,
        to: Math.max(...pieces.map((p) => p.to)),
      },
    ];
  });
}
// The same work on another machine takes its own time.
function runsOn(stage, machine) {
  const forced = stage.order.schedule[stage.kind]?.forced;
  const runs = runsOf(
    stage.kind,
    stage.parts,
    stage.kind === "printing" && machine.colours_per_run === 2 ? 2 : 1,
    forced ? () => stage.title : undefined,
    Boolean(stage.order.schedule[stage.kind]?.grouped),
  );
  return runs.length
    ? withTimes(
        runs,
        Number(stage.order.schedule.wash ?? 30),
        Number(machine.sheets_per_hour),
        Number(stage.order.schedule.plate ?? PLATE),
      )
    : stage.runs;
}
// Running work waits for its machine and goes on after the stop.
function pause(stage, stop, stops) {
  const kept = stage.pieces
    .filter((p) => p.from < stop.from)
    .map((p) => ({ ...p, to: Math.min(p.to, stop.from) }));
  const left = stage.runs.map((r, i) => {
    const used = (type) =>
      kept
        .filter((p) => p.run === i && p.kind === type)
        .reduce((n, p) => n + p.to - p.from, 0);
    return {
      ...r,
      wash: Math.max(0, r.wash - used("wash")),
      run: Math.max(0, r.run - used("run")),
    };
  });
  const next = left.find((r) => r.run > 0);
  if (next && kept.length && stop.reason === "Holiday") next.wash = next.again;
  return [...kept, ...earliest(left, stops, stop.to, stage.general)];
}

export function reflow({ stages, stops, picks, machines, now }) {
  const state = new Map(stages.map((s) => [s.key, s]));
  const waiting = new Set();
  const finished = new Set();
  const move = (key) => !finished.has(key) && waiting.add(key);
  const hitOf = (s) => clash(s.pieces, stopsOn(stops, s.machine));
  for (const s of stages) if (picks[s.key] || hitOf(s)) move(s.key);
  const ordered = [...stages].sort(
    // Running work keeps its machine, so it goes first.
    (a, b) => b.started - a.started || a.from - b.from,
  );
  while (waiting.size) {
    const s = ordered.find((x) => waiting.has(x.key));
    waiting.delete(s.key);
    finished.add(s.key);
    const mine = ordered.filter((x) => x.order === s.order);
    const before = mine
      .filter((x) => x.from < s.from && finished.has(x.key))
      .map((x) => state.get(x.key).to);
    const lane = machines.find((m) => m.machine_name === picks[s.key]);
    const other = !s.started && lane && lane.machine_name !== s.machine;
    const machine = other ? lane.machine_name : s.machine;
    const runs = other ? runsOn(s, lane) : s.runs;
    const closed = stopsOn(stops, machine);
    // Running work only makes way for other running work.
    const others = ordered
      .filter((x) => x.key !== s.key && !waiting.has(x.key))
      .filter((x) => !s.started || x.started)
      .map((x) => state.get(x.key))
      .filter((x) => x.machine === machine)
      .flatMap((x) => x.pieces);
    let pieces = s.pieces;
    if (s.started) {
      const stop = hitOf(s);
      if (stop) pieces = pause(s, stop, [...closed, ...others]);
    } else {
      pieces = earliest(
        runs,
        [...closed, ...others],
        Math.max(s.from, now, ...before),
        s.general,
      );
    }
    const next = {
      ...s,
      machine,
      runs,
      pieces,
      from: pieces[0].from,
      to: pieces.at(-1).to,
    };
    state.set(s.key, next);
    // What follows in this order, and what was planned after running work on
    // the same machine, must make room.
    for (const x of ordered) {
      const at = state.get(x.key);
      if (x.key === s.key || x.started) continue;
      if (
        (x.order === s.order && x.from > s.from && at.from < next.to) ||
        (s.started && at.machine === machine && clash(at.pieces, pieces))
      )
        move(x.key);
    }
  }
  return ordered
    .filter((s) => finished.has(s.key))
    .map((s) => ({ old: s, now: state.get(s.key) }));
}
