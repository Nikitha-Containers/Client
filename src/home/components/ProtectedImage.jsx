import useProtectedFile from "./useProtectedFile";

export default function ProtectedImage({ src, alt, ...props }) {
  const file = useProtectedFile(src);
  if (!src) return null;
  if (!file) return <span role="status">Loading preview…</span>;
  if (file.error)
    return <span role="alert">Preview unavailable. Check file access.</span>;
  if (file.pdf)
    return (
      <a href={file.url} download="document.pdf">
        Download PDF
      </a>
    );
  return <img {...props} alt={alt} src={file.url} />;
}
