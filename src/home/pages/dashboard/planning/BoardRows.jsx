import React, { useEffect, useState } from "react";
import { Alert, Button, TablePagination, LinearProgress } from "@mui/material";
import DeleteOutline from "@mui/icons-material/DeleteOutlined";
import Restore from "@mui/icons-material/RestoreOutlined";
import server from "../../../../server/server";
import { toast } from "react-toastify";
const date = (v, time = false) =>
  v
    ? new Date(v).toLocaleString("en-GB", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
      })
    : "—";
export function Export({ snapshot, disabled }) {
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      const rows = [],
        params = { ...snapshot.filters, flat: "1", size: 100 };
      const ids = new Set();
      do {
        const { data } = await server.get("/sap/board", {
          params: { ...params, page: rows.length / 100 + 1 },
        });
        if (data.count !== snapshot.stats.lines || !data.data.length)
          throw Error();
        for (const r of data.data) {
          if (ids.has(r.unique_id)) throw Error();
          ids.add(r.unique_id);
          rows.push({
            "SO number": r.saleorder_no,
            Line: r.item_line_no,
            Customer: r.customer_name,
            Code: r.card_code,
            Item: r.item_code,
            Description: r.item_description,
            Quantity: r.item_quantity,
            "SAP date": date(r.posting_date),
            "First received IST": date(r.createdAt, true),
            "Changed IST": date(r.sap_changed_at, true),
            "Due date": date(r.due_date),
            Stage: r.stage,
            Status: r.state,
            Overdue: r.late ? "Yes" : "No",
            "Pending review": r.pending ? "Yes" : "No",
          });
        }
      } while (rows.length < snapshot.stats.lines);
      const x = await import("xlsx"),
        book = x.utils.book_new();
      x.utils.book_append_sheet(
        book,
        x.utils.json_to_sheet(rows),
        "Sales orders",
      );
      x.writeFile(book, "Sales-orders-" + params.view + ".xlsx");
    } catch {
      toast.error("Export interrupted. Refresh the order list and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button variant="outlined" disabled={busy || disabled} onClick={download}>
      {busy ? "Exporting…" : "Export Excel"}
    </Button>
  );
}
export function Lines({ group, snapshot, ...props }) {
  const [page, setPage] = useState(1),
    [data, setData] = useState(null),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setData(null);
    server
      .get("/sap/board", {
        params: { ...snapshot.filters, key: group.key, page, size: 25 },
        signal: c.signal,
      })
      .then((r) => {
        if (!c.signal.aborted)
          setData(Array.isArray(r.data?.data) ? r.data : false);
      })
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
        Could not load orders
      </Alert>
    );
  return (
    <>
      <Rows rows={data.data} {...props} />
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
export function Rows({ rows, show, cancel, openOrder, view }) {
  const flat = !!view;
  return (
    <div className="so-lines">
      <table aria-label="Sales order lines">
        <thead>
          <tr>
            {[
              "SO no. / Line",
              flat ? "Customer" : "Order date",
              "Item code",
              "Description",
              "Quantity",
              "Due date",
              "Stage",
              "Status",
              "Action",
            ].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.unique_id}>
              <td data-label="SO / Line">
                <button className="so-link" onClick={() => openOrder(r)}>
                  {r.saleorder_no} / {r.item_line_no}
                </button>
                {["today", "changes"].includes(view) && (
                  <small>
                    {date(
                      view === "today" ? r.createdAt : r.sap_changed_at,
                      true,
                    )}{" "}
                    IST
                  </small>
                )}
              </td>
              <td data-label={flat ? "Customer" : "Order date"}>
                {flat ? r.customer_name : date(r.posting_date)}
                {flat && <small>{date(r.posting_date)}</small>}
              </td>
              <td data-label="Item code">{r.item_code || "—"}</td>
              <td data-label="Description">{r.item_description || "—"}</td>
              <td data-label="Quantity">
                <b>{r.item_quantity?.toLocaleString("en-IN")}</b>
              </td>
              <td data-label="Due date">
                {date(r.due_date)}
                {r.late && <small style={{ color: "#ab2929" }}>Overdue</small>}
              </td>
              <td data-label="Stage">{r.stage}</td>
              <td data-label="Status">
                {r.pending ? (
                  <button
                    className="so-tag review"
                    onClick={() => show(r.unique_id)}
                  >
                    Review
                  </button>
                ) : (
                  <span
                    className={
                      "so-tag " +
                      (r.closed ? "off" : r.state === "Pending" ? "review" : "")
                    }
                  >
                    {r.state}
                  </span>
                )}
              </td>
              <td data-label="Action">
                <button className="so-link" onClick={() => openOrder(r)}>
                  View
                </button>{" "}
                {r.status === 0 && !r.sap_cancelled ? (
                  <button
                    title="Restore order line"
                    className="so-link"
                    aria-label={
                      "Restore SO " + r.saleorder_no + " line " + r.item_line_no
                    }
                    onClick={() => cancel(r)}
                  >
                    <Restore fontSize="small" />
                  </button>
                ) : (
                  <button
                    title={
                      r.done
                        ? "Dispatched lines cannot be cancelled"
                        : "Cancel order line locally"
                    }
                    className="so-delete"
                    disabled={r.closed || r.done}
                    aria-label={
                      "Cancel SO " + r.saleorder_no + " line " + r.item_line_no
                    }
                    onClick={() => cancel(r)}
                  >
                    <DeleteOutline fontSize="small" />
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
