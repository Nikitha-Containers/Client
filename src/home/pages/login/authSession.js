import socket from "../../../server/socket";
import { isTokenExpired } from "./checkToken";

export function clearSession() {
  socket.disconnect();
  sessionStorage.clear();
}
export function endSession() {
  if (!sessionStorage.getItem("token")) return;
  clearSession();
  window.location.replace("/login");
}
export function setSession({ token, access, sidemenus, adminID }) {
  clearSession();
  if (!token) return;
  sessionStorage.setItem("token", token);
  sessionStorage.setItem("access", access || "");
  sessionStorage.setItem("sidemenus", sidemenus || "");
  if (adminID) sessionStorage.setItem("adminID", adminID);
  sessionStorage.setItem("isLoggedIn", "true");
  socket.connect();
}
export function startSession() {
  const check = () => {
    const token = sessionStorage.getItem("token");
    if (token && isTokenExpired(token)) endSession();
  };
  window.addEventListener("session-ended", endSession);
  window.addEventListener("pageshow", check);
  document.addEventListener("visibilitychange", check);
  setInterval(check, 15000);
  check();
  if (sessionStorage.getItem("token")) socket.connect();
}
