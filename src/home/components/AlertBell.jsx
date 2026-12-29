import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Drawer,
  Tooltip,
  IconButton,
  Badge,
  Button,
  LinearProgress,
  Alert,
} from "@mui/material";
import Bell from "@mui/icons-material/NotificationsNone";
import Close from "@mui/icons-material/Close";
import Refresh from "@mui/icons-material/Refresh";
import Check from "@mui/icons-material/DoneAll";
import Late from "@mui/icons-material/AccessAlarm";
import Pending from "@mui/icons-material/Schedule";
import Review from "@mui/icons-material/Sync";
import Order from "@mui/icons-material/ReceiptLong";
import Handover from "@mui/icons-material/ForwardToInbox";
import Artwork from "@mui/icons-material/ImageOutlined";
import { toast } from "react-toastify";
import server from "../../server/server";
import socket from "../../server/socket";
import OrderTracking from "../pages/dashboard/OrderTracking";
import "./alerts.css";

const icons = {
  late: Late,
  pending: Pending,
  sap: Review,
  new: Order,
  handover: Handover,
  artwork: Artwork,
  artwork_sap: Artwork,
};
const stamp = (at) =>
  new Date(at).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
export default function AlertBell({ access }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false),
    [mode, select] = useState("all"),
    [page, go] = useState(1);
  const [data, setData] = useState({ unread: 0 }),
    [version, bump] = useState(0),
    [busy, wait] = useState(false),
    [error, fail] = useState(false),
    [saving, save] = useState(false);
  const [allowed, allow] = useState(true),
    [order, track] = useState(null);
  const list = useRef(null);
  const reload = () => bump((n) => n + 1);
  useEffect(() => {
    let timer;
    const changed = () => {
      if (!timer)
        timer = setTimeout(() => {
          timer = null;
          reload();
        }, 250);
    };
    const visible = () => {
      if (!document.hidden) changed();
    };
    socket.on("alerts:changed", changed);
    socket.on("connect", changed);
    document.addEventListener("visibilitychange", visible);
    const poll = setInterval(visible, 120000);
    return () => {
      socket.off("alerts:changed", changed);
      socket.off("connect", changed);
      document.removeEventListener("visibilitychange", visible);
      clearTimeout(timer);
      clearInterval(poll);
    };
  }, []);
  useEffect(() => {
    if (!allowed) return;
    const c = new AbortController();
    wait(true);
    fail(false);
    server
      .get("/alerts", {
        params: { mode: open ? mode : "count", page: open ? page : 1 },
        signal: c.signal,
      })
      .then(({ data }) => {
        if (c.signal.aborted) return;
        setData(data);
        if (open && data.page !== page) go(data.page);
      })
      .catch((e) => {
        if (c.signal.aborted) return;
        if (e.response?.status === 403) {
          allow(false);
          setOpen(false);
        } else fail(true);
      })
      .finally(() => {
        if (!c.signal.aborted) wait(false);
      });
    return () => c.abort();
  }, [allowed, open, mode, page, version]);
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [mode, page, open]);
  async function mark(body) {
    save(true);
    try {
      await server.post("/alerts/read", body);
      reload();
    } catch {
      fail(true);
    } finally {
      save(false);
    }
  }
  async function view(item) {
    if (!item.read) await mark({ id: item._id });
    setOpen(false);
    if (item.kind === "sap")
      navigate("/sync_with_so", { state: { alertReview: item.lineId } });
    else if (item.kind === "artwork_sap")
      navigate("/artwork_uploads?order=" + encodeURIComponent(item.lineId));
    else if (item.kind === "artwork" && access === "Designing") {
      // Designing sees the artwork on the order itself.
      const id = item.lineId;
      try {
        const { data } = await server.get(
          "/design/detail/" + encodeURIComponent(id),
        );
        navigate("/edit_design", { state: { ...data, unique_id: id } });
      } catch {
        toast.error("Unable to open order. Try again.");
      }
    } else if (access === "Admin") navigate("/management_dashboard");
    else
      track({
        unique_id: item.lineId,
        customer_name: item.customer,
        saleorder_no: item.so,
        item_line_no: item.line,
      });
  }
  if (!allowed) return null;
  return (
    <>
      <Tooltip title="Notifications">
        <IconButton
          className="nb-bell"
          aria-label={
            "Notifications · " +
            (error ? "unavailable" : data.unread + " unread")
          }
          onClick={() => {
            go(1);
            setOpen(true);
          }}
        >
          <Badge
            badgeContent={error ? "!" : data.unread}
            max={99}
            color="error"
          >
            <Bell />
          </Badge>
        </IconButton>
      </Tooltip>
      <Drawer
        anchor="right"
        open={open}
        onClose={() => setOpen(false)}
        PaperProps={{
          className: "nb-panel",
          role: "dialog",
          "aria-label": "Notifications",
        }}
      >
        <div className="nb-head">
          <div>
            <h2>Notifications</h2>
            <small>{data.unread} unread · Times in IST</small>
          </div>
          <IconButton
            disabled={busy}
            aria-label="Refresh notifications"
            onClick={reload}
          >
            <Refresh />
          </IconButton>
          <IconButton
            aria-label="Close notifications"
            onClick={() => setOpen(false)}
          >
            <Close />
          </IconButton>
        </div>
        <div className="nb-controls">
          {["all", "unread"].map((k) => (
            <button
              key={k}
              aria-pressed={k === mode}
              onClick={() => {
                select(k);
                go(1);
              }}
            >
              {k === "all" ? "All" : "Unread"}
            </button>
          ))}
          <Button
            size="small"
            startIcon={<Check />}
            disabled={busy || saving || !data.unread || !data.asOf}
            onClick={() => mark({ asOf: data.asOf })}
          >
            Mark all read
          </Button>
        </div>
        {busy && <LinearProgress />}
        {error && (
          <Alert severity="error">
            Could not update alerts. Refresh to retry.
          </Alert>
        )}
        <div className="nb-list" ref={list}>
          {!busy && !error && data.total === 0 && (
            <div className="nb-empty">
              <Bell />
              <b>{mode === "all" ? "No active alerts" : "All caught up"}</b>
              <span>New alerts will appear here.</span>
            </div>
          )}
          {data.items?.map((item) => {
            const Icon = icons[item.kind] || Bell;
            return (
              <button
                key={item._id}
                disabled={busy || saving}
                className={"nb-item " + (item.read ? "" : "nb-unread")}
                onClick={() => view(item)}
              >
                <span className={"nb-icon nb-" + item.kind}>
                  <Icon fontSize="small" />
                </span>
                <span>
                  <strong>{item.display}</strong>
                  <span>
                    SO {item.so} · Line {item.line}
                  </span>
                  <span>{item.customer}</span>
                  <small>
                    {stamp(item.at)} ·{" "}
                    {item.kind === "sap"
                      ? "Review change"
                      : item.kind === "artwork_sap" ||
                          (item.kind === "artwork" && access === "Designing")
                        ? "View artwork"
                        : access === "Admin"
                        ? "View management"
                        : "Track order"}
                  </small>
                </span>
                {!item.read && <i aria-label="Unread" />}
              </button>
            );
          })}
        </div>
        {data.total > 20 && (
          <div className="nb-pages">
            <Button disabled={busy || page === 1} onClick={() => go(page - 1)}>
              Previous
            </Button>
            {page} / {Math.ceil(data.total / 20)}
            <Button
              disabled={busy || page * 20 >= data.total}
              onClick={() => go(page + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </Drawer>
      {order && <OrderTracking order={order} close={() => track(null)} />}
    </>
  );
}
