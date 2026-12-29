import { useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from "@mui/material";

// Ask why an order waits. Mount it only while it is open.
export default function PendingDialog({
  reasons,
  value = "",
  onClose,
  onSave,
}) {
  const listed = reasons.includes(value);
  const [reason, setReason] = useState(!value || listed ? value : "Others");
  const [other, setOther] = useState(listed ? "" : value);
  const [error, setError] = useState("");
  function save() {
    if (!reason) return setError("Select a reason");
    if (reason === "Others" && !other.trim())
      return setError("Enter the reason");
    onSave(reason === "Others" ? other.trim() : reason);
  }
  return (
    <Dialog
      className="ss-dialog"
      open
      onClose={onClose}
      fullWidth
      maxWidth="xs"
    >
      <DialogTitle>Keep as pending</DialogTitle>
      <DialogContent className="d7-pending">
        <TextField
          select
          label="Reason"
          size="small"
          value={reason}
          error={Boolean(error) && !reason}
          helperText={!reason && error}
          onChange={(e) => {
            setReason(e.target.value);
            setError("");
          }}
        >
          {[...reasons, "Others"].map((r) => (
            <MenuItem key={r} value={r}>
              {r}
            </MenuItem>
          ))}
        </TextField>
        {reason === "Others" && (
          <TextField
            label="Enter the reason"
            size="small"
            multiline
            minRows={2}
            value={other}
            error={Boolean(error)}
            helperText={error}
            inputProps={{ maxLength: 300 }}
            onChange={(e) => {
              setOther(e.target.value);
              setError("");
            }}
          />
        )}
        <p>What you entered so far is saved too.</p>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save}>
          Save as pending
        </Button>
      </DialogActions>
    </Dialog>
  );
}
