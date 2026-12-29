import { useLocation, useNavigate } from "react-router-dom";
import React, { useEffect, useState, useRef } from "react";
import {
  Button,
  TextField,
  MenuItem,
  TablePagination,
  LinearProgress,
  Alert,
  Dialog,
  DialogActions,
  DialogTitle,
  DialogContent,
} from "@mui/material";
import PeopleOutline from "@mui/icons-material/PeopleOutlined";
import AssignmentOutlined from "@mui/icons-material/AssignmentOutlined";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import WarningAmber from "@mui/icons-material/WarningAmber";
import ExpandMore from "@mui/icons-material/ExpandMore";
import ChevronRight from "@mui/icons-material/ChevronRight";
import Search from "@mui/icons-material/Search";
import Event from "@mui/icons-material/Event";
import Block from "@mui/icons-material/Block";
import { Rows, Lines, Export } from "./BoardRows";
import Order360 from "./Order360Old";
import "./order360.css";
import { toast } from "react-toastify";
import server from "../../../../server/server";
import useOrderPage from "../../../../API/useOrderPage";
import SapControls from "./SapControls";
import SapReviews from "./SapReviews";
import "./customerOrders.css";

const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
const views = {
  customers: "Customer wise",
  active: "Active",
  today: "Today’s orders",
  changes: "Updated today",
  review: "Pending review",
  overdue: "Overdue",
  cancel: "Cancelled",
  week: "Next 7 days",
};
// Previous design, kept for comparison at /sync_with_so_old. The live page is SyncWithSO.jsx.
export default function SyncWithSOOld() {
  const {
    filtered,
    view,
    stage,
    selectView,
    setStage,
    stats,
    matched,
    page,
    size,
    setPage,
    setSize,
    search,
    setSearch,
    filterStatus,
    setFilterStatus,
    sync,
    isSyncing,
    refetch,
    loading,
    error,
    snapshot,
    lastSync,
  } = useOrderPage("/sap/board");
  const reviews = useRef(null);
  const location = useLocation(),
    navigate = useNavigate(),
    root = useRef(null),
    position = useRef(0);
  const params = new URLSearchParams(location.search),
    so = params.get("so"),
    line = params.get("line");
  useEffect(() => {
    const day = 86400000;
    let timer;
    const schedule = () => {
      timer = setTimeout(
        () => {
          refetch();
          schedule();
        },
        day - ((Date.now() + 19800000) % day) + 1000,
      );
    };
    schedule();
    return () => clearTimeout(timer);
  }, [refetch]);
  const openOrder = (r) => {
    position.current =
      root.current.closest("main")?.scrollTop || window.scrollY;
    navigate(
      "?so=" + r.saleorder_no + "&line=" + encodeURIComponent(r.unique_id),
      { state: { fromBoard: true } },
    );
  };
  React.useLayoutEffect(() => {
    const main = root.current.closest("main");
    const top = so ? 0 : position.current;
    if (main) main.scrollTop = top;
    window.scrollTo(0, top);
  }, [so]);
  const back = () =>
    location.state?.fromBoard
      ? navigate(-1)
      : navigate(location.pathname, { replace: true });
  useEffect(() => {
    const id = location.state?.alertReview;
    if (typeof id === "string" && id) reviews.current?.show(id);
  }, [location.key]);
  const [target, setTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const restoring = target?.status === 0;
  const [expanded, setExpanded] = useState(null);
  const key = JSON.stringify([snapshot.filters, page, size]);
  const opened =
    expanded?.key === key
      ? expanded.keys
      : filtered.slice(0, 1).map((g) => g.key);
  const all =
    filtered.length > 0 && filtered.every((g) => opened.includes(g.key));
  const show = (id) => reviews.current?.show(id);
  const toggle = (code) =>
    setExpanded({
      key,
      keys: opened.includes(code)
        ? opened.filter((k) => k !== code)
        : [...opened, code],
    });
  const confirm = async () => {
    setSaving(true);
    try {
      await server.put("/salesorder/" + encodeURIComponent(target.unique_id), {
        status: restoring ? 1 : 0,
      });
      toast.success(
        restoring ? "Order line restored" : "Order line cancelled locally",
      );
      setTarget(null);
      refetch();
    } catch (e) {
      toast.error(
        e.response?.data?.message ||
          (restoring
            ? "Could not restore order line"
            : "Could not cancel order line"),
      );
      if (e.response?.status === 409) {
        setTarget(null);
        refetch();
      }
    } finally {
      setSaving(false);
    }
  };
  return (
    <section ref={root} className="so-customers">
      <SapReviews reviewRef={reviews} onDecision={refetch} />
      {so && (
        <Order360
          key={so}
          number={so}
          initial={line}
          back={back}
          show={show}
          refresh={snapshot}
        />
      )}
      <div hidden={!!so}>
        <div className="so-head">
          <div>
            <h1>Sync with SO</h1>
            <small>
              Last SAP data change ·{" "}
              {lastSync
                ? new Date(lastSync).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  }) + " IST"
                : "—"}
            </small>
          </div>
          <SapControls sync={sync} busy={isSyncing} />
        </div>
        <div className="board-cards" aria-label="All order line counts">
          {[
            ["active", "Active lines", Inventory2Outlined],
            ["today", "Received today", Event],
            ["changes", "Updated today", AssignmentOutlined],
            ["review", "Pending review", PeopleOutline],
            ["overdue", "Overdue", WarningAmber],
            ["cancel", "Cancelled", Block],
          ].map(([v, label, Icon]) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => selectView(v)}
            >
              <Icon />
              <b>{loading ? "…" : fmt(stats[v])}</b>
              {label}
            </button>
          ))}
        </div>
        <nav className="order-tabs" aria-label="Order views">
          {Object.entries(views).map(([k, v]) => (
            <button
              key={k}
              aria-pressed={view === k}
              onClick={() => selectView(k)}
            >
              {v}
            </button>
          ))}
        </nav>
        <div className="so-head so-tools">
          {(search || stage || filterStatus !== "all") && (
            <Button
              onClick={() => {
                setSearch("");
                selectView(view);
              }}
            >
              Clear filters
            </Button>
          )}
          <TextField
            size="small"
            placeholder="Search SO, customer, ID or item"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            inputProps={{ maxLength: 120, "aria-label": "Search orders" }}
            InputProps={{
              startAdornment: <Search sx={{ mr: 1, color: "#78899d" }} />,
            }}
          />
          <TextField
            select
            size="small"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            sx={{ minWidth: 135 }}
            SelectProps={{ inputProps: { "aria-label": "Order status" } }}
          >
            {Object.entries({
              all: "All statuses",
              active: "Active",
              cancel: "Cancelled",
              review: "Needs review",
            }).map(([k, v]) => (
              <MenuItem key={k} value={k}>
                {v}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            value={stage}
            onChange={(e) => setStage(e.target.value)}
            SelectProps={{ inputProps: { "aria-label": "Production stage" } }}
            sx={{ minWidth: 142 }}
            label="Stage"
          >
            <MenuItem value="">All stages</MenuItem>
            {[...(snapshot.stages || []), "Cancelled"].map((k) => (
              <MenuItem key={k} value={k}>
                {k}
              </MenuItem>
            ))}
          </TextField>
          <Export
            snapshot={snapshot}
            disabled={loading || !!error || !filtered.length}
          />
          <Button variant="outlined" onClick={() => show()}>
            All changes
          </Button>
          {view === "customers" && (
            <Button
              variant="outlined"
              disabled={!filtered.length}
              onClick={() =>
                setExpanded({
                  key,
                  keys: all ? [] : filtered.map((g) => g.key),
                })
              }
            >
              {all ? "Collapse all" : "Expand all"}
            </Button>
          )}
        </div>
        {!loading && !error && (
          <p className="board-count">
            {view === "customers" && fmt(matched) + " customer groups · "}
            {fmt(stats.orders)} orders · {fmt(stats.lines)} lines ·{" "}
            {fmt(stats.totalQty)} units{" "}
            {view === "today"
              ? " · First received today (IST)"
              : view === "changes"
                ? " · Latest SAP change (IST)"
                : view === "week"
                  ? " · Due today through the next six days (IST)"
                  : ""}
          </p>
        )}
        {error && (
          <Alert
            severity="error"
            action={<Button onClick={refetch}>Retry</Button>}
          >
            {error}
          </Alert>
        )}
        {loading && <LinearProgress />}
        {!loading && !error && !filtered.length && (
          <Alert severity="info">No matching orders</Alert>
        )}
        {!error && (
          <div hidden={loading && view !== snapshot.filters?.view}>
            {view !== "customers" ? (
              <div className="so-group">
                <Rows
                  rows={filtered.filter((r) => r.unique_id)}
                  openOrder={openOrder}
                  show={show}
                  cancel={setTarget}
                  view={view}
                />
              </div>
            ) : (
              filtered
                .filter((g) => g.key)
                .map((g) => {
                  const open = opened.includes(g.key);
                  return (
                    <section
                      className={"so-group" + (open ? " opened" : "")}
                      key={g.key}
                    >
                      <div className="so-bar">
                        <button
                          className="so-expand"
                          aria-label={g.name + " order lines"}
                          aria-expanded={open}
                          onClick={() => toggle(g.key)}
                        >
                          {open ? <ExpandMore /> : <ChevronRight />}
                          <span className="so-avatar">
                            {g.name
                              .split(/\s+/)
                              .slice(0, 2)
                              .map((w) => w[0])
                              .join("")
                              .toUpperCase()}
                          </span>
                          <span>
                            <b>{g.name}</b>
                            <small>
                              {g.code || "No customer ID"} · {g.completed}{" "}
                              dispatched · {g.late} overdue
                            </small>
                          </span>
                          <span>
                            <b>{g.orders} SO</b>
                            <small>
                              {fmt(g.lines)} {g.lines === 1 ? "line" : "lines"}
                            </small>
                          </span>
                          <span>
                            <b>{fmt(g.qty)}</b> units
                          </span>
                          <span>
                            {g.pending ? (
                              <span className="so-tag review">
                                {g.pending} to review
                              </span>
                            ) : (
                              <span
                                className={
                                  "so-tag" + (g.cancelled ? " off" : "")
                                }
                              >
                                {g.cancelled === g.lines
                                  ? "Cancelled"
                                  : g.cancelled
                                    ? "Mixed"
                                    : "Active"}
                              </span>
                            )}
                          </span>
                        </button>
                        <Button
                          variant="outlined"
                          size="small"
                          onClick={() =>
                            g.pending ? show(g.firstPending) : toggle(g.key)
                          }
                        >
                          {g.pending
                            ? "Review"
                            : open
                              ? "Hide orders"
                              : "View orders"}
                        </Button>
                      </div>
                      {open && (
                        <Lines
                          openOrder={openOrder}
                          group={g}
                          snapshot={snapshot}
                          show={show}
                          cancel={setTarget}
                        />
                      )}
                    </section>
                  );
                })
            )}
            <TablePagination
              component="div"
              labelRowsPerPage={
                view === "customers" ? "Customers per page" : "Lines per page"
              }
              count={matched}
              page={Math.min(
                page - 1,
                Math.max(0, Math.ceil(matched / size) - 1),
              )}
              rowsPerPage={size}
              rowsPerPageOptions={[10, 25, 50, 100]}
              onPageChange={(_, n) => setPage(n + 1)}
              onRowsPerPageChange={(e) => setSize(Number(e.target.value))}
            />
          </div>
        )}
        <Dialog open={!!target} onClose={() => !saving && setTarget(null)}>
          <DialogTitle>
            {restoring ? "Restore" : "Cancel"} SO {target?.saleorder_no} · Line {target?.item_line_no}?
          </DialogTitle>
          <DialogContent>
            {restoring
              ? "The line becomes active again at the stage where it stopped. SAP remains unchanged."
              : "This cancels the line locally. SAP remains unchanged. You can restore it later."}
          </DialogContent>
          <DialogActions>
            <Button disabled={saving} onClick={() => setTarget(null)}>
              Back
            </Button>
            <Button disabled={saving} color={restoring ? "primary" : "error"} onClick={confirm}>
              {restoring ? "Restore line" : "Cancel line"}
            </Button>
          </DialogActions>
        </Dialog>
      </div>
    </section>
  );
}
