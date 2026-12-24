import { useEffect, useState } from "react";
import server from "../../server/server";
import { imageUrl } from "../../server/endpoints";

export default function ProtectedImage({ src, alt, ...props }) {
  const [state, setState] = useState(null);
  const local = src?.startsWith("blob:") || src?.startsWith("data:image/");
  useEffect(() => {
    if (!src || local) return;
    const controller = new AbortController();
    let objectUrl;
    async function load() {
      try {
        // Legacy absolute links must resolve through the configured image host.
        const path = new URL(src, window.location.origin).pathname;
        const match = path.match(/\/(uploads|artworkImages)\/([^/]+)$/);
        if (!match) throw new Error("Unknown attachment");
        const file = encodeURIComponent(decodeURIComponent(match[2]));
        const response = await server.get("/" + match[1] + "/" + file, {
          baseURL: imageUrl,
          responseType: "blob",
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (
          !response.data.type.startsWith("image/") &&
          response.data.type !== "application/pdf"
        )
          throw new Error("Unsupported preview");
        objectUrl = URL.createObjectURL(response.data);
        setState({
          src,
          url: objectUrl,
          pdf: response.data.type === "application/pdf",
        });
      } catch {
        if (!controller.signal.aborted) setState({ src, error: true });
      }
    }
    load();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, local]);
  if (!src) return null;
  if (local) return <img {...props} alt={alt} src={src} />;
  if (state?.src !== src) return <span role="status">Loading preview…</span>;
  if (state.error)
    return <span role="alert">Preview unavailable. Check file access.</span>;
  if (state.pdf)
    return (
      <a href={state.url} download="document.pdf">
        Download PDF
      </a>
    );
  return <img {...props} alt={alt} src={state.url} />;
}
