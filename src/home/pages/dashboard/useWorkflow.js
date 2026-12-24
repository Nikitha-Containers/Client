import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import server from "../../../server/server";

// The editor always submits the snapshot it opened. Do not substitute a newer
// version from the live dashboard while someone is filling in the form.
export default function useWorkflow(design, stage) {
  const version = design ? (design.workflowVersion ?? 0) : -1;
  const complete = design?.[stage + "_status"] === 2;
  const check = stage === "design" && Boolean(design);
  const id = design?.unique_id;
  const [revision, setRevision] = useState(null);
  const [blocking, setBlocking] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  useEffect(() => {
    if (!check) return;
    const controller = new AbortController();
    server
      .get("/design/revision/" + encodeURIComponent(id), {
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (data.version !== version)
          setBlocking("Order changed. Reopen it from the dashboard.");
        setRevision(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setBlocking("Unable to verify design access. Reopen this order.");
      });
    return () => controller.abort();
  }, [id, version, check]);
  useEffect(() => {
    if (blocking) toast.warning(blocking, { toastId: "workflow-" + id });
  }, [blocking, id]);
  const waiting = check && !revision;
  const locked = complete && !revision?.allowed;
  const disabled = Boolean(blocking || waiting || locked || busy);
  const notice =
    blocking ||
    (waiting
      ? "Checking design status…"
      : locked
        ? "Completed · Saved details are locked."
        : revision?.allowed
          ? "SAP redesign approved. Saving sends this order back for Printing Manager and Film Plate confirmation."
          : "");
  async function save(payload) {
    if (disabled || active.current) return false;
    active.current = true;
    setBusy(true);
    try {
      if (payload instanceof FormData)
        payload.set("expectedVersion", String(version));
      else payload = { ...payload, expectedVersion: version };
      await server.post("/design/add", payload);
      return true;
    } catch (error) {
      const response = error.response;
      if ([409, 428].includes(response?.status)) {
        setBlocking(
          response.data?.message || "Reopen this order from the dashboard.",
        );
        return false;
      }
      if (!response || response.status >= 500) {
        setBlocking(
          "Save could not be confirmed. Check the dashboard before retrying.",
        );
        return false;
      }
      active.current = false;
      setBusy(false);
      throw error;
    }
  }
  return {
    save,
    version,
    disabled,
    notice,
    busy: busy && !blocking,
    quantity: revision?.allowed ? revision.quantity : design?.item_quantity,
  };
}
