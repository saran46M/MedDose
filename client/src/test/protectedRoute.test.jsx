import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import ProtectedRoute from "../components/ProtectedRoute";
import AppShell from "../components/AppShell";
import api from "../services/api";

vi.mock("../services/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

const renderProtectedPage = () =>
  render(
    <MemoryRouter initialEntries={["/private"]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<p>Login page</p>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/private" element={<p>Protected content</p>} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );

const renderAppShell = () =>
  render(
    <MemoryRouter initialEntries={["/private"]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<p>Login page</p>} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route path="/private" element={<p>Protected content</p>} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );

describe("protected route session handling", () => {
  beforeEach(() => {
    api.get.mockReset();
  });

  it("redirects to login when there is no session token", async () => {
    renderProtectedPage();

    expect(await screen.findByText("Login page")).toBeTruthy();
    expect(api.get).not.toHaveBeenCalled();
  });

  it("offers retry after a transient session failure and admits a verified user", async () => {
    localStorage.setItem("token", "isolated-test-token");
    api.get
      .mockRejectedValueOnce(new Error("network unavailable"))
      .mockResolvedValueOnce({
        data: { user: { id: "caregiver-1", role: "caregiver" } },
      });

    renderProtectedPage();
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Unable to verify your session"
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Protected content")).toBeTruthy();
    expect(localStorage.getItem("token")).toBe("isolated-test-token");
  });

  it("clears the token and redirects when the user chooses sign in", async () => {
    localStorage.setItem("token", "isolated-test-token");
    api.get.mockRejectedValue(new Error("network unavailable"));

    renderProtectedPage();
    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Login page")).toBeTruthy();
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("logs out from the application shell and blocks the protected route", async () => {
    localStorage.setItem("token", "isolated-test-token");
    api.get.mockResolvedValue({
      data: { user: { id: "caregiver-1", role: "caregiver", name: "Alex" } },
    });

    renderAppShell();
    expect(await screen.findByText("Protected content")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Log out" }));

    expect(await screen.findByText("Login page")).toBeTruthy();
    expect(localStorage.getItem("token")).toBeNull();
  });
});
