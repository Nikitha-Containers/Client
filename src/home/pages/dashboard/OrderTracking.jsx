import { useEffect, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  Button,
  IconButton,
  LinearProgress,
  Alert,
} from "@mui/material";
import Close from "@mui/icons-material/Close";
import server from "../../../server/server";
import "./tracking.css";

const stamp = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      })
    : "Not recorded";
function duration(ms) {
  if (ms == null) return "Not recorded";
  const m = Math.floor(ms / 60000);
  return m < 1
    ? "< 1 min"
    : [
        m >= 1440 ? Math.floor(m / 1440) + "d" : "",
        m >= 60 ? (Math.floor(m / 60) % 24) + "h" : "",
        (m % 60) + "m",
      ]
        .filter(Boolean)
        .join(" ");
}
export default function OrderTracking({ order, close }) {
  const [data, setData] = useState();
  const [error, setError] = useState(false);
  const [refresh, reload] = useState(0);
  const [employee, filter] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError(false);
    server
      .get("/design/tracking/" + encodeURIComponent(order.unique_id), {
        signal: controller.signal,
      })
      .then((r) => {
        if (!controller.signal.aborted) setData(r.data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [order.unique_id, refresh]);
  const staff = new Map(
    data?.events.filter((e) => e.employee).map((e) => [e.employee, e.name]),
  );
  const late = data?.lateDays;
  return (
    <Dialog
      open
      onClose={close}
      fullWidth
      maxWidth="sm"
      aria-labelledby="nt-heading"
      PaperProps={{ className: "nt-panel" }}
    >
      <DialogTitle id="nt-heading" className="nt-heading">
        <span>
          Track SO {order.saleorder_no}{" "}
          {order.item_line_no != null && " · Line " + order.item_line_no}
          <small>{order.customer_name}</small>
        </span>
        <Button
          onClick={() => {
            filter("");
            reload((n) => n + 1);
          }}
        >
          Refresh
        </Button>
        <IconButton aria-label="Close tracking" onClick={close}>
          <Close />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {error ? (
          <Alert severity="error">
            Unable to load tracking. Refresh or reopen the order from your
            dashboard.
          </Alert>
        ) : !data ? (
          <LinearProgress />
        ) : (
          <div className="nt-body">
            <div className="nt-overview">
              <div>
                <small>Current stage</small>
                <strong>{data.active || "Dispatch complete"}</strong>
                <span>{data.state}</span>
              </div>
              <div>
                <small>Due date</small>
                <strong>
                  {data.due?.split("-").reverse().join("-") || "Not recorded"}
                </strong>
                {late != null && (
                  <span className={late ? "nt-late" : ""}>
                    {late
                      ? late +
                        " day" +
                        (late === 1 ? "" : "s") +
                        (data.active ? " overdue" : " late")
                      : data.active
                        ? "Within due date"
                        : "On time"}
                  </span>
                )}
              </div>
            </div>
            {data.legacy && (
              <p>Earlier saves may have no time or employee recorded.</p>
            )}
            <h3>Department timeline</h3>
            <ol>
              {data.rows.map((s) => (
                <li
                  key={s.name}
                  className={
                    s.current ? "nt-current" : s.status === 2 ? "nt-done" : ""
                  }
                >
                  <div>
                    <b>{s.name}</b>
                    <span>
                      {s.current && data.state === "Redesign required"
                        ? "Reopened"
                        : s.status === 2
                          ? "Completed"
                          : s.status === 1
                            ? "Pending"
                            : s.current
                              ? "Current"
                              : "Waiting"}
                    </span>
                  </div>
                  {s.reason && <p className="nt-reason">{s.reason}</p>}
                  {!!s.status && (
                    <small>
                      {s.employee || "Employee not recorded"} · {stamp(s.at)}
                    </small>
                  )}
                  {(s.current || s.status === 2) && (
                    <small>Elapsed · {duration(s.elapsed)}</small>
                  )}
                </li>
              ))}
            </ol>
            <p>
              Elapsed time includes waiting since order creation or the previous
              handoff. All times are IST.
            </p>
            <div className="nt-filter">
              <h3>Activity history</h3>
              <select
                aria-label="Filter by employee"
                value={employee}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">All activity</option>
                {Array.from(staff, ([id, name]) => (
                  <option key={id} value={id}>
                    {name} {id}
                  </option>
                ))}
              </select>
            </div>
            {!data.events.length && <p>No recorded activity yet.</p>}
            {data.events
              .filter((e) => !employee || e.employee === employee)
              .map((e, i) => (
                <article key={i}>
                  <b>
                    {e.stage} ·{" "}
                    {e.action || (e.status === 1 ? "Pending" : "Completed")}
                  </b>
                  {e.revision && " · Redesign"}
                  <small>
                    {[e.name, e.employee, stamp(e.at)]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                  {e.reason && <p className="nt-reason">{e.reason}</p>}
                </article>
              ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
