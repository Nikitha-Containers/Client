import { useEffect, useRef, useState } from "react";
import { imageUrl } from "../../../../server/endpoints";
import server from "../../../../server/server";

// When the server cannot make a small picture, the browser makes it from the
// full file: one at a time, only for rows in view, and once for equal files.
const made = new Map();
let queue = Promise.resolve();
function shrink(art, signal) {
  const work = queue.then(async () => {
    if (signal.aborted) return null;
    if (made.has(art.key)) return made.get(art.key);
    const { data } = await server.get(art.src, {
      baseURL: imageUrl,
      responseType: "blob",
      signal,
    });
    const full = URL.createObjectURL(data);
    try {
      const img = new Image();
      img.src = full;
      await img.decode();
      const scale = Math.min(1, 320 / img.width, 160 / img.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const pen = canvas.getContext("2d");
      pen.imageSmoothingQuality = "high";
      pen.drawImage(img, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/webp", 0.8);
      made.set(art.key, url);
      return url;
    } finally {
      URL.revokeObjectURL(full);
    }
  });
  queue = work.catch(() => {});
  return work;
}
const inView = (element, signal) =>
  new Promise((resolve) => {
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      resolve();
    });
    watch.observe(element);
    signal.addEventListener("abort", () => watch.disconnect());
  });

// A small picture of an order's artwork. Click opens the full file.
export default function Thumb({ id, art, label, onOpen }) {
  const [state, setState] = useState({});
  const box = useRef(null);
  useEffect(() => {
    if (!art) return;
    const c = new AbortController();
    let url;
    server
      .get("/design/thumb/" + encodeURIComponent(id), {
        responseType: "blob",
        signal: c.signal,
      })
      .then(({ data }) => {
        url = URL.createObjectURL(data);
        setState({ key: art.key, url });
      })
      .catch(async () => {
        if (c.signal.aborted) return;
        setState({ key: art.key, failed: true });
        if (/\.(pdf|tiff?)$/i.test(art.name)) return;
        await inView(box.current, c.signal);
        const small = await shrink(art, c.signal);
        if (small && !c.signal.aborted) setState({ key: art.key, url: small });
      })
      .catch(() => {}); // The file type stays in the box.
    return () => {
      c.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, art?.key]);
  if (!art) return <span className="d7-thumb empty" />;
  const now = state.key === art.key ? state : {};
  return (
    <button
      ref={box}
      type="button"
      className="d7-thumb"
      aria-label={"Zoom artwork of " + label}
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
    >
      {now.url ? (
        <img src={now.url} alt="" />
      ) : (
        now.failed && <span>{art.name.match(/[^.]+$/)?.[0].toUpperCase()}</span>
      )}
    </button>
  );
}
