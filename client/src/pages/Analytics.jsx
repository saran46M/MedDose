import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  LoaderCircle,
  PackageCheck,
  Pill,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api from "../services/api";
import "./Analytics.css";

const MAX_REPORT_DAYS = 366;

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
  if (!dateString) {
    return "Not available";
  }
  const date = new Date(`${dateString}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? dateString
    : date.toLocaleDateString(undefined, {
        month: "short",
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

const formatRate = (rate) =>
  rate == null ? "—" : `${rate}%`;

const getInitialStartDate = () => shiftDate(getLocalDateString(), -6);

function Analytics() {
  const navigate = useNavigate();
  const today = getLocalDateString();
  const [preset, setPreset] = useState("7");
  const [startDate, setStartDate] = useState(getInitialStartDate);
  const [endDate, setEndDate] = useState(today);
  const [retryKey, setRetryKey] = useState(0);
  const [loadResult, setLoadResult] = useState(null);
  const timeZone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const rangeDayCount =
    startDate && endDate
      ? (Date.parse(`${endDate}T00:00:00.000Z`) -
          Date.parse(`${startDate}T00:00:00.000Z`)) /
          86400000 +
        1
      : 0;
  const invalidDateRange =
    !startDate ||
    !endDate ||
    startDate > endDate ||
    endDate > today ||
    rangeDayCount > MAX_REPORT_DAYS;
  const requestKey = `${startDate}|${endDate}|${timeZone}|${retryKey}`;
  const currentResult = loadResult?.key === requestKey;
  const report = currentResult ? loadResult.report : null;
  const error = currentResult ? loadResult.error : "";
  const loading = !invalidDateRange && !currentResult;

  useEffect(() => {
    if (invalidDateRange) {
      return undefined;
    }

    let active = true;
    api.get("/analytics/report", {
      params: { startDate, endDate, timeZone },
    })
      .then((response) => {
        if (
          !response.data.overview ||
          !Array.isArray(response.data.daily) ||
          !Array.isArray(response.data.patients) ||
          !Array.isArray(response.data.medications)
        ) {
          throw new Error("The analytics response was invalid.");
        }
        if (active) {
          setLoadResult({
            key: requestKey,
            report: response.data,
            error: "",
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          setLoadResult({
            key: requestKey,
            report: null,
            error:
              requestError.response?.data?.message ||
              requestError.message ||
              "Unable to load analytics.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [endDate, invalidDateRange, requestKey, startDate, timeZone]);

  const selectPreset = (value) => {
    setPreset(value);
    if (value !== "custom") {
      const days = Number(value);
      setStartDate(shiftDate(today, -(days - 1)));
      setEndDate(today);
    }
  };

  const changeStartDate = (value) => {
    setPreset("custom");
    setStartDate(value);
  };

  const changeEndDate = (value) => {
    setPreset("custom");
    setEndDate(value);
  };

  const overview = report?.overview;
  const daily = report?.daily || [];
  const weekly = report?.weekly;
  const refills = report?.refills;

  return (
    <main className="analytics-page">
      <header className="analytics-heading">
        <div>
          <p className="analytics-eyebrow">MEDDOSE REPORTING</p>
          <h1>Analytics &amp; Reports</h1>
          <p>Review dose adherence and refill activity for your patients.</p>
        </div>
        <button
          className="analytics-secondary-button"
          onClick={() => navigate("/dashboard")}
          type="button"
        >
          <ArrowLeft size={16} /> Dashboard
        </button>
      </header>

      <section className="analytics-panel analytics-filter-panel">
        <div>
          <h2><CalendarDays size={18} /> Reporting period</h2>
          <p>
            {formatDate(startDate)} – {formatDate(endDate)}
          </p>
        </div>
        <div className="analytics-filters">
          <label className="analytics-field">
            <span>Range</span>
            <select
              onChange={(event) => selectPreset(event.target.value)}
              value={preset}
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="custom">Custom range</option>
            </select>
          </label>
          <label className="analytics-field">
            <span>Start date</span>
            <input
              max={endDate || today}
              onChange={(event) => changeStartDate(event.target.value)}
              type="date"
              value={startDate}
            />
          </label>
          <label className="analytics-field">
            <span>End date</span>
            <input
              max={today}
              min={startDate || undefined}
              onChange={(event) => changeEndDate(event.target.value)}
              type="date"
              value={endDate}
            />
          </label>
        </div>
      </section>

      {invalidDateRange && (
        <div className="analytics-message analytics-error" role="alert">
          <AlertCircle size={17} />
          Choose a valid date range of 366 days or fewer ending today or earlier.
        </div>
      )}

      {error && (
        <div className="analytics-message analytics-error" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
          <button
            className="analytics-text-button"
            onClick={() => setRetryKey((current) => current + 1)}
            type="button"
          >
            Retry
          </button>
        </div>
      )}

      {loading && (
        <div className="analytics-state" role="status">
          <LoaderCircle className="analytics-spin" size={25} />
          <span>Loading analytics…</span>
        </div>
      )}

      {report && (
        <>
          <section aria-label="Analytics overview" className="analytics-overview">
            <article className="analytics-stat-card">
              <span>Total patients</span>
              <div><Users size={19} /><strong>{overview.totalPatients}</strong></div>
            </article>
            <article className="analytics-stat-card">
              <span>Active medications</span>
              <div><Pill size={19} /><strong>{overview.activeMedicationCount}</strong></div>
            </article>
            <article className="analytics-stat-card">
              <span>Scheduled doses</span>
              <div><CalendarDays size={19} /><strong>{overview.totalScheduledDoses}</strong></div>
            </article>
            <article className="analytics-stat-card">
              <span>Taken doses</span>
              <div><CheckCircle2 size={19} /><strong>{overview.totalTakenDoses}</strong></div>
            </article>
            <article className="analytics-stat-card">
              <span>Missed doses</span>
              <div><ClipboardList size={19} /><strong>{overview.totalMissedDoses}</strong></div>
            </article>
            <article className="analytics-stat-card">
              <span>Overall adherence</span>
              <div><TrendingUp size={19} /><strong>{formatRate(overview.overallAdherencePercentage)}</strong></div>
            </article>
          </section>

          <section className="analytics-panel">
            <div className="analytics-section-heading">
              <div>
                <h2>Dose adherence trend</h2>
                <p>Scheduled, taken, and missed doses by calendar day.</p>
              </div>
              <span className="analytics-period-badge">
                {formatDate(startDate)} – {formatDate(endDate)}
              </span>
            </div>
            {daily.length ? (
              <div className="analytics-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={daily} margin={{ top: 10, right: 12, left: -18, bottom: 4 }}>
                    <CartesianGrid stroke="#eef0f5" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="date"
                      interval={Math.max(0, Math.ceil(daily.length / 12) - 1)}
                      tickFormatter={formatShortDate}
                      tick={{ fill: "#85899a", fontSize: 10 }}
                    />
                    <YAxis allowDecimals={false} tick={{ fill: "#85899a", fontSize: 10 }} />
                    <Tooltip
                      labelFormatter={(value) => formatDate(value)}
                      cursor={{ fill: "#f6f5ff" }}
                    />
                    <Legend />
                    <Bar dataKey="scheduled" fill="#9b93f2" name="Scheduled" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="taken" fill="#35ad7b" name="Taken" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="missed" fill="#e58a70" name="Missed" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="analytics-empty">No dates are available for this period.</div>
            )}
          </section>

          <section className="analytics-panel">
            <div className="analytics-section-heading">
              <div>
                <h2>Weekly adherence report</h2>
                <p>Up to the last seven days within the selected period.</p>
              </div>
              <span className="analytics-period-badge">
                {weekly?.summary?.scheduled || 0} scheduled ·{" "}
                {formatRate(weekly?.summary?.adherencePercentage)} adherence
              </span>
            </div>
            <div className="analytics-table-wrap">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Scheduled</th>
                    <th>Taken</th>
                    <th>Missed</th>
                    <th>Adherence</th>
                  </tr>
                </thead>
                <tbody>
                  {(weekly?.days || []).map((day) => (
                    <tr key={day.date}>
                      <td>{formatDate(day.date)}</td>
                      <td>{day.scheduled}</td>
                      <td>{day.taken}</td>
                      <td>{day.missed}</td>
                      <td>{formatRate(day.scheduled ? Math.round((day.taken / day.scheduled) * 100) : null)}</td>
                    </tr>
                  ))}
                  {!weekly?.days?.length && (
                    <tr><td className="analytics-table-empty" colSpan="5">No dose data in this period.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <div className="analytics-detail-grid">
            <section className="analytics-panel">
              <div className="analytics-section-heading">
                <div>
                  <h2>Patient adherence</h2>
                  <p>Patient totals for the selected period.</p>
                </div>
              </div>
              <div className="analytics-table-wrap">
                <table className="analytics-table">
                  <thead>
                    <tr>
                      <th>Patient</th>
                      <th>Active meds</th>
                      <th>Scheduled</th>
                      <th>Taken</th>
                      <th>Missed</th>
                      <th>Adherence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.patients.map((patient) => (
                      <tr key={patient.patientId}>
                        <td>{patient.patientName}</td>
                        <td>{patient.activeMedicationCount}</td>
                        <td>{patient.scheduled}</td>
                        <td>{patient.taken}</td>
                        <td>{patient.missed}</td>
                        <td>{formatRate(patient.adherencePercentage)}</td>
                      </tr>
                    ))}
                    {!report.patients.length && (
                      <tr><td className="analytics-table-empty" colSpan="6">No patients are associated with this account.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="analytics-panel">
              <div className="analytics-section-heading">
                <div>
                  <h2>Medication adherence</h2>
                  <p>Current active medications, ordered by adherence.</p>
                </div>
              </div>
              <div className="analytics-table-wrap">
                <table className="analytics-table">
                  <thead>
                    <tr>
                      <th>Medication</th>
                      <th>Patient</th>
                      <th>Scheduled</th>
                      <th>Taken</th>
                      <th>Missed</th>
                      <th>Adherence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.medications.map((medication) => (
                      <tr key={medication.medicationId}>
                        <td>{medication.medicationName}</td>
                        <td>{medication.patientName}</td>
                        <td>{medication.scheduled}</td>
                        <td>{medication.taken}</td>
                        <td>{medication.missed}</td>
                        <td>{formatRate(medication.adherencePercentage)}</td>
                      </tr>
                    ))}
                    {!report.medications.length && (
                      <tr><td className="analytics-table-empty" colSpan="6">No active medications.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section className="analytics-panel">
            <div className="analytics-section-heading">
              <div>
                <h2><PackageCheck size={18} /> Refill statistics</h2>
                <p>Refill activity during the period and current low-stock count.</p>
              </div>
            </div>
            <div className="analytics-refill-stats">
              <article><span>Refill records</span><strong>{refills.totalRefillRecords}</strong></article>
              <article><span>Units added</span><strong>{refills.totalUnitsAdded}</strong></article>
              <article><span>Current low-stock medications</span><strong>{refills.currentLowStockMedicationCount}</strong></article>
            </div>
            <div className="analytics-chart analytics-refill-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={refills.activity} margin={{ top: 10, right: 12, left: -18, bottom: 4 }}>
                  <CartesianGrid stroke="#eef0f5" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="date"
                    interval={Math.max(0, Math.ceil(refills.activity.length / 12) - 1)}
                    tickFormatter={formatShortDate}
                    tick={{ fill: "#85899a", fontSize: 10 }}
                  />
                  <YAxis allowDecimals={false} tick={{ fill: "#85899a", fontSize: 10 }} />
                  <Tooltip labelFormatter={(value) => formatDate(value)} />
                  <Legend />
                  <Bar dataKey="records" fill="#9b93f2" name="Refills" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="unitsAdded" fill="#35ad7b" name="Units added" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {(report.warnings?.length > 0 || report.limitations?.length > 0) && (
            <section className="analytics-notes">
              {report.warnings?.map((warning) => (
                <p className="analytics-note-warning" key={warning}>
                  <AlertCircle size={15} /> {warning}
                </p>
              ))}
              {report.limitations?.map((limitation) => (
                <p key={limitation}>{limitation}</p>
              ))}
              <p>Adherence = taken doses ÷ eligible scheduled doses. A missing Taken log is derived as missed only after that calendar day ends.</p>
            </section>
          )}
        </>
      )}
    </main>
  );
}

export default Analytics;
