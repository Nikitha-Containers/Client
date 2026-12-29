import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, Dialog, IconButton, LinearProgress } from "@mui/material";
import Add from "@mui/icons-material/Add";
import Close from "@mui/icons-material/Close";
import Download from "@mui/icons-material/FileDownloadOutlined";
import Remove from "@mui/icons-material/Remove";
import useProtectedFile from "./useProtectedFile";
import "./fileViewer.css";

const MAX = 8;
const between = (v, a, b) => Math.min(b, Math.max(a, v));

function Picture({ url, alt, zoom, onReady, onFail }) {
  const area = useRef(null);
  const image = useRef(null);
  const { scale, fit, setView, size } = zoom;
  const points = useRef(new Map());
  const anchor = useRef(null);

  // Keep the spot under the pointer (or the middle) in place while zooming.
  const zoomTo = useCallback(
    (next, x, y) => {
      const box = area.current.getBoundingClientRect();
      const pic = image.current.getBoundingClientRect();
      const cx = x ?? box.left + box.width / 2,
        cy = y ?? box.top + box.height / 2;
      setView((v) => {
        const value = between(next(v.scale), Math.min(v.fit, 1), MAX);
        if (value === v.scale) return v;
        anchor.current = {
          cx,
          cy,
          fx: between((cx - pic.left) / pic.width, 0, 1),
          fy: between((cy - pic.top) / pic.height, 0, 1),
        };
        return { ...v, scale: value, fitted: value === v.fit };
      });
    },
    [setView],
  );
  zoom.zoomTo.current = zoomTo;

  useLayoutEffect(() => {
    const a = anchor.current;
    if (!a) return;
    anchor.current = null;
    const pic = image.current.getBoundingClientRect();
    area.current.scrollLeft += pic.left + a.fx * pic.width - a.cx;
    area.current.scrollTop += pic.top + a.fy * pic.height - a.cy;
  }, [scale]);

  // Fit again when the window or phone orientation changes.
  useEffect(() => {
    if (!size) return;
    const node = area.current;
    const measure = () => {
      const value = Math.min(
        node.offsetWidth / size.w,
        node.offsetHeight / size.h,
        1,
      );
      if (value > 0)
        setView((v) => ({
          ...v,
          fit: value,
          scale: v.fitted ? value : Math.max(v.scale, value),
        }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(node);
    return () => watch.disconnect();
  }, [size, setView]);

  useEffect(() => {
    const node = area.current;
    const wheel = (e) => {
      e.preventDefault();
      const step = between(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120);
      zoomTo((s) => s * Math.exp(-step * 0.0018), e.clientX, e.clientY);
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, [zoomTo]);

  const spread = () => {
    const [a, b] = [...points.current.values()];
    return {
      gap: Math.hypot(a.x - b.x, a.y - b.y),
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
    };
  };
  function move(e) {
    const from = points.current.get(e.pointerId);
    if (!from) return;
    const to = { x: e.clientX, y: e.clientY };
    if (points.current.size === 2) {
      const old = spread();
      points.current.set(e.pointerId, to);
      const now = spread();
      area.current.scrollLeft -= now.x - old.x;
      area.current.scrollTop -= now.y - old.y;
      if (old.gap > 0) zoomTo((s) => (s * now.gap) / old.gap, now.x, now.y);
      return;
    }
    points.current.set(e.pointerId, to);
    area.current.scrollLeft -= to.x - from.x;
    area.current.scrollTop -= to.y - from.y;
  }
  const release = (e) => points.current.delete(e.pointerId);

  return (
    <div
      ref={area}
      className={"fv-area" + (scale > fit ? " fv-zoomed" : "")}
      tabIndex={0}
      role="region"
      aria-label={alt + " image"}
      onPointerDown={(e) => {
        if (e.button || points.current.size >= 2) return;
        points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onDoubleClick={(e) =>
        zoomTo(
          (s) => (s > fit ? fit : Math.max(1, fit * 2.5)),
          e.clientX,
          e.clientY,
        )
      }
    >
      <img
        ref={image}
        src={url}
        alt={alt}
        draggable={false}
        style={size ? { width: size.w * scale, height: size.h * scale } : { opacity: 0 }}
        onLoad={(e) =>
          onReady({
            w: e.currentTarget.naturalWidth || 1,
            h: e.currentTarget.naturalHeight || 1,
          })
        }
        onError={onFail}
      />
    </div>
  );
}

function File({ file, children, onClose }) {
  const loaded = useProtectedFile(file.src);
  const [view, setView] = useState({ scale: 1, fit: 1, fitted: true });
  const [size, setSize] = useState(null);
  const [broken, setBroken] = useState(false);
  const zoomTo = useRef(null);
  const ready = loaded?.url && !loaded.pdf && !broken && size;
  const by = (factor) => zoomTo.current?.((s) => s * factor);

  function keys(e) {
    if (!ready || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") by(1.25);
    else if (e.key === "-") by(0.8);
    else if (e.key === "0") zoomTo.current?.(() => view.fit);
    else return;
    e.preventDefault();
  }
  return (
    <div className="fv" onKeyDown={keys}>
      <header>
        <div className="fv-title">
          <h2 id="fv-title">{file.label}</h2>
          <span title={file.name}>{file.name}</span>
        </div>
        <IconButton aria-label="Close" onClick={onClose}>
          <Close />
        </IconButton>
      </header>
      {children}
      <div className="fv-body">
        {!loaded && <LinearProgress aria-label="Loading file" />}
        {loaded?.error && (
          <p role="alert">
            {loaded.missing
              ? "This file is not in the server folder. Check that the file name matches: " +
                file.name
              : "Could not open this file. Check the connection and your access, then try again."}
          </p>
        )}
        {loaded?.pdf && (
          <p>
            This is a PDF.
            <br />
            <Button
              variant="outlined"
              href={loaded.url}
              target="_blank"
              rel="noopener"
            >
              Open PDF
            </Button>
          </p>
        )}
        {broken && (
          <p role="alert">
            This browser cannot show this image type. Download the file to open
            it.
          </p>
        )}
        {loaded?.url && !loaded.pdf && !broken && (
          <Picture
            url={loaded.url}
            alt={file.label}
            zoom={{ ...view, setView, size, zoomTo }}
            onReady={setSize}
            onFail={() => setBroken(true)}
          />
        )}
      </div>
      <footer>
        {!loaded?.pdf && (
          <div className="fv-zoom" role="group" aria-label="Zoom">
            <IconButton
              aria-label="Zoom out"
              disabled={!ready || view.scale <= Math.min(view.fit, 1)}
              onClick={() => by(0.8)}
            >
              <Remove />
            </IconButton>
            <output aria-label="Zoom level">
              {ready ? Math.round(view.scale * 100) + "%" : "–"}
            </output>
            <IconButton
              aria-label="Zoom in"
              disabled={!ready || view.scale >= MAX}
              onClick={() => by(1.25)}
            >
              <Add />
            </IconButton>
            <Button
              disabled={!ready || view.scale === view.fit}
              onClick={() => zoomTo.current(() => view.fit)}
            >
              Fit
            </Button>
            <Button
              disabled={!ready || view.scale === 1}
              onClick={() => zoomTo.current(() => 1)}
            >
              Full size
            </Button>
          </div>
        )}
        <Button
          className="fv-download"
          variant="contained"
          startIcon={<Download />}
          disabled={!loaded?.url}
          {...(loaded?.url && {
            component: "a",
            href: loaded.url,
            download: file.name,
          })}
        >
          Download
        </Button>
      </footer>
    </div>
  );
}

// files: [{ src, name, label }], start: the file to show first. The dialog is closed while the list is empty.
export default function FileViewer({ files, start = 0, onClose }) {
  const [picked, pick] = useState(null);
  const open = Boolean(files?.length);
  const index = Math.min(picked ?? start, (files?.length || 1) - 1);
  const close = () => {
    pick(null);
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      maxWidth={false}
      aria-labelledby="fv-title"
      PaperProps={{ className: "fv-paper" }}
    >
      {open && (
        <File key={files[index].src} file={files[index]} onClose={close}>
          {files.length > 1 && (
            <div className="fv-tabs" role="group" aria-label="Choose file">
              {files.map((f, i) => (
                <button
                  key={f.src}
                  aria-pressed={i === index}
                  onClick={() => pick(i)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </File>
      )}
    </Dialog>
  );
}
