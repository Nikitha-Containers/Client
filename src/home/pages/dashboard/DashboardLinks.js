import { Link } from "react-router-dom";
import { SIDEBAR_MENU } from "../../components/sidebarMenu";
import "./dashboard.css";

export default function DashboardLinks({ title, includeDashboard = false }) {
  const role = sessionStorage.getItem("access");
  const allowed = sessionStorage.getItem("sidemenus")?.split(",") || [];
  const links = (SIDEBAR_MENU[role] || []).filter(
    (item) =>
      allowed.includes(item.key) &&
      (includeDashboard || !item.path.endsWith("_dashboard")),
  );
  return (
    <section className="nd-page">
      <div className="nd-head">
        <h1>{title}</h1>
      </div>
      {links.length ? (
        <nav className="nd-links" aria-label="Quick links">
          {links.map(({ path, label, icon: Icon }) => (
            <Link key={path} to={path}>
              <Icon />
              {label}
            </Link>
          ))}
        </nav>
      ) : (
        <p>No additional shortcuts available for this account.</p>
      )}
    </section>
  );
}
