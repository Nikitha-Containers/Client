const apiOrigin = (process.env.REACT_APP_API_URL ||
  (process.env.NODE_ENV === "development" ? "http://localhost:8001" : window.location.origin)
).replace(/\/+$/, "");

export default apiOrigin;
