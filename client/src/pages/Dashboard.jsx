
import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCircle2,
  ClipboardList,
  Clock,
  LoaderCircle,
  PackageCheck,
  Pill,
  Plus,
  RefreshCw,
  UserPlus,
  Users,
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
import api from "../services/api";

const getLocalDateString = (date = new Date()) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, "0"),
  String(date.getDate()).padStart(2, "0"),
].join("-");

const shiftDate = (dateString, days) => {
  const date = new Date(`${dateString}T12:00:00`);
  date.setDate(date.getDate() + days);
  return getLocalDateString(date);
};

const formatDate = (dateString) => {
  const date = new Date(`${dateString}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? dateString
    : date.toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      });
};

const formatShortDate = (dateString) => {
  const date = new Date(`${dateString}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? dateString
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

const formatRate = (rate) => rate == null ? "—" : `${rate}%`;

const getDosage = (medication) => {
  if (medication.dosageAmount != null && medication.dosageUnit) {
    return `${medication.dosageAmount} ${medication.dosageUnit}`;
  }
  return medication.dosage || "Not provided";
};

const getRequestError = (result, fallback) =>
  result.status === "rejected"
    ? result.reason?.response?.data?.message ||
      result.reason?.message ||
      fallback
    : fallback;

const isValidAnalyticsResponse = (data) =>
  data?.overview &&
  Array.isArray(data.weekly?.days) &&
  Array.isArray(data.patients);

function Dashboard() {
  const [dashboardResult, setDashboardResult] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const navigate = useNavigate();
  const today = getLocalDateString();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const requestKey = `${today}|${timeZone}|${reloadKey}`;
  const currentResult = dashboardResult?.key === requestKey;
  const dashboard = currentResult ? dashboardResult.data : null;
  const loading = !currentResult;
  const analyticsResult = dashboard?.analytics;
  const scheduleResult = dashboard?.schedule;
  const refillResult = dashboard?.refills;
  const historyResult = dashboard?.history;
  const report = analyticsResult?.data;
  const todayDoses = scheduleResult?.data?.doses || [];
  const refillAlerts = refillResult?.data?.alerts || [];
  const recentRefills = historyResult?.data?.refills || [];
  const doseCounts = todayDoses.reduce(
    (counts, dose) => {
      if (dose.status === "Taken") {
        counts.taken += 1;
      } else if (dose.status === "Pending") {
        counts.pending += 1;
      } else if (dose.status === "Missed" || dose.status === "Skipped") {
        counts.missed += 1;
      }
      return counts;
    },
    { taken: 0, pending: 0, missed: 0 }
  );
  const trendDays = report?.weekly?.days || [];
  const weeklySummary = report?.weekly?.summary;
  const dashboardErrors = [
    analyticsResult?.error,
    scheduleResult?.error,
    refillResult?.error,
    historyResult?.error,
  ].filter(Boolean);
  const chartData = trendDays.map((day) => ({
    ...day,
    rate: day.scheduled
      ? Math.round((day.taken / day.scheduled) * 100)
      : null,
  }));
  const scheduleWarnings = scheduleResult?.data?.warnings || [];

  useEffect(() => {
    let active = true;
    const startDate = shiftDate(today, -6);
    const requests = Promise.allSettled([
      api.get("/analytics/report", {
        params: { startDate, endDate: today, timeZone },
      }),
      api.get("/doses/today-schedule", {
        params: { date: today, timeZone },
      }),
      api.get("/refills"),
      api.get("/refills/history"),
    ]);

    requests.then(([analyticsResponse, scheduleResponse, refillsResponse, historyResponse]) => {
      if (!active) {
        return;
      }

      const readResponse = (result, isValid, fallback) => {
        if (result.status === "rejected") {
          return {
            data: null,
            error: getRequestError(result, fallback),
          };
        }
        const data = result.value.data;
        if (!isValid(data)) {
          return { data: null, error: fallback };
        }
        return { data, error: "" };
      };

      setDashboardResult({
        key: requestKey,
        data: {
          analytics: readResponse(
            analyticsResponse,
            (data) => data?.success && isValidAnalyticsResponse(data),
            "Unable to load adherence summary."
          ),
          schedule: readResponse(
            scheduleResponse,
            (data) => data?.success && Array.isArray(data.doses),
            "The medication schedule response was invalid."
          ),
          refills: readResponse(
            refillsResponse,
            (data) => data?.success && Array.isArray(data.alerts),
            "The refill alert response was invalid."
          ),
          history: readResponse(
            historyResponse,
            (data) => data?.success && Array.isArray(data.refills),
            "The refill history response was invalid."
          ),
        },
      });
    });

    return () => {
      active = false;
    };
  }, [requestKey, timeZone, today]);

  return (
    <main className="page-content">
          <div className="welcome-row">
            <div>
              <p className="date-label">CAREGIVER OVERVIEW · {formatDate(today)}</p>
              <h1>Good morning!</h1>
              <p className="subtitle">
                A current summary of patients, doses, and medication stock.
              </p>
            </div>
            <button
              className="primary-button"
              onClick={() => navigate("/patients")}
              type="button"
            >
              <Plus size={18} /> Add Patient
            </button>
          </div>

          <section aria-label="Quick actions" className="quick-actions">
            <button type="button" onClick={() => navigate("/patients")}>
              <span className="quick-action-icon purple"><UserPlus size={18} /></span>
              <span>Add Patient</span><ArrowRight size={15} />
            </button>
            <button type="button" onClick={() => navigate("/medications")}>
              <span className="quick-action-icon blue"><Pill size={18} /></span>
              <span>Add Medication</span><ArrowRight size={15} />
            </button>
            <button type="button" onClick={() => navigate("/doses")}>
              <span className="quick-action-icon green"><ClipboardList size={18} /></span>
              <span>Record Dose</span><ArrowRight size={15} />
            </button>
            <button type="button" onClick={() => navigate("/refills")}>
              <span className="quick-action-icon orange"><PackageCheck size={18} /></span>
              <span>Manage Refills</span><ArrowRight size={15} />
            </button>
            <button type="button" onClick={() => navigate("/analytics")}>
              <span className="quick-action-icon purple"><ChartNoAxesCombined size={18} /></span>
              <span>View Analytics</span><ArrowRight size={15} />
            </button>
          </section>

          {dashboardErrors.length > 0 && (
            <div className="dashboard-error" role="alert">
              <AlertCircle size={17} />
              <span>Some dashboard information could not be loaded.</span>
              <button
                type="button"
                onClick={() => setReloadKey((current) => current + 1)}
              >
                <RefreshCw size={14} /> Retry
              </button>
            </div>
          )}

          <div className="dashboard-stats-grid">
            <article className="stat-card">
              <div className="stat-top">
                <span>Total Patients</span>
                <div className="stat-icon purple"><Users /></div>
              </div>
              <h2>{loading ? "—" : report ? report.overview.totalPatients : "—"}</h2>
              <p className="stat-note">Patients under your care</p>
            </article>
            <article className="stat-card">
              <div className="stat-top">
                <span>Active Medications</span>
                <div className="stat-icon blue"><Pill /></div>
              </div>
              <h2>{loading ? "—" : report ? report.overview.activeMedicationCount : "—"}</h2>
              <p className="stat-note">Current active schedules</p>
            </article>
            <article className="stat-card">
              <div className="stat-top">
                <span>Today's Scheduled Doses</span>
                <div className="stat-icon purple"><CalendarDays /></div>
              </div>
              <h2>{loading ? "—" : scheduleResult?.data ? todayDoses.length : "—"}</h2>
              <p className="stat-note">Eligible slots for today</p>
            </article>
            <article className="stat-card">
              <div className="stat-top">
                <span>Today's Completed Doses</span>
                <div className="stat-icon green"><CheckCircle2 /></div>
              </div>
              <h2>{loading ? "—" : scheduleResult?.data ? doseCounts.taken : "—"}</h2>
              <p className="stat-note">Recorded as taken</p>
            </article>
            <article className="stat-card">
              <div className="stat-top">
                <span>Pending / Missed Doses</span>
                <div className="stat-icon orange"><AlertTriangle /></div>
              </div>
              <h2>
                {loading
                  ? "—"
                  : scheduleResult?.data
                    ? doseCounts.pending + doseCounts.missed
                    : "—"}
              </h2>
              <p className="stat-note">
                {loading || !scheduleResult?.data
                  ? "Today"
                  : `${doseCounts.pending} pending · ${doseCounts.missed} missed`}
              </p>
            </article>
            <article className="stat-card">
              <div className="stat-top">
                <span>Low-Stock Medications</span>
                <div className="stat-icon orange"><PackageCheck /></div>
              </div>
              <h2>{loading ? "—" : refillResult?.data ? refillAlerts.length : "—"}</h2>
              <p className="stat-note">At or below their stock threshold</p>
            </article>
          </div>

          <div className="dashboard-grid">
            <section className="panel adherence-panel">
              <div className="panel-heading">
                <div>
                  <h3>Medication Adherence</h3>
                  <p>Daily adherence over the last seven days</p>
                </div>
                <button
                  className="text-button"
                  onClick={() => navigate("/analytics")}
                  type="button"
                >
                  Full report
                </button>
              </div>

              {loading ? (
                <div className="dashboard-section-state">
                  <LoaderCircle className="dashboard-spin" size={20} />
                  Loading adherence…
                </div>
              ) : analyticsResult?.error ? (
                <p className="dashboard-inline-error">{analyticsResult.error}</p>
              ) : (
                <>
                  <div className="chart-summary">
                    <strong>{formatRate(weeklySummary?.adherencePercentage)}</strong>
                    <span>
                      {weeklySummary?.taken || 0} taken ·{" "}
                      {weeklySummary?.missed || 0} missed
                    </span>
                  </div>
                  {weeklySummary?.scheduled ? (
                    <div className="chart-container">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData}>
                          <defs>
                            <linearGradient id="dashboardAdherenceFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#6558e8" stopOpacity={0.22} />
                              <stop offset="100%" stopColor="#6558e8" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f5" />
                          <XAxis
                            dataKey="date"
                            tickFormatter={formatShortDate}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis domain={[0, 100]} axisLine={false} tickLine={false} />
                          <Tooltip
                            labelFormatter={(value) => formatDate(value)}
                            formatter={(value) => [`${value}%`, "Adherence"]}
                          />
                          <Area
                            type="monotone"
                            dataKey="rate"
                            stroke="#6558e8"
                            strokeWidth={3}
                            fill="url(#dashboardAdherenceFill)"
                            connectNulls={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="dashboard-section-state">
                      <Activity size={21} />
                      No eligible scheduled doses in the last seven days.
                    </div>
                  )}
                </>
              )}
            </section>

            <section className="panel alerts-panel">
              <div className="panel-heading">
                <div>
                  <h3>Refill Alerts</h3>
                  <p>Medicines that need attention</p>
                </div>
                <button
                  className="text-button"
                  onClick={() => navigate("/refills")}
                  type="button"
                >
                  View all
                </button>
              </div>

              {loading ? (
                <div className="dashboard-section-state">
                  <LoaderCircle className="dashboard-spin" size={20} />
                  Loading refill alerts…
                </div>
              ) : refillResult?.error ? (
                <p className="dashboard-inline-error">{refillResult.error}</p>
              ) : refillAlerts.length === 0 ? (
                <div className="dashboard-section-state">
                  <CheckCircle2 size={21} />
                  No medications currently need a refill.
                </div>
              ) : (
                refillAlerts.slice(0, 4).map((alert) => (
                  <div className="alert-item" key={alert._id}>
                    <div className="medicine-icon"><Pill /></div>
                    <div className="alert-details">
                      <strong>{alert.medicineName}</strong>
                      <span>Patient: {alert.patient?.fullName || "Patient"}</span>
                      <small>
                        {alert.remainingStock} remaining · threshold{" "}
                        {alert.lowStockThreshold}
                      </small>
                      <span className="refill-workflow-label">
                        {alert.refillStatus === "refill-ordered"
                          ? "Refill Ordered"
                          : alert.refillStatus === "refill-needed"
                            ? "Refill Needed"
                            : "Low Stock"}
                      </span>
                    </div>
                    <div className="refill-alert-badges">
                      <span className={`low-stock ${alert.isUrgent ? "urgent" : ""}`}>
                        {alert.remainingStock === 0
                          ? "Out of stock"
                          : alert.isUrgent
                            ? "Urgent"
                            : "Low"}
                      </span>
                      {alert.status === "paused" && (
                        <span className="low-stock paused">Paused</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>

          <section className="panel medication-panel">
            <div className="panel-heading">
              <div>
                <h3>Today's Medication Schedule</h3>
                <p>{formatDate(today)} · scheduled slots and recorded status</p>
              </div>
              <button
                className="text-button"
                onClick={() => navigate("/doses")}
                type="button"
              >
                Open Dose Tracking
              </button>
            </div>

            {loading ? (
              <div className="dashboard-section-state">
                <LoaderCircle className="dashboard-spin" size={20} />
                Loading today's schedule…
              </div>
            ) : scheduleResult?.error ? (
              <p className="dashboard-inline-error">{scheduleResult.error}</p>
            ) : (
              <>
                {scheduleWarnings.map((warning) => (
                  <p className="dashboard-warning" key={warning}>
                    <AlertCircle size={15} /> {warning}
                  </p>
                ))}
                {todayDoses.length === 0 ? (
                  <div className="dashboard-section-state dashboard-schedule-empty">
                    <CalendarDays size={22} />
                    <span>No medication doses are scheduled for today.</span>
                    {report?.overview?.totalPatients === 0 && (
                      <button
                        className="text-button"
                        onClick={() => navigate("/patients")}
                        type="button"
                      >
                        Add a patient
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="table-wrapper dashboard-schedule-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Patient</th>
                          <th>Medication</th>
                          <th>Scheduled time</th>
                          <th>Dosage</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {todayDoses.map((dose) => (
                          <tr
                            key={`${dose.medication._id}-${dose.scheduledDate}-${dose.timeSlot}`}
                          >
                            <td><strong>{dose.patient?.fullName || "Patient"}</strong></td>
                            <td>{dose.medication.medicineName}</td>
                            <td><Clock size={14} /> {dose.timeSlot}</td>
                            <td>{getDosage(dose.medication)}</td>
                            <td>
                              <span className={`status ${dose.status.toLowerCase()}`}>
                                {dose.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </section>

          <section className="panel recent-activity-panel">
            <div className="panel-heading">
              <div>
                <h3>Recent Refill Activity</h3>
                <p>Latest refill records from your caregiver account</p>
              </div>
              <button
                className="text-button"
                onClick={() => navigate("/refills")}
                type="button"
              >
                Refill history
              </button>
            </div>
            {loading ? (
              <div className="dashboard-section-state">
                <LoaderCircle className="dashboard-spin" size={20} />
                Loading recent refills…
              </div>
            ) : historyResult?.error ? (
              <p className="dashboard-inline-error">{historyResult.error}</p>
            ) : recentRefills.length === 0 ? (
              <div className="dashboard-section-state">
                No refill records have been recorded yet.
              </div>
            ) : (
              recentRefills.slice(0, 4).map((refill) => (
                <div className="recent-activity-item" key={refill._id}>
                  <span className="recent-activity-icon"><PackageCheck size={17} /></span>
                  <div>
                    <strong>{refill.medication?.medicineName || "Medication"} refill recorded</strong>
                    <span>
                      {refill.patient?.fullName || "Patient"} ·{" "}
                      {refill.quantityAdded} units added
                    </span>
                  </div>
                  <time dateTime={refill.refillDate}>
                    {refill.refillDate
                      ? new Date(refill.refillDate).toLocaleString()
                      : "Time unavailable"}
                  </time>
                </div>
              ))
            )}
          </section>
    </main>
  );
}

export default Dashboard;