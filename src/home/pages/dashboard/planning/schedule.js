// The time plan of an order: machine wash, running time and free machines.
// Times are minutes of the factory clock. The server keeps them as text
// without a time zone, "2026-12-31T09:00:00".
export const DAY = 1440;
export const OPEN = 360; // The factory day starts at 6 AM with Shift 1.
export const GENERAL = "General";

export const toMinutes = (v) =>
  Date.parse(String(v).slice(0, 19) + "Z") / 60000;
export const toStamp = (m) => new Date(m * 60000).toISOString().slice(0, 19);
export const clock = (m) => {
  const t = ((Math.round(m) % DAY) + DAY) % DAY;
  const h = Math.floor(t / 60);
  return `${h % 12 || 12}:${String(t % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
export const dayName = (m) =>
  new Date(m * 60000).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export const length = (m) => {
  const h = Math.floor(m / 60);
  const rest = Math.round(m % 60);
  return [h && h + " hr", (rest || !h) && rest + " min"]
    .filter(Boolean)
    .join(" ");
};

const list = (group) =>
  Object.entries(group || {}).flatMap(([key, v]) => {
    const [name, n] =
      v && typeof v === "object"
        ? [v.name, Number(v.count) || 1]
        : [key, Number(v) || 0];
    return name
      ? Array.from({ length: n }, (_, i) => `${name} - ${i + 1}`)
      : [];
  });
// The names must stay like this. The teams find their machine by them.
const passes = {
  coating: (c) => [
    ...list(c.coating?.insideColor).map((x) => "In - " + x),
    ...list(c.coating?.outsideColor).map((x) => "Out - " + x),
  ],
  printing: (c) => [
    ...list(c.printingColor?.normalColor),
    ...list(c.printingColor?.splColor),
  ],
  varnish: (c) => list(c.varnish?.varnish),
};
const colour = (pass) =>
  pass.replace(/^(In|Out) - /, "").replace(/ - \d+$/, "");

// Put the same colours of different components next to each other, so that the
// machine is washed as few times as possible. The passes of one component keep
// their own order. Each group is the runs of one component.
function together(groups) {
  const seen = new Map();
  const step = (from, key) =>
    from.map((n, i) => {
      while (groups[i][n]?.key === key) n++;
      return n;
    });
  function best(from) {
    const id = from.join();
    if (seen.has(id)) return seen.get(id);
    const heads = [...new Set(from.flatMap((n, i) => groups[i][n]?.key ?? []))];
    let result = { washes: 0, next: null };
    for (const key of heads) {
      const washes = 1 + best(step(from, key)).washes;
      if (!result.next || washes < result.washes)
        result = { washes, next: key };
      // Too many ways to try them all: take the first colour from here.
      if (seen.size > 20000) break;
    }
    seen.set(id, result);
    return result;
  }
  const order = [];
  let from = groups.map(() => 0);
  for (let key; (key = best(from).next) != null;) {
    const to = step(from, key);
    groups.forEach((g, i) => order.push(...g.slice(from[i], to[i])));
    from = to;
  }
  return order;
}
// What a machine does for this order: each run, and the wash before it. The
// next pass of the same colour needs no wash. When printing goes on with the
// same colour on another component, only the plate is changed.
export function runsOf(kind, components, perRun = 1, spare, grouped = false) {
  const groups = components.map(([component, c]) => {
    const all = passes[kind](c);
    // Older orders can have no colour chosen. Planning may still book them.
    if (!all.length && spare?.(c)) all.push(spare(c));
    const runs = [];
    for (let i = 0; i < all.length; i += perRun) {
      const names = all.slice(i, i + perRun);
      runs.push({
        component,
        names,
        sheets: Number(c.sheets) || 0,
        key: [...new Set(names.map(colour))].sort().join(),
      });
    }
    return runs;
  });
  let last = null;
  let part = null;
  return (grouped ? together(groups) : groups.flat()).map(({ key, ...r }) => {
    const wash = key !== last;
    const plate = kind === "printing" && !wash && r.component !== part;
    last = key;
    part = r.component;
    return { ...r, wash, ...(plate && { setup: "plate" }) };
  });
}
export const PLATE = 15; // Minutes to change the plate, until Planning says else.
export const withTimes = (runs, wash, speed, plate = PLATE) =>
  runs.map((r) => ({
    ...r,
    wash: r.wash ? wash : r.setup === "plate" ? plate : 0,
    again: wash, // After a holiday the machine is washed once more.
    run: Math.max(1, Math.ceil((r.sheets / speed) * 60 - 1e-6)),
  }));

const opens = (m, general) => {
  if (!general) return m;
  const t = m % DAY;
  return t < 540 ? m + 540 - t : t >= 1080 ? m + DAY - t + 540 : m;
};
// Lay the runs out from this time. The general shift stops at 6 PM and goes on
// at 9 AM the next day. Work also waits during the gaps and goes on after them.
// A machine that stood still over a holiday is washed before it runs again.
function lay(runs, start, general, gaps) {
  const pieces = [];
  let t = start;
  let washed = start;
  const add = (run, kind, minutes) => {
    let left = minutes;
    while (left > 0) {
      t = skip(t, general, gaps);
      const holiday = gaps.some(
        (g) => g.reason === "Holiday" && g.from >= washed && g.to <= t,
      );
      if (holiday) {
        washed = t;
        if (kind === "wash") left = minutes;
        else add(run, "wash", runs[run].again || 0);
        continue;
      }
      const next = gaps.reduce(
        (n, g) => (g.from > t ? Math.min(n, g.from) : n),
        general ? t - (t % DAY) + 1080 : Infinity,
      );
      const take = Math.min(left, next - t);
      pieces.push({ run, kind, from: t, to: t + take });
      t += take;
      left -= take;
    }
  };
  runs.forEach((r, i) => {
    add(i, "wash", r.wash);
    add(i, "run", r.run);
  });
  return pieces;
}
function skip(m, general, gaps) {
  for (let t = m; ;) {
    t = opens(t, general);
    const gap = gaps.find((g) => t >= g.from && t < g.to);
    if (!gap) return t;
    t = gap.to;
  }
}
// Work of more than one shift can start before a holiday or service and go on
// after it. Shorter work waits until the machine runs again.
const LONG = 480;
const gapsFor = (runs, busy) =>
  runs.reduce((n, r) => n + r.wash + r.run, 0) > LONG
    ? busy.filter((b) => b.stop)
    : [];
export const clash = (pieces, busy) =>
  busy.find((b) => pieces.some((p) => p.from < b.to && p.to > b.from));
export function at(runs, start, general, busy = []) {
  const gaps = gapsFor(runs, busy);
  return lay(runs, skip(start, general, gaps), general, gaps);
}
// The first time from here on when the machine is free for all of the runs.
export function earliest(runs, busy, from, general) {
  const gaps = gapsFor(runs, busy);
  let start = from;
  for (;;) {
    const pieces = at(runs, start, general, gaps);
    const hit = clash(pieces, busy);
    if (hit) {
      start = hit.to;
      continue;
    }
    // It is not worth starting with less than an hour of work before a gap.
    const gap = pieces.length && gaps.find((g) => g.from > pieces[0].from);
    const early =
      gap &&
      pieces.at(-1).to > gap.from &&
      pieces
        .filter((p) => p.kind === "run" && p.to <= gap.from)
        .reduce((n, p) => n + p.to - p.from, 0) < 60;
    if (!early) return pieces;
    start = gap.to;
  }
}
// The name of the time before a run. After a holiday it is always a wash.
export const setupName = (runs, pieces, p) =>
  runs[p.run].setup === "plate" && pieces.find((x) => x.run === p.run) === p
    ? "Plate change"
    : "Machine wash";
// The stops that this work waits for.
export const waitsFor = (pieces, busy) =>
  pieces.length
    ? busy.filter(
        (b) => b.stop && b.from >= pieces[0].from && b.to <= pieces.at(-1).to,
      )
    : [];

const shiftOf = (m, general) => {
  if (general) return [GENERAL, m - (m % DAY) + 1080];
  const t = m % DAY;
  if (t < OPEN) return ["Shift 3", m - t + OPEN];
  if (t < 840) return ["Shift 1", m - t + 840];
  return t < 1320 ? ["Shift 2", m - t + 1320] : ["Shift 3", m - t + DAY + OPEN];
};
// One booking for each process and shift, so every team sees its own shifts.
export function bookingsOf(runs, pieces, machine, general) {
  return runs.flatMap((r, i) => {
    const parts = [];
    for (const p of pieces.filter((x) => x.run === i))
      for (let t = p.from; t < p.to;) {
        const [shift, close] = shiftOf(t, general);
        const end = Math.min(close, p.to);
        let part = parts.at(-1);
        if (part?.shift !== shift || part.to !== t)
          parts.push((part = { shift, from: t, to: t, wash: 0, run: 0 }));
        part.to = end;
        part[p.kind] += end - t;
        t = end;
      }
    let ran = 0;
    let counted = 0;
    const booked = parts.map((p) => {
      ran += p.run;
      const upTo = Math.round((r.sheets * ran) / r.run);
      const sheets = upTo - counted;
      counted = upTo;
      return { ...p, sheets };
    });
    return r.names.flatMap((process) =>
      booked.map((p) => ({
        component: r.component,
        process,
        machine,
        shift: p.shift,
        // Two colours in one run share its hours.
        allocated_hours: +((p.to - p.from) / 60 / r.names.length).toFixed(4),
        planned_sheets: p.sheets,
        wash_minutes: p.wash,
        ...(r.setup && { setup: r.setup }),
        shift_from_dt: toStamp(p.from),
        shift_to_dt: toStamp(p.to),
        exact: true,
      })),
    );
  });
}
// The other way round, to show a plan that was saved.
export function savedRuns(bookings) {
  const runs = [];
  const pieces = [];
  const spans = [];
  const filled = {};
  for (const b of bookings) {
    let from = toMinutes(b.shift_from_dt);
    let to = toMinutes(b.shift_to_dt);
    if (b.exact) {
      const same = spans.find((x) => x.from === from && x.to === to);
      if (same) {
        const { names } = runs[same.run];
        if (!names.includes(b.process)) names.push(b.process);
        continue;
      }
    } else {
      // Older plans only have a shift and hours.
      from = filled[from] ?? from;
      to = from + Math.ceil(Number(b.allocated_hours ?? 8) * 60);
      filled[toMinutes(b.shift_from_dt)] = to;
    }
    if (!(from < to)) continue;
    let run = runs.findIndex(
      (r) => r.component === b.component && r.names.includes(b.process),
    );
    if (run < 0)
      run =
        runs.push({
          component: b.component,
          names: [b.process],
          ...(b.setup && { setup: b.setup }),
        }) - 1;
    spans.push({ from, to, run });
    const ready = from + Math.min(Number(b.wash_minutes) || 0, to - from);
    if (ready > from) pieces.push({ run, kind: "wash", from, to: ready });
    if (to > ready) pieces.push({ run, kind: "run", from: ready, to });
  }
  pieces.sort((a, b) => a.from - b.from);
  return { runs, pieces };
}
