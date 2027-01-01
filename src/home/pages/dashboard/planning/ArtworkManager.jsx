import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  IconButton,
  LinearProgress,
  TextField,
} from "@mui/material";
import Close from "@mui/icons-material/Close";
import { toast } from "react-toastify";
import server from "../../../../server/server";
import socket from "../../../../server/socket";
import FileViewer from "../../../components/FileViewer";
import useProtectedFile from "../../../components/useProtectedFile";
import { when } from "../Artwork";
import "./soSync.css";
import "./artworkUploads.css";

const allowed = /\.(png|jpe?g|webp|pdf)$/i;
const actions = {
  UPLOAD: "Uploaded",
  RESTORE: "Went back to",
  SAP: "Used the SAP file",
  KEEP: "Kept the file in use",
};

// The artwork as large as the space allows. Zoom opens the full viewer.
export function Preview({ file, onZoom, missing }) {
  const loaded = useProtectedFile(file.src);
  const [broken, setBroken] = useState("");
  if (!loaded) return <LinearProgress aria-label="Loading artwork" />;
  if (loaded.missing)
    return (
      <p>
        <b>The file is not in the artwork folder.</b>
        {missing ||
          "Upload the artwork here, or copy it to the folder with this name: " +
            file.name}
      </p>
    );
  if (loaded.error)
    return <p>Could not open this file. Check the connection and try again.</p>;
  if (loaded.pdf)
    return (
      <p>
        <b>{file.name}</b>
        <Button
          variant="outlined"
          href={loaded.url}
          target="_blank"
          rel="noopener"
        >
          Open PDF
        </Button>
      </p>
    );
  if (broken === file.src)
    return (
      <p>This browser cannot show this image type. Use Zoom to download it.</p>
    );
  return (
    <button type="button" aria-label="Zoom artwork" onClick={onZoom}>
      <img
        src={loaded.url}
        alt={"Artwork " + file.name}
        onError={() => setBroken(file.src)}
      />
    </button>
  );
}

// See and change the artwork of one order. Planning's choice applies at once.
export function ArtworkPanel({
  id,
  onSaved,
  onDirty,
  onNext,
  onClose,
  onBack,
}) {
  const url = "/artwork/order/" + encodeURIComponent(id);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  // What will be saved: a new file, or an existing one to use again.
  const [choice, setChoice] = useState(null);
  const [local, setLocal] = useState("");
  const [old, setOld] = useState(false);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(0);
  const [drop, setDrop] = useState(false);
  const [files, setFiles] = useState(null);
  const input = useRef(null);

  const load = useCallback(
    (signal) =>
      server
        .get(url, { signal })
        .then((r) => {
          setData(r.data);
          setError("");
        })
        .catch((e) => {
          if (!signal?.aborted)
            setError(
              e.response?.data?.message || "Could not load the artwork.",
            );
        }),
    [url],
  );
  useEffect(() => {
    const c = new AbortController();
    let timer;
    load(c.signal);
    const queue = () => {
      clearTimeout(timer);
      timer = setTimeout(() => load(c.signal), 400);
    };
    const names = ["so:updated", "design:updated", "connect"];
    names.forEach((n) => socket.on(n, queue));
    return () => {
      c.abort();
      clearTimeout(timer);
      names.forEach((n) => socket.off(n, queue));
    };
  }, [load]);
  useEffect(() => () => void (local && URL.revokeObjectURL(local)), [local]);
  const dirty = Boolean(choice) || busy;
  useEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);

  const current = data?.current;
  const canUpload = data?.canUpload && !busy;
  function pick(file) {
    if (!file || !canUpload) return;
    if (!allowed.test(file.name))
      return setProblem("Select a JPG, PNG, WEBP or PDF file.");
    if (file.size > 20 * 1024 * 1024)
      return setProblem("The file is larger than 20 MB.");
    if (!file.size) return setProblem("This file is empty.");
    const src = URL.createObjectURL(file);
    setProblem("");
    setOld(false);
    setLocal(src);
    setChoice({ file, art: { src, name: file.name } });
  }
  function choose(to, art) {
    setProblem("");
    setOld(false);
    setChoice({ to, art });
  }
  const reset = () => {
    setChoice(null);
    setLocal("");
    setReason("");
    setProblem("");
  };
  async function save(keep) {
    if (busy) return;
    if (!keep && current && !reason.trim())
      return setProblem("Enter a reason for changing the artwork.");
    setBusy(true);
    setSent(0);
    setProblem("");
    const from = current?.key || "";
    try {
      let reply;
      if (!keep && choice.file) {
        const body = new FormData();
        body.append("from", from);
        body.append("reason", reason);
        body.append("file", choice.file);
        reply = await server.post(url, body, {
          timeout: 0,
          onUploadProgress: (e) =>
            e.total && setSent(Math.round((100 * e.loaded) / e.total)),
        });
      } else
        reply = await server.post(url + "/use", {
          from,
          to: keep ? "KEEP" : choice.to,
          reason,
        });
      setData(reply.data);
      reset();
      toast.success(
        keep
          ? "The current artwork stays in use"
          : current
            ? "Artwork changed for all departments"
            : "Artwork uploaded for all departments",
      );
      onSaved?.();
    } catch (e) {
      setProblem(
        e.response?.data?.message ||
          "Could not save the artwork. Check the connection and try again.",
      );
      if (e.response?.status === 409) load();
    } finally {
      setBusy(false);
    }
  }

  if (!data)
    return (
      <div className="ap">
        {error ? (
          <Alert
            severity="error"
            action={<Button onClick={() => load()}>Retry</Button>}
          >
            {error}
          </Alert>
        ) : (
          <LinearProgress />
        )}
      </div>
    );

  const { order, sap } = data;
  const now = current && { ...current, label: "Now" };
  const fresh = choice?.art && { ...choice.art, label: "New" };
  const shown = choice && !old ? fresh : now;
  const other = data.changed || data.sapReplaced;
  const zoom = () =>
    setFiles([shown, choice && (old ? fresh : now)].filter(Boolean));

  return (
    <section
      className={"ap" + (drop ? " over" : "")}
      aria-labelledby="ap-title"
      onDragOver={(e) => {
        if (!canUpload) return;
        e.preventDefault();
        setDrop(true);
      }}
      onDragLeave={(e) =>
        !e.currentTarget.contains(e.relatedTarget) && setDrop(false)
      }
      onDrop={(e) => {
        e.preventDefault();
        setDrop(false);
        pick(e.dataTransfer.files[0]);
      }}
    >
      <header>
        {onBack && (
          <Button className="ap-back" onClick={onBack}>
            Back to orders
          </Button>
        )}
        <div>
          <h2 id="ap-title">{order.customer_name || "Artwork"}</h2>
          <p>
            SO {order.saleorder_no} / {order.item_line_no},{" "}
            {order.item_description}
          </p>
        </div>
        <p>Now in {data.stage}</p>
        {onClose && (
          <IconButton aria-label="Close" disabled={busy} onClick={onClose}>
            <Close />
          </IconButton>
        )}
      </header>

      {error && <Alert severity="error">{error}</Alert>}
      {!data.canUpload && (
        <Alert severity="info">
          This order is dispatched or cancelled. Its artwork is locked.
        </Alert>
      )}
      {other && !choice && data.canUpload && (
        <Alert
          severity="warning"
          className="ap-sap"
          action={
            <>
              <Button
                color="inherit"
                disabled={busy}
                onClick={() => save(true)}
              >
                Keep current file
              </Button>
              <Button
                color="inherit"
                variant="outlined"
                disabled={busy}
                onClick={() => choose("SAP", sap)}
              >
                {sap ? "Use SAP file" : "Remove artwork"}
              </Button>
            </>
          }
        >
          {sap
            ? "SAP has another artwork: " + sap.name
            : "SAP has no artwork now."}
        </Alert>
      )}

      <div className="ap-stage">
        {shown ? (
          <Preview key={shown.src} file={shown} onZoom={zoom} />
        ) : choice ? (
          <p>The order will have no artwork.</p>
        ) : (
          <div className="ap-drop">
            <b>{canUpload ? "Drop the artwork here" : "No artwork"}</b>
            {canUpload && (
              <>
                <span>JPG, PNG, WEBP or PDF, up to 20 MB</span>
                <Button
                  variant="contained"
                  onClick={() => input.current.click()}
                >
                  Choose a file
                </Button>
              </>
            )}
          </div>
        )}
        {drop && <div className="ap-over">Drop to use this file</div>}
      </div>
      {problem && <Alert severity="error">{problem}</Alert>}
      <input
        ref={input}
        type="file"
        hidden
        accept=".jpg,.jpeg,.png,.webp,.pdf"
        onChange={(e) => {
          pick(e.target.files[0]);
          e.target.value = "";
        }}
      />

      {choice ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="ap-name">
            <b>{shown?.name || "No artwork"}</b>
            <small>
              {old ? "The file in use now" : "New file, not saved yet"}
            </small>
          </div>
          {current && (
            <TextField
              label="Reason for changing the artwork"
              required
              size="small"
              value={reason}
              disabled={busy}
              onChange={(e) => setReason(e.target.value)}
              inputProps={{ maxLength: 300 }}
            />
          )}
          {busy && choice.file && (
            <LinearProgress variant="determinate" value={sent} />
          )}
          <div className="ap-buttons">
            {current && fresh && (
              <Button variant="outlined" onClick={() => setOld(!old)}>
                {old ? "Show new file" : "Show current file"}
              </Button>
            )}
            {shown && (
              <Button variant="outlined" onClick={zoom}>
                Zoom
              </Button>
            )}
            <span />
            <Button disabled={busy} onClick={reset}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={busy}>
              {busy
                ? "Saving…"
                : !fresh
                  ? "Remove artwork"
                  : current
                    ? "Change artwork"
                    : "Upload artwork"}
            </Button>
          </div>
        </form>
      ) : (
        <footer>
          <div className="ap-name">
            <b>{current?.name || "No file name in SAP"}</b>
            {current && (
              <small>
                {current.source === "UPLOAD"
                  ? "Uploaded by " + current.by + ", " + when(current.at)
                  : "From SAP"}
              </small>
            )}
          </div>
          <div className="ap-buttons">
            {current && (
              <Button variant="outlined" onClick={zoom}>
                Zoom
              </Button>
            )}
            {current && canUpload && (
              <Button variant="contained" onClick={() => input.current.click()}>
                Change artwork
              </Button>
            )}
            {onNext && (
              <Button variant="outlined" onClick={onNext}>
                Next missing order
              </Button>
            )}
          </div>
        </footer>
      )}

      {(data.log.length > 0 || (current?.source === "UPLOAD" && sap)) && (
        <details className="ap-log">
          <summary>History and other files</summary>
          <ul>
            {current?.source === "UPLOAD" && sap && (
              <li>
                <div>
                  <b>SAP file</b>
                  <span>{sap.name}</span>
                </div>
                <Button
                  onClick={() => setFiles([{ ...sap, label: "SAP file" }])}
                >
                  View
                </Button>
                {canUpload && !choice && (
                  <Button onClick={() => choose("SAP", sap)}>Use this</Button>
                )}
              </li>
            )}
            {data.log.map((e, i) => (
              <li key={e.at + i}>
                <div>
                  <b>{actions[e.action]}</b>
                  {e.name && <span>{e.name}</span>}
                  <small>
                    {e.by}, {when(e.at)}
                    {e.reason && ". " + e.reason}
                  </small>
                </div>
                {e.file && (
                  <Button
                    onClick={() => setFiles([{ ...e.file, label: e.name }])}
                  >
                    View
                  </Button>
                )}
                {e.file &&
                  e.action === "UPLOAD" &&
                  canUpload &&
                  !choice &&
                  e.file.key !== current?.key && (
                    <Button onClick={() => choose(e.file.key, e.file)}>
                      Use this
                    </Button>
                  )}
              </li>
            ))}
          </ul>
        </details>
      )}
      <FileViewer files={files} onClose={() => setFiles(null)} />
    </section>
  );
}

const leave = "Discard the artwork you have not saved?";
export default function ArtworkManager({ id, onClose }) {
  const dirty = useRef(false);
  const mark = useCallback((value) => {
    dirty.current = value;
  }, []);
  const close = () => (!dirty.current || window.confirm(leave)) && onClose();
  return (
    <Dialog
      open
      onClose={close}
      className="ss-dialog am"
      fullWidth
      maxWidth="md"
      aria-labelledby="ap-title"
    >
      <DialogContent>
        <ArtworkPanel id={id} onDirty={mark} onClose={close} />
      </DialogContent>
    </Dialog>
  );
}
