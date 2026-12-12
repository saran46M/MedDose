
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { LogOut } from "lucide-react";
import { useState } from "react";
import {
  LayoutDashboard,
  Users,
  Pill,
  ClipboardList,
  Bell,
  ChartNoAxesCombined,
  Settings,
  Search,
  Menu,
  HeartPulse,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Plus,
  ChevronDown,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import "../App.css";

const navigation = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Patients", icon: Users },
  { name: "Medications", icon: Pill },
  { name: "Dose Tracking", icon: ClipboardList },
  { name: "Refill Alerts", icon: Bell },
  { name: "Analytics", icon: ChartNoAxesCombined },
];

const weeklyData = [
  { day: "Mon", rate: 78 },
  { day: "Tue", rate: 85 },
  { day: "Wed", rate: 72 },
  { day: "Thu", rate: 90 },
  { day: "Fri", rate: 84 },
  { day: "Sat", rate: 95 },
  { day: "Sun", rate: 88 },
];

function Dashboard() {
  const [activePage, setActivePage] = useState("Dashboard");
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  

  return (
    <div className="app-layout">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-icon"><HeartPulse size={25} /></div>
          <span>MedDose</span>
        </div>

        <p className="nav-heading">MAIN MENU</p>

        <nav className="nav-menu">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.name}
                className={`nav-item ${activePage === item.name ? "active" : ""}`}
                onClick={() => {
                setMenuOpen(false);

                if (item.name === "Patients") {
                    navigate("/patients");
                } else {
                    setActivePage(item.name);
                }
                }}
              >
                <Icon size={19} />
                <span>{item.name}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <button className="nav-item">
            <Settings size={19} />
            <span>Settings</span>
          </button>
          <div className="help-card">
            <HeartPulse size={24} />
            <strong>Care made simpler.</strong>
            <p>Keep track of every dose and refill.</p>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)}>
            <Menu />
          </button>
          <div className="breadcrumb">Pages / <strong>{activePage}</strong></div>
          <div className="topbar-right">
            <div className="search-box">
              <Search size={17} />
              <input placeholder="Search..." />
            </div>
            <button className="notification-button">
              <Bell size={20} />
              <span className="notification-dot"></span>
            </button>
            <div className="profile">
            <div className="avatar">
                {user?.name?.charAt(0)?.toUpperCase() || "C"}
            </div>

            <div className="profile-info">
                <strong>{user?.name || "Caregiver"}</strong>
                <span>Caregiver</span>
            </div>

            <button
            className="logout-button"
            onClick={() => {
                logout();
                navigate("/login", { replace: true });
            }}
            >
            <LogOut size={16} />
            <span>Logout</span>
            </button>
            </div>
          </div>
        </header>

        <section className="page-content">
          {activePage === "Patients" ? (
            <Patients />
          ):(
            <>
            <div className="welcome-row">
              <div>
                <p className="date-label">YOUR HEALTHCARE OVERVIEW</p>
                <h1>{activePage === "Dashboard" ? "Good morning!" : activePage}</h1>
                <p className="subtitle">
                  {activePage === "Dashboard"
                    ? "Here's what's happening with your patients today."
                    : `Manage and monitor ${activePage.toLowerCase()} in MedDose.`}
                </p>
              </div>
              <button className="primary-button">
                <Plus size={18} /> Add New
              </button>
            </div>

            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-top">
                  <span>Total Patients</span>
                  <div className="stat-icon purple"><Users /></div>
                </div>
                <h2>12</h2>
                <p className="stat-note">Patients under your care</p>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  <span>Active Medications</span>
                  <div className="stat-icon blue"><Pill /></div>
                </div>
                <h2>28</h2>
                <p className="stat-note">Across all patients</p>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  <span>Doses Taken Today</span>
                  <div className="stat-icon green"><CheckCircle2 /></div>
                </div>
                <h2>18 <small>/ 24</small></h2>
                <p className="stat-note positive">75% of today's doses</p>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  <span>Refill Alerts</span>
                  <div className="stat-icon orange"><AlertTriangle /></div>
                </div>
                <h2>3</h2>
                <p className="stat-note warning">Medicines running low</p>
              </div>
            </div>

            <div className="dashboard-grid">
              <section className="panel adherence-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Medication Adherence</h3>
                    <p>Weekly patient dose completion</p>
                  </div>
                  <span className="period-label">Last 7 days <ChevronDown size={15} /></span>
                </div>

                <div className="chart-summary">
                  <strong>84.6%</strong>
                  <span className="positive">Weekly average</span>
                </div>

                <div className="chart-container">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={weeklyData}>
                      <defs>
                        <linearGradient id="adherenceFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#6558e8" stopOpacity={0.22} />
                          <stop offset="100%" stopColor="#6558e8" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f5" />
                      <XAxis dataKey="day" axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="rate"
                        stroke="#6558e8"
                        strokeWidth={3}
                        fill="url(#adherenceFill)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
            </section>

            <section className="panel alerts-panel">
              <div className="panel-heading">
                <div>
                  <h3>Refill Alerts</h3>
                  <p>Medicines that need attention</p>
                </div>
                <button className="text-button" onClick={() => setActivePage("Refill Alerts")}>
                  View all
                </button>
              </div>

              <div className="alert-item">
                <div className="medicine-icon"><Pill /></div>
                <div className="alert-details">
                  <strong>Metformin 500mg</strong>
                  <span>Patient: Arun Kumar</span>
                  <small>4 tablets remaining</small>
                </div>
                <span className="low-stock">Low</span>
              </div>

              <div className="alert-item">
                <div className="medicine-icon"><Pill /></div>
                <div className="alert-details">
                  <strong>Amlodipine 5mg</strong>
                  <span>Patient: Priya</span>
                  <small>2 tablets remaining</small>
                </div>
                <span className="low-stock">Low</span>
              </div>

              <div className="alert-item">
                <div className="medicine-icon"><Pill /></div>
                <div className="alert-details">
                  <strong>Vitamin D3</strong>
                  <span>Patient: Ravi</span>
                  <small>3 capsules remaining</small>
                </div>
                <span className="low-stock">Low</span>
              </div>
            </section>
          </div>

          <section className="panel medication-panel">
            <div className="panel-heading">
              <div>
                <h3>Today's Medication Schedule</h3>
                <p>Track scheduled doses for your patients</p>
              </div>
              <button className="text-button" onClick={() => setActivePage("Dose Tracking")}>
                View schedule
              </button>
            </div>

            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Medication</th>
                    <th>Schedule</th>
                    <th>Dosage</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Arun Kumar</strong></td>
                    <td>Metformin</td>
                    <td><Clock size={14} /> Morning</td>
                    <td>500 mg</td>
                    <td><span className="status taken">Taken</span></td>
                  </tr>
                  <tr>
                    <td><strong>Priya</strong></td>
                    <td>Amlodipine</td>
                    <td><Clock size={14} /> Afternoon</td>
                    <td>5 mg</td>
                    <td><span className="status pending">Pending</span></td>
                  </tr>
                  <tr>
                    <td><strong>Ravi</strong></td>
                    <td>Vitamin D3</td>
                    <td><Clock size={14} /> Night</td>
                    <td>1 capsule</td>
                    <td><span className="status pending">Pending</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
          </>
          )}
        </section>
      </main>
    </div>
  );
}

export default Dashboard;