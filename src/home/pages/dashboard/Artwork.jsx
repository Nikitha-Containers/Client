import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button } from "@mui/material";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import server from "../../../server/server";
import socket from "../../../server/socket";
import FileViewer from "../../components/FileViewer";
import "./artwork.css";

// Files for the viewer: the artwork in use, then the one that would replace it.
export const artworkFiles = (data) =>
  [
    data?.current && {
      ...data.current,
      label: data.changed ? "In use" : "Artwork",
    },
    data?.next && {
      ...data.next,
      label: "New in SAP",
    },
  ].filter(Boolean);
export const when = (at) =>
  new Date(at).toLocaleString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

// The artwork saved for an order, and the file SAP has now.
export function useArtwork(id) {
  const [state, setState] = useState({});
  const [round, again] = useState(0);
  const reload = useCallback(() => again((n) => n + 1), []);
  useEffect(() => {
    if (!id) return;
    const c = new AbortController();
    server
      .get("/design/artwork/" + encodeURIComponent(id), { signal: c.signal })
      .then(({ data }) => setState({ id, data }))
      .catch(() => {
        if (!c.signal.aborted)
          setState((s) => (s.id === id && s.data ? s : { id, failed: true }));
      });
    return () => c.abort();
  }, [id, round]);
  useEffect(() => {
    let timer;
    const queue = () => {
      clearTimeout(timer);
      timer = setTimeout(reload, 400);
    };
    const names = ["design:updated", "so:updated", "connect"];
    names.forEach((n) => socket.on(n, queue));
    return () => {
      clearTimeout(timer);
      names.forEach((n) => socket.off(n, queue));
    };
  }, [reload]);
  const [files, setFiles] = useState(null);
  const own = state.id === id ? state : {};
  const data = own.data;
  return {
    data,
    failed: own.failed,
    reload,
    files,
    close: () => setFiles(null),
    view: () =>
      data &&
      setFiles(
        artworkFiles(data),
      ),
  };
}

export function ArtworkButton({ artwork, size }) {
  const { data, failed, reload, view } = artwork;
  const file = data?.current || data?.next;
  const name = file?.name;
  return (
    <span className="aw-button">
      <Button
        variant="outlined"
        size={size}
        startIcon={<VisibilityOutlined />}
        disabled={!failed && !name}
        onClick={failed ? reload : view}
      >
        {failed ? "Retry artwork" : "View artwork"}
      </Button>
      <span title={name || undefined}>
        {failed
          ? "Could not load artwork"
          : !data
            ? "Loading artwork…"
            : (file?.source === "UPLOAD" ? "Uploaded by Planning: " : "") +
              (name || "No artwork")}
      </span>
    </span>
  );
}

// What Planning did last, in one line. It is information, not a task.
export function ArtworkInfo({ info, className = "aw-notice" }) {
  if (!info) return null;
  return (
    <Alert className={className} severity="info">
      <strong>
        {info.before
          ? "Planning changed the artwork on "
          : "Planning uploaded the artwork on "}
        {when(info.at)}.
      </strong>
      {info.reason && " Reason: " + info.reason + "."}
      {info.before && " Old file: " + info.before + "."}
      {info.before &&
        info.settled &&
        " Check any film, plate or print made before that."}
    </Alert>
  );
}
export function ArtworkNotice({ artwork }) {
  const { data, files, close, view } = artwork;
  return (
    <>
      {data?.changed && (
        <Alert
          className="aw-notice"
          severity="warning"
          action={
            <Button color="inherit" onClick={view}>
              {data.current && data.next ? "Compare" : "View"}
            </Button>
          }
        >
          <strong>
            {data.next ? "Artwork changed in SAP." : "Artwork removed in SAP."}
          </strong>{" "}
          Check with Planning before you use this artwork.
        </Alert>
      )}
      <ArtworkInfo info={data?.info} />
      <FileViewer files={files} onClose={close} />
    </>
  );
}

// Open a component drawing. New files are not uploaded yet, so they are local.
export function useDrawing(order) {
  const [files, setFiles] = useState(null);
  const local = useRef(null);
  const release = () => {
    if (local.current) URL.revokeObjectURL(local.current);
    local.current = null;
  };
  useEffect(() => release, []);
  function view(file, component) {
    if (!file) return;
    release();
    if (file instanceof File) {
      local.current = URL.createObjectURL(file);
      setFiles([{ src: local.current, name: file.name, label: component }]);
    } else
      setFiles([drawingFile(file, component, order)]);
  }
  return {
    view,
    viewer: (
      <FileViewer
        files={files}
        onClose={() => {
          setFiles(null);
          release();
        }}
      />
    ),
  };
}
// Saved drawings have a generated name. Download them with the order number.
export const drawingFile = (file, component, order) => ({
  src: /^(https?:|\/)/.test(file) ? file : "/uploads/" + file,
  name:
    "SO " +
    order?.saleorder_no +
    " line " +
    order?.item_line_no +
    " " +
    component +
    (file.match(/\.\w+$/)?.[0] || ""),
  label: component,
});
