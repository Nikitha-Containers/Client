import { useState } from "react";
import {
  Alert,
  Button,
  LinearProgress,
  TablePagination,
  TextField,
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import CheckCircleOutline from "@mui/icons-material/CheckCircleOutlined";
import ListAlt from "@mui/icons-material/ListAlt";
import Schedule from "@mui/icons-material/Schedule";
import FileViewer from "../../components/FileViewer";
import Due, { shortDate } from "./Due";
import useDepartmentPage from "./useDepartmentPage";
import Thumb from "./desigining/Thumb";
import "./planning/soSync.css";
import "./desigining/designTable.css";

const cards = [
  ["new", "New", Add],
  ["pending", "Pending", Schedule],
  ["completed", "Completed", CheckCircleOutline],
  ["all", "All", ListAlt],
];
const extras = [
  ["late", "Late"],
  ["week", "Due in 7 days"],
  ["noart", "No artwork"],
];
const empty = {
  new: "There are no new orders.",
  pending: "No orders are pending.",
  completed: "No orders are completed yet.",
  all: "There are no orders in this department.",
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
  ready: ["Ready", "good"],
  none: ["No artwork", "d7-bad"],
  missing: ["File not found", "d7-bad"],
  plain: ["Plain tin", ""],
};
const fmt = (n) => Number(n || 0).toLocaleString("en-IN");

function Head({ id, sorted, sort, children, ...props }) {
  const on = sorted.id === id;
  return (
    <th
      scope="col"
      aria-sort={on ? (sorted.desc ? "descending" : "ascending") : "none"}
      {...props}
    >
      <button
        type="button"
        onClick={() => sort([{ id, desc: on && !sorted.desc }])}
      >
        {children}
        {on && <span aria-hidden="true"> {sorted.desc ? "↓" : "↑"}</span>}
      </button>
    </th>
  );
}

// The dashboard of every department: a list of its orders.
export default function OrderList({ title, editor, tabs, children }) {
  const list = useDepartmentPage(editor, options);
  const { page, selected, extra, loading, error, state, controls } = list;
  const { rows, counts, more, total } = page;
  const { pageIndex, pageSize } = state.pagination;
  const [files, setFiles] = useState(null);
  const search = state.globalFilter || "";
  const head = { sorted: list.sorted, sort: controls.onSortingChange };
  const open = (r) => list.onOpen({ original: r });

  return (
    <div className="ss-page d7">
      {tabs ? (
        <div className="wk-top">
          <h1>{title}</h1>
          {tabs}
        </div>
      ) : (
        <h1>{title} dashboard</h1>
      )}
      {children}
      <div className="d7-cards" role="group" aria-label="Filter by status">
        {cards.map(([v, label, Icon]) => (
          <button
            key={v}
            type="button"
            className={v}
            aria-pressed={selected === v}
            onClick={() => {
              controls.onSortingChange([]);
              list.onSelect(v);
            }}
          >
            <span>
              {label}
              <strong>
                {(loading || error) && !counts.all ? "–" : fmt(counts[v])}
              </strong>
            </span>
            <Icon />
          </button>
        ))}
      </div>
      <section className="ss-panel" aria-label="Sales orders">
        <div className="d7-bar">
          <h2>
            Sales orders <span aria-live="polite">{fmt(total)}</span>
          </h2>
          {selected !== "completed" && (
            <div className="d7-extra" role="group" aria-label="More filters">
              {extras.map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={extra === v}
                  onClick={() => list.onExtra(extra === v ? "" : v)}
                >
                  {label} {more ? fmt(more[v]) : ""}
                </button>
              ))}
            </div>
          )}
          <TextField
            className="ss-search"
            size="small"
            type="search"
            placeholder="SO, customer or size"
            value={search}
            onChange={(e) => controls.onGlobalFilterChange(e.target.value)}
            inputProps={{ maxLength: 120, "aria-label": "Search orders" }}
          />
        </div>
        <div className="ss-loading">{loading && <LinearProgress />}</div>
        {error ? (
          <Alert
            severity="error"
            action={<Button onClick={list.reload}>Retry</Button>}
          >
            Could not load the orders.
          </Alert>
        ) : rows.length ? (
          <>
            <table className="d7-list">
              <thead>
                <tr>
                  <Head id="saleorder_no" {...head}>
                    SO / line
                  </Head>
                  <Head id="customer_name" {...head}>
                    Customer name and size
                  </Head>
                  <Head id="item_quantity" className="c-qty" {...head}>
                    Quantity
                  </Head>
                  <Head id="due_date" {...head}>
                    Due date
                  </Head>
                  <th scope="col">Artwork</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const [label, tone] = status[r.stageStatus] || status[0];
                  const [art, artTone] = artwork[r.artwork] || ["–", ""];
                  const so = r.saleorder_no + " / " + r.item_line_no;
                  return (
                    <tr key={r.unique_id} onClick={() => open(r)}>
                      <th scope="row" className="c-so">
                        <button
                          type="button"
                          className="ss-link"
                          aria-label={"Open SO " + so}
                        >
                          {so}
                        </button>
                        <small>{shortDate(r.posting_date)}</small>
                      </th>
                      <td className="c-name">
                        <strong>{r.customer_name || "–"}</strong>
                        <span>{r.item_description}</span>
                      </td>
                      <td className="c-qty">
                        {fmt(r.item_quantity)}
                        <span> tins</span>
                      </td>
                      <td className="c-due">
                        <Due value={r.due_date} open={r.stageStatus !== 2} />
                      </td>
                      <td className="c-art">
                        <div>
                          <Thumb
                            id={r.unique_id}
                            art={r.art}
                            label={"SO " + so}
                            onOpen={() =>
                              setFiles([{ ...r.art, label: "SO " + so }])
                            }
                          />
                          <span className={artTone}>{art}</span>
                        </div>
                      </td>
                      <td className="c-status">
                        <span className={"d7-tag " + tone}>{label}</span>
                        {r.stageStatus === 1 && r.pendingReason && (
                          <small>{r.pendingReason}</small>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <TablePagination
              component="div"
              labelRowsPerPage="Rows per page"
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
            <div className="ss-none">
              <p>
                {search || extra
                  ? "No orders match these filters."
                  : empty[selected]}
              </p>
              {(search || extra) && (
                <Button
                  variant="outlined"
                  onClick={() => {
                    controls.onGlobalFilterChange("");
                    list.onExtra("");
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          )
        )}
      </section>
      <FileViewer files={files} onClose={() => setFiles(null)} />
    </div>
  );
}
