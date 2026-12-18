import React, { useEffect, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Typography,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
} from "@mui/material";
import SyncIcon from "@mui/icons-material/Sync";
import HistoryIcon from "@mui/icons-material/History";
import server from "../../../../server/server";

const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
const time = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

export default function SapControls({ sync, busy }) {
  const [mode, setMode] = useState("today");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const custom = mode === "range";
  const invalid =
    custom &&
    (!from ||
      !to ||
      from > to ||
      to > today() ||
      Date.parse(to) - Date.parse(from) >= 31 * 86400000);

  useEffect(() => {
    let current = true;
    const load = async () => {
      try {
        const result = await server.get("/sap/history", {
          params: { page: open ? page : 1 },
        });
        if (current) {
          setData(result.data);
          setError("");
        }
      } catch (err) {
        if (current)
          setError(err.response?.data?.message || "Sync history unavailable");
      }
    };
    load();
    const timer = setInterval(load, open ? 15000 : 60000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [open, page, reload, busy]);

  return (
    <Box sx={{ maxWidth: "100%", textAlign: "right" }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-end",
          flexWrap: "wrap",
          gap: 1,
        }}
      >
        <Button
          size="small"
          disabled={busy}
          onClick={() => setMode(custom ? "today" : "range")}
        >
          {custom ? "Use today" : "Choose dates"}
        </Button>
        {custom &&
          [
            ["From", from, setFrom],
            ["To", to, setTo],
          ].map(([label, value, change]) => (
            <TextField
              key={label}
              label={label}
              type="date"
              size="small"
              value={value}
              disabled={busy}
              InputLabelProps={{ shrink: true }}
              inputProps={{ max: today() }}
              onChange={(e) => change(e.target.value)}
            />
          ))}
        <Button
          variant="contained"
          disableElevation
          startIcon={<SyncIcon />}
          disabled={busy || invalid || data?.running === true}
          onClick={() => sync(custom ? { from, to } : {})}
        >
          {busy || data?.running
            ? "Syncing…"
            : custom
              ? "Sync range"
              : "Sync with SO"}
        </Button>
        <Button
          variant="outlined"
          startIcon={<HistoryIcon />}
          onClick={() => {
            setPage(1);
            setOpen(true);
          }}
        >
          History
        </Button>
      </Box>
      <Typography
        variant="caption"
        color={
          invalid || error || data?.latestStatus === "FAILED"
            ? "error"
            : "text.secondary"
        }
      >
        {invalid
          ? "Choose 1–31 days ending today or earlier."
          : error ||
            "Auto every 15 min · Last success (IST) " +
              time(data?.lastSuccess) +
              (data?.latestStatus === "FAILED" ? " · Latest sync failed" : "") +
              (data?.catchingUp ? " · Recovering missed dates" : "")}
      </Typography>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="lg"
      >
        <DialogTitle>Sales order sync history</DialogTitle>
        <DialogContent dividers>
          {error ? (
            <Typography color="error">{error}</Typography>
          ) : !data || data.page !== page ? (
            "Loading…"
          ) : !data.items.length ? (
            "No sync runs yet."
          ) : (
            <Table size="small" aria-label="SAP sync history">
              <TableHead>
                <TableRow>
                  {[
                    "Started (IST)",
                    "Trigger / User",
                    "Date range",
                    "Status",
                    "Received",
                    "Inserted",
                    "Updated",
                    "Unchanged",
                    "Seconds",
                  ].map((h) => (
                    <TableCell key={h}>{h}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {data.items.map((r) => (
                  <TableRow key={r._id}>
                    <TableCell>{time(r.startedAt)}</TableCell>
                    <TableCell>
                      {r.trigger}
                      <br />
                      {r.actor}
                    </TableCell>
                    <TableCell>
                      {r.from}
                      <br />
                      {r.to}
                    </TableCell>
                    <TableCell
                      style={{
                        color:
                          r.status === "SUCCESS"
                            ? "#137252"
                            : r.status === "RUNNING"
                              ? "#175eb7"
                              : "#b63731",
                      }}
                    >
                      {r.status}
                      {r.message && <div>{r.message}</div>}
                    </TableCell>
                    {["received", "inserted", "updated", "unchanged"].map(
                      (k) => (
                        <TableCell key={k}>{r[k] ?? "—"}</TableCell>
                      ),
                    )}
                    <TableCell>
                      {r.finishedAt
                        ? (
                            (Date.parse(r.finishedAt) -
                              Date.parse(r.startedAt)) /
                            1000
                          ).toFixed(1)
                        : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReload((n) => n + 1)}>Refresh</Button>
          <Button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          Page {page}
          <Button
            disabled={!data?.more || data.page !== page}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
          <Button onClick={() => setOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
