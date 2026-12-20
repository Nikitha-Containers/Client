import { Tooltip } from "@mui/material";
import { Link } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import Brand from "./Brand";
import "./components.scss";

function readProfile() {
  try {
    return jwtDecode(sessionStorage.getItem("token"));
  } catch {
    return {};
  }
}

export default function Sidebar({ compact, menus, active, onSelect }) {
  const { empName, empID, department } = readProfile();
  const name = empName || empID || "User";
  const role = department || sessionStorage.getItem("access");
  return (
    <aside className={compact ? "nk-side nk-small" : "nk-side"}>
      <Brand compact={compact} />
      <nav aria-label="Department">
        {!compact && <div className="nk-role">{role}</div>}
        {menus.map((menu) => {
          const Icon = menu.icon;
          return (
            <Tooltip
              key={menu.path}
              title={compact ? menu.label : ""}
              placement="right"
            >
              <Link
                to={menu.path}
                aria-label={menu.label}
                onClick={onSelect}
                aria-current={menu === active ? "page" : undefined}
              >
                <Icon fontSize="small" />
                {!compact && menu.label}
              </Link>
            </Tooltip>
          );
        })}
      </nav>
      <div
        className="nk-user"
        title={[name, empID, role].filter(Boolean).join(" · ")}
      >
        <b>{String(name).slice(0, 1).toUpperCase()}</b>
        {!compact && (
          <div>
            {name}
            <small>{empID}</small>
          </div>
        )}
      </div>
    </aside>
  );
}
