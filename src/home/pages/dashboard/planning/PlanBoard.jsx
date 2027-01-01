import {
  Button,
  Checkbox,
  FormControlLabel,
  MenuItem,
  TextField,
} from "@mui/material";
import {
  DAY,
  OPEN,
  clock,
  dayName,
  length,
  setupName,
  toMinutes,
  toStamp,
} from "./schedule";

const percent = (n) => (n * 100) / DAY + "%";
const short = (m) => clock(m).slice(0, -3);
const span = (from, to) =>
  `${dayName(from)}, ${clock(from)} to ${
    dayName(from) === dayName(to) ? "" : dayName(to) + ", "
  }${clock(to)}`;

// Pieces that follow each other without a break are one block.
function blocksOf(pieces) {
  const blocks = [];
  for (const p of pieces) {
    const last = blocks.at(-1);
    if (last?.to === p.from) {
      last.to = p.to;
      last.pieces.push(p);
    } else blocks.push({ from: p.from, to: p.to, pieces: [p] });
  }
  return blocks;
}

// Every machine of one day, from 6 AM to 6 AM.
export function Board({
  stages,
  day,
  now,
  onDay,
  first,
  locked,
  onPlace,
  hint,
  names = ["This order running", "Wash or plate change"],
}) {
  const end = day + DAY;
  const box = (from, to) => ({
    left: percent(Math.max(from, day) - day),
    width: percent(Math.min(to, end) - Math.max(from, day)),
  });
  const seen = (b) => b.from < end && b.to > day;
  const passed = Math.min(Math.max(now - day, 0), DAY);
  return (
    <section className="ss-panel pb-board" aria-label="Machines">
      <div className="pb-head">
        <div>
          <h2>Machines on {dayName(day)}</h2>
          {hint ? (
            <p>{hint}</p>
          ) : (
            !locked && <p>Click an empty place on a machine to start there.</p>
          )}
        </div>
        <Button
          variant="outlined"
          disabled={day <= first}
          onClick={() => onDay(day - DAY)}
        >
          Previous day
        </Button>
        <Button variant="outlined" onClick={() => onDay(day + DAY)}>
          Next day
        </Button>
      </div>
      <div className="pb-scroll" tabIndex={0} aria-label="Machine times">
        <div className="pb-grid">
          <div className="pb-hours" aria-hidden="true">
            <span />
            <div>
              {Array.from({ length: 13 }, (_, i) => (
                <i key={i} style={{ left: percent(i * 120) }}>
                  {clock(OPEN + i * 120).replace(":00", "")}
                </i>
              ))}
            </div>
          </div>
          {stages.flatMap((s) =>
            s.machines.map((m, i) => (
              <div
                key={s.kind + m.name}
                className={"pb-lane" + (i ? "" : " first")}
              >
                <div>
                  <small>{s.title}</small>
                  <b>{m.name}</b>
                </div>
                <div>
                  <button
                    type="button"
                    className="pb-free"
                    disabled={locked}
                    aria-label={`Plan ${s.title.toLowerCase()} on ${m.name}`}
                    onClick={(e) => {
                      // From the keyboard there is no place: use the first free time.
                      if (!e.detail) return onPlace(s.kind, m.name, null);
                      const r = e.currentTarget.getBoundingClientRect();
                      const part = (e.clientX - r.left) / r.width;
                      onPlace(
                        s.kind,
                        m.name,
                        day + Math.min(95, Math.floor(part * 96)) * 15,
                      );
                    }}
                  />
                  {passed > 0 && (
                    <span
                      className="pb-past"
                      style={{ width: percent(passed) }}
                    />
                  )}
                  {m.busy
                    .filter((b) => b.stop && seen(b))
                    .map((b) => (
                      <span
                        key={b.id || "new"}
                        className="pb-stop"
                        style={box(b.from, b.to)}
                        title={`Stopped (${b.reason}), ${span(b.from, b.to)}`}
                      />
                    ))}
                  {(m.old || []).filter(seen).map((b) => (
                    <span
                      key={b.id + b.from}
                      className="pb-old"
                      style={box(b.from, b.to)}
                      title={`SO ${b.so}, old time ${span(b.from, b.to)}`}
                    />
                  ))}
                  {m.busy
                    .filter((b) => !b.stop && seen(b))
                    .map((b) => (
                      <span
                        key={b.id + b.from}
                        className={"pb-other" + (b.moved ? " moved" : "")}
                        style={box(b.from, b.to)}
                        title={`SO ${b.so} / ${b.line}, ${b.customer}\n${span(b.from, b.to)}${b.exact ? "" : " (about)"}`}
                      >
                        <b>SO {b.so}</b>
                        {b.to - b.from < DAY
                          ? `${short(b.from)} to ${short(b.to)}`
                          : `${dayName(b.from)} to ${dayName(b.to)}`}
                      </span>
                    ))}
                  {s.machine === m.name &&
                    blocksOf(s.pieces)
                      .filter(seen)
                      .map((b) => (
                        <span
                          key={b.from}
                          className={"pb-mine" + (s.error ? " bad" : "")}
                          style={box(b.from, b.to)}
                          title={`This order, ${span(b.from, b.to)}`}
                        >
                          <b>
                            {short(b.from)}
                            <em> to {short(b.to)}</em>
                          </b>
                          <span>
                            {b.pieces.filter(seen).map((p) => (
                              <i
                                key={p.from}
                                className={p.kind}
                                style={{
                                  flexGrow:
                                    Math.min(p.to, end) - Math.max(p.from, day),
                                }}
                              />
                            ))}
                          </span>
                        </span>
                      ))}
                </div>
              </div>
            )),
          )}
        </div>
      </div>
      <p className="pb-key">
        {[
          ["run", names[0]],
          ["wash", names[1]],
          ["old", names[2]],
          ["other", names[3] || "Other orders"],
          ["stop", "Machine stopped"],
        ].map(
          ([type, name]) =>
            name && (
              <span key={type}>
                <i className={type} /> {name}
              </span>
            ),
        )}
      </p>
    </section>
  );
}

// Machine, start time and every step of one process.
export function StageCard({ stage: s, many, locked, label, onChange }) {
  const from = s.pieces[0]?.from;
  const to = s.pieces.at(-1)?.to;
  return (
    <section className="ss-panel pb-stage" aria-label={s.title}>
      <header>
        <h2>{s.title}</h2>
        {s.pieces.length > 0 && (
          <span>{length(s.pieces.reduce((n, p) => n + p.to - p.from, 0))}</span>
        )}
        {s.pieces.length > 0 && <b>{span(from, to)}</b>}
      </header>
      {!s.runs.length ? (
        <div className="pb-none">
          {s.unchosen ? "No colour was chosen for this order." : "Not needed"}
          {s.unchosen && !locked && (
            <Button
              variant="outlined"
              onClick={() => onChange(s.kind, { forced: true })}
            >
              Plan it anyway
            </Button>
          )}
        </div>
      ) : (
        <>
          {locked ? (
            <p className="pb-machine">{s.machine}</p>
          ) : (
            <div className="pb-fields">
              <TextField
                select
                size="small"
                label="Machine"
                value={s.machine || ""}
                onChange={(e) =>
                  onChange(s.kind, {
                    machine: e.target.value,
                    start: null,
                    perRun: null,
                  })
                }
                inputProps={{ "aria-label": s.title + " machine" }}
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
                  s.start != null || from != null
                    ? toStamp(s.start ?? from).slice(0, 16)
                    : ""
                }
                onChange={(e) =>
                  e.target.value &&
                  onChange(s.kind, {
                    machine: s.machine,
                    start: toMinutes(e.target.value + ":00"),
                  })
                }
                inputProps={{ "aria-label": s.title + " start" }}
                InputLabelProps={{ shrink: true }}
              />
              {s.kind === "printing" && (
                <div className="pb-per">
                  <span>Colours in one run</span>
                  <span role="group" aria-label="Colours in one run">
                    {[1, 2].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={s.perRun === n}
                        onClick={() => onChange(s.kind, { perRun: n })}
                      >
                        {n}
                      </button>
                    ))}
                  </span>
                </div>
              )}
            </div>
          )}
          {!locked && s.saves > 0 && (
            <FormControlLabel
              className="pb-group"
              control={
                <Checkbox
                  checked={s.grouped}
                  onChange={(e) =>
                    onChange(s.kind, { grouped: e.target.checked })
                  }
                />
              }
              label={
                <>
                  Same colour together
                  <small>
                    {s.grouped ? "Saved" : "Saves"} {s.saves}{" "}
                    {s.saves === 1 ? "wash" : "washes"}
                    {s.savedTime > 0 && `, ${length(s.savedTime)}`}
                  </small>
                </>
              }
            />
          )}
          {(s.error || s.warning) && (
            <div
              className={"pb-note" + (s.error ? " bad" : "")}
              role={s.error ? "alert" : "status"}
            >
              {s.error || s.warning}
            </div>
          )}
          {!locked && s.free != null && s.start != null && s.free !== from && (
            <Button
              className="pb-use"
              onClick={() =>
                // The first free time stays automatic: it moves with the plan.
                onChange(s.kind, { start: s.free === s.first ? null : s.free })
              }
            >
              Use {dayName(s.free)}, {clock(s.free)}
            </Button>
          )}
          {s.waits > 0 && !s.error && (
            <div className="pb-note">
              Waits {length(s.waits)} after {s.after}.
            </div>
          )}
          {s.breaks?.map((b) => (
            <div key={b.id} className="pb-note">
              Stops on {dayName(b.from)}, {clock(b.from)} ({b.reason}) and goes
              on {dayName(b.to)}, {clock(b.to)}.
            </div>
          ))}
          <ol>
            {s.pieces.map((p, i) => (
              <li key={p.from} className={p.kind}>
                <span>
                  {p.kind === "wash"
                    ? setupName(s.runs, s.pieces, p)
                    : s.runs[p.run].names
                        .map((x) => label(x, s.runs[p.run].component))
                        .join(" + ")}
                  {many && p.kind === "run" && (
                    <small>{s.runs[p.run].component}</small>
                  )}
                </span>
                <span>
                  {dayName(from) !== dayName(to) &&
                    dayName(p.from) !== dayName(s.pieces[i - 1]?.from ?? 0) && (
                      <small>{dayName(p.from)}</small>
                    )}
                  {clock(p.from)} to {clock(p.to)}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
