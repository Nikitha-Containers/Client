// Public build settings only. Production defaults to the host serving the UI.
const clean = (value) => value?.trim().replace(/\/+$/, "");
export const apiUrl =
  clean(import.meta.env.VITE_API_URL) ||
  (import.meta.env.DEV ? "http://localhost:8001" : window.location.origin);
export const socketUrl =
  clean(import.meta.env.VITE_SOCKET_URL) ||
  new URL(apiUrl, window.location.origin).origin;
export const imageUrl = clean(import.meta.env.VITE_IMAGE_URL) || apiUrl;
