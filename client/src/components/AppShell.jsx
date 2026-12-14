import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Activity,
  BarChart3,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import "../App.css";
import "./AppShell.css";

const navigationItems = [
  { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
  { label: "Patients", path: "/patients", icon: Users },
  { label: "Medications", path: "/medications", icon: Pill },
  { label: "Dose Tracking", path: "/doses", icon: ClipboardList },
  { label: "Refills", path: "/refills", icon: Activity },
  { label: "Analytics", path: "/analytics", icon: BarChart3 },
];

function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const menuButtonRef = useRef(null);
  const firstNavigationRef = useRef(null);
  const wasMenuOpenRef = useRef(false);

  const currentPage = navigationItems.find(
    (item) => item.path === "/dashboard"
      ? pathname === "/dashboard"
      : pathname.startsWith(item.path),
  );
  const displayName = user?.name || "Caregiver";
  const initial = displayName.trim().charAt(0).toUpperCase() || "C";

  useEffect(() => {
    if (!menuOpen) {
      if (wasMenuOpenRef.current) {
        menuButtonRef.current?.focus();
      }
      wasMenuOpenRef.current = false;
      return undefined;
    }

    wasMenuOpenRef.current = true;
    firstNavigationRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  return (
    <div className="app-shell">
      {menuOpen && (
        <button
          aria-label="Close navigation"
          className="app-shell-backdrop"
          onClick={() => setMenuOpen(false)}
          type="button"
        />
      )}
      <aside
        aria-label="Application sidebar"
        className={`app-shell-sidebar${menuOpen ? " is-open" : ""}`}
        id="primary-navigation"
      >
        <NavLink
          aria-label="MedDose dashboard"
          className="app-shell-brand"
          onClick={() => setMenuOpen(false)}
          to="/dashboard"
        >
          <span className="app-shell-brand-icon"><Activity size={21} /></span>
          <span>MedDose</span>
        </NavLink>

        <p className="app-shell-nav-label">Workspace</p>
        <nav aria-label="Primary navigation" className="app-shell-nav">
          {navigationItems.map(({ label, path, icon: Icon }) => (
            <NavLink
              className={({ isActive }) => `app-shell-nav-link${isActive ? " active" : ""}`}
              end={path === "/dashboard"}
              key={path}
              ref={path === "/dashboard" ? firstNavigationRef : undefined}
              onClick={() => setMenuOpen(false)}
              to={path}
            >
              <Icon aria-hidden="true" size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="app-shell-main">
        <header className="app-shell-header">
          <button
            aria-controls="primary-navigation"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            className="app-shell-menu-button"
            onClick={() => setMenuOpen((open) => !open)}
            ref={menuButtonRef}
            type="button"
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="app-shell-page-heading">
            <span>Workspace</span>
            <p>{currentPage?.label || "MedDose"}</p>
          </div>
          <div className="app-shell-user">
            <span aria-hidden="true" className="app-shell-avatar">{initial}</span>
            <span className="app-shell-user-copy">
              <strong>{displayName}</strong>
              <span>Caregiver</span>
            </span>
            <button
              aria-label="Log out"
              className="logout-button"
              onClick={logout}
              type="button"
            >
              <LogOut aria-hidden="true" size={16} />
              <span>Log out</span>
            </button>
          </div>
        </header>
        <div className="app-shell-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export default AppShell;
