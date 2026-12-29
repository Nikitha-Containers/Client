import { useEffect, useState } from "react";
import server from "../../server/server";
import { imageUrl } from "../../server/endpoints";

// Download a private file with the signed-in session and keep it as a blob URL.
export default function useProtectedFile(src) {
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!src) return;
    const controller = new AbortController();
    let url;
    async function read() {
      if (src.startsWith("blob:") || src.startsWith("data:image/"))
        return (await fetch(src, { signal: controller.signal })).blob();
      // Legacy absolute links must resolve through the configured image host.
      const path = new URL(src, window.location.origin).pathname;
      const match = path.match(/\/(uploads|artworkImages)\/([^/]+)$/);
      if (!match) throw new Error("Unknown attachment");
      const file = encodeURIComponent(decodeURIComponent(match[2]));
      const { data } = await server.get("/" + match[1] + "/" + file, {
        baseURL: imageUrl,
        responseType: "blob",
        signal: controller.signal,
      });
      return data;
    }
    read()
      .then((blob) => {
        if (controller.signal.aborted) return;
        const pdf = blob.type === "application/pdf";
        if (!pdf && !blob.type.startsWith("image/"))
          throw new Error("Unsupported preview");
        url = URL.createObjectURL(blob);
        setState({ src, url, pdf, type: blob.type });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({ src, error: true, missing: error.response?.status === 404 });
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [src]);
  // Ignore the result of a file that is no longer selected.
  return state?.src === src ? state : null;
}
