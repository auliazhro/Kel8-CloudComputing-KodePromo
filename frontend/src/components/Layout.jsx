import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Activity, BadgePercent, ChartNoAxesCombined, CircleCheck, Menu, X } from "lucide-react";
import { healthApi } from "../lib/api.js";
import { Toast } from "./ui.jsx";

const navigation = [
  { to: "/", label: "Dashboard", icon: ChartNoAxesCombined, end: true },
  { to: "/campaigns", label: "Campaign", icon: Activity },
  { to: "/vouchers", label: "Voucher", icon: BadgePercent },
  { to: "/validate", label: "Validate & Redeem", icon: CircleCheck },
  { to: "/api-status", label: "API Status", icon: Activity },
];

const pageNames = {
  "/": "Dashboard",
  "/campaigns": "Campaign",
  "/vouchers": "Voucher",
  "/validate": "Validate & Redeem",
  "/api-status": "API Status",
};

function Sidebar({ open, onClose }) {
  return (
    <>
      {open && <button className="mobile-scrim" onClick={onClose} aria-label="Tutup navigasi" />}
      <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
        <div className="brand">
          <span className="brand-mark"><span /></span>
          <span className="brand-name">kode<span>promo</span></span>
          <button className="icon-button mobile-close" onClick={onClose} aria-label="Tutup navigasi"><X size={19} /></button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Navigasi utama">
          {navigation.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={onClose} className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`}>
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {label === "Validate & Redeem" && <span className="nav-indicator" />}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span className="note-kicker">CAMPAIGN STUDIO</span>
            <p>One place to make every offer count.</p>
          </div>
          <div className="sidebar-footer"><span className="footer-dot" /> KodePromo API workspace</div>
        </div>
      </aside>
    </>
  );
}

export default function Layout({ toast, onDismissToast, apiStatus, setApiStatus }) {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const pageName = pageNames[location.pathname] || "KodePromo";

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const { data } = await healthApi.check();
        if (active) setApiStatus({ connected: true, data, checkedAt: new Date() });
      } catch {
        if (active) setApiStatus({ connected: false, data: null, checkedAt: new Date() });
      }
    };
    check();
    const timer = window.setInterval(check, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [setApiStatus]);

  return (
    <div className="app-shell">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="main-shell">
        <header className="topbar">
          <button className="icon-button menu-toggle" onClick={() => setMenuOpen(true)} aria-label="Buka navigasi"><Menu size={21} /></button>
          <div className="breadcrumbs"><span>Workspace</span><span className="breadcrumb-slash">/</span><strong>{pageName}</strong></div>
          <div className="topbar-right">
            <div className={`connection-pill ${apiStatus.connected ? "connected" : "disconnected"}`}>
              <span className="connection-dot" />
              <span>{apiStatus.connected ? "API connected" : "API offline"}</span>
            </div>
            <div className="admin-chip"><span className="admin-avatar">K</span><span>Operator</span></div>
          </div>
        </header>
        <main className="main-content"><Outlet /></main>
      </div>
      <Toast toast={toast} onDismiss={onDismissToast} />
    </div>
  );
}
