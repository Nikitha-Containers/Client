import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Alert, Button } from "@mui/material";
import Refresh from "@mui/icons-material/Refresh";
import ArrowForward from "@mui/icons-material/ArrowForward";
import server from "../../../server/server";
import { SIDEBAR_MENU } from "../../components/sidebarMenu";
import "./admin.css";

const sources = {
  "/create_user": ["Users", "/user/all", "allUsers"],
  "/machine_config": ["Machines", "/machine/all", "data"],
  "/employee_config": ["Employees", "/employee/all", "data"],
};
const processes = ["coating", "printing", "varnish"];

function summarize(path, rows) {
  const total = rows.length;
  if (path === "/create_user") {
    const active = rows.filter((row) => row.status === 1).length;
    return {
      total,
      description:
        active +
        " active · " +
        rows.filter((row) => row.status === 0).length +
        " inactive",
    };
  }
  const groups = {};
  for (const type of processes) {
    const items = rows.filter((row) => row.machine_type === type);
    groups[type] = {
      count: items.length,
      operators: items.filter((row) => row.emp_type === "operator").length,
      instructors: items.filter((row) => row.emp_type === "instructor").length,
    };
  }
  const description =
    path === "/employee_config"
      ? rows.filter((row) => row.emp_type === "operator").length +
        " operators · " +
        rows.filter((row) => row.emp_type === "instructor").length +
        " instructors"
      : processes.filter((type) => groups[type].count).length +
        " production areas";
  return { total, groups, description };
}

export default function AdminDashboard() {
  const [version, setVersion] = useState(0);
  const [stats, setStats] = useState({});
  const access = sessionStorage.getItem("access");
  const menus = sessionStorage.getItem("sidemenus") || "";
  const permitted = access === "Admin" && menus.split(",").includes("All");
  useEffect(() => {
    if (!permitted) return;
    const controller = new AbortController();
    setStats({});
    Object.entries(sources).forEach(async ([path, [, endpoint, field]]) => {
      try {
        const { data } = await server.get(endpoint, {
          signal: controller.signal,
        });
        const summary = summarize(path, data[field]);
        if (!controller.signal.aborted)
          setStats((prev) => ({ ...prev, [path]: summary }));
      } catch {
        if (!controller.signal.aborted)
          setStats((prev) => ({ ...prev, [path]: null }));
      }
    });
    return () => controller.abort();
  }, [version, permitted]);
  if (!permitted) return null;
  const machines = stats["/machine_config"];
  const employees = stats["/employee_config"];
  return (
    <section className="na-page">
      <header>
        <h1>Admin dashboard</h1>
        <Button
          variant="outlined"
          startIcon={<Refresh />}
          onClick={() => setVersion((v) => v + 1)}
        >
          Refresh
        </Button>
      </header>
      {Object.values(stats).includes(null) && (
        <Alert severity="warning">
          Some records could not be loaded. Refresh to retry.
        </Alert>
      )}
      <nav className="na-links" aria-label="Administration">
        {SIDEBAR_MENU.Admin.filter((item) => sources[item.path]).map(
          ({ path, icon: Icon }) => {
            const summary = stats[path];
            return (
              <Link to={path} key={path}>
                <div>
                  <Icon />
                  {sources[path][0]}
                  <ArrowForward />
                </div>
                <strong>{summary?.total ?? "–"}</strong>
                <small>
                  {summary === null
                    ? "Unavailable"
                    : (summary?.description ?? "Loading…")}
                </small>
              </Link>
            );
          },
        )}
      </nav>
      <Button
        component={Link}
        to="/management_dashboard"
        endIcon={<ArrowForward />}
        sx={{ mb: 2 }}
      >
        Management dashboard
      </Button>
      <section className="na-summary">
        <h2>Production setup</h2>
        <table>
          <thead>
            <tr>
              <th>Process</th>
              <th>Machines</th>
              <th>Instructors</th>
              <th>Operators</th>
            </tr>
          </thead>
          <tbody>
            {processes.map((type) => (
              <tr key={type}>
                <th scope="row">{type}</th>
                <td>{machines?.groups[type].count ?? "–"}</td>
                <td>{employees?.groups[type].instructors ?? "–"}</td>
                <td>{employees?.groups[type].operators ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </section>
  );
}
