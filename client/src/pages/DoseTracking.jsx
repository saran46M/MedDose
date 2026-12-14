import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  History,
  LoaderCircle,
  Pill,
} from "lucide-react";
import api from "../services/api";
import "./DoseTracking.css";

const getLocalDateString = (date = new Date()) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, "0"),
  String(date.getDate()).padStart(2, "0"),
].join("-");

const getInitialRangeStart = () => {
  const date = new Date();
  date.setDate(date.getDate() - 6);
  return getLocalDateString(date);
};

const formatDate = (value) => {
  if (!value) {
    return "Not available";
  }
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
};

const formatTimestamp = (value) => {
  if (!value) {
    return "Not available";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleString();
};

const getDosage = (medication) => {
  if (medication.dosageAmount != null && medication.dosageUnit) {
    return `${medication.dosageAmount} ${medication.dosageUnit}`;
  }
  return medication.dosage || "Not provided";
};

const statusClass = (status) => status.toLowerCase();

function DoseTracking() {
  const navigate = useNavigate();
  const today = getLocalDateString();
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [patientsLoading, setPatientsLoading] = useState(true);
  const [patientError, setPatientError] = useState("");
  const [todayResult, setTodayResult] = useState(null);
  const [historyResult, setHistoryResult] = useState(null);
  const [startDate, setStartDate] = useState(getInitialRangeStart);
  const [endDate, setEndDate] = useState(today);
  const invalidDateRange =
    !startDate || !endDate || startDate > endDate;
  const [busyDose, setBusyDose] = useState("");
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const todayRequestKey = `${selectedPatientId}|${today}|${reloadKey}`;
  const historyRequestKey =
    `${selectedPatientId}|${startDate}|${endDate}|${reloadKey}`;
  const currentTodayResult = todayResult?.key === todayRequestKey;
  const currentHistoryResult = historyResult?.key === historyRequestKey;
  const todayDoses = currentTodayResult ? todayResult.doses : [];
  const todayLoading = Boolean(selectedPatientId) && !currentTodayResult;
  const todayError = currentTodayResult ? todayResult.error : "";
  const todayWarnings = currentTodayResult ? todayResult.warnings : [];
  const rangeDoses = currentHistoryResult ? historyResult.doses : [];
  const history = currentHistoryResult ? historyResult.history : [];
  const scheduleWarnings = currentHistoryResult
    ? historyResult.warnings
    : [];
  const rangeLoading =
    Boolean(selectedPatientId) &&
    !invalidDateRange &&
    !currentHistoryResult;
  const historyLoading = rangeLoading;
  const historyError = currentHistoryResult ? historyResult.error : "";

  useEffect(() => {
    let active = true;
    api.get("/patients")
      .then((response) => {
        if (!Array.isArray(response.data.patients)) {
          throw new Error("The patient list response was invalid.");
        }
        if (active) {
          setPatients(response.data.patients);
          setSelectedPatientId((current) =>
            current || response.data.patients[0]?._id || ""
          );
          setPatientError("");
        }
      })
      .catch((requestError) => {
        if (active) {
          setPatientError(
            requestError.response?.data?.message ||
            requestError.message ||
            "Unable to load patients."
          );
        }
      })
      .finally(() => {
        if (active) {
          setPatientsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedPatientId) {
      return undefined;
    }

    let active = true;
    api.get(`/doses/schedule/${selectedPatientId}`, {
      params: { startDate: today, endDate: today },
    })
      .then((response) => {
        if (!Array.isArray(response.data.doses)) {
          throw new Error("The medication schedule response was invalid.");
        }
        if (active) {
          setTodayResult({
            key: todayRequestKey,
            doses: response.data.doses,
            warnings: response.data.warnings || [],
            error: "",
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          setTodayResult({
            key: todayRequestKey,
            doses: [],
            warnings: [],
            error:
              requestError.response?.data?.message ||
              requestError.message ||
              "Unable to load today's medication schedule.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [selectedPatientId, today, todayRequestKey]);

  useEffect(() => {
    if (!selectedPatientId) {
      return undefined;
    }

    if (invalidDateRange) {
      return undefined;
    }

    let active = true;
    const params = { startDate, endDate };
    Promise.all([
      api.get(`/doses/schedule/${selectedPatientId}`, { params }),
      api.get(`/doses/history/${selectedPatientId}`, { params }),
    ])
      .then(([scheduleResponse, historyResponse]) => {
        if (
          !Array.isArray(scheduleResponse.data.doses) ||
          !Array.isArray(historyResponse.data.history)
        ) {
          throw new Error("The dose history response was invalid.");
        }
        if (active) {
          setHistoryResult({
            key: historyRequestKey,
            doses: scheduleResponse.data.doses,
            history: historyResponse.data.history,
            warnings: scheduleResponse.data.warnings || [],
            error: "",
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          setHistoryResult({
            key: historyRequestKey,
            doses: [],
            history: [],
            warnings: [],
            error:
              requestError.response?.data?.message ||
              requestError.message ||
              "Unable to load dose history.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [selectedPatientId, startDate, endDate, invalidDateRange, historyRequestKey]);

  const recordDose = async (dose) => {
    const medicationName = dose.medication?.medicineName || "this medication";
    if (
      busyDose ||
      !window.confirm(
        `Confirm that ${medicationName} was taken for the ${dose.timeSlot} slot on ${formatDate(dose.scheduledDate)}?`
      )
    ) {
      return;
    }

    const doseKey = `${dose.medication._id}-${dose.scheduledDate}-${dose.timeSlot}`;
    try {
      setBusyDose(doseKey);
      setActionError("");
      setSuccess("");
      const response = await api.post("/doses/record", {
        medicationId: dose.medication._id,
        scheduledDate: dose.scheduledDate,
        timeSlot: dose.timeSlot,
      });
      setSuccess(response.data.message || "Dose recorded successfully.");
      setReloadKey((current) => current + 1);
    } catch (requestError) {
      setActionError(
        requestError.response?.data?.message ||
        "Unable to record this dose. Please try again."
      );
    } finally {
      setBusyDose("");
    }
  };

  const missedDoses = rangeDoses.filter(
    (dose) => dose.scheduledDate < today && dose.status === "Pending"
  );
  const selectedPatient = patients.find(
    (patient) => patient._id === selectedPatientId
  );

  return (
    <main className="dose-page">
      <header className="dose-heading">
        <div>
          <div className="dose-eyebrow">DOSE TRACKING</div>
          <h1>Dose Tracking</h1>
          <p>Review scheduled doses and record doses confirmed as taken.</p>
        </div>
        <button
          className="dose-secondary-button"
          type="button"
          onClick={() => navigate("/dashboard")}
        >
          <ArrowLeft size={16} /> Dashboard
        </button>
      </header>

      {actionError && (
        <div className="dose-message dose-error" role="alert">
          <AlertCircle size={17} /> {actionError}
        </div>
      )}
      {success && (
        <div className="dose-message dose-success" role="status">
          <CheckCircle2 size={17} /> {success}
        </div>
      )}

      <section className="dose-panel dose-controls">
        <label className="dose-field">
          Patient
          <select
            value={selectedPatientId}
            onChange={(event) => {
              setSelectedPatientId(event.target.value);
              setActionError("");
              setSuccess("");
            }}
            disabled={patientsLoading || patients.length === 0}
          >
            <option value="">Select a patient</option>
            {patients.map((patient) => (
              <option key={patient._id} value={patient._id}>
                {patient.fullName}
              </option>
            ))}
          </select>
        </label>
        <div className="dose-filter-range">
          <label className="dose-field">
            History from
            <input
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)}
              disabled={!selectedPatientId}
            />
          </label>
          <label className="dose-field">
            Through
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              max={today}
              onChange={(event) => setEndDate(event.target.value)}
              disabled={!selectedPatientId}
            />
          </label>
        </div>
      </section>

      {patientsLoading ? (
        <div className="dose-state">
          <LoaderCircle className="dose-spin" size={25} />
          <p>Loading patients...</p>
        </div>
      ) : patientError ? (
        <div className="dose-state dose-error-text">
          <AlertCircle size={22} />
          <h2>Unable to load patients</h2>
          <p>{patientError}</p>
        </div>
      ) : patients.length === 0 ? (
        <div className="dose-state">
          <Pill size={25} />
          <h2>No patients yet</h2>
          <p>Add a patient before tracking medication doses.</p>
          <button
            className="dose-primary-button"
            type="button"
            onClick={() => navigate("/patients")}
          >
            Manage patients
          </button>
        </div>
      ) : selectedPatient ? (
        <>
          <section className="dose-panel dose-schedule-panel">
            <div className="dose-section-heading">
              <div>
                <h2>Today's medication schedule</h2>
                <p>
                  {selectedPatient.fullName} · {formatDate(today)}
                </p>
              </div>
              <span className="dose-date-label">
                <CalendarDays size={15} /> Today
              </span>
            </div>

            {todayLoading ? (
              <div className="dose-state compact">
                <LoaderCircle className="dose-spin" size={23} />
                <p>Loading today's schedule...</p>
              </div>
            ) : todayError ? (
              <div className="dose-inline-error" role="alert">
                <AlertCircle size={17} /> {todayError}
              </div>
            ) : todayDoses.length === 0 ? (
              <div className="dose-state compact">
                <ClipboardCheck size={24} />
                <h3>No doses scheduled today</h3>
                <p>No active medication slots are scheduled for this patient today.</p>
              </div>
            ) : (
              <div className="dose-table-wrap">
                <table className="dose-table">
                  <thead>
                    <tr>
                      <th>MEDICATION</th>
                      <th>DOSAGE</th>
                      <th>TIME SLOT</th>
                      <th>STATUS</th>
                      <th>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {todayDoses.map((dose) => {
                      const doseKey = `${dose.medication._id}-${dose.scheduledDate}-${dose.timeSlot}`;
                      return (
                        <tr key={doseKey}>
                          <td>
                            <span className="dose-medication-name">
                              <span className="dose-icon"><Pill size={16} /></span>
                              {dose.medication.medicineName}
                            </span>
                          </td>
                          <td>{getDosage(dose.medication)}</td>
                          <td>
                            <span className="dose-time">
                              <Clock3 size={15} /> {dose.timeSlot}
                            </span>
                          </td>
                          <td>
                            <span className={`dose-status ${statusClass(dose.status)}`}>
                              {dose.status}
                            </span>
                          </td>
                          <td>
                            {dose.status === "Pending" ? (
                              <button
                                className="dose-primary-button dose-record-button"
                                type="button"
                                onClick={() => recordDose(dose)}
                                disabled={Boolean(busyDose)}
                              >
                                {busyDose === doseKey
                                  ? <><LoaderCircle className="dose-spin" size={15} /> Recording</>
                                  : "Record taken"}
                              </button>
                            ) : (
                              <span className="dose-recorded-time">
                                {dose.recordedAt ? formatTimestamp(dose.recordedAt) : "Recorded"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {[...new Set([...todayWarnings, ...scheduleWarnings])].length > 0 && (
            <div className="dose-message dose-warning">
              <AlertCircle size={17} />{" "}
              {[...new Set([...todayWarnings, ...scheduleWarnings])].join(" ")}
            </div>
          )}

          <section className="dose-panel dose-missed-panel">
            <div className="dose-section-heading">
              <div>
                <h2>Missed doses</h2>
                <p>Unrecorded scheduled slots from the selected date range.</p>
              </div>
              <span className="dose-count">{missedDoses.length}</span>
            </div>
            {invalidDateRange ? (
              <div className="dose-inline-error" role="alert">
                <AlertCircle size={17} /> Select a valid date range.
              </div>
            ) : rangeLoading ? (
              <div className="dose-state compact">
                <LoaderCircle className="dose-spin" size={23} />
                <p>Checking scheduled doses...</p>
              </div>
            ) : historyError ? (
              <div className="dose-inline-error" role="alert">
                <AlertCircle size={17} /> {historyError}
              </div>
            ) : missedDoses.length === 0 ? (
              <div className="dose-empty-note">
                <CheckCircle2 size={18} />
                No missed doses in this date range.
              </div>
            ) : (
              <div className="dose-missed-list">
                {missedDoses.map((dose) => (
                  <div
                    className="dose-missed-item"
                    key={`${dose.medication._id}-${dose.scheduledDate}-${dose.timeSlot}`}
                  >
                    <div>
                      <strong>{dose.medication.medicineName}</strong>
                      <span>
                        {formatDate(dose.scheduledDate)} · {dose.timeSlot}
                      </span>
                    </div>
                    <span className="dose-status missed">Missed</span>
                  </div>
                ))}
              </div>
            )}
            <p className="dose-rule-note">
              A scheduled slot is shown as missed after its scheduled date ends
              in the caregiver's local calendar. This is display-only; no missed
              dose record is created automatically.
            </p>
          </section>

          <section className="dose-panel dose-history-panel">
            <div className="dose-section-heading">
              <div>
                <h2><History size={19} /> Dose history</h2>
                <p>Recorded doses for {selectedPatient.fullName}.</p>
              </div>
              <span className="dose-count">{history.length}</span>
            </div>
            {invalidDateRange ? (
              <div className="dose-inline-error" role="alert">
                <AlertCircle size={17} /> Select a valid date range.
              </div>
            ) : historyLoading ? (
              <div className="dose-state compact">
                <LoaderCircle className="dose-spin" size={23} />
                <p>Loading dose history...</p>
              </div>
            ) : historyError ? (
              <div className="dose-inline-error" role="alert">
                <AlertCircle size={17} /> {historyError}
              </div>
            ) : history.length === 0 ? (
              <div className="dose-state compact">
                <History size={23} />
                <h3>No dose history in this range</h3>
                <p>Recorded doses will appear here.</p>
              </div>
            ) : (
              <div className="dose-table-wrap">
                <table className="dose-table dose-history-table">
                  <thead>
                    <tr>
                      <th>MEDICATION</th>
                      <th>SCHEDULED DATE</th>
                      <th>TIME SLOT</th>
                      <th>STATUS</th>
                      <th>RECORDED AT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((item) => (
                      <tr key={item._id}>
                        <td>{item.medication?.medicineName || "Medication record retained"}</td>
                        <td>{formatDate(item.scheduledDate)}</td>
                        <td>{item.timeSlot}</td>
                        <td>
                          <span className={`dose-status ${statusClass(item.status)}`}>
                            {item.status}
                          </span>
                        </td>
                        <td>{formatTimestamp(item.recordedAt || item.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}

export default DoseTracking;
