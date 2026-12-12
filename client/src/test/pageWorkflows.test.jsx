import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Analytics from "../pages/Analytics";
import Dashboard from "../pages/Dashboard";
import DoseTracking from "../pages/DoseTracking";
import Medications from "../pages/Medications";
import Refills from "../pages/Refills";
import api from "../services/api";

vi.mock("../services/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const patient = {
  _id: "507f1f77bcf86cd799439012",
  fullName: "Alex Patient",
};

const medication = {
  _id: "507f1f77bcf86cd799439011",
  patient,
  medicineName: "Daily medication",
  dosage: "1 tablet",
  status: "active",
  isActive: true,
  remainingStock: 2,
  lowStockThreshold: 5,
  schedule: ["Morning"],
};

const todayDate = () => {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const shiftDate = (dateString, days) => {
  const date = new Date(`${dateString}T12:00:00`);
  date.setDate(date.getDate() + days);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const renderPage = (page) =>
  render(<MemoryRouter>{page}</MemoryRouter>);

const report = {
  success: true,
  overview: {
    totalPatients: 1,
    activeMedicationCount: 1,
    totalScheduledDoses: 4,
    totalTakenDoses: 3,
    totalMissedDoses: 1,
    totalPendingDoses: 0,
    overallAdherencePercentage: 75,
  },
  daily: [],
  weekly: {
    days: [],
    summary: {
      scheduled: 4,
      taken: 3,
      missed: 1,
      adherencePercentage: 75,
    },
  },
  patients: [],
  medications: [],
  refills: {
    totalRefillRecords: 0,
    totalUnitsAdded: 0,
    currentLowStockMedicationCount: 0,
    activity: [],
  },
};

describe("caregiver workflow pages", () => {
  beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset();
    api.put.mockReset();
    api.patch.mockReset();
    api.delete.mockReset();
  });

  it("renders dashboard summary values from live API responses", async () => {
    api.get.mockImplementation(async (path) => {
      if (path === "/analytics/report") {
        return { data: report };
      }
      if (path === "/doses/today-schedule") {
        return {
          data: {
            success: true,
            doses: [{
              medication,
              scheduledDate: todayDate(),
              timeSlot: "Morning",
              status: "Pending",
            }],
          },
        };
      }
      if (path === "/refills") {
        return { data: { success: true, alerts: [medication] } };
      }
      return { data: { success: true, refills: [] } };
    });

    renderPage(<Dashboard />);

    await screen.findByText("Good morning!");
    const patientStat = screen.getByText("Total Patients").closest("article");
    const pendingStat = screen
      .getByText("Pending / Missed Doses")
      .closest("article");
    expect(patientStat.querySelector("h2").textContent).toBe("1");
    expect(pendingStat.querySelector("h2").textContent).toBe("1");
    expect(api.get).toHaveBeenCalledTimes(4);
  });

  it("validates medication schedule selection before creating a medication", async () => {
    api.get.mockImplementation(async (path) => {
      if (path === "/patients") {
        return { data: { patients: [patient] } };
      }
      return { data: { medications: [] } };
    });
    api.post.mockResolvedValue({ data: { success: true } });

    renderPage(<Medications />);
    fireEvent.click(await screen.findByRole("button", { name: "Add Medication" }));

    fireEvent.change(screen.getByLabelText("Medication name"), {
      target: { value: "Daily medication" },
    });
    fireEvent.change(screen.getByLabelText("Dosage amount"), {
      target: { value: "1" },
    });
    fireEvent.change(screen.getByLabelText("Initial inventory quantity"), {
      target: { value: "24" },
    });
    fireEvent.submit(screen.getByRole("dialog").querySelector("form"));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Select at least one scheduled time"
    );
    expect(api.post).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("checkbox", { name: "Morning" }));
    fireEvent.click(screen.getByRole("button", { name: "Save medication" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/medications", expect.objectContaining({
        name: "Daily medication",
        patientId: patient._id,
        inventoryQuantity: 24,
        scheduledTimes: ["Morning"],
      }));
    });
    expect((await screen.findByRole("status")).textContent).toContain(
      "Medication added successfully"
    );
  });

  it("records a pending scheduled dose only after confirmation", async () => {
    const dose = {
      medication: {
        _id: medication._id,
        medicineName: medication.medicineName,
        dosage: medication.dosage,
      },
      scheduledDate: todayDate(),
      timeSlot: "Morning",
      status: "Pending",
    };
    api.get.mockImplementation(async (path) => {
      if (path === "/patients") {
        return { data: { patients: [patient] } };
      }
      if (path.startsWith("/doses/schedule/")) {
        return { data: { doses: [dose], warnings: [] } };
      }
      return { data: { history: [] } };
    });
    api.post.mockResolvedValue({
      data: { message: "Dose recorded successfully." },
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);

    renderPage(<DoseTracking />);
    fireEvent.click(await screen.findByRole("button", { name: "Record taken" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/doses/record", {
        medicationId: medication._id,
        scheduledDate: todayDate(),
        timeSlot: "Morning",
      });
    });
    expect((await screen.findByRole("status")).textContent).toContain(
      "Dose recorded successfully"
    );
    expect(window.confirm).toHaveBeenCalledTimes(1);
  });

  it("rejects fractional refill quantities without submitting an API request", async () => {
    api.get.mockImplementation(async (path) => {
      if (path === "/refills") {
        return { data: { alerts: [{ ...medication, isUrgent: true }] } };
      }
      return { data: { refills: [] } };
    });

    renderPage(<Refills />);
    fireEvent.click(await screen.findByRole("button", { name: "Record refill" }));
    fireEvent.change(screen.getByLabelText("Quantity added (whole units)"), {
      target: { value: "1.5" },
    });
    fireEvent.submit(screen.getByRole("dialog").querySelector("form"));

    expect((await screen.findAllByRole("alert"))[0].textContent).toContain(
      "positive whole-number"
    );
    expect(api.post).not.toHaveBeenCalled();
  });

  it("renders analytics and requests the selected date range", async () => {
    api.get.mockResolvedValue({ data: report });

    renderPage(<Analytics />);
    expect(await screen.findByText("75%")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Range"), {
      target: { value: "30" },
    });

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(2);
    });
    const [, options] = api.get.mock.calls[1];
    expect(options.params.endDate).toBe(todayDate());
    expect(options.params.startDate).toBeTruthy();
    expect(options.params.timeZone).toBeTruthy();
  });

  it("allows 366 report days and rejects the first additional day in the UI", async () => {
    api.get.mockResolvedValue({ data: report });

    renderPage(<Analytics />);
    await screen.findByText("75%");
    const startDate = screen.getByLabelText("Start date");
    const endDate = screen.getByLabelText("End date");
    const today = todayDate();
    const maxStartDate = shiftDate(today, -365);
    const overLimitStartDate = shiftDate(today, -366);

    fireEvent.change(startDate, { target: { value: maxStartDate } });
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(2);
    });
    expect(api.get.mock.calls[1][1].params.startDate).toBe(maxStartDate);
    expect(api.get.mock.calls[1][1].params.endDate).toBe(today);

    fireEvent.change(startDate, { target: { value: overLimitStartDate } });
    expect((await screen.findByRole("alert")).textContent).toContain(
      "366 days or fewer"
    );
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(endDate.value).toBe(today);
  });
});
