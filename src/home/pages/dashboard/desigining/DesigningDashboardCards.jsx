import { useState } from "react";
import {
  Alert,
  Button,
  LinearProgress,
  TablePagination,
  TextField,
} from "@mui/material";
import { shortDate } from "../Due";
import useDepartmentPage from "../useDepartmentPage";
import TinPicture from "./TinPicture";
import "../planning/soSync.css";
import "./designing.css";

const cards = [
  ["late", "Late"],
  ["new", "New"],
  ["pending", "Pending"],
  ["completed", "Completed"],
];
const empty = {
  late: "No orders are late.",
  new: "No new orders to design.",
  pending: "No orders are pending.",
  completed: "No designs are completed yet.",
};
const options = {
  first: "new",
  views: cards.map(([v]) => v),
  // Work that is still open goes by due date, finished work by newest order.
  sortOf: (view) =>
    view === "completed"
      ? { id: "saleorder_no", desc: true }
      : { id: "due_date", desc: false },
};
const status = [
  ["New", "new"],
  ["Pending", "pending"],
  ["Completed", "completed"],
];
const artwork = {
  ready: ["Artwork ready", ""],
  none: ["No artwork", "red"],
  missing: ["File not found", "red"],
  plain: ["Plain tin", ""],
};
const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
const DAY = 86400000;
const india = (v) => Math.floor((+new Date(v) + 19800000) / DAY);
const day = (v) =>
  new Date(v).toLocaleDateString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  });

function Due({ value, open }) {
  if (!value) return <strong>No due date</strong>;
  const late = india(Date.now()) - india(value);
  return (
    <>
      <strong title={shortDate(value)}>{day(value)}</strong>
      {open && late > 0 && (
        <span className="red">
          {late} {late === 1 ? "day" : "days"} late
        </span>
      )}
      {open && late <= 0 && late > -7 && (
        <span className="amber">{late ? "This week" : "Today"}</span>
      )}
    </>
  );
}

export default function DesigningDashboard() {
  const list = useDepartmentPage("/edit_design_cards", options);
  const { page, selected, loading, error, state, controls } = list;
  const { rows, counts, total } = page;
  const { pageIndex, pageSize } = state.pagination;
  const search = state.globalFilter || "";
  const open = (r) => list.onOpen({ original: r });

  return (
    <div className="ss-page dc">
      <header className="ss-head">
        <h1>Designing</h1>
        <TextField
          className="ss-search"
          size="small"
          type="search"
          placeholder="SO, customer or item"
          value={search}
          onChange={(e) => controls.onGlobalFilterChange(e.target.value)}
          inputProps={{ maxLength: 120, "aria-label": "Search orders" }}
        />
      </header>
      <div className="dc-cards" role="group" aria-label="Filter orders">
        {cards.map(([v, label]) => (
          <button
            key={v}
            type="button"
            className={"dc-card " + v}
            aria-pressed={selected === v}
            onClick={() => list.onSelect(v)}
          >
            <span>{label}</span>
            <strong>
              {(loading || error) && !counts.all ? "–" : fmt(counts[v])}
            </strong>
          </button>
        ))}
      </div>
      <section aria-label="Orders" aria-busy={loading}>
        <div className="dc-loading">{loading && <LinearProgress />}</div>
        {error ? (
          <Alert
            severity="error"
            action={<Button onClick={list.reload}>Retry</Button>}
          >
            Could not load the orders.
          </Alert>
        ) : rows.length ? (
          <>
            <ul className="dc-rows">
              {rows.map((r) => {
                const [label, tone] = status[r.stageStatus] || status[0];
                const [art, artTone] = artwork[r.artwork] || ["", ""];
                const so = r.saleorder_no + " / " + r.item_line_no;
                const active = r.stageStatus !== 2;
                const late =
                  active && r.due_date && india(r.due_date) < india(Date.now());
                return (
                  <li key={r.unique_id} onClick={() => open(r)}>
                    <span className={"dc-tin" + (late ? " late" : "")}>
                      <TinPicture
                        item={r.item_description}
                        shape={r.shape}
                        customer={r.customer_name}
                        artwork={r.artwork}
                      />
                    </span>
                    <div className="dc-who">
                      <button type="button">{r.customer_name || "–"}</button>
                      <span>
                        {so}, {r.item_description}
                      </span>
                      {r.stageStatus === 1 && r.pendingReason && (
                        <span className="amber">{r.pendingReason}</span>
                      )}
                    </div>
                    <div className="dc-qty">
                      <strong>{fmt(r.item_quantity)}</strong>
                      <span>tins</span>
                    </div>
                    <div className="dc-due">
                      <Due value={r.due_date} open={active} />
                    </div>
                    <div className={"dc-art " + artTone}>{art}</div>
                    <div className="dc-status">
                      <span className={"dc-tag " + tone}>{label}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <TablePagination
              component="div"
              labelRowsPerPage="Orders"
              count={total}
              page={Math.min(
                pageIndex,
                Math.max(0, Math.ceil(total / pageSize) - 1),
              )}
              rowsPerPage={pageSize}
              rowsPerPageOptions={[10, 25, 50, 100]}
              onPageChange={(_, n) =>
                controls.onPaginationChange((p) => ({ ...p, pageIndex: n }))
              }
              onRowsPerPageChange={(e) =>
                controls.onPaginationChange({
                  pageIndex: 0,
                  pageSize: Number(e.target.value),
                })
              }
            />
          </>
        ) : (
          !loading && (
            <div className="ss-none dc-none">
              <p>{search ? "No orders match your search." : empty[selected]}</p>
              {search && (
                <Button
                  variant="outlined"
                  onClick={() => controls.onGlobalFilterChange("")}
                >
                  Clear search
                </Button>
              )}
            </div>
          )
        )}
      </section>
    </div>
  );
}
