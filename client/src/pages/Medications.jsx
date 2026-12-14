import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Eye,
  LoaderCircle,
  PackagePlus,
  Pause,
  Pencil,
  Pill,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import api from "../services/api";
import "./Medications.css";

const scheduledTimeOptions = ["Morning", "Afternoon", "Night"];

const getTodayDateString = () => {
  const today = new Date();
  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
};

const formatDate = (value) => {
  if (!value) {
    return "Not provided";
  }
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? "Not provided" : date.toLocaleDateString();
};

const getStatus = (medication) =>
  medication.status || (medication.isActive === false ? "completed" : "active");

const getMedicationName = (medication) =>
  medication.name || medication.medicineName || "Unnamed medication";

const getSchedule = (medication) =>
  medication.scheduledTimes || medication.schedule || [];

const getDosage = (medication) => {
  if (medication.dosageAmount != null && medication.dosageUnit) {
    return `${medication.dosageAmount} ${medication.dosageUnit}`;
  }
  return medication.dosage || "Not provided";
};

const createEmptyForm = () => ({
  patientId: "",
  name: "",
  category: "Tablet",
  dosageAmount: "",
  dosageUnit: "mg",
  unitsPerDose: "1",
  frequency: "Daily",
  scheduledTimes: [],
  startDate: getTodayDateString(),
  endDate: "",
  inventoryQuantity: "",
  refillThreshold: "5",
  instructions: "",
});

const toDateInput = (value) =>
  value ? String(value).slice(0, 10) : "";

const getFormFromMedication = (medication) => {
  let dosageAmount = medication.dosageAmount ?? "";
  let dosageUnit = medication.dosageUnit || "mg";
  if (dosageAmount === "" && medication.dosage) {
    const match = medication.dosage.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
    if (match) {
      dosageAmount = match[1];
      dosageUnit = match[2] || dosageUnit;
    }
  }

  return {
    patientId:
      medication.patient?._id || medication.patient || "",
    name: getMedicationName(medication),
    category: medication.category || "Other",
    dosageAmount: String(dosageAmount),
    dosageUnit,
    unitsPerDose: String(medication.unitsPerDose ?? 1),
    frequency: medication.frequency || "Daily",
    scheduledTimes: getSchedule(medication),
    startDate: toDateInput(medication.startDate) || getTodayDateString(),
    endDate: toDateInput(medication.endDate),
    refillThreshold: String(
      medication.refillThreshold ?? medication.lowStockThreshold ?? 5
    ),
    instructions: medication.instructions || "",
  };
};

function Medications() {
  const navigate = useNavigate();
  const [patients, setPatients] = useState([]);
  const [medications, setMedications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [patientsLoading, setPatientsLoading] = useState(true);
  const [patientLoadError, setPatientLoadError] = useState("");
  const [patientReloadKey, setPatientReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [busyMedication, setBusyMedication] = useState("");
  const [detailLoading, setDetailLoading] = useState("");
  const [patientFilter, setPatientFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [formMode, setFormMode] = useState("create");
  const [inventoryTarget, setInventoryTarget] = useState(null);
  const [inventoryAdjustment, setInventoryAdjustment] = useState("");
  const [inventorySaving, setInventorySaving] = useState(false);
  const [formData, setFormData] = useState(createEmptyForm);
  const [selectedMedication, setSelectedMedication] = useState(null);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    api.get("/patients")
      .then((response) => {
        if (active) {
          if (!Array.isArray(response.data.patients)) {
            throw new Error("The patient list response was invalid.");
          }
          setPatients(response.data.patients);
          setPatientLoadError("");
        }
      })
      .catch((requestError) => {
        if (active) {
          setPatientLoadError(
            requestError.response?.data?.message ||
            requestError.message ||
            "Unable to load patients. Please try again."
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
  }, [patientReloadKey]);

  useEffect(() => {
    let active = true;
    const params = patientFilter ? { patientId: patientFilter } : {};

    api.get("/medications", { params })
      .then((response) => {
        if (!Array.isArray(response.data.medications)) {
          throw new Error("The medication list response was invalid.");
        }
        if (active) {
          setMedications(response.data.medications);
          setError("");
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
            requestError.message ||
            "Unable to load medications. Please try again."
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [patientFilter, reloadKey]);

  const filteredMedications = useMemo(() => {
    const query = search.trim().toLowerCase();
    return medications.filter((medication) => {
      const matchesSearch = getMedicationName(medication)
        .toLowerCase()
        .includes(query);
      const matchesStatus =
        statusFilter === "all" || getStatus(medication) === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [medications, search, statusFilter]);

  const refreshMedications = () => {
    setLoading(true);
    setReloadKey((current) => current + 1);
  };

  const openAddForm = () => {
    setFormMode("create");
    setSelectedMedication(null);
    setFormData({
      ...createEmptyForm(),
      patientId: patientFilter || (patients.length === 1 ? patients[0]._id : ""),
    });
    setFormError("");
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const openMedication = async (medicationId, mode) => {
    try {
      setDetailLoading(medicationId);
      setError("");
      setSuccess("");
      const response = await api.get(`/medications/${medicationId}`);
      const medication = response.data.medication;
      setSelectedMedication(medication);
      if (mode === "edit") {
        setFormMode("edit");
        setFormData(getFormFromMedication(medication));
        setFormError("");
        setShowForm(true);
      } else {
        setShowDetails(true);
      }
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
        "Unable to load medication details. Please try again."
      );
    } finally {
      setDetailLoading("");
    }
  };

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
  };

  const toggleScheduledTime = (time) => {
    setFormData((previous) => ({
      ...previous,
      scheduledTimes: previous.scheduledTimes.includes(time)
        ? previous.scheduledTimes.filter((item) => item !== time)
        : [...previous.scheduledTimes, time],
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const dosageAmount = Number(formData.dosageAmount);
    const unitsPerDose = Number(formData.unitsPerDose);
    const inventoryQuantity = Number(formData.inventoryQuantity);
    const refillThreshold = Number(formData.refillThreshold);

    if (formData.name.trim().length < 2 || formData.name.trim().length > 100) {
      setFormError("Medication name must be between 2 and 100 characters.");
      return;
    }
    if (!Number.isFinite(dosageAmount) || dosageAmount <= 0) {
      setFormError("Dosage amount must be greater than zero.");
      return;
    }
    if (!formData.dosageUnit.trim()) {
      setFormError("Enter a dosage unit.");
      return;
    }
    if (!Number.isFinite(unitsPerDose) || unitsPerDose <= 0) {
      setFormError("Inventory units used per dose must be greater than zero.");
      return;
    }
    if (formData.frequency !== "Daily") {
      setFormError("Only Daily medication frequency is currently supported.");
      return;
    }
    if (formData.scheduledTimes.length === 0) {
      setFormError("Select at least one scheduled time.");
      return;
    }
    if (!formData.startDate) {
      setFormError("A start date is required.");
      return;
    }
    if (formData.endDate && formData.endDate < formData.startDate) {
      setFormError("End date must be on or after the start date.");
      return;
    }
    if (
      formMode === "create" &&
      (!Number.isFinite(inventoryQuantity) || inventoryQuantity < 0)
    ) {
      setFormError("Inventory must be a non-negative number.");
      return;
    }
    if (!Number.isFinite(refillThreshold) || refillThreshold < 0) {
      setFormError("Refill threshold must be a non-negative number.");
      return;
    }
    if (formMode === "create" && !formData.patientId) {
      setFormError("Select a patient for this medication.");
      return;
    }

    const payload = {
      name: formData.name.trim(),
      category: formData.category,
      dosageAmount,
      dosageUnit: formData.dosageUnit.trim(),
      unitsPerDose,
      frequency: formData.frequency.trim(),
      scheduledTimes: formData.scheduledTimes,
      startDate: formData.startDate,
      endDate: formData.endDate || null,
      refillThreshold,
      instructions: formData.instructions.trim(),
    };
    if (formMode === "create") {
      payload.inventoryQuantity = inventoryQuantity;
    }

    try {
      setSaving(true);
      setFormError("");
      setError("");
      setSuccess("");
      if (formMode === "edit") {
        await api.put(`/medications/${selectedMedication._id}`, payload);
      } else {
        await api.post("/medications", {
          ...payload,
          patientId: formData.patientId,
        });
      }

      setShowForm(false);
      setSuccess(
        formMode === "edit"
          ? "Medication updated successfully."
          : "Medication added successfully."
      );
      refreshMedications();
    } catch (requestError) {
      setFormError(
        requestError.response?.data?.message ||
        "Unable to save medication. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (medication, status) => {
    if (
      status === "completed" &&
      !window.confirm(
        `Mark ${getMedicationName(medication)} as completed? Existing dose history will be retained.`
      )
    ) {
      return;
    }

    try {
      setBusyMedication(medication._id);
      setError("");
      setSuccess("");
      await api.put(`/medications/${medication._id}`, { status });
      setSuccess(`Medication marked ${status}. Dose history was not changed.`);
      refreshMedications();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
        "Unable to update medication status. Please try again."
      );
    } finally {
      setBusyMedication("");
    }
  };

  const deleteMedication = async (medication) => {
    if (
      !window.confirm(
        `Archive ${getMedicationName(medication)}? Medications with dose history cannot be archived; mark those as completed instead. No medication or dose history will be deleted.`
      )
    ) {
      return;
    }

    try {
      setBusyMedication(medication._id);
      setError("");
      setSuccess("");
      const response = await api.delete(`/medications/${medication._id}`);
      setSuccess(response.data.message || "Medication archived successfully.");
      refreshMedications();
    } catch (requestError) {
      setError(
        requestError.response?.status === 409
          ? requestError.response?.data?.message ||
              "This medication has dose history and cannot be archived. Mark it completed instead."
          : requestError.response?.data?.message ||
        "Unable to archive medication. Please try again."
      );
    } finally {
      setBusyMedication("");
    }
  };

  const openInventoryAdjustment = (medication) => {
    setInventoryTarget(medication);
    setInventoryAdjustment("");
    setError("");
    setSuccess("");
  };

  const handleInventoryAdjustment = async (event) => {
    event.preventDefault();
    const adjustment = Number(inventoryAdjustment);
    if (!Number.isFinite(adjustment) || adjustment === 0) {
      setError("Enter a non-zero inventory adjustment.");
      return;
    }

    try {
      setInventorySaving(true);
      setError("");
      setSuccess("");
      const response = await api.patch(
        `/medications/${inventoryTarget._id}/inventory`,
        { adjustment }
      );
      if (selectedMedication?._id === inventoryTarget._id) {
        setSelectedMedication(response.data.medication);
      }
      setSuccess(
        `Inventory adjusted. Current quantity: ${response.data.inventoryQuantity}.`
      );
      setInventoryTarget(null);
      refreshMedications();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
        "Unable to adjust medication inventory. Please try again."
      );
    } finally {
      setInventorySaving(false);
    }
  };

  const closeForm = () => {
    if (!saving) {
      setShowForm(false);
      setFormError("");
    }
  };

  return (
    <main className="medications-page">
      <header className="medications-heading">
        <div>
          <div className="medications-eyebrow">MEDICATION MANAGEMENT</div>
          <h1>Medications</h1>
          <p>Manage prescribed medications and inventory for your patients.</p>
        </div>
        <div className="medications-heading-actions">
          <button
            className="medications-secondary-button"
            type="button"
            onClick={() => navigate("/dashboard")}
          >
            <ArrowLeft size={16} /> Dashboard
          </button>
          <button
            className="medications-primary-button"
            type="button"
            onClick={openAddForm}
            disabled={patientsLoading || patients.length === 0}
          >
            <Plus size={17} /> Add Medication
          </button>
        </div>
      </header>

      {error && (
        <div className="medications-message medications-error" role="alert">{error}</div>
      )}
      {success && (
        <div className="medications-message medications-success" role="status">{success}</div>
      )}

      <section className="medications-panel">
        <div className="medications-toolbar">
          <div>
            <h2>Medication list</h2>
            <p>Medication details and current inventory</p>
          </div>
          <div className="medications-filters">
            <label className="medications-select-label">
              <span>Patient</span>
              <select
                value={patientFilter}
                onChange={(event) => {
                  setLoading(true);
                  setPatientFilter(event.target.value);
                }}
                disabled={patientsLoading}
              >
                <option value="">All patients</option>
                {patients.map((patient) => (
                  <option key={patient._id} value={patient._id}>
                    {patient.fullName}
                  </option>
                ))}
              </select>
            </label>
            <label className="medications-select-label">
              <span>Status</span>
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="completed">Completed</option>
              </select>
            </label>
            <label className="medications-search">
              <Search size={16} aria-hidden="true" />
              <span className="visually-hidden">Search medications</span>
              <input
                type="search"
                placeholder="Search medications..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          </div>
        </div>

        {patientsLoading ? (
          <div className="medications-state">
            <LoaderCircle className="medications-spin" size={27} />
            <p>Loading patients...</p>
          </div>
        ) : patientLoadError ? (
          <div className="medications-state">
            <h3>Unable to load patients</h3>
            <p>{patientLoadError}</p>
            <button
              className="medications-secondary-button"
              type="button"
              onClick={() => {
                setPatientsLoading(true);
                setPatientReloadKey((current) => current + 1);
              }}
            >
              Try Again
            </button>
          </div>
        ) : patients.length === 0 ? (
          <div className="medications-state">
            <div className="medications-empty-icon"><Pill size={27} /></div>
            <h3>Add a patient first</h3>
            <p>Medication profiles are connected to a patient in your care.</p>
            <button
              className="medications-primary-button"
              type="button"
              onClick={() => navigate("/patients")}
            >
              Manage Patients
            </button>
          </div>
        ) : loading ? (
          <div className="medications-state">
            <LoaderCircle className="medications-spin" size={27} />
            <p>Loading medications...</p>
          </div>
        ) : error && medications.length === 0 ? (
          <div className="medications-state">
            <h3>Unable to load medications</h3>
            <p>Check your connection and try again.</p>
            <button
              className="medications-secondary-button"
              type="button"
              onClick={refreshMedications}
            >
              Try Again
            </button>
          </div>
        ) : filteredMedications.length === 0 ? (
          <div className="medications-state">
            <div className="medications-empty-icon"><Pill size={27} /></div>
            <h3>{medications.length ? "No matching medications" : "No medications yet"}</h3>
            <p>
              {medications.length
                ? "Try a different search or filter."
                : "Add a medication to a patient to get started."}
            </p>
            {!medications.length && (
              <button
                className="medications-primary-button"
                type="button"
                onClick={openAddForm}
              >
                <Plus size={16} /> Add Medication
              </button>
            )}
          </div>
        ) : (
          <div className="medications-table-wrap">
            <table className="medications-table">
              <thead>
                <tr>
                  <th>MEDICATION</th>
                  <th>PATIENT</th>
                  <th>DOSAGE / FREQUENCY</th>
                  <th>SCHEDULE</th>
                  <th>INVENTORY</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {filteredMedications.map((medication) => {
                  const status = getStatus(medication);
                  const schedule = getSchedule(medication);
                  const inventory =
                    medication.inventoryQuantity ?? medication.remainingStock ?? 0;
                  const threshold =
                    medication.refillThreshold ??
                    medication.lowStockThreshold ??
                    5;
                  const busy = busyMedication === medication._id;

                  return (
                    <tr key={medication._id}>
                      <td>
                        <div className="medication-name-cell">
                          <span className="medication-row-icon"><Pill size={17} /></span>
                          <span>
                            <strong>{getMedicationName(medication)}</strong>
                            <small>{medication.category || "Other"}</small>
                          </span>
                        </div>
                      </td>
                      <td>{medication.patient?.fullName || "Patient"}</td>
                      <td>
                        <strong>{getDosage(medication)}</strong>
                        <small className="medication-cell-subtitle">
                          {medication.frequency || "Daily"}
                        </small>
                      </td>
                      <td>{schedule.length ? schedule.join(", ") : "Not set"}</td>
                      <td>
                        <span className={inventory <= threshold ? "medication-stock low" : "medication-stock"}>
                          {inventory}
                        </span>
                        <small className="medication-cell-subtitle">
                          Refill at {threshold}
                        </small>
                      </td>
                      <td>
                        <span className={`medication-status status-${status}`}>
                          {status}
                        </span>
                      </td>
                      <td>
                        <div className="medication-actions">
                          <button
                            className="medication-icon-button"
                            type="button"
                            title="Adjust inventory"
                            aria-label={`Adjust inventory for ${getMedicationName(medication)}`}
                            disabled={Boolean(busyMedication) || Boolean(detailLoading)}
                            onClick={() => openInventoryAdjustment(medication)}
                          >
                            <PackagePlus size={15} />
                          </button>
                          <button
                            className="medication-icon-button"
                            type="button"
                            title="View details"
                            aria-label={`View ${getMedicationName(medication)}`}
                            disabled={Boolean(busyMedication) || Boolean(detailLoading)}
                            onClick={() => openMedication(medication._id, "details")}
                          >
                            {detailLoading === medication._id
                              ? <LoaderCircle className="medications-spin" size={15} />
                              : <Eye size={15} />}
                          </button>
                          <button
                            className="medication-icon-button"
                            type="button"
                            title="Edit medication"
                            aria-label={`Edit ${getMedicationName(medication)}`}
                            disabled={Boolean(busyMedication) || Boolean(detailLoading)}
                            onClick={() => openMedication(medication._id, "edit")}
                          >
                            <Pencil size={15} />
                          </button>
                          {status !== "completed" && (
                            <>
                              <button
                                className="medication-icon-button"
                                type="button"
                                title={status === "active" ? "Pause medication" : "Resume medication"}
                                aria-label={`${status === "active" ? "Pause" : "Resume"} ${getMedicationName(medication)}`}
                                disabled={Boolean(busyMedication) || Boolean(detailLoading)}
                                onClick={() =>
                                  updateStatus(
                                    medication,
                                    status === "active" ? "paused" : "active"
                                  )
                                }
                              >
                                {busy
                                  ? <LoaderCircle className="medications-spin" size={15} />
                                  : status === "active"
                                    ? <Pause size={15} />
                                    : <Play size={15} />}
                              </button>
                              <button
                                className="medication-icon-button"
                                type="button"
                                title="Mark completed"
                                aria-label={`Complete ${getMedicationName(medication)}`}
                                disabled={Boolean(busyMedication) || Boolean(detailLoading)}
                                onClick={() => updateStatus(medication, "completed")}
                              >
                                <Check size={15} />
                              </button>
                            </>
                          )}
                          <button
                            className="medication-icon-button danger"
                            type="button"
                            title="Archive medication"
                            aria-label={`Archive ${getMedicationName(medication)}`}
                            disabled={Boolean(busyMedication) || Boolean(detailLoading)}
                            onClick={() => deleteMedication(medication)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showForm && (
        <div className="medication-modal-overlay" onClick={closeForm}>
          <section
            className="medication-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="medication-form-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="medication-modal-heading">
              <div>
                <h2 id="medication-form-title">
                  {formMode === "edit" ? "Edit medication" : "Add medication"}
                </h2>
                <p>Enter details according to the prescribing professional's instructions.</p>
              </div>
              <button
                className="medication-close-button"
                type="button"
                onClick={closeForm}
                disabled={saving}
                aria-label="Close form"
              >
                <X size={20} />
              </button>
            </header>

            {formError && (
              <div className="medications-message medications-error" role="alert">{formError}</div>
            )}

            <form className="medication-form" onSubmit={handleSubmit}>
              <div className="medication-form-grid">
                <label className="medication-field medication-field-wide">
                  Patient
                  <select
                    name="patientId"
                    value={formData.patientId}
                    onChange={handleInputChange}
                    disabled={formMode === "edit"}
                    required
                  >
                    <option value="">Select a patient</option>
                    {patients.map((patient) => (
                      <option key={patient._id} value={patient._id}>
                        {patient.fullName}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="medication-field">
                  Medication name
                  <input
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    minLength={2}
                    maxLength={100}
                    autoComplete="off"
                    required
                  />
                </label>

                <label className="medication-field">
                  Category
                  <select
                    name="category"
                    value={formData.category}
                    onChange={handleInputChange}
                  >
                    {["Tablet", "Capsule", "Syrup", "Liquid", "Injection", "Topical", "Inhaler", "Other"].map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                </label>

                <label className="medication-field">
                  Dosage amount
                  <input
                    type="number"
                    name="dosageAmount"
                    value={formData.dosageAmount}
                    onChange={handleInputChange}
                    min="0.01"
                    step="any"
                    required
                  />
                </label>

                <label className="medication-field">
                  Dosage unit
                  <input
                    name="dosageUnit"
                    value={formData.dosageUnit}
                    onChange={handleInputChange}
                    maxLength={30}
                    placeholder="mg, ml, tablet..."
                    required
                  />
                </label>

                <label className="medication-field">
                  Inventory units per dose
                  <input
                    type="number"
                    name="unitsPerDose"
                    value={formData.unitsPerDose}
                    onChange={handleInputChange}
                    min="0.1"
                    step="any"
                    required
                  />
                </label>

                <label className="medication-field">
                  Frequency
                  <select
                    name="frequency"
                    value={formData.frequency}
                    onChange={handleInputChange}
                    required
                  >
                    {formData.frequency !== "Daily" && (
                      <option value={formData.frequency} disabled>
                        {formData.frequency} (unsupported)
                      </option>
                    )}
                    <option value="Daily">Daily</option>
                  </select>
                  <small>
                    Only Daily is supported. Selected slots repeat each day from
                    the inclusive start date through the inclusive end date.
                  </small>
                </label>

                <fieldset className="medication-field medication-schedule-field">
                  <legend>Scheduled times</legend>
                  <div className="medication-time-options">
                    {scheduledTimeOptions.map((time) => (
                      <label key={time} className="medication-checkbox">
                        <input
                          type="checkbox"
                          checked={formData.scheduledTimes.includes(time)}
                          onChange={() => toggleScheduledTime(time)}
                        />
                        <span>{time}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <label className="medication-field">
                  Start date
                  <input
                    type="date"
                    name="startDate"
                    value={formData.startDate}
                    onChange={handleInputChange}
                    required
                  />
                </label>

                <label className="medication-field">
                  End date <span className="medication-optional">(optional)</span>
                  <input
                    type="date"
                    name="endDate"
                    min={formData.startDate}
                    value={formData.endDate}
                    onChange={handleInputChange}
                  />
                </label>

                {formMode === "create" && (
                  <label className="medication-field">
                    Initial inventory quantity
                    <input
                      type="number"
                      name="inventoryQuantity"
                      value={formData.inventoryQuantity}
                      onChange={handleInputChange}
                      min="0"
                      step="any"
                      required
                    />
                  </label>
                )}

                <label className="medication-field">
                  Refill threshold
                  <input
                    type="number"
                    name="refillThreshold"
                    value={formData.refillThreshold}
                    onChange={handleInputChange}
                    min="0"
                    step="any"
                    required
                  />
                </label>

                <label className="medication-field medication-field-wide">
                  Instructions <span className="medication-optional">(optional)</span>
                  <textarea
                    name="instructions"
                    value={formData.instructions}
                    onChange={handleInputChange}
                    maxLength={1000}
                    rows={3}
                    placeholder="Caregiver notes from the prescribing professional"
                  />
                </label>
              </div>
              <p className="medication-form-note">
                Use dosage and instructions provided by a qualified healthcare professional.
              </p>
              <div className="medication-form-actions">
                <button
                  className="medications-secondary-button"
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  className="medications-primary-button"
                  type="submit"
                  disabled={saving}
                >
                  {saving
                    ? <><LoaderCircle className="medications-spin" size={16} /> Saving...</>
                    : formMode === "edit"
                      ? "Save changes"
                      : "Save medication"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {showDetails && selectedMedication && (
        <div
          className="medication-modal-overlay"
          onClick={() => setShowDetails(false)}
        >
          <section
            className="medication-modal medication-details-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="medication-details-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="medication-modal-heading">
              <div>
                <h2 id="medication-details-title">
                  {getMedicationName(selectedMedication)}
                </h2>
                <p>Medication profile and inventory details</p>
              </div>
              <button
                className="medication-close-button"
                type="button"
                aria-label="Close details"
                onClick={() => setShowDetails(false)}
              >
                <X size={20} />
              </button>
            </header>
            <dl className="medication-details-list">
              <div><dt>Patient</dt><dd>{selectedMedication.patient?.fullName || "Patient"}</dd></div>
              <div><dt>Category</dt><dd>{selectedMedication.category || "Other"}</dd></div>
              <div><dt>Dosage</dt><dd>{getDosage(selectedMedication)}</dd></div>
              <div><dt>Inventory use per dose</dt><dd>{selectedMedication.unitsPerDose ?? 1}</dd></div>
              <div><dt>Frequency</dt><dd>{selectedMedication.frequency || "Daily"}</dd></div>
              <div><dt>Scheduled times</dt><dd>{getSchedule(selectedMedication).join(", ") || "Not set"}</dd></div>
              <div><dt>Start date</dt><dd>{formatDate(selectedMedication.startDate)}</dd></div>
              <div><dt>End date</dt><dd>{formatDate(selectedMedication.endDate)}</dd></div>
              <div>
                <dt>Inventory</dt>
                <dd>
                  {selectedMedication.inventoryQuantity ?? selectedMedication.remainingStock ?? 0}
                  {" "}(refill at {selectedMedication.refillThreshold ?? selectedMedication.lowStockThreshold ?? 5})
                </dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd><span className={`medication-status status-${getStatus(selectedMedication)}`}>{getStatus(selectedMedication)}</span></dd>
              </div>
              <div><dt>Instructions</dt><dd>{selectedMedication.instructions || "None provided"}</dd></div>
            </dl>
            <div className="medication-form-actions">
              <button
                className="medications-secondary-button"
                type="button"
                onClick={() => setShowDetails(false)}
              >
                Close
              </button>
              <button
                className="medications-primary-button"
                type="button"
                onClick={() => {
                  setShowDetails(false);
                  openMedication(selectedMedication._id, "edit");
                }}
              >
                <Pencil size={15} /> Edit medication
              </button>
            </div>
          </section>
        </div>
      )}

      {inventoryTarget && (
        <div
          className="medication-modal-overlay"
          onClick={() => !inventorySaving && setInventoryTarget(null)}
        >
          <section
            className="medication-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inventory-adjustment-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="medication-modal-heading">
              <div>
                <h2 id="inventory-adjustment-title">Adjust inventory</h2>
                <p>{getMedicationName(inventoryTarget)}</p>
              </div>
              <button
                className="medication-close-button"
                type="button"
                onClick={() => setInventoryTarget(null)}
                disabled={inventorySaving}
                aria-label="Close inventory adjustment"
              >
                <X size={20} />
              </button>
            </header>
            {error && (
              <div className="medications-message medications-error">{error}</div>
            )}
            <form className="medication-form" onSubmit={handleInventoryAdjustment}>
              <p>
                Current inventory:{" "}
                {inventoryTarget.inventoryQuantity ??
                  inventoryTarget.remainingStock ??
                  0}
              </p>
              <label className="medication-field">
                Quantity change (use a negative number to remove stock)
                <input
                  type="number"
                  value={inventoryAdjustment}
                  onChange={(event) => setInventoryAdjustment(event.target.value)}
                  step="any"
                  required
                />
              </label>
              <div className="medication-form-actions">
                <button
                  className="medications-secondary-button"
                  type="button"
                  onClick={() => setInventoryTarget(null)}
                  disabled={inventorySaving}
                >
                  Cancel
                </button>
                <button
                  className="medications-primary-button"
                  type="submit"
                  disabled={inventorySaving}
                >
                  {inventorySaving
                    ? <><LoaderCircle className="medications-spin" size={16} /> Saving...</>
                    : "Apply adjustment"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

export default Medications;
