import { useEffect, useState } from "react";
import { Alert, Button, LinearProgress, TablePagination } from "@mui/material";
import server from "../../../../server/server";
import { todayIST } from "./SyncDays";

const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
const dayOf = (v) =>
  new Date(+new Date(v) + 19800000).toISOString().slice(0, 10);
const date = (v, time) =>
  v
    ? new Date(v).toLocaleString("en-GB", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        ...(time
          ? { hour: "numeric", minute: "2-digit", hour12: true }
          : dayOf(v).slice(0, 4) !== todayIST().slice(0, 4)
            ? { year: "numeric" }
            : {}),
      })
    : "–";

function Due({ row }) {
  const late = row.late
    ? Math.round(
        (Date.parse(todayIST()) - Date.parse(dayOf(row.due_date))) / 86400000,
      )
    : 0;
  return (
    <>
      {date(row.due_date)}
      {late > 0 && (
        <small className="ss-late">
          {late} {late === 1 ? "day" : "days"} late
        </small>
      )}
    </>
  );
}

function Stage({ row, stages, show }) {
  // The last name in the list is "Dispatched", after the nine departments.
  const total = Math.max(1, stages.length - 1);
  const at = stages.indexOf(row.stage);
  if (row.closed)
    return (
      <span className="ss-cancelled">
        {row.sap_cancelled ? "Cancelled in SAP" : "Cancelled"}
      </span>
    );
  return (
    <div className="ss-stage">
      <span>
        {row.stage}{" "}
        {!row.done && at >= 0 && (
          <small>
            {at + 1} of {total}
          </small>
        )}
      </span>
      <progress
        max={total}
        value={row.done ? total : Math.max(0, at)}
        aria-label="Departments completed"
      />
      {row.pending ? (
        <button
          type="button"
          className="ss-link ss-wait"
          onClick={() => show(row.unique_id)}
        >
          Decision needed
        </button>
      ) : (
        ["Pending", "Redesign"].includes(row.state) && (
          <small className="ss-wait">{row.state}</small>
        )
      )}
    </div>
  );
}

export function LineTable({
  rows,
  stages,
  view,
  show,
  change,
  openOrder,
  grouped,
}) {
  return (
    <table className={"ss-lines" + (grouped ? " grouped" : "")}>
      <thead>
        <tr>
          <th scope="col">SO / line</th>
          {!grouped && <th scope="col">Customer</th>}
          <th scope="col">Item</th>
          <th scope="col">Quantity</th>
          <th scope="col">Due</th>
          <th scope="col">Stage</th>
          <th scope="col">Action</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const name = "SO " + r.saleorder_no + " line " + r.item_line_no;
          const stamp =
            view === "today"
              ? r.createdAt
              : view === "changes"
                ? r.sap_changed_at
                : null;
          return (
            <tr key={r.unique_id}>
              <th scope="row" className="c-so">
                <button
                  type="button"
                  className="ss-link"
                  aria-label={"Open " + name}
                  onClick={() => openOrder(r)}
                >
                  {r.saleorder_no} / {r.item_line_no}
                </button>
                {stamp && <small>{date(stamp, true)}</small>}
              </th>
              {!grouped && (
                <td className="c-customer">{r.customer_name || "–"}</td>
              )}
              <td className="c-item">
                {r.item_description || "–"}
                <small>{r.item_code}</small>
              </td>
              <td className="c-qty">
                {fmt(r.item_quantity)}
                <span className="ss-unit"> units</span>
              </td>
              <td className="c-due">
                <span className="ss-unit">Due </span>
                <Due row={r} />
              </td>
              <td className="c-stage">
                <Stage row={r} stages={stages} show={show} />
              </td>
              <td className="c-action">
                {r.status === 0 && !r.sap_cancelled ? (
                  <button
                    type="button"
                    className="ss-link"
                    aria-label={"Restore " + name}
                    onClick={() => change(r)}
                  >
                    Restore
                  </button>
                ) : (
                  !r.closed &&
                  !r.done && (
                    <button
                      type="button"
                      className="ss-link ss-quiet"
                      aria-label={"Cancel " + name}
                      onClick={() => change(r)}
                    >
                      Cancel
                    </button>
                  )
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function GroupLines({ group, snapshot, ...props }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    server
      .get("/sap/board", {
        params: { ...snapshot.filters, key: group.key, page, size: 25 },
        signal: c.signal,
      })
      .then((r) => setData(r.data))
      .catch(() => {
        if (!c.signal.aborted) setData(false);
      });
    return () => c.abort();
  }, [page, retry, snapshot, group.key]);
  if (data === null) return <LinearProgress />;
  if (!data)
    return (
      <Alert
        severity="error"
        action={<Button onClick={() => setRetry((n) => n + 1)}>Retry</Button>}
      >
        Could not load these lines.
      </Alert>
    );
  return (
    <>
      <LineTable rows={data.data} grouped {...props} />
      {data.count > 25 && (
        <TablePagination
          component="div"
          count={data.count}
          rowsPerPage={25}
          rowsPerPageOptions={[25]}
          page={data.page - 1}
          onPageChange={(_, n) => setPage(n + 1)}
        />
      )}
    </>
  );
}

export function CustomerGroups({ groups, snapshot, ...props }) {
  const [open, setOpen] = useState([]);
  return (
    <ul className="ss-groups">
      {groups.map((g) => {
        const on = open.includes(g.key);
        return (
          <li key={g.key}>
            <button
              type="button"
              className="ss-group"
              aria-expanded={on}
              onClick={() =>
                setOpen(on ? open.filter((k) => k !== g.key) : [...open, g.key])
              }
            >
              <span className="ss-caret" aria-hidden="true" />
              <span className="ss-name">
                <b>{g.name}</b>
                <small>{g.code || "No customer ID"}</small>
              </span>
              <span>
                {fmt(g.lines)} {g.lines === 1 ? "line" : "lines"}
              </span>
              <span>{fmt(g.qty)} units</span>
              <span className="ss-flags">
                {g.pending > 0 && (
                  <small className="ss-wait">{g.pending} to decide</small>
                )}
                {g.late > 0 && (
                  <small className="ss-late">{g.late} overdue</small>
                )}
              </span>
            </button>
            {on && <GroupLines group={g} snapshot={snapshot} {...props} />}
          </li>
        );
      })}
    </ul>
  );
}
