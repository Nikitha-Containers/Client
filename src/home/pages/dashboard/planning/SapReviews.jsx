import "./planning.css";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  Alert,
} from "@mui/material";
import { toast } from "react-toastify";
import server from "../../../../server/server";
import socket from "../../../../server/socket";

const actions = {
  REVISE: "Approve redesign",
  KEEP: "Approve existing quantity",
  ACKNOWLEDGE: "Acknowledge cancellation",
};
const fields = {
  item_quantity: "Quantity",
  item_price: "Price",
  item_line_total: "Line total",
  sap_cancelled: "SAP cancellation",
  item_code: "Item",
  due_date: "Due date",
  artwork: "Artwork",
};
const value = (key, v) =>
  v == null || v === ""
    ? "—"
    : key === "due_date"
      ? String(v).slice(0, 10)
      : String(v);
const label = (r) =>
  r.pending ? "Review required" : r.decision ? actions[r.decision] : "Recorded";
const timestamp = (v) =>
  new Date(v).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

function quantityDelta({ sapQty, designQty }) {
  if ([sapQty, designQty].some((q) => q == null || String(q).trim() === ""))
    return "–";
  const diff = Number(sapQty) - Number(designQty);
  return Number.isFinite(diff)
    ? diff.toLocaleString("en-IN", {
        signDisplay: "exceptZero",
        maximumFractionDigits: 10,
      })
    : "–";
}

export default function SapReviews({ reviewRef, onDecision }) {
  const [rows, setRows] = useState([]);
  const [pending, setPending] = useState(0);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [allowed, setAllowed] = useState(false);
  const [open, setOpen] = useState(false);
  const [pendingOnly, setPendingOnly] = useState(true);
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const count = useRef(null);
  const [version, setVersion] = useState(0);
  const load = useCallback(() => setVersion((n) => n + 1), []);
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => {
    let timer;
    const queue = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 180);
    };
    const events = ["so:updated", "design:updated", "sap:review", "connect"];
    events.forEach((name) => socket.on(name, queue));
    const poll = setInterval(() => {
      if (!document.hidden) queue();
    }, 120000);
    return () => {
      clearInterval(poll);
      clearTimeout(timer);
      events.forEach((name) => socket.off(name, queue));
    };
  }, [load]);
  useEffect(() => {
    if (reviewRef && !open) return;
    const controller = new AbortController();
    const params = open
      ? { page, q: query, mode: pendingOnly ? "pending" : "all" }
      : { mode: "count" };
    server
      .get("/sap/reviews", { params, signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        const n =
          data.pendingCount ?? data.items.filter((r) => r.pending).length;
        if (count.current !== null && n > count.current)
          toast.warning("SAP changes need review in Sync With SO");
        count.current = n;
        setPending(n);
        setRows(data.items);
        setTotal(data.total ?? data.items.length);
        if (open && data.page && data.page !== page) setPage(data.page);
        setAllowed(data.canApprove);
        setError("");
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not refresh SAP changes.");
      });
    return () => controller.abort();
  }, [version, page, query, pendingOnly, open, reviewRef]);
  const inspect = async (id) => {
    setBusy(true);
    try {
      const { data } = await server.get(
        "/sap/reviews/" + encodeURIComponent(id),
      );
      setDetail(data);
      setReason("");
    } catch {
      toast.error("Could not load the latest order changes");
    } finally {
      setBusy(false);
    }
  };
  const decide = async (action) => {
    setBusy(true);
    try {
      await server.post("/sap/reviews/" + encodeURIComponent(detail.id), {
        action,
        revision: detail.revision,
        reason,
      });
      toast.success(
        action === "REVISE"
          ? "Approved. Reopen Design and save the revised order."
          : "Review saved",
      );
      setDetail(null);
      load();
      onDecision?.();
    } catch (e) {
      toast.error(e.response?.data?.message || "Review could not be saved");
      if (e.response?.status === 409) {
        setDetail(null);
        load();
      }
    } finally {
      setBusy(false);
    }
  };
  React.useImperativeHandle(reviewRef, () => ({
    show(id) {
      setOpen(true);
      setDetail(null);
      if (id) inspect(id);
    },
  }));
  const close = () => {
    if (!busy) {
      setOpen(false);
      setDetail(null);
    }
  };
  return (
    <>
      {!reviewRef && (
        <Box
          sx={{
            mx: "28px",
            mt: 2,
            px: 2,
            py: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            bgcolor: pending ? "#fff5df" : "white",
            borderLeft: "3px solid",
            borderColor: pending ? "#c37811" : "#2979b8",
          }}
        >
          <Typography variant="body2">
            {error ||
              (pending
                ? pending + " SAP order lines need review"
                : "SAP changes · No reviews pending")}
          </Typography>
          <Button
            onClick={() => {
              setPage(1);
              setPendingOnly(pending > 0);
              setSearch("");
              setQuery("");
              setOpen(true);
            }}
          >
            View changes
          </Button>
        </Box>
      )}
      <Dialog
        className="np-dialog np-review"
        open={open}
        onClose={close}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>
          {detail
            ? "SO " + detail.order + " · Line " + detail.line
            : "SAP changes and approvals"}
        </DialogTitle>
        <DialogContent dividers>
          {error && <Alert severity="warning">{error}</Alert>}
          {!detail ? (
            <>
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 2 }}>
                <TextField
                  size="small"
                  label="SO number or customer"
                  inputProps={{ maxLength: 120 }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <Button
                  onClick={() => {
                    setPage(1);
                    setPendingOnly(true);
                  }}
                  variant={pendingOnly ? "contained" : "text"}
                >
                  Pending ({pending})
                </Button>
                <Button
                  onClick={() => {
                    setPage(1);
                    setPendingOnly(false);
                  }}
                  variant={!pendingOnly ? "contained" : "text"}
                >
                  All changes
                </Button>
              </Box>
              <div className="np-table">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      {[
                        "SO / Line",
                        "Customer",
                        "SAP qty",
                        "Design qty",
                        "Stage",
                        "Review",
                      ].map((h) => (
                        <TableCell key={h}>{h}</TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>
                          {r.order} / {r.line}
                          {r.cancelled && (
                            <Typography color="error" variant="body2">
                              SAP cancelled
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>{r.customer}</TableCell>
                        <TableCell>{r.sapQty}</TableCell>
                        <TableCell>{r.designQty ?? "—"}</TableCell>
                        <TableCell>{r.phase}</TableCell>
                        <TableCell>
                          <Button disabled={busy} onClick={() => inspect(r.id)}>
                            {label(r)}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {!rows.length && (
                <Typography sx={{ mt: 2 }}>No matching changes.</Typography>
              )}
            </>
          ) : (
            <>
              <div className="np-customer">
                <strong>{detail.customer}</strong>
                <span>{detail.phase}</span>
              </div>
              <dl className="np-compare">
                <div>
                  <dt>Design quantity</dt>
                  <dd>{detail.designQty ?? "–"}</dd>
                </div>
                <div>
                  <dt>SAP quantity</dt>
                  <dd>{detail.sapQty ?? "–"}</dd>
                </div>
                <div>
                  <dt>SAP minus design</dt>
                  <dd>{quantityDelta(detail)}</dd>
                </div>
              </dl>
              {detail.cancelled && (
                <Alert severity="error">
                  SAP cancelled this line. Acknowledgement keeps work blocked.
                </Alert>
              )}
              {detail.mismatch && !detail.cancelled && (
                <Alert severity="warning">
                  {detail.decision === "REVISE"
                    ? "Reopen Design, verify components and save the revised quantity."
                    : detail.decision === "KEEP"
                      ? "Existing design quantity approved."
                      : detail.actions.includes("REVISE")
                        ? "Approving redesign requires the designer to save the SAP quantity and Printing Manager and Film Plate to confirm again. Keep retains the current design quantity."
                        : "Quantity is locked. Approve the existing quantity only after verifying the production plan."}
                </Alert>
              )}
              {detail.pending &&
                (!allowed ? (
                  <Typography sx={{ my: 2 }}>
                    Only authorized employee IDs can record this decision.
                  </Typography>
                ) : (
                  <Box sx={{ my: 2 }}>
                    <TextField
                      fullWidth
                      multiline
                      required
                      label="Review note"
                      minRows={2}
                      helperText={reason.length + " / 500"}
                      value={reason}
                      inputProps={{ maxLength: 500 }}
                      onChange={(e) => setReason(e.target.value)}
                    />
                    {detail.actions.map((a) => (
                      <Button
                        key={a}
                        disabled={busy || !reason.trim()}
                        variant="outlined"
                        sx={{ mt: 1, mr: 1 }}
                        onClick={() => decide(a)}
                      >
                        {actions[a]}
                      </Button>
                    ))}
                  </Box>
                ))}
              <Typography fontWeight={600} sx={{ mt: 2 }}>
                History (IST)
              </Typography>
              {!detail.events.length && (
                <Typography>No recorded SAP changes for this line.</Typography>
              )}
              {detail.events.map((e, i) => (
                <Box key={i} sx={{ borderTop: "1px solid #ddd", py: 1 }}>
                  <Typography variant="caption">
                    {timestamp(e.at)} · {e.actor || "SAP"}
                  </Typography>
                  {e.type === "LOCAL" ? (
                    <Typography>
                      {e.action === "RESTORE"
                        ? "Restored in app"
                        : "Cancelled in app"}
                    </Typography>
                  ) : e.type === "SAP" ? (
                    e.changes.map((c) => (
                      <Typography key={c.field}>
                        {fields[c.field]} · {value(c.field, c.before)} →{" "}
                        {value(c.field, c.after)}
                      </Typography>
                    ))
                  ) : (
                    <Typography>
                      {actions[e.action]} · {e.reason} (SAP {e.sapQty}, Design{" "}
                      {e.designQty ?? "—"})
                    </Typography>
                  )}
                </Box>
              ))}
            </>
          )}
        </DialogContent>
        <DialogActions>
          {!detail && total > 25 && (
            <>
              <Button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              {page} / {Math.ceil(total / 25)}
              <Button
                disabled={page * 25 >= total}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </>
          )}
          {detail && (
            <Button
              disabled={busy}
              onClick={() => {
                setDetail(null);
                load();
              }}
            >
              Back
            </Button>
          )}
          <Button disabled={busy} onClick={close}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
