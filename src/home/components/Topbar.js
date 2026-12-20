import { IconButton, Button } from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import LogoutIcon from "@mui/icons-material/Logout";
import { useNavigate } from "react-router-dom";
import { clearSession } from "../pages/login/authSession";

export default function Topbar({ onToggleSidebar, expanded, access, title }) {
  const navigate = useNavigate();
  function logout() {
    clearSession();
    navigate("/login", { replace: true });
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
      <span>{access}　/</span>
      <strong>{title}</strong>
      <Button aria-label="Logout" onClick={logout} startIcon={<LogoutIcon />}>
        Logout
      </Button>
    </header>
  );
}
