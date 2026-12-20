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
import {
  PeopleOutline,
  AssignmentOutlined,
  Inventory2Outlined,
  WarningAmber,
  ExpandMore,
  ChevronRight,
  Search,
  DeleteOutline,
} from "@mui/icons-material";
import { toast } from "react-toastify";
import server from "../../../../server/server";
import useOrderPage from "../../../../API/useOrderPage";
import SapControls from "./SapControls";
import SapReviews from "./SapReviews";
import "./customerOrders.css";

const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
const date = (v) =>
  v
    ? new Date(v).toLocaleDateString("en-GB", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

function Lines({ group, snapshot, show, cancel }) {
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const index = Math.min(page, Math.max(0, Math.ceil(group.lines / 25) - 1));
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setRows(null);
    setFailed(false);
    const params = { ...snapshot.filters, key: group.key, page: index + 1 };
    server
      .get("/sap/customer-lines", { params, signal })
      .then(({ data }) => {
        if (!signal.aborted) setRows(data.items);
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [snapshot, group.key, index, retry]);
  if (failed)
    return (
      <Alert
        severity="error"
        action={<Button onClick={() => setRetry((x) => x + 1)}>Retry</Button>}
      >
        Could not load orders
      </Alert>
    );
  if (!rows) return <LinearProgress />;
  return (
    <div className="so-lines">
      {!rows.length && <Alert severity="info">No order lines match this filter.</Alert>}
      <table aria-label={group.name + " sales orders"}>
        <thead>
          <tr>
            {[
              "SO no. / Line",
              "Order date",
              "Item code",
              "Description",
              "Quantity",
              "Due date",
              "Status",
              "Action",
            ].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const closed = r.status === 0 || r.sap_cancelled;
            return (
              <tr key={r.unique_id}>
                <td data-label="SO / Line">
                  <button className="so-link" onClick={() => show(r.unique_id)}>
                    {r.saleorder_no} / {r.item_line_no}
                  </button>
                </td>
                <td data-label="Order date">{date(r.posting_date)}</td>
                <td data-label="Item code">{r.item_code || "—"}</td>
                <td data-label="Description">{r.item_description || "—"}</td>
                <td data-label="Quantity">
                  <b>{fmt(r.item_quantity)}</b>
                </td>
                <td data-label="Due date">{date(r.due_date)}</td>
                <td data-label="Status">
                  {closed && (
                    <span className="so-tag off">
                      {r.sap_cancelled ? "SAP cancelled" : "Cancelled"}
                    </span>
                  )}
                  {r.pending ? (
                    <button
                      className="so-tag review"
                      onClick={() => show(r.unique_id)}
                    >
                      Review
                    </button>
                  ) : (
                    !closed && <span className="so-tag">Active</span>
                  )}
                </td>
                <td data-label="Action">
                  <button
                    title="Cancel order line locally" aria-label={"Cancel SO " + r.saleorder_no + " line " + r.item_line_no}
                    disabled={closed}
                    className="so-delete"
                    onClick={() => cancel(r)}
                  >
                    <DeleteOutline fontSize="small" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {group.lines > 25 && (
        <TablePagination
          component="div"
          count={group.lines}
          page={index}
          rowsPerPage={25}
          rowsPerPageOptions={[]}
          onPageChange={(_, n) => setPage(n)}
        />
      )}
    </div>
  );
}

export default function SyncWithSO() {
  const {
    filtered,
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
  } = useOrderPage("/sap/customers");
  const reviews = useRef(null);
  const [target, setTarget] = useState(null);
  const [saving, setSaving] = useState(false);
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
        status: 0,
      });
      toast.success("Order line cancelled locally");
      setTarget(null);
      refetch();
    } catch {
      toast.error("Could not cancel order line");
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="so-customers">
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
      <div className="so-summary" aria-label="Matching orders">
        {[
          ["Customers", matched, PeopleOutline],
          ["Order lines", stats.lines, AssignmentOutlined],
          ["Total units", stats.totalQty, Inventory2Outlined],
          ["To review", stats.pending, WarningAmber],
        ].map(([label, count, Icon]) => (
          <div key={label}><span>{label}</span><b>{loading ? "…" : fmt(count)}</b><Icon /></div>
        ))}
      </div>
      <div className="so-head so-tools">
        <h2>Customer orders</h2>
        {(search || filterStatus !== "all") && (
          <Button size="small" onClick={() => {setSearch(""); setFilterStatus("all");}}>Clear filters</Button>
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
        <Button variant="outlined" onClick={() => show()}>
          All changes
        </Button>
        <Button
          variant="outlined"
          disabled={!filtered.length}
          onClick={() =>
            setExpanded({ key, keys: all ? [] : filtered.map((g) => g.key) })
          }
        >
          {all ? "Collapse all" : "Expand all"}
        </Button>
      </div>
      <SapReviews reviewRef={reviews} onDecision={refetch} />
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
        <Alert severity="info">No matching customers</Alert>
      )}
      {filtered.map((g) => {
        const open = opened.includes(g.key);
        return (
          <section className={"so-group" + (open ? " opened" : "")} key={g.key}>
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
                  <small>{g.code || "No customer ID"}</small>
                </span>
                <span>
                  {fmt(g.lines)} {g.lines === 1 ? "line" : "lines"}
                </span>
                <span>
                  <b>{fmt(g.qty)}</b> units
                </span>
                <span>
                  {g.pending ? (
                    <span className="so-tag review">{g.pending} to review</span>
                  ) : (
                    <span className={"so-tag" + (g.cancelled ? " off" : "")}>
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
                {g.pending ? "Review" : open ? "Hide orders" : "View orders"}
              </Button>
            </div>
            {open && (
              <Lines
                group={g}
                snapshot={snapshot}
                show={show}
                cancel={setTarget}
              />
            )}
          </section>
        );
      })}
      <TablePagination
        component="div"
        labelRowsPerPage="Customers per page"
        count={matched}
        page={Math.min(page - 1, Math.max(0, Math.ceil(matched / size) - 1))}
        rowsPerPage={size}
        rowsPerPageOptions={[10, 25, 50, 100]}
        onPageChange={(_, n) => setPage(n + 1)}
        onRowsPerPageChange={(e) => setSize(Number(e.target.value))}
      />
      <Dialog open={!!target} onClose={() => !saving && setTarget(null)}>
        <DialogTitle>
          Cancel SO {target?.saleorder_no} · Line {target?.item_line_no}?
        </DialogTitle>
        <DialogContent>
          This cancels the line locally. SAP remains unchanged.
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setTarget(null)}>
            Back
          </Button>
          <Button disabled={saving} color="error" onClick={confirm}>
            Cancel line
          </Button>
        </DialogActions>
      </Dialog>
    </section>
  );
}
