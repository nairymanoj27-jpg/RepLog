import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { Sidebar } from "@/components/Sidebar";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: "user-1",
      email: "lifter@example.com",
      display_name: "Aarav",
      created_at: "2026-01-01T00:00:00Z",
    },
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("Sidebar navigation", () => {
  it("links to the overview and all six reusable muscle group logs", () => {
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: /dashboard/i })).toHaveAttribute("href", "/");
    expect(
      screen.getByRole("link", { name: /training partners/i }),
    ).toHaveAttribute("href", "/partners");
    for (const [slug, name] of [
      ["shoulders", "Shoulders"],
      ["back", "Back"],
      ["arms", "Arms"],
      ["chest", "Chest"],
      ["core", "Core"],
      ["legs", "Legs"],
    ]) {
      expect(screen.getByRole("link", { name: new RegExp(name, "i") })).toHaveAttribute(
        "href",
        `/groups/${slug}`,
      );
    }

    expect(screen.getByText("Aarav")).toBeInTheDocument();
    expect(screen.getByText("lifter@example.com")).toBeInTheDocument();
  });

  it("does not expose any other muscle group", () => {
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>,
    );

    const groupLinks = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href")?.startsWith("/groups/"));
    expect(groupLinks).toHaveLength(6);
  });
});
