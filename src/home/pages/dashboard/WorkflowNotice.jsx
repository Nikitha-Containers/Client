import Alert from "@mui/material/Alert";

export default function WorkflowNotice({ flow }) {
  if (!flow.notice) return null;
  return (
    <Alert
      severity={flow.disabled ? "info" : "warning"}
      sx={{ my: 1, flexShrink: 0 }}
    >
      {flow.notice}
    </Alert>
  );
}
