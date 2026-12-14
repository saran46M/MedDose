
import { useEffect, useState } from "react";
import {
  Users,
  Plus,
  Search,
  CalendarDays,
  UserRound,
  X,
  LoaderCircle,
  Eye,
  Pencil,
  Trash2,
  ArrowLeft,
} from "lucide-react";
import api from "../services/api";
import { useNavigate } from "react-router-dom";
import "./Patients.css";

const getTodayDateString = () => {
  const today = new Date();
  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
};

const formatPatientDate = (value) => {
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return date.toLocaleDateString();
};

function Patients() {
  const navigate = useNavigate();
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [deletingPatient, setDeletingPatient] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [formMode, setFormMode] = useState("create");
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");

  const [formData, setFormData] = useState({
    fullName: "",
    dateOfBirth: "",
  });

  // Fetch patients from backend.
  const fetchPatients = async () => {
    try {
      const response = await api.get("/patients");

      const data = response.data;

      if (!Array.isArray(data.patients)) {
        throw new Error("The patient list response was invalid.");
      }

      setPatients(data.patients);
      setError("");
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to load patients. Please check your connection."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatients();
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const openAddForm = () => {
    setFormMode("create");
    setSelectedPatient(null);
    setFormData({ fullName: "", dateOfBirth: "" });
    setFormError("");
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const openPatientDetails = async (patientId) => {
    try {
      setDetailLoading(true);
      setError("");
      setSuccess("");
      const response = await api.get(`/patients/${patientId}`);
      setSelectedPatient(response.data.patient);
      setShowDetails(true);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load this patient. Please try again."
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const openEditForm = async (patientId) => {
    try {
      setDetailLoading(true);
      setError("");
      setSuccess("");
      const response = await api.get(`/patients/${patientId}`);
      const patient = response.data.patient;
      setSelectedPatient(patient);
      setFormMode("edit");
      setFormData({
        fullName: patient.fullName || "",
        dateOfBirth: patient.dateOfBirth
          ? new Date(patient.dateOfBirth).toISOString().slice(0, 10)
          : "",
      });
      setFormError("");
      setShowForm(true);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load this patient for editing. Please try again."
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const fullName = formData.fullName.trim();

    if (fullName.length < 2 || fullName.length > 80) {
      setFormError("Name must be between 2 and 80 characters.");
      return;
    }

    if (formData.dateOfBirth && formData.dateOfBirth > getTodayDateString()) {
      setFormError("Date of birth cannot be in the future.");
      return;
    }

    try {
      setSaving(true);
      setFormError("");
      setError("");
      setSuccess("");

      const patientData = {
        fullName,
        dateOfBirth: formData.dateOfBirth || null,
      };
      if (formMode === "edit") {
        await api.put(`/patients/${selectedPatient._id}`, patientData);
      } else {
        await api.post("/patients", patientData);
      }

      setShowForm(false);
      setSuccess(
        formMode === "edit"
          ? "Patient updated successfully."
          : "Patient added successfully."
      );

      setLoading(true);
      await fetchPatients();
    } catch (err) {
      setFormError(
        err.response?.data?.message ||
        `Unable to ${formMode === "edit" ? "update" : "add"} patient. Please try again.`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (patient) => {
    if (
      !window.confirm(
        `Delete ${patient.fullName}? Patients with any retained medication record, including archived medication, or dose history cannot be deleted. Historical records are never purged.`
      )
    ) {
      return;
    }

    try {
      setDeletingPatient(patient._id);
      setError("");
      setSuccess("");
      const response = await api.delete(`/patients/${patient._id}`);
      setSuccess(response.data.message || "Patient deleted successfully.");
      setLoading(true);
      await fetchPatients();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to delete patient. Please try again."
      );
    } finally {
      setDeletingPatient("");
    }
  };

  const filteredPatients = patients.filter((patient) =>
    patient.fullName?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <main className="patients-page">
      <div className="patients-heading">
        <div>
          <div className="patients-eyebrow">PATIENT MANAGEMENT</div>
          <h1>Patients</h1>
          <p>Manage and monitor the patients under your care.</p>
        </div>

        <div className="patients-heading-actions">
          <button
            className="dashboard-back-button"
            type="button"
            onClick={() => navigate("/dashboard")}
          >
            <ArrowLeft size={16} />
            Dashboard
          </button>
          <button
            className="add-patient-button"
            type="button"
            onClick={openAddForm}
          >
            <Plus size={18} />
            Add Patient
          </button>
        </div>
      </div>

      {error && (
        <div className="patient-message error-message" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="patient-message success-message" role="status">
          {success}
        </div>
      )}

      {detailLoading && (
        <div aria-live="polite" className="patient-message patient-loading-message" role="status">
          <LoaderCircle className="spin" size={15} />
          Loading patient details...
        </div>
      )}

      <div className="patients-summary">
        <div className="patients-summary-icon">
          <Users size={23} />
        </div>
        <div>
          <span>Total Patients</span>
          <h2>{patients.length}</h2>
        </div>
      </div>

      <div className="patients-list-panel">
        <div className="patients-list-heading">
          <div>
            <h3>All Patients</h3>
            <p>Your registered patient profiles</p>
          </div>

          <div className="patients-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Search patients..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="patients-loading">
            <LoaderCircle className="spin" size={28} />
            <p>Loading patients...</p>
          </div>
        ) : error && patients.length === 0 ? (
          <div className="patients-empty">
            <div className="empty-icon">
              <Users size={30} />
            </div>
            <h3>Unable to load patients</h3>
            <p>Please check your connection and try again.</p>
            <button
              className="dashboard-back-button"
              type="button"
              onClick={() => {
                setLoading(true);
                fetchPatients();
              }}
            >
              Try Again
            </button>
          </div>
        ) : filteredPatients.length === 0 ? (
          <div className="patients-empty">
            <div className="empty-icon">
              <Users size={30} />
            </div>
            <h3>No patients found</h3>
            <p>
              {search
                ? "Try another patient name."
                : "Add your first patient to get started."}
            </p>
            {!search && (
              <button
                className="add-patient-button"
                type="button"
                onClick={openAddForm}
              >
                <Plus size={17} /> Add Patient
              </button>
            )}
          </div>
        ) : (
          <div className="patients-table-wrapper">
            <table className="patients-table">
              <thead>
                <tr>
                  <th>PATIENT</th>
                  <th>DATE OF BIRTH</th>
                  <th>PROFILE ID</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>

              <tbody>
                {filteredPatients.map((patient) => (
                  <tr key={patient._id}>
                    <td>
                      <div className="patient-name-cell">
                        <div className="patient-avatar">
                          {patient.fullName?.charAt(0)?.toUpperCase()}
                        </div>
                        <strong>{patient.fullName}</strong>
                      </div>
                    </td>

                    <td>
                      <CalendarDays size={15} />
                      {patient.dateOfBirth
                        ? formatPatientDate(patient.dateOfBirth)
                        : "Not available"}
                    </td>

                    <td>
                      <span className="patient-id">
                        {patient._id?.slice(-8).toUpperCase()}
                      </span>
                    </td>

                    <td>
                      <span className="patient-active">
                        Active
                      </span>
                    </td>
                    <td>
                      <div className="patient-actions">
                        <button
                          className="patient-action-button"
                          type="button"
                          aria-label={`View ${patient.fullName}`}
                          title="View patient"
                          disabled={detailLoading || Boolean(deletingPatient)}
                          onClick={() => openPatientDetails(patient._id)}
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          className="patient-action-button"
                          type="button"
                          aria-label={`Edit ${patient.fullName}`}
                          title="Edit patient"
                          disabled={detailLoading || Boolean(deletingPatient)}
                          onClick={() => openEditForm(patient._id)}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          className="patient-action-button delete"
                          type="button"
                          aria-label={`Delete ${patient.fullName}`}
                          title="Delete patient"
                          disabled={detailLoading || Boolean(deletingPatient)}
                          onClick={() => handleDelete(patient)}
                        >
                          {deletingPatient === patient._id ? (
                            <LoaderCircle className="spin" size={16} />
                          ) : (
                            <Trash2 size={16} />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <div
          className="patient-modal-overlay"
          onClick={() => !saving && setShowForm(false)}
        >
          <div
            aria-labelledby="patient-form-title"
            aria-modal="true"
            className="patient-modal"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="patient-modal-heading">
              <div>
                <h2 id="patient-form-title">
                  {formMode === "edit" ? "Edit Patient" : "Add New Patient"}
                </h2>
                <p>
                  {formMode === "edit"
                    ? "Update the patient's information."
                    : "Enter the patient's basic information."}
                </p>
              </div>

              <button
                className="close-modal"
                type="button"
                onClick={() => setShowForm(false)}
                disabled={saving}
                aria-label="Close form"
              >
                <X size={21} />
              </button>
            </div>

            {formError && (
              <div className="patient-message error-message" role="alert">{formError}</div>
            )}

            <form onSubmit={handleSubmit}>
              <label htmlFor="patient-full-name">Full Name</label>
              <div className="patient-input-wrapper">
                <UserRound size={17} />
                <input
                  id="patient-full-name"
                  type="text"
                  name="fullName"
                  placeholder="Enter patient's full name"
                  value={formData.fullName}
                  onChange={handleChange}
                  minLength={2}
                  maxLength={80}
                  required
                />
              </div>

              <label htmlFor="patient-date-of-birth">Date of Birth (optional)</label>
              <div className="patient-input-wrapper">
                <CalendarDays size={17} />
                <input
                  id="patient-date-of-birth"
                  type="date"
                  name="dateOfBirth"
                  max={getTodayDateString()}
                  value={formData.dateOfBirth}
                  onChange={handleChange}
                />
              </div>

              <div className="patient-form-actions">
                <button
                  type="button"
                  className="cancel-button"
                  onClick={() => setShowForm(false)}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="add-patient-button"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : formMode === "edit"
                      ? "Save Changes"
                      : "Save Patient"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showDetails && selectedPatient && (
        <div
          className="patient-modal-overlay"
          onClick={() => setShowDetails(false)}
        >
          <section
            className="patient-modal patient-details-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="patient-details-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="patient-modal-heading">
              <div>
                <h2 id="patient-details-title">Patient Details</h2>
                <p>Complete information for this patient.</p>
              </div>
              <button
                className="close-modal"
                type="button"
                onClick={() => setShowDetails(false)}
                aria-label="Close patient details"
              >
                <X size={21} />
              </button>
            </div>
            <dl className="patient-details-list">
              <div>
                <dt>Full name</dt>
                <dd>{selectedPatient.fullName}</dd>
              </div>
              <div>
                <dt>Date of birth</dt>
                <dd>
                  {selectedPatient.dateOfBirth
                    ? formatPatientDate(selectedPatient.dateOfBirth)
                    : "Not provided"}
                </dd>
              </div>
              <div>
                <dt>Profile ID</dt>
                <dd>{selectedPatient._id}</dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>
                  {selectedPatient.createdAt
                    ? new Date(selectedPatient.createdAt).toLocaleString()
                    : "Not available"}
                </dd>
              </div>
              <div>
                <dt>Last updated</dt>
                <dd>
                  {selectedPatient.updatedAt
                    ? new Date(selectedPatient.updatedAt).toLocaleString()
                    : "Not available"}
                </dd>
              </div>
            </dl>
            <div className="patient-form-actions">
              <button
                className="cancel-button"
                type="button"
                onClick={() => setShowDetails(false)}
              >
                Back to patient list
              </button>
              <button
                className="add-patient-button"
                type="button"
                onClick={() => {
                  setShowDetails(false);
                  openEditForm(selectedPatient._id);
                }}
              >
                <Pencil size={15} /> Edit Patient
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default Patients;
