import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Patients from "../pages/Patients";
import api from "../services/api";

vi.mock("../services/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("patient management page", () => {
  beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset();
  });

  it("adds a patient and refreshes the caregiver's patient list", async () => {
    const patient = {
      _id: "507f1f77bcf86cd799439012",
      fullName: "Alex Patient",
      dateOfBirth: null,
    };
    api.get
      .mockResolvedValueOnce({ data: { patients: [] } })
      .mockResolvedValueOnce({ data: { patients: [patient] } });
    api.post.mockResolvedValue({ data: { patient } });

    render(
      <MemoryRouter>
        <Patients />
      </MemoryRouter>
    );

    expect(await screen.findByText("No patients found")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Add Patient" })[0]);
    fireEvent.change(screen.getByLabelText("Full Name"), {
      target: { value: "Alex Patient" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Patient" }));

    expect(await screen.findByText("Alex Patient")).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith("/patients", {
      fullName: "Alex Patient",
      dateOfBirth: null,
    });
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByRole("status").textContent).toContain(
      "Patient added successfully"
    );
  });

  it("shows a clear error state and can retry a failed patient request", async () => {
    api.get
      .mockRejectedValueOnce({
        response: { data: { message: "Patient service unavailable" } },
      })
      .mockResolvedValueOnce({ data: { patients: [] } });

    render(
      <MemoryRouter>
        <Patients />
      </MemoryRouter>
    );

    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    expect(await screen.findByText("No patients found")).toBeTruthy();
    expect(api.get).toHaveBeenCalledTimes(2);
  });
});
