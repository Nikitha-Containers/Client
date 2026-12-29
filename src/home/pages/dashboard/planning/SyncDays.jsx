import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  TextField,
} from "@mui/material";
import server from "../../../../server/server";
import socket from "../../../../server/socket";

const DAY = 86400000;
export const todayIST = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const shift = (day, n) =>
  new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
const text = (day, options) =>
  new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", {
    timeZone: "UTC",
    ...options,
  });
const short = (day) => text(day, { day: "numeric", month: "short" });
const clock = (v) =>
  new Date(v)
    .toLocaleTimeString("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      minute: "2-digit",
    })
    .toLowerCase();

// Sync state shared by the header, the date strip and the progress line.
export function useSyncDays(busy) {
  const [days, setDays] = useState(null);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const request = useRef(0);
  const load = useCallback(async () => {
    const id = ++request.current;
    const [a, b] = await Promise.allSettled([
      server.get("/sap/days"),
      server.get("/sap/history", { params: { summary: 1 } }),
    ]);
    if (id !== request.current) return;
    if (b.value) setStatus(b.value.data);
    if (Array.isArray(a.value?.data?.days)) {
      setDays(a.value.data.days);
      setError("");
    } else
      setError(
        a.reason?.response?.status === 404 || a.value
          ? "The server is running an older version. Update the server files and restart it."
          : "Could not load the sync dates.",
      );
  }, []);
  const running = busy || status?.running === true;
  useEffect(() => {
    load();
    const timer = setInterval(
      () => {
        if (!document.hidden) load();
      },
      running ? 2000 : 60000,
    );
    return () => clearInterval(timer);
  }, [load, running]);
  useEffect(() => {
    socket.on("sap:sync", load);
    socket.on("connect", load);
    return () => {
      request.current = -1;
      socket.off("sap:sync", load);
      socket.off("connect", load);
    };
  }, [load]);
  return { days, status, error, running, load };
}

export function SyncStatus({ days, status, error }) {
  if (!status)
    return (
      <p className="ss-muted">
        {error ? "Sync status is not available." : "Checking sync status"}
      </p>
    );
  const today = days?.at(-1);
  const last =
    today?.status === "SUCCESS"
      ? "Today last synced at " + clock(today.at) + "."
      : status.lastSuccess
        ? "Last sync " +
          short(
            new Date(+new Date(status.lastSuccess) + 19800000)
              .toISOString()
              .slice(0, 10),
          ) +
          ", " +
          clock(status.lastSuccess) +
          "."
        : "Not synced yet.";
  const next = status.scheduleEnabled
    ? "Next at " + clock(Math.floor(Date.now() / 900000 + 1) * 900000) + "."
    : "Auto sync is off.";
  return (
    <p className="ss-muted">
      {last} {next}
    </p>
  );
}

const counted = (n) => n + (n === 1 ? " order line" : " order lines");
function describe(d) {
  if (d.status === "FAILED")
    return (
      (d.message || "SAP sync failed.") +
      (d.lines != null
        ? " The " + counted(d.lines) + " from the earlier sync are kept."
        : " No orders were saved for this date.")
    );
  if (d.status === "NONE")
    return (
      "Not synced yet." +
      (d.inApp ? " The app already has " + counted(d.inApp) + " for it." : "")
    );
  if (!d.lines) return "SAP had no orders for this date.";
  return (
    counted(d.lines) +
    " received at " +
    clock(d.at) +
    ". " +
    d.inserted +
    " new, " +
    d.updated +
    " changed."
  );
}

export default function DayStrip({ info, sync, openHistory }) {
  const { days, status, error, running, load } = info;
  const [picked, setPicked] = useState(null);
  if (!days)
    return (
      <section className="ss-panel ss-days">
        {error ? (
          <Alert
            severity="error"
            action={<Button onClick={load}>Retry</Button>}
          >
            {error}
          </Alert>
        ) : (
          <LinearProgress />
        )}
      </section>
    );
  const selected =
    days.find((d) => d.day === picked) ||
    days.findLast((d) => d.status === "FAILED") ||
    days.at(-1);
  const progress = running ? status?.progress : null;
  return (
    <section className="ss-panel ss-days" aria-labelledby="ss-days">
      <div className="ss-days-head">
        <h2 id="ss-days">Order lines from SAP, by date</h2>
        <div className="ss-legend" aria-hidden="true">
          <span className="done">Synced</span>
          <span className="empty">No orders</span>
          <span className="none">Not synced</span>
          <span className="failed">Failed</span>
        </div>
      </div>
      <div className="ss-strip">
        {days.map((d) => {
          const kind =
            d.status === "FAILED"
              ? "failed"
              : d.status === "NONE"
                ? "none"
                : d.lines
                  ? "done"
                  : "empty";
          return (
            <button
              key={d.day}
              type="button"
              className={
                kind + (progress?.day === d.day ? " syncing" : "")
              }
              aria-pressed={selected.day === d.day}
              aria-label={
                text(d.day, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                }) +
                ". " +
                (kind === "failed"
                  ? "Failed"
                  : kind === "none"
                    ? "Not synced"
                    : counted(d.lines))
              }
              onClick={() => setPicked(d.day)}
            >
              <span>
                <i>{text(d.day, { weekday: "short" })} </i>
                {text(d.day, { day: "numeric" })}
              </span>
              <b>{kind === "failed" ? "!" : kind === "none" ? "–" : d.lines}</b>
            </button>
          );
        })}
      </div>
      <div className="ss-day-detail" aria-live="polite">
        {running ? (
          <div className="ss-progress">
            <p>
              <b>Syncing{progress ? " " + short(progress.day) : ""}.</b>{" "}
              {progress?.total > 1 &&
                "Date " + (progress.done + 1) + " of " + progress.total + ". "}
              You can keep working.
            </p>
            <LinearProgress
              variant={progress?.total > 1 ? "determinate" : "indeterminate"}
              value={progress ? (100 * progress.done) / progress.total : 0}
            />
          </div>
        ) : (
          <p>
            <b>
              {text(selected.day, {
                weekday: "short",
                day: "numeric",
                month: "short",
              }).replace(",", "")}
              .
            </b>{" "}
            {describe(selected)}
          </p>
        )}
        <div className="ss-buttons">
          <Button onClick={openHistory}>Sync history</Button>
          <Button
            variant="outlined"
            disabled={running}
            onClick={() => sync({ from: selected.day, to: selected.day })}
          >
            {selected.status === "FAILED"
              ? "Try this date again"
              : selected.status === "NONE"
                ? "Sync this date"
                : "Sync this date again"}
          </Button>
        </div>
      </div>
    </section>
  );
}

export function DatesDialog({ open, onClose, sync }) {
  const today = todayIST();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const count = from && to ? (Date.parse(to) - Date.parse(from)) / DAY + 1 : 0;
  const problem =
    !from || !to
      ? "Select both dates."
      : from > to
        ? "From date must be before To date."
        : to > today
          ? "Future dates cannot be synced."
          : count > 31
            ? "Select 31 days or fewer."
            : "";
  const preset = (n) => {
    setFrom(shift(today, 1 - n));
    setTo(today);
  };
  return (
    <Dialog
      className="ss-dialog"
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
    >
      <DialogTitle>Choose dates to sync</DialogTitle>
      <DialogContent>
        <div className="ss-presets">
          {[7, 14, 31].map((n) => (
            <Button key={n} variant="outlined" onClick={() => preset(n)}>
              Last {n} days
            </Button>
          ))}
        </div>
        <div className="ss-range">
          {[
            ["From", from, setFrom],
            ["To", to, setTo],
          ].map(([label, value, change]) => (
            <TextField
              key={label}
              label={label}
              type="date"
              value={value}
              InputLabelProps={{ shrink: true }}
              inputProps={{ max: today }}
              onChange={(e) => change(e.target.value)}
            />
          ))}
        </div>
        <p className={problem ? "ss-problem" : "ss-muted"} role="status">
          {problem ||
            (count === 1
              ? "1 date will be synced."
              : count + " dates will be synced, one at a time.")}
        </p>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        <Button
          variant="contained"
          disabled={!!problem}
          onClick={() => {
            onClose();
            sync({ from, to });
          }}
        >
          Sync {count > 1 && !problem ? count + " dates" : "date"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

const stamp = (v) =>
  v
    ? new Date(v).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "–";
export function HistoryDialog({ open, onClose }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!open) return;
    const c = new AbortController();
    setError(false);
    server
      .get("/sap/history", { params: { page }, signal: c.signal })
      .then((r) => setData(r.data))
      .catch(() => {
        if (!c.signal.aborted) setError(true);
      });
    return () => c.abort();
  }, [open, page, retry]);
  return (
    <Dialog
      className="ss-dialog"
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="md"
    >
      <DialogTitle>Sync history</DialogTitle>
      <DialogContent dividers>
        {error ? (
          <Alert
            severity="error"
            action={
              <Button onClick={() => setRetry((n) => n + 1)}>Retry</Button>
            }
          >
            Could not load the sync history.
          </Alert>
        ) : !data ? (
          <LinearProgress />
        ) : !data.items.length ? (
          <p>No syncs yet.</p>
        ) : (
          <ul className="ss-runs">
            {data.items.map((r) => (
              <li key={r._id}>
                <div>
                  <b>{stamp(r.startedAt)}</b>
                  <span className={"ss-run " + r.status.toLowerCase()}>
                    {
                      {
                        SUCCESS: "Synced",
                        FAILED: "Failed",
                        RUNNING: "Running",
                      }[r.status]
                    }
                  </span>
                  <small>
                    {
                      {
                        AUTO: "Auto sync",
                        MANUAL: "By " + r.actor,
                        RECHECK: "Night recheck",
                      }[r.trigger]
                    }
                  </small>
                </div>
                <p>
                  {r.from === r.to
                    ? short(r.from)
                    : short(r.from) + " to " + short(r.to)}
                  {r.retried && ", retried " + r.retried.map(short).join(", ")}:{" "}
                  {r.received ?? 0} received, {r.inserted ?? 0} new,{" "}
                  {r.updated ?? 0} changed, {r.unchanged ?? 0} same
                </p>
                {r.message && <p className="ss-problem">{r.message}</p>}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
      <DialogActions>
        <Button disabled={page === 1} onClick={() => setPage(page - 1)}>
          Newer
        </Button>
        <Button disabled={!data?.more} onClick={() => setPage(page + 1)}>
          Older
        </Button>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
