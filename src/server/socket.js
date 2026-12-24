import { socketUrl } from "./endpoints";
import { io } from "socket.io-client";

const socket = io(socketUrl, {
  transports: ["websocket", "polling"],
  reconnectionAttempts: 5,
  reconnectionDelay: 2000,
  autoConnect: false,
  auth: (cb) => cb({ token: sessionStorage.getItem("token") }),
});
socket.on("connect_error", (error) => {
  if (error.message === "Session expired")
    window.dispatchEvent(new Event("session-ended"));
});
socket.on("disconnect", (reason) => {
  if (reason === "io server disconnect")
    window.dispatchEvent(new Event("session-ended"));
});
export default socket;
