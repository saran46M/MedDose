import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardPlus,
  LoaderCircle,
  PackageCheck,
  Pill,
  Search,
  X,
} from "lucide-react";
import api from "../services/api";
import "./Refills.css";

const refillStatuses = [
  { value: "low-stock", label: "Low Stock" },
  { value: "refill-needed", label: "Refill Needed" },
  { value: "refill-ordered", label: "Refill Ordered" },
];
const emptyList = [];

const statusLabel = (status) =>
  refillStatuses.find((item) => item.value === status)?.label ||
  (status === "refilled" ? "Refilled" : "Low Stock");

const createRequestId = () =>
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const formatDate = (value) => {
  if (!value) {
    return "Not available";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleString();
};

function Refills() {
  const navigate = useNavigate();
  const [loadResult, setLoadResult] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [patientFilter, setPatientFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [busyMedication, setBusyMedication] = useState("");
  const [refillTarget, setRefillTarget] = useState(null);
  const [quantityAdded, setQuantityAdded] = useState("");
  const [requestId, setRequestId] = useState("");
  const [pendingRefills, setPendingRefills] = useState({});
  const [savingRefill, setSavingRefill] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const requestKey = String(reloadKey);
  const currentResult = loadResult?.key === requestKey;
  const loading = !currentResult;
  const alerts = currentResult ? loadResult.alerts : emptyList;
  const refills = currentResult ? loadResult.refills : emptyList;
  const loadError = currentResult ? loadResult.error : "";

  useEffect(() => {
    let active = true;
    Promise.all([api.get("/refills"), api.get("/refills/history")])
      .then(([alertsResponse, historyResponse]) => {
        if (
          !Array.isArray(alertsResponse.data.alerts) ||
          !Array.isArray(historyResponse.data.refills)
        ) {
          throw new Error("The refill response was invalid.");
        }
        if (active) {
          setLoadResult({
            key: requestKey,
            alerts: alertsResponse.data.alerts,
            refills: historyResponse.data.refills,
            error: "",
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          setLoadResult({
            key: requestKey,
            alerts: [],
            refills: [],
            error:
              requestError.response?.data?.message ||
              requestError.message ||
              "Unable to load refill information.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [requestKey]);

  const patientOptions = useMemo(() => {
    const options = new Map();
    alerts.forEach((alert) => {
      if (alert.patient?._id) {
        options.set(alert.patient._id, alert.patient.fullName);
      }
    });
    refills.forEach((refill) => {
      if (refill.patient?._id) {
        options.set(refill.patient._id, refill.patient.fullName);
      }
    });
    return [...options.entries()].sort((a, b) =>
      String(a[1]).localeCompare(String(b[1]))
    );
  }, [alerts, refills]);

  const filteredAlerts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return alerts.filter((alert) => {
      const matchesPatient =
        patientFilter === "all" || alert.patient?._id === patientFilter;
      const matchesStatus =
        statusFilter === "all" || alert.refillStatus === statusFilter;
      const matchesSearch = [
        alert.medicineName,
        alert.patient?.fullName,
      ].some((value) => String(value || "").toLowerCase().includes(query));
      return matchesPatient && matchesStatus && matchesSearch;
    });
  }, [alerts, patientFilter, search, statusFilter]);

  const filteredRefills = useMemo(() => {
    const query = search.trim().toLowerCase();
    return refills.filter((refill) => {
      const matchesPatient =
        patientFilter === "all" || refill.patient?._id === patientFilter;
      const matchesSearch = [
        refill.medication?.medicineName,
        refill.patient?.fullName,
      ].some((value) => String(value || "").toLowerCase().includes(query));
      return matchesPatient && matchesSearch;
    });
  }, [refills, patientFilter, search]);

  const reload = () => setReloadKey((current) => current + 1);

  const updateStatus = async (alert, nextStatus) => {
    try {
      setBusyMedication(alert._id);
      setError("");
      setSuccess("");
      await api.patch(`/refills/${alert._id}/status`, {
        refillStatus: nextStatus,
      });
      setSuccess(`Refill status changed to ${statusLabel(nextStatus)}.`);
      reload();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
        "Unable to update refill status. Please try again."
      );
    } finally {
      setBusyMedication("");
    }
  };

  const openRefillForm = (alert) => {
    const pending = pendingRefills[alert._id];
    setRefillTarget(alert);
    setQuantityAdded(pending ? String(pending.quantityAdded) : "");
    setRequestId(pending?.requestId || createRequestId());
    setError("");
    setSuccess("");
  };

  const closeRefillForm = () => {
    if (!savingRefill) {
      setRefillTarget(null);
      setQuantityAdded("");
      setRequestId("");
    }
  };

  const recordRefill = async (event) => {
    event.preventDefault();
    const quantity = Number(quantityAdded);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      setError("Enter a positive whole-number refill quantity.");
      return;
    }

    const currentStock = Number(refillTarget.remainingStock);
    const estimatedStock = currentStock + quantity;
    if (
      !window.confirm(
        `Confirm adding ${quantity} units to ${refillTarget.medicineName}? Current stock: ${currentStock}. Estimated stock after refill: ${estimatedStock}.`
      )
    ) {
      return;
    }

    try {
      setSavingRefill(true);
      setError("");
      setSuccess("");
      setPendingRefills((current) => ({
        ...current,
        [refillTarget._id]: { requestId, quantityAdded: quantity },
      }));
      const response = await api.post("/refills", {
        medicationId: refillTarget._id,
        quantityAdded: quantity,
        requestId,
      });
      setSuccess(
        response.data.duplicate
          ? response.data.message
          : `Refill recorded. Stock changed from ${response.data.previousStock} to ${response.data.newStock}.`
      );
      setRefillTarget(null);
      setQuantityAdded("");
      setRequestId("");
      setPendingRefills((current) => {
        const next = { ...current };
        delete next[refillTarget._id];
        return next;
      });
      reload();
    } catch (requestError) {
      if (
        requestError.response?.status >= 400 &&
        requestError.response.status < 500
      ) {
        setPendingRefills((current) => {
          const next = { ...current };
          delete next[refillTarget._id];
          return next;
        });
        setRequestId(createRequestId());
      }
      setError(
        requestError.response?.data?.message ||
        "Unable to record refill. Retry this same request or contact support."
      );
    } finally {
      setSavingRefill(false);
    }
  };

  return (
    <main className="refills-page">
      <header className="refills-heading">
        <div>
          <div className="refills-eyebrow">REFILL MANAGEMENT</div>
          <h1>Refills</h1>
          <p>Review low-stock medications and record caregiver-confirmed refills.</p>
        </div>
        <button
          className="refills-secondary-button"
          type="button"
          onClick={() => navigate("/dashboard")}
        >
          <ArrowLeft size={16} /> Dashboard
        </button>
      </header>

      {error && (
        <div className="refills-message refills-error" role="alert">
          <AlertCircle size={17} /> {error}
        </div>
      )}
      {success && (
        <div className="refills-message refills-success" role="status">
          <CheckCircle2 size={17} /> {success}
        </div>
      )}

      <section className="refills-panel">
        <div className="refills-toolbar">
          <div>
            <h2>Low-stock medications</h2>
            <p>
              Active and paused medications are included. Urgent means out of
              stock or at/below half the refill threshold.
            </p>
          </div>
          <div className="refills-filters">
            <label className="refills-filter">
              <span>Patient</span>
              <select
                value={patientFilter}
                onChange={(event) => setPatientFilter(event.target.value)}
              >
                <option value="all">All patients</option>
                {patientOptions.map(([id, name]) => (
                  <option key={id} value={id}>{name || "Patient"}</option>
                ))}
              </select>
            </label>
            <label className="refills-filter">
              <span>Workflow</span>
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="all">All statuses</option>
                {refillStatuses.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="refills-search">
              <Search size={16} aria-hidden="true" />
              <span className="visually-hidden">Search refills</span>
              <input
                type="search"
                placeholder="Search patient or medication"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          </div>
        </div>

        {loading ? (
          <div className="refills-state">
            <LoaderCircle className="refills-spin" size={25} />
            <p>Loading refill alerts...</p>
          </div>
        ) : loadError ? (
          <div className="refills-state refills-error-text">
            <AlertCircle size={24} />
            <h3>Unable to load refill alerts</h3>
            <p>{loadError}</p>
            <button className="refills-secondary-button" type="button" onClick={reload}>
              Try again
            </button>
          </div>
        ) : alerts.length === 0 ? (
          <div className="refills-state">
            <PackageCheck size={26} />
            <h3>No low-stock medications</h3>
            <p>Active or paused medications at or below their threshold will appear here.</p>
          </div>
        ) : filteredAlerts.length === 0 ? (
          <div className="refills-state">
            <Search size={24} />
            <h3>No matching alerts</h3>
            <p>Change the search or filters to see other refill alerts.</p>
          </div>
        ) : (
          <div className="refills-alert-list">
            {filteredAlerts.map((alert) => (
              <article
                className={`refill-card ${alert.isUrgent ? "urgent" : ""}`}
                key={alert._id}
              >
                <div className="refill-card-main">
                  <span className="refill-med-icon"><Pill size={19} /></span>
                  <div className="refill-med-details">
                    <h3>{alert.medicineName}</h3>
                    <p>{alert.patient?.fullName || "Patient"}</p>
                    {alert.dosage && <small>{alert.dosage}</small>}
                  </div>
                  <div className="refill-card-badges">
                    {alert.isUrgent && (
                      <span className="refill-badge urgent">
                        {alert.remainingStock === 0 ? "Out of stock" : "Urgent"}
                      </span>
                    )}
                    {alert.status === "paused" && (
                      <span className="refill-badge paused">Paused</span>
                    )}
                  </div>
                </div>

                <div className="refill-stock-summary">
                  <div>
                    <span>Remaining stock</span>
                    <strong>{alert.remainingStock}</strong>
                  </div>
                  <div>
                    <span>Refill threshold</span>
                    <strong>{alert.lowStockThreshold}</strong>
                  </div>
                  <div>
                    <span>Workflow status</span>
                    <strong>{statusLabel(alert.refillStatus)}</strong>
                  </div>
                </div>

                <div className="refill-card-actions">
                  <label className="refills-filter refill-status-select">
                    <span>Update status</span>
                    <select
                      value={alert.refillStatus || "low-stock"}
                      onChange={(event) => updateStatus(alert, event.target.value)}
                      disabled={Boolean(busyMedication)}
                    >
                      {refillStatuses.map((status) => (
                        <option key={status.value} value={status.value}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="refills-primary-button"
                    type="button"
                    onClick={() => openRefillForm(alert)}
                    disabled={Boolean(busyMedication) || savingRefill}
                  >
                    <ClipboardPlus size={16} /> Record refill
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="refills-panel refills-history-panel">
        <div className="refills-section-heading">
          <div>
            <h2><PackageCheck size={19} /> Refill history</h2>
            <p>Most recent 100 caregiver-recorded inventory additions.</p>
          </div>
          <span className="refills-count">{filteredRefills.length}</span>
        </div>
        {loading ? (
          <div className="refills-state compact">
            <LoaderCircle className="refills-spin" size={23} />
            <p>Loading refill history...</p>
          </div>
        ) : loadError ? (
          <div className="refills-inline-error" role="alert">{loadError}</div>
        ) : filteredRefills.length === 0 ? (
          <div className="refills-state compact">
            <PackageCheck size={23} />
            <h3>No refill history found</h3>
            <p>Completed refills will be recorded here.</p>
          </div>
        ) : (
          <div className="refills-table-wrap">
            <table className="refills-table">
              <thead>
                <tr>
                  <th>MEDICATION</th>
                  <th>PATIENT</th>
                  <th>PREVIOUS</th>
                  <th>ADDED</th>
                  <th>NEW STOCK</th>
                  <th>REFILLED AT</th>
                  <th>RECORDED BY</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {filteredRefills.map((refill) => (
                  <tr key={refill._id}>
                    <td>{refill.medication?.medicineName || "Medication record retained"}</td>
                    <td>{refill.patient?.fullName || "Patient"}</td>
                    <td>{refill.previousStock}</td>
                    <td>+{refill.quantityAdded}</td>
                    <td>{refill.newStock}</td>
                    <td>{formatDate(refill.refillDate)}</td>
                    <td>{refill.recordedBy?.name || "Caregiver"}</td>
                    <td><span className="refill-history-status">Refilled</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {refillTarget && (
        <div className="refills-modal-overlay" onClick={closeRefillForm}>
          <section
            className="refills-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="refill-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="refills-modal-heading">
              <div>
                <h2 id="refill-modal-title">Record a refill</h2>
                <p>{refillTarget.medicineName} · {refillTarget.patient?.fullName || "Patient"}</p>
              </div>
              <button
                className="refills-close-button"
                type="button"
                onClick={closeRefillForm}
                disabled={savingRefill}
                aria-label="Close refill form"
              >
                <X size={20} />
              </button>
            </header>
            {error && (
              <div className="refills-message refills-error" role="alert">
                <AlertCircle size={17} /> {error}
              </div>
            )}
            <form className="refills-form" onSubmit={recordRefill}>
              <div className="refill-preview-grid">
                <div>
                  <span>Current stock</span>
                  <strong>{refillTarget.remainingStock}</strong>
                </div>
                <div>
                  <span>Quantity added</span>
                  <strong>{Number(quantityAdded) > 0 ? Number(quantityAdded) : "—"}</strong>
                </div>
                <div>
                  <span>Estimated new stock</span>
                  <strong>
                    {Number(quantityAdded) > 0
                      ? Number(refillTarget.remainingStock) + Number(quantityAdded)
                      : "—"}
                  </strong>
                </div>
              </div>
              <p className="refill-preview-note">
                The preview uses the latest loaded stock. The server applies the
                refill as an atomic increment and returns the actual resulting stock.
              </p>
              <label className="refills-field">
                Quantity added (whole units)
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={quantityAdded}
                  onChange={(event) => setQuantityAdded(event.target.value)}
                  disabled={Boolean(pendingRefills[refillTarget._id])}
                  required
                />
              </label>
              <div className="refills-form-actions">
                <button
                  className="refills-secondary-button"
                  type="button"
                  onClick={closeRefillForm}
                  disabled={savingRefill}
                >
                  Cancel
                </button>
                <button
                  className="refills-primary-button"
                  type="submit"
                  disabled={savingRefill}
                >
                  {savingRefill
                    ? <><LoaderCircle className="refills-spin" size={15} /> Recording...</>
                    : "Confirm refill"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

export default Refills;
