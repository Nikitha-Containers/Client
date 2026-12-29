import { useLocation } from "react-router-dom";
import DepartmentDashboard from "./DepartmentDashboard";
import { departments } from "./departments";

// The earlier list, kept for comparison at the same address with "_old".
export default function OldDashboard() {
  const { pathname } = useLocation();
  const { title, editor } = Object.values(departments).find(
    (d) => d.list + "_old" === pathname,
  );
  return <DepartmentDashboard title={title} editor={editor + "_old"} />;
}
