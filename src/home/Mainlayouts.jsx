import { Suspense, useState } from "react";
import { SIDEBAR_MENU } from "./components/sidebarMenu";
import { Drawer, useMediaQuery } from "@mui/material";
import { Routes, Route, useLocation, Navigate } from "react-router-dom";
import TopBar from "./components/Topbar";
import Sidebar from "./components/Sidebar";
import DefaultDashboard from "./pages/dashboard/DefaultDashboard";
import Login from "./pages/login/Login";
import PrivateRoute from "./PrivateRouter";
import NotFound from "./NotFound";
import Toast from "./components/Toast";
import { ROUTE_CONFIG } from "./routeConfig";

function Mainlayouts() {
  const access = sessionStorage.getItem("access");
  const menuPages = sessionStorage.getItem("sidemenus")?.split(",") || [];

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const location = useLocation();
  const isLoginPage = location.pathname === "/login";

  const notfound = sessionStorage.getItem("isLoggedIn");

  const mobile = useMediaQuery("(max-width: 850px)");
  const [open, setOpen] = useState(false);
  const showShell = !isLoginPage && Boolean(notfound);
  const menus =
    SIDEBAR_MENU[access]?.filter((menu) => menuPages.includes(menu.key)) || [];
  const active = menus.find(
    (menu) =>
      menu.path === location.pathname ||
      menu.matchRoutes?.some((path) => location.pathname.startsWith(path)),
  );
  const sidebar = (
    <Sidebar
      compact={!mobile && isSidebarCollapsed}
      menus={menus}
      active={active}
      onSelect={() => setOpen(false)}
    />
  );

  return (
    <div className="nk-layout">
      <Toast />
      {showShell &&
        (mobile ? (
          <Drawer open={open} onClose={() => setOpen(false)}>
            {sidebar}
          </Drawer>
        ) : (
          sidebar
        ))}
      <div className="nk-work">
        {showShell && (
          <TopBar
            access={access}
            expanded={mobile ? open : !isSidebarCollapsed}
            title={
              active?.label || location.pathname.slice(1).replaceAll("_", " ")
            }
            onToggleSidebar={() =>
              mobile
                ? setOpen(!open)
                : setIsSidebarCollapsed(!isSidebarCollapsed)
            }
          />
        )}
        <main>
          <Routes>
            <Route
              path="/"
              element={
                access ? (
                  <Navigate
                    to={
                      ROUTE_CONFIG[access]?.find((route) =>
                        menuPages.includes(route.key),
                      )?.path || "/Default_dashboard"
                    }
                    replace
                  />
                ) : (
                  <Navigate to="/login" replace />
                )
              }
            />

            <Route path="/login" element={<Login />} />

            {ROUTE_CONFIG[access]
              ?.filter((route) => menuPages.includes(route.key))
              ?.map((route) => (
                <Route
                  key={route.path}
                  path={route.path}
                  element={
                    <PrivateRoute>
                      <Suspense
                        fallback={
                          <div role="status" style={{ padding: 24 }}>
                            Loading…
                          </div>
                        }
                      >
                        {/* Another order always starts with a clean form. */}
                        <route.component
                          key={
                            route.path.startsWith("/edit_")
                              ? location.key
                              : undefined
                          }
                        />
                      </Suspense>
                    </PrivateRoute>
                  }
                />
              ))}

            <Route
              path="/Default_dashboard"
              element={
                <PrivateRoute>
                  <DefaultDashboard />
                </PrivateRoute>
              }
            />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default Mainlayouts;
