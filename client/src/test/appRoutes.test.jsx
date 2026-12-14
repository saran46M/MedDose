import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import api from "../services/api";

vi.mock("../services/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe("application entry and dashboard routing", () => {
  beforeEach(() => {
    localStorage.clear();
    api.get.mockReset();
    api.post.mockReset();
    api.get.mockResolvedValue({ data: {} });
  });

  it("shows the public landing page and account actions to signed-out visitors", async () => {
    render(<App />);

    expect(await screen.findByRole("heading", {
      name: "Medication care, easier to coordinate.",
    })).toBeTruthy();
    const signInLinks = screen.getAllByRole("link", { name: "Sign in" });
    expect(signInLinks).toHaveLength(2);
    expect(signInLinks.every((link) => link.getAttribute("href") === "/login"))
      .toBe(true);
    expect(screen.getByRole("link", { name: "Create account" }).getAttribute("href"))
      .toBe("/register");
  });

  it("takes a verified signed-in user from the entry page to the dashboard", async () => {
    localStorage.setItem("token", "isolated-test-token");
    api.get.mockImplementation((path) =>
      path === "/auth/me"
        ? Promise.resolve({
            data: {
              user: { id: "caregiver-1", role: "caregiver", name: "Caregiver" },
            },
          })
        : Promise.resolve({ data: {} })
    );

    render(<App />);

    expect(await screen.findByRole("link", { name: "Dashboard" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Log out" })).toBeTruthy();
  });
});
