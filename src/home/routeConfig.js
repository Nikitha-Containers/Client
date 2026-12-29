import { lazy } from "react";
import { departments } from "./pages/dashboard/departments";

const Management = lazy(() => import("./pages/admin/Management"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const CoatingDashboard = lazy(
  () => import("./pages/dashboard/coating/CoatingDashboard"),
);
const EditCoating = lazy(() => import("./pages/dashboard/coating/EditCoating"));
const DesigningDashboard = lazy(
  () => import("./pages/dashboard/desigining/DesigningDashboard"),
);
const EditDesign = lazy(
  () => import("./pages/dashboard/desigining/EditDesign"),
);
const DesigningDashboardCards = lazy(
  () => import("./pages/dashboard/desigining/DesigningDashboardCards"),
);
const EditDesignCards = lazy(
  () => import("./pages/dashboard/desigining/EditDesignCards"),
);
const DesigningDashboardOld = lazy(
  () => import("./pages/dashboard/desigining/DesigningDashboardOld"),
);
const EditDesignOld = lazy(
  () => import("./pages/dashboard/desigining/EditDesignOld"),
);
const OldDashboard = lazy(() => import("./pages/dashboard/OldDashboard"));
const EditPlan = lazy(() => import("./pages/dashboard/planning/EditPlan"));
const Planning = lazy(() => import("./pages/dashboard/planning/Planning"));
const EditPrint = lazy(() => import("./pages/dashboard/printing/EditPrint"));
const PrintingManager = lazy(
  () => import("./pages/dashboard/printing/PrintingManager"),
);
const Stores_dashboard = lazy(
  () => import("./pages/dashboard/stores/Stores_dashboard"),
);
const Uploadsheet = lazy(() => import("./pages/dashboard/stores/Uploadsheet"));
const CreateUser = lazy(() => import("./pages/user/CreateUser"));
const SyncWithSo = lazy(() => import("./pages/dashboard/planning/SyncWithSO"));
const SyncWithSoOld = lazy(
  () => import("./pages/dashboard/planning/SyncWithSOOld"),
);
const PrintingTeamDashboard = lazy(
  () => import("./pages/dashboard/printingTeam/PrintingTeamDashboard"),
);
const EditPrintingTeam = lazy(
  () => import("./pages/dashboard/printingTeam/EditPrintingTeam"),
);
const MachineCalendar = lazy(
  () => import("./pages/dashboard/planning/MachineCalendar"),
);
const ArtworkUploads = lazy(
  () => import("./pages/dashboard/planning/ArtworkUploads"),
);
const FlimDashboard = lazy(
  () => import("./pages/dashboard/flimPlate/FlimDashboard"),
);
const EditFlimPlate = lazy(
  () => import("./pages/dashboard/flimPlate/EditFlimPlate"),
);
const Fabrication = lazy(
  () => import("./pages/dashboard/fabrication/Fabrication"),
);
const EditFabrication = lazy(
  () => import("./pages/dashboard/fabrication/EditFabrication"),
);
const MachineConfig = lazy(() => import("./pages/machine/MachineConfig"));
const EmployeeConfig = lazy(() => import("./pages/user/EmployeeConfig"));
const Varnish = lazy(() => import("./pages/dashboard/varnish/Varnish"));
const EditVarnish = lazy(() => import("./pages/dashboard/varnish/EditVarnish"));
const EditDispatch = lazy(
  () => import("./pages/dashboard/dispatch/EditDispatch"),
);
const Dispatch = lazy(() => import("./pages/dashboard/dispatch/Dispatch"));

export const ROUTE_CONFIG = {
  Designing: [
    {
      path: "/designing_dashboard",
      component: DesigningDashboard,
      key: "Dashboard",
    },
    { path: "/edit_design", component: EditDesign, key: "Dashboard" },
    {
      path: "/designing_dashboard_cards",
      component: DesigningDashboardCards,
      key: "Dashboard",
    },
    {
      path: "/edit_design_cards",
      component: EditDesignCards,
      key: "Dashboard",
    },
    {
      path: "/designing_dashboard_old",
      component: DesigningDashboardOld,
      key: "Dashboard",
    },
    { path: "/edit_design_old", component: EditDesignOld, key: "Dashboard" },
    { path: "/sync_with_so", component: SyncWithSo, key: "Sync With SO" },
    {
      path: "/sync_with_so_old",
      component: SyncWithSoOld,
      key: "Sync With SO",
    },
    { path: "/upload_sheet", component: Uploadsheet, key: "Sheet Taken" },
  ],

  "Printing Manager": [
    {
      path: "/printingmanager_dashboard",
      component: PrintingManager,
      key: "Dashboard",
    },
    { path: "/edit_print", component: EditPrint, key: "Dashboard" },
    { path: "/upload_sheet", component: Uploadsheet, key: "Sheet Taken" },
  ],

  "Flim Plate": [
    {
      path: "/flimplate_dashboard",
      component: FlimDashboard,
      key: "Dashboard",
    },
    { path: "/edit_flimplate", component: EditFlimPlate, key: "Dashboard" },
    { path: "/upload_sheet", component: Uploadsheet, key: "Sheet Taken" },
  ],

  Planning: [
    { path: "/planning_dashboard", component: Planning, key: "Dashboard" },
    { path: "/edit_plan", component: EditPlan, key: "Dashboard" },
    {
      path: "/machine_calendar",
      component: MachineCalendar,
      key: "Machine Calendar",
    },
    { path: "/artwork_uploads", component: ArtworkUploads, key: "Artwork" },
    { path: "/sync_with_so", component: SyncWithSo, key: "Sync With SO" },
    {
      path: "/sync_with_so_old",
      component: SyncWithSoOld,
      key: "Sync With SO",
    },
    { path: "/upload_sheet", component: Uploadsheet, key: "Sheet Taken" },
  ],

  Coating: [
    {
      path: "/coating_dashboard",
      component: CoatingDashboard,
      key: "Dashboard",
    },
    { path: "/edit_coating", component: EditCoating, key: "Dashboard" },
    { path: "/upload_sheet", component: Uploadsheet, key: "Sheet Taken" },
  ],

  Printing: [
    {
      path: "/printingteam_dashboard",
      component: PrintingTeamDashboard,
      key: "Dashboard",
    },
    {
      path: "/edit_printingteam",
      component: EditPrintingTeam,
      key: "Dashboard",
    },
    { path: "/upload_sheet", component: Uploadsheet, key: "Sheet Taken" },
  ],

  Varnish: [
    {
      path: "/varnish_dashboard",
      component: Varnish,
      key: "Dashboard",
    },
    {
      path: "/edit_varnish",
      component: EditVarnish,
      key: "Dashboard",
    },
    { path: "/upload_sheet", component: Uploadsheet, key: "Sheet Taken" },
  ],

  Fabrication: [
    {
      path: "/fabrication_dashboard",
      component: Fabrication,
      key: "Dashboard",
    },
    { path: "/edit_fabrication", component: EditFabrication, key: "Dashboard" },
    { path: "/upload_sheet", component: Uploadsheet, key: "Sheet Taken" },
  ],

  Dispatch: [
    {
      path: "/dispatch_dashboard",
      component: Dispatch,
      key: "Dashboard",
    },
    { path: "/edit_dispatch", component: EditDispatch, key: "Dashboard" },
    { path: "/upload_sheet", component: Uploadsheet, key: "Sheet Taken" },
  ],

  Stores: [
    { path: "/store_dashboard", component: Stores_dashboard, key: "Dashboard" },
    { path: "/upload_sheet", component: Uploadsheet, key: "Sheet Taken" },
  ],
  Admin: [
    { path: "/admin_dashboard", component: AdminDashboard, key: "All" },
    { path: "/management_dashboard", component: Management, key: "All" },
    { path: "/create_user", component: CreateUser, key: "All" },
    { path: "/machine_config", component: MachineConfig, key: "All" },
    { path: "/employee_config", component: EmployeeConfig, key: "All" },
  ],
};

// The earlier design of each department, kept for comparison.
for (const [name, { list, editor }] of Object.entries(departments)) {
  if (name === "Designing") continue;
  const { component } = ROUTE_CONFIG[name].find((r) => r.path === editor);
  ROUTE_CONFIG[name].push(
    { path: list + "_old", component: OldDashboard, key: "Dashboard" },
    { path: editor + "_old", component, key: "Dashboard" },
  );
}
