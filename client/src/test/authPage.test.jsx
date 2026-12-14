import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import AuthPage from "../pages/AuthPage";
import api from "../services/api";

vi.mock("../services/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

const renderAuthPage = (initialPath = "/login") =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/dashboard" element={<p>Dashboard loaded</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );

describe("authentication pages", () => {
  beforeEach(() => {
    api.get.mockResolvedValue({ data: {} });
    api.post.mockReset();
  });

  it("logs in, stores the token, and navigates to the dashboard", async () => {
    api.post.mockResolvedValue({
      data: {
        token: "isolated-test-token",
        user: { id: "caregiver-1", role: "caregiver" },
      },
    });

    renderAuthPage();
    fireEvent.change(screen.getByLabelText("Email Address"), {
      target: { value: "caregiver@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "test-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByText("Dashboard loaded")).toBeTruthy();
    expect(localStorage.getItem("token")).toBe("isolated-test-token");
    expect(api.post).toHaveBeenCalledWith("/auth/login", {
      email: "caregiver@example.test",
      password: "test-password",
    });
  });

  it("shows login API errors and keeps the user on the form", async () => {
    api.post.mockRejectedValue({
      response: { data: { message: "Invalid email or password" } },
    });

    renderAuthPage();
    fireEvent.change(screen.getByLabelText("Email Address"), {
      target: { value: "caregiver@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "wrong-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Invalid email or password"
    );
    expect(screen.getByRole("heading", { name: "Welcome back!" })).toBeTruthy();
  });

  it("explains how to resolve an unreachable API during registration", async () => {
    api.post.mockRejectedValue({
      code: "ERR_NETWORK",
      message: "Network Error",
    });

    renderAuthPage("/register");
    fireEvent.change(screen.getByLabelText("Full Name"), {
      target: { value: "Caregiver" },
    });
    fireEvent.change(screen.getByLabelText("Email Address"), {
      target: { value: "caregiver@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "test-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Unable to reach the MedDose API"
    );
    expect(screen.getByRole("heading", { name: "Create your account" }))
      .toBeTruthy();
  });

  it("enforces the backend registration password minimum and returns to login", async () => {
    api.post.mockResolvedValue({ data: { success: true } });

    renderAuthPage("/register");
    const password = screen.getByLabelText("Password");
    expect(password.minLength).toBe(8);

    fireEvent.change(screen.getByLabelText("Full Name"), {
      target: { value: "Caregiver" },
    });
    fireEvent.change(screen.getByLabelText("Email Address"), {
      target: { value: "caregiver@example.test" },
    });
    fireEvent.change(password, {
      target: { value: "test-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/auth/register", {
        name: "Caregiver",
        email: "caregiver@example.test",
        password: "test-password",
        role: "caregiver",
      });
    });
    expect((await screen.findByRole("status")).textContent).toContain(
      "Account created! Please log in."
    );
    expect(screen.getByRole("heading", { name: "Welcome back!" })).toBeTruthy();
  });
});
