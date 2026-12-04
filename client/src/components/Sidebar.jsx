
import { useNavigate, useLocation } from "react-router-dom";

import {
  LayoutDashboard,
  Building2,
  Users,
  CreditCard,
  Wrench,
  FileText,
  BarChart3,
  Settings,
  LogOut,
  Home,
} from "lucide-react";

function Sidebar({ role, onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();

  const landlordLinks = [
    { label: "Overview", icon: LayoutDashboard, path: "/dashboard" },
    { label: "Properties", icon: Building2, path: "/properties" },
    { label: "Tenants", icon: Users, path: "/tenants" },
    { label: "Rent Payments", icon: CreditCard, path: "/rent-payments" },
    { label: "Maintenance", icon: Wrench, path: "/maintenance" },
    { label: "Leases", icon: FileText, path: "/leases" },
    { label: "Reports", icon: BarChart3, path: "/reports" },
  ];

  const tenantLinks = [
    { label: "Overview", icon: LayoutDashboard, path: "/dashboard" },
    { label: "My Property", icon: Home, path: "/my-property" },
    { label: "Rent Payments", icon: CreditCard, path: "/rent-payments" },
    { label: "Maintenance", icon: Wrench, path: "/maintenance" },
    { label: "My Lease", icon: FileText, path: "/leases" },
  ];

  const links = role === "landlord" ? landlordLinks : tenantLinks;

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-icon">
          <Building2 size={22} />
        </div>
        <span>RENTTRACK</span>
      </div>

      <div className="sidebar-section">
        <p className="sidebar-label">MAIN MENU</p>

        <nav className="sidebar-nav">
          {links.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;

            return (
              <button
                key={item.label}
                className={`sidebar-link ${isActive ? "active" : ""}`}
                type="button"
                onClick={() => navigate(item.path)}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="sidebar-bottom">
        <button className="sidebar-link" type="button">
          <Settings size={19} />
          <span>Settings</span>
        </button>

        <button
          className="sidebar-link logout-link"
          type="button"
          onClick={onLogout}
        >
          <LogOut size={19} />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
}

export default Sidebar;
