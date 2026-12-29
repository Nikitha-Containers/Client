import AlertBell from "./AlertBell";
import { IconButton, Button } from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import { canLeave } from "./useLeaveGuard";
import LogoutIcon from "@mui/icons-material/Logout";

import server from "../../server/server";
import { clearSession } from "../pages/login/authSession";

export default function Topbar({ onToggleSidebar, expanded, access, title }) {
  async function logout() {
    if (!canLeave()) return;
    try {
      await server.post("/user/logout", {}, { timeout: 4000 });
    } catch {
      /* Always clear this browser even when offline. */
    }
    clearSession();
    window.location.replace("/login");
  }
  return (
    <header className="nk-top">
      <IconButton
        aria-label="Toggle navigation"
        aria-expanded={expanded}
        onClick={onToggleSidebar}
      >
        <MenuIcon />
      </IconButton>
      <span>{access === "Flim Plate" ? "Film Plate" : access}　/</span>
      <strong>{title}</strong>
      <AlertBell access={access} />
      <Button aria-label="Logout" onClick={logout} startIcon={<LogoutIcon />}>
        Logout
      </Button>
    </header>
  );
}
