import { useEffect, useState, useRef } from "react";
import { Alert, Button, LinearProgress } from "@mui/material";
import Refresh from "@mui/icons-material/Refresh";
import Download from "@mui/icons-material/Download";
import server from "../../../server/server";
import "./management.css";

const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const fmt = (v) => v.split("-").reverse().join("/");
const count = (n) => n.toLocaleString("en-IN");
function Meter({ percent }) {
  return (
    <div className="mg-meter">
      <i style={{ width: Math.min(100, percent) + "%" }} />
    </div>
  );
}
function Table({ labels, rows, empty }) {
  return (
    <div className="mg-scroll">
      <table>
        <thead>
          <tr>
            {labels.map((l) => (
              <th key={l}>{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row, i) => (
              <tr key={i}>
                {row.map((v, j) => (
                  <td key={j} data-label={labels[j]}>
                    {v}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={labels.length}>{empty}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
function download(d) {
  const rows = [
    ["Period (IST)", d.from, d.through],
    ["Stage", "Completed steps"],
    ...d.departments.map((v) => [v.name, v.completed]),
    [],
    [
      "Employee ID",
      "Name",
      "Distinct lines",
      "Completed steps",
      "Pending saves",
    ],
    ...d.employees.map((v) => [v.id, v.name, v.lines, v.completed, v.pending]),
    [],
    ["Machine", "Shifts", "Booked hours", "Calendar hours", "Planned %"],
    ...d.machines.map((m) => [
      m.name,
      m.shifts,
      m.hours,
      d.capacity,
      m.percent,
    ]),
  ];
  const quote = (value) => {
    const s = String(value ?? "");
    return (
      '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"'
    );
  };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(
      ["\uFEFF" + rows.map((r) => r.map(quote).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  link.download = "Production_" + d.from + "_" + d.through + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}
export default function Management() {
  const [mode, setMode] = useState("week"),
    [anchor, setAnchor] = useState(today),
    [page, go] = useState(1),
    [version, refresh] = useState(0);
  const [data, show] = useState(null),
    [busy, wait] = useState(true),
    [error, fail] = useState(false);
  const manual = useRef(false);
  useEffect(() => {
    const req = new AbortController();
    wait(true);
    fail(false);
    const timer = setTimeout(
      () =>
        server
          .get("/management", {
            params: {
              mode,
              anchor,
              page,
              fresh: manual.current ? 1 : 0,
            },
            signal: req.signal,
          })
          .then(({ data }) => {
            if (!req.signal.aborted) show(data);
          })
          .catch(() => {
            if (!req.signal.aborted) {
              show(null);
              fail(true);
            }
          })
          .finally(() => {
            if (!req.signal.aborted) {
              manual.current = false;
              wait(false);
            }
          }),
      120,
    );
    return () => {
      clearTimeout(timer);
      req.abort();
    };
  }, [mode, anchor, page, version]);
  const d = data,
    t = d?.totals;
  const max = d ? Math.max(1, ...d.departments.map((v) => v.open)) : 1;
  function change(fn, value) {
    go(1);
    fn(value);
  }
  return (
    <section className="mg" aria-busy={busy}>
      <div className="mg-row">
        <div>
          <h1>Management dashboard</h1>
          <small>
            {d
              ? "Updated " +
                new Date(d.generated).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                }) +
                " IST"
              : "Production overview"}
          </small>
        </div>
        <Button
          startIcon={<Refresh />}
          disabled={busy}
          variant="outlined"
          onClick={() => {
            manual.current = true;
            change(refresh, version + 1);
          }}
        >
          Refresh
        </Button>
      </div>
      {busy && <LinearProgress />}
      {error && (
        <Alert severity="error">
          Report unavailable. Check the date and refresh.
        </Alert>
      )}
      {d && (
        <>
          <h2>Current production</h2>
          <small>
            Active sales order lines across all dates · {count(t.lines)} total
          </small>
          <div className="mg-kpis">
            {[
              ["Open", t.open, "In the workflow"],
              ["Pending", t.pending, "Marked pending"],
              ["Overdue", t.late, "Past due date"],
              ["Dispatched", t.dispatched, "All stages complete"],
            ].map(([label, n, note]) => (
              <div key={label}>
                <b>{label}</b>
                <strong>{count(n)}</strong>
                <small>{note}</small>
              </div>
            ))}
          </div>
          {t.holds > 0 && (
            <Alert severity="warning">
              {count(t.holds)} open lines need SAP review.
            </Alert>
          )}
          <div className="mg-grid">
            <article className="mg-depts">
              <h3>Department queues</h3>
              <Table
                labels={["Stage", "Open", "Pending", "Late"]}
                rows={d.departments.map((s) => [
                  <>
                    {s.name}
                    <Meter percent={(100 * s.open) / max} />
                  </>,
                  s.open,
                  s.pending,
                  s.late,
                ])}
              />
            </article>
            <article className="mg-overdue">
              <h3>Overdue lines</h3>
              <small>Oldest due date first · Current department</small>
              <Table
                labels={["SO / Line", "Customer", "Stage", "Due", "Late"]}
                rows={d.delays.map((r) => [
                  r.so + " / " + r.line,
                  r.customer,
                  <>
                    {r.stage}
                    <small>{r.state}</small>
                  </>,
                  fmt(r.due),
                  <b className="mg-red">{r.days}d</b>,
                ])}
                empty="No overdue lines"
              />
              {t.late > 20 && (
                <div className="mg-row">
                  <Button
                    disabled={busy || d.page === 1}
                    onClick={() => go(d.page - 1)}
                  >
                    Previous
                  </Button>
                  {d.page} / {Math.ceil(t.late / 20)}
                  <Button
                    disabled={busy || d.page * 20 >= t.late}
                    onClick={() => go(d.page + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </article>
          </div>
        </>
      )}
      <div className="mg-row mg-period">
        <div>
          <h2>Production report</h2>
          <small>
            {busy
              ? "Loading report…"
              : d
                ? fmt(d.from) + " – " + fmt(d.through) + " IST"
                : "Select a date"}
          </small>
        </div>
        <div className="mg-actions">
          <div>
            {["day", "week", "month"].map((v, i) => (
              <button
                key={v}
                aria-pressed={mode === v}
                onClick={() => change(setMode, v)}
              >
                {["Daily", "Weekly", "Monthly"][i]}
              </button>
            ))}
          </div>
          <input
            type="date"
            aria-label="Report date"
            min="2000-01-01"
            max="2099-12-31"
            value={anchor}
            onChange={(e) => change(setAnchor, e.target.value || today())}
          />
          <Button
            disabled={!d || busy}
            startIcon={<Download />}
            onClick={() => download(d)}
          >
            CSV
          </Button>
        </div>
      </div>
      {d && !busy && (
        <>
          <article>
            <h3>
              {count(t.completed)} completed steps · {count(t.dispatches)}{" "}
              dispatches
            </h3>
            <div className="mg-stages">
              {d.departments.map((s) => (
                <div key={s.key}>
                  <small>{s.name}</small>
                  <b>{s.completed}</b>
                </div>
              ))}
            </div>
          </article>
          <div className="mg-grid">
            <article>
              <h3>Employee activity</h3>
              <small>Recorded workflow saves · Phase 12 onwards</small>
              <Table
                labels={["Employee", "Lines", "Completed", "Pending saves"]}
                rows={d.employees.map((e) => [
                  <>
                    {e.name}
                    <small>{e.id}</small>
                  </>,
                  e.lines,
                  e.completed,
                  e.pending,
                ])}
                empty="No recorded saves for this period"
              />
            </article>
            <article>
              <h3>Planned machine utilization</h3>
              <small>
                Booked hours ÷ {d.capacity} calendar hours per machine
              </small>
              <Table
                labels={["Machine", "Shifts", "Hours", "Planned"]}
                rows={d.machines.map((m) => [
                  m.name,
                  m.shifts,
                  m.hours,
                  <>
                    {m.percent}%<Meter percent={m.percent} />
                  </>,
                ])}
                empty="No machines configured"
              />
            </article>
          </div>
          <small>
            Reports use currently active lines. Overnight bookings count on the
            shift start date. Machine percentages show scheduled time. Working
            calendars and downtime are excluded from the calculation.
          </small>
        </>
      )}
    </section>
  );
}
