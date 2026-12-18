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
};
const value = (key, v) =>
  v == null ? "—" : key === "due_date" ? String(v).slice(0, 10) : String(v);
const label = (r) =>
  r.pending ? "Review required" : r.decision ? actions[r.decision] : "Recorded";
const timestamp = (v) =>
  new Date(v).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

export default function SapReviews() {
  const [list, setList] = useState([]);
  const [allowed, setAllowed] = useState(false);
  const [open, setOpen] = useState(false);
  const [pendingOnly, setPendingOnly] = useState(true);
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const count = useRef(null);
  const request = useRef(0);
  const load = useCallback(async () => {
    const seq = ++request.current;
    try {
      const { data } = await server.get("/sap/reviews");
      if (seq !== request.current) return;
      const n = data.items.filter((r) => r.pending).length;
      if (count.current !== null && n > count.current)
        toast.warning("SAP changes need review in Sync With SO");
      count.current = n;
      setList(data.items);
      setAllowed(data.canApprove);
      setError("");
    } catch {
      if (seq === request.current) setError("Could not refresh SAP changes.");
    }
  }, []);
  useEffect(() => {
    load();
    socket.on("so:updated", load);
    socket.on("design:updated", load);
    const timer = setInterval(load, 120000);
    return () => {
      ++request.current;
      clearInterval(timer);
      socket.off("so:updated", load);
      socket.off("design:updated", load);
    };
  }, [load]);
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
      await load();
    } catch (e) {
      toast.error(e.response?.data?.message || "Review could not be saved");
      if (e.response?.status === 409) {
        setDetail(null);
        await load();
      }
    } finally {
      setBusy(false);
    }
  };
  const pending = list.filter((r) => r.pending).length;
  const rows = list.filter(
    (r) =>
      (!pendingOnly || r.pending) &&
      (r.id + " " + r.customer)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const close = () => {
    if (!busy) {
      setOpen(false);
      setDetail(null);
    }
  };
  return (
    <>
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
            load();
            setPendingOnly(pending > 0);
            setSearch("");
            setOpen(true);
          }}
        >
          View changes
        </Button>
      </Box>
      <Dialog open={open} onClose={close} fullWidth maxWidth="md">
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
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <Button
                  onClick={() => setPendingOnly(true)}
                  variant={pendingOnly ? "contained" : "text"}
                >
                  Pending ({pending})
                </Button>
                <Button
                  onClick={() => setPendingOnly(false)}
                  variant={!pendingOnly ? "contained" : "text"}
                >
                  All changes
                </Button>
              </Box>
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
              {!rows.length && (
                <Typography sx={{ mt: 2 }}>No matching changes.</Typography>
              )}
            </>
          ) : (
            <>
              <Typography fontWeight={600}>
                {detail.customer} · {detail.phase}
              </Typography>
              <Typography sx={{ mb: 2 }}>
                SAP quantity {detail.sapQty} · Design quantity{" "}
                {detail.designQty ?? "—"}
              </Typography>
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
                        ? "Approve redesign to let the designer save the SAP quantity, or retain the current design quantity."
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
                <Typography>
                  Mismatch detected from existing records. Earlier changes are
                  unavailable.
                </Typography>
              )}
              {detail.events.map((e, i) => (
                <Box key={i} sx={{ borderTop: "1px solid #ddd", py: 1 }}>
                  <Typography variant="caption">
                    {timestamp(e.at)} · {e.actor || "SAP"}
                  </Typography>
                  {e.type === "SAP" ? (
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
