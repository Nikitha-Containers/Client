import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  TablePagination,
  TextField,
} from "@mui/material";
import { toast } from "react-toastify";
import server from "../../../../server/server";
import useOrderPage from "../../../../API/useOrderPage";
import { Export } from "./BoardRows";
import OrderDetails from "./OrderDetails";
import SapReviews from "./SapReviews";
import SoDecisions from "./SoDecisions";
import { LineTable, CustomerGroups } from "./SoLines";
import DayStrip, {
  DatesDialog,
  HistoryDialog,
  SyncStatus,
  useSyncDays,
} from "./SyncDays";
import "./soSync.css";

const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
const views = [
  ["active", "Active"],
  ["today", "New today"],
  ["changes", "Changed today"],
  ["overdue", "Overdue"],
  ["week", "Due in 7 days"],
  ["cancel", "Cancelled"],
];
const start = { view: "active", flat: "1" };

export default function SyncWithSO() {
  const board = useOrderPage("/sap/board", start);
  const { snapshot, stats, filtered, query, loading, error, refetch } = board;
  const info = useSyncDays(board.isSyncing);
  const [dialog, setDialog] = useState("");
  const [target, setTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const restoring = target?.status === 0;
  const reviews = useRef(null);
  const root = useRef(null);
  const position = useRef(0);
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const so = params.get("so");
  const grouped = query.flat === "0";

  // "Today", "Overdue" and "Due in 7 days" change at midnight in India.
  useEffect(() => {
    let timer;
    const schedule = () => {
      timer = setTimeout(
        () => {
          refetch();
          schedule();
        },
        86400000 - ((Date.now() + 19800000) % 86400000) + 1000,
      );
    };
    schedule();
    return () => clearTimeout(timer);
  }, [refetch]);
  useEffect(() => {
    const id = location.state?.alertReview;
    if (typeof id === "string" && id) reviews.current?.show(id);
  }, [location.key]);
  useLayoutEffect(() => {
    const main = root.current.closest("main");
    const top = so ? 0 : position.current;
    if (main) main.scrollTop = top;
    window.scrollTo(0, top);
  }, [so]);

  const show = (id) => reviews.current?.show(id);
  const openOrder = (r) => {
    position.current =
      root.current.closest("main")?.scrollTop || window.scrollY;
    navigate(
      "?so=" + r.saleorder_no + "&line=" + encodeURIComponent(r.unique_id),
      { state: { fromBoard: true } },
    );
  };
  const back = () =>
    location.state?.fromBoard
      ? navigate(-1)
      : navigate(location.pathname, { replace: true });
  const save = async () => {
    setSaving(true);
    try {
      await server.put("/salesorder/" + encodeURIComponent(target.unique_id), {
        status: restoring ? 1 : 0,
      });
      toast.success(restoring ? "Order line restored" : "Order line cancelled");
      setTarget(null);
      refetch();
    } catch (e) {
      toast.error(
        e.response?.data?.message ||
          (restoring
            ? "Could not restore the order line"
            : "Could not cancel the order line"),
      );
      if (e.response?.status === 409) {
        setTarget(null);
        refetch();
      }
    } finally {
      setSaving(false);
    }
  };
  const clear = () => {
    board.setSearch("");
    board.update({ q: "", stage: "" });
  };
  const stages = snapshot.stages || [];
  // Rows and customer groups have different shapes. Wait for the matching reply.
  const ready = filtered.length > 0 && !!filtered[0].key === grouped;
  const table = {
    stages,
    view: query.view,
    show,
    change: setTarget,
    openOrder,
  };

  return (
    <div ref={root}>
      <SapReviews reviewRef={reviews} onDecision={refetch} />
      {so && (
        <OrderDetails
          key={so}
          number={so}
          selected={params.get("line")}
          back={back}
          show={show}
          refresh={snapshot}
        />
      )}
      <div className="ss-page" hidden={!!so}>
        <header className="ss-head">
          <div>
            <h1>Sync with SO</h1>
            <SyncStatus {...info} />
          </div>
          <div className="ss-buttons">
            <Button
              variant="outlined"
              disabled={info.running}
              onClick={() => setDialog("dates")}
            >
              Choose dates
            </Button>
            <Button
              variant="contained"
              disabled={info.running}
              onClick={() => board.sync()}
            >
              {info.running ? "Syncing" : "Sync today"}
            </Button>
          </div>
        </header>

        <DayStrip
          info={info}
          sync={board.sync}
          openHistory={() => setDialog("history")}
        />
        <SoDecisions
          version={snapshot}
          onSaved={refetch}
          show={show}
          openOrder={openOrder}
        />

        <section aria-labelledby="ss-orders">
          <div className="ss-tools">
            <h2 id="ss-orders">Order lines</h2>
            <TextField
              className="ss-search"
              size="small"
              type="search"
              placeholder="SO, customer or item"
              value={board.search}
              onChange={(e) => board.setSearch(e.target.value)}
              inputProps={{ maxLength: 120, "aria-label": "Search orders" }}
            />
            <TextField
              select
              size="small"
              className="ss-select"
              value={query.stage || ""}
              onChange={(e) => board.setStage(e.target.value)}
              SelectProps={{
                displayEmpty: true,
                inputProps: { "aria-label": "Stage" },
              }}
            >
              <MenuItem value="">All stages</MenuItem>
              {stages.map((s) => (
                <MenuItem key={s} value={s}>
                  {s}
                </MenuItem>
              ))}
            </TextField>
            <Button
              variant="outlined"
              aria-pressed={grouped}
              onClick={() => board.update({ flat: grouped ? "1" : "0" })}
            >
              {grouped ? "Show as list" : "Group by customer"}
            </Button>
            <Export
              snapshot={snapshot}
              disabled={loading || !!error || !filtered.length}
            />
          </div>
          <div className="ss-panel">
            <div
              className="ss-tabs"
              role="group"
              aria-label="Filter order lines"
            >
              {views.map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  className={v === "overdue" && stats[v] ? "late" : ""}
                  aria-pressed={query.view === v}
                  onClick={() => board.update({ view: v })}
                >
                  {label} <b>{stats[v] == null ? "" : fmt(stats[v])}</b>
                </button>
              ))}
            </div>
            <div className="ss-loading">{loading && <LinearProgress />}</div>
            {error ? (
              <Alert
                severity="error"
                action={<Button onClick={refetch}>Retry</Button>}
              >
                {error}
              </Alert>
            ) : ready ? (
              <>
                {grouped ? (
                  <CustomerGroups
                    groups={filtered}
                    snapshot={snapshot}
                    {...table}
                  />
                ) : (
                  <LineTable rows={filtered} {...table} />
                )}
              </>
            ) : (
              !loading && (
                <div className="ss-none">
                  <p>
                    {query.q || query.stage
                      ? "No order lines match your search."
                      : "No order lines here."}
                  </p>
                  {(query.q || query.stage) && (
                    <Button variant="outlined" onClick={clear}>
                      Clear search
                    </Button>
                  )}
                </div>
              )
            )}
            {!error && ready && (
              <footer className="ss-foot">
                <p className="ss-muted">
                  {fmt(stats.orders)} {stats.orders === 1 ? "order" : "orders"},{" "}
                  {fmt(stats.lines)} {stats.lines === 1 ? "line" : "lines"},{" "}
                  {fmt(stats.totalQty)} units
                </p>
                <Button onClick={() => show()}>SAP changes</Button>
                <TablePagination
                  component="div"
                  labelRowsPerPage={grouped ? "Customers" : "Lines"}
                  count={board.matched}
                  page={Math.min(
                    query.page - 1,
                    Math.max(0, Math.ceil(board.matched / query.size) - 1),
                  )}
                  rowsPerPage={query.size}
                  rowsPerPageOptions={[10, 25, 50, 100]}
                  onPageChange={(_, n) => board.setPage(n + 1)}
                  onRowsPerPageChange={(e) =>
                    board.setSize(Number(e.target.value))
                  }
                />
              </footer>
            )}
          </div>
        </section>
      </div>

      <DatesDialog
        open={dialog === "dates"}
        onClose={() => setDialog("")}
        sync={board.sync}
      />
      <HistoryDialog
        open={dialog === "history"}
        onClose={() => setDialog("")}
      />
      <Dialog
        className="ss-dialog"
        open={!!target}
        onClose={() => !saving && setTarget(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>
          {restoring ? "Restore" : "Cancel"} SO {target?.saleorder_no} /{" "}
          {target?.item_line_no}?
        </DialogTitle>
        <DialogContent>
          {restoring
            ? "The line becomes active again at the stage where it stopped. SAP does not change."
            : "Work on this line stops in the app. SAP does not change. You can restore it later."}
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setTarget(null)}>
            Back
          </Button>
          <Button
            variant="contained"
            color={restoring ? "primary" : "error"}
            disabled={saving}
            onClick={save}
          >
            {restoring ? "Restore line" : "Cancel line"}
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
