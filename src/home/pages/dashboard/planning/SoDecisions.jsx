import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  TextField,
} from "@mui/material";
import { toast } from "react-toastify";
import server from "../../../../server/server";
import socket from "../../../../server/socket";

const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
const labels = (r) => ({
  KEEP: "Keep " + fmt(r.designQty),
  REVISE: "Redesign for " + fmt(r.sapQty),
  ACKNOWLEDGE: "Acknowledge",
});
const effects = (r) => ({
  KEEP: "Work continues with the design quantity of " + fmt(r.designQty) + ".",
  REVISE:
    "Designing must save the order again with " +
    fmt(r.sapQty) +
    ". Printing Manager and Film Plate then confirm it again.",
  ACKNOWLEDGE: "The line stays blocked because SAP cancelled it.",
});

function difference({ sapQty, designQty }) {
  const n = Number(sapQty) - Number(designQty);
  if (!Number.isFinite(n) || !n) return "";
  return fmt(Math.abs(n)) + (n > 0 ? " more units" : " fewer units");
}

function Confirm({ choice, onClose, onSaved }) {
  const { row, action } = choice;
  const [note, setNote] = useState("");
  const [detail, setDetail] = useState(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  // Read the latest values so the approval always matches what is shown here.
  useEffect(() => {
    const c = new AbortController();
    server
      .get("/sap/reviews/" + encodeURIComponent(row.id), { signal: c.signal })
      .then(({ data }) => {
        if (!data.actions.includes(action))
          setProblem(
            "This order changed. Close this and check the list again.",
          );
        else setDetail(data);
      })
      .catch(() => {
        if (!c.signal.aborted)
          setProblem("Could not load the order. Close this and try again.");
      });
    return () => c.abort();
  }, [row.id, action]);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await server.post("/sap/reviews/" + encodeURIComponent(row.id), {
        action,
        revision: detail.revision,
        reason: note.trim(),
      });
      toast.success("Decision saved for SO " + row.order + " / " + row.line);
      onSaved();
    } catch (err) {
      const message =
        err.response?.data?.message || "Decision was not saved. Try again.";
      if (err.response?.status === 409) {
        setDetail(null);
        setProblem(message);
      } else toast.error(message);
      setBusy(false);
    }
  };
  return (
    <Dialog
      className="ss-dialog"
      open
      onClose={() => !busy && onClose()}
      fullWidth
      maxWidth="xs"
    >
      <form onSubmit={save}>
        <DialogTitle>{labels(detail || row)[action]}</DialogTitle>
        <DialogContent>
          <p>
            <b>
              SO {row.order} / {row.line}
            </b>
            , {row.customer}
          </p>
          {problem ? (
            <Alert severity="warning">{problem}</Alert>
          ) : !detail ? (
            <LinearProgress />
          ) : (
            <>
              <p>{effects(detail)[action]}</p>
              <TextField
                autoFocus
                fullWidth
                multiline
                required
                minRows={2}
                label="Reason"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                inputProps={{ maxLength: 500 }}
                helperText={note.length + " / 500"}
              />
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={onClose}>
            Close
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={busy || !detail || !note.trim()}
          >
            {busy ? "Saving" : labels(detail || row)[action]}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export default function SoDecisions({ version, onSaved, show, openOrder }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const [choice, setChoice] = useState(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    const names = ["sap:review", "so:updated", "design:updated", "connect"];
    let timer;
    const queue = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setReload((n) => n + 1), 200);
    };
    names.forEach((n) => socket.on(n, queue));
    return () => {
      clearTimeout(timer);
      names.forEach((n) => socket.off(n, queue));
    };
  }, []);
  useEffect(() => {
    const c = new AbortController();
    server
      .get("/sap/reviews", { params: { mode: "pending" }, signal: c.signal })
      .then((r) => {
        setData(r.data);
        setError(false);
      })
      .catch(() => {
        if (!c.signal.aborted) setError(true);
      });
    return () => c.abort();
  }, [version, reload]);
  if (error)
    return (
      <Alert
        severity="error"
        action={<Button onClick={() => setReload((n) => n + 1)}>Retry</Button>}
      >
        Could not load the lines waiting for a decision.
      </Alert>
    );
  if (!data?.items.length) return null;
  const n = data.pendingCount;
  const rows = all ? data.items : data.items.slice(0, 3);
  return (
    <section aria-labelledby="ss-decide">
      <h2 id="ss-decide">
        {n === 1
          ? "1 line is waiting for a decision"
          : n + " lines are waiting for a decision"}
      </h2>
      <p className="ss-muted">
        SAP changed after design. No department can save work on these lines
        until an approver chooses.
        {!data.canApprove && " Your employee ID is not set as an approver."}
      </p>
      <ul className="ss-decisions">
        {rows.map((r) => (
          <li key={r.id}>
            <div className="ss-who">
              <b>{r.customer || "Unnamed customer"}</b>
              <span>
                <button
                  type="button"
                  className="ss-link"
                  onClick={() =>
                    openOrder({
                      saleorder_no: r.order,
                      item_line_no: r.line,
                      unique_id: r.id,
                    })
                  }
                >
                  {r.order} / {r.line}
                </button>
                , now in {r.stage}
              </span>
            </div>
            <div className="ss-change">
              {r.cancelled ? (
                <b className="ss-cancelled">Cancelled in SAP</b>
              ) : (
                <>
                  <span>
                    {r.designQty ? fmt(r.designQty) : "No quantity"} to{" "}
                    <b>{fmt(r.sapQty)}</b>
                  </span>
                  <small>{difference(r)}</small>
                </>
              )}
            </div>
            <div className="ss-choose">
              {data.canApprove ? (
                <>
                  {!r.cancelled && !r.actions.includes("REVISE") && (
                    <small>
                      {r.phase === "Design"
                        ? "The line is cancelled, so redesign is closed."
                        : "Planning has started, so redesign is closed."}
                    </small>
                  )}
                  {["KEEP", "REVISE", "ACKNOWLEDGE"]
                    .filter((a) => r.actions.includes(a))
                    .map((a) => (
                      <Button
                        key={a}
                        variant={a === "REVISE" ? "contained" : "outlined"}
                        onClick={() => setChoice({ row: r, action: a })}
                      >
                        {labels(r)[a]}
                      </Button>
                    ))}
                </>
              ) : (
                <Button variant="outlined" onClick={() => show(r.id)}>
                  View change
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {n > rows.length && (
        <Button
          onClick={() =>
            all || data.items.length <= 3 ? show() : setAll(true)
          }
        >
          {all ? "See all " + n : "Show " + (data.items.length - 3) + " more"}
        </Button>
      )}
      {choice && (
        <Confirm
          choice={choice}
          onClose={() => setChoice(null)}
          onSaved={() => {
            setChoice(null);
            setReload((x) => x + 1);
            onSaved();
          }}
        />
      )}
    </section>
  );
}
