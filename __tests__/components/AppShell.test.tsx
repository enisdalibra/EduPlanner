import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppLayout } from "@/components/layout/AppLayout";
import { ThemeProvider } from "@/hooks/useTheme";
import { useUiStore } from "@/store/uiStore";

const mocks = vi.hoisted(() => ({
  preloadRoute: vi.fn(() => Promise.resolve()),
  getProfile: vi.fn(),
  getClass: vi.fn(),
  getStudent: vi.fn(),
}));

vi.mock("@/routes/lazyRoutes", () => ({
  preloadRoute: mocks.preloadRoute,
}));

vi.mock("@/hooks/useAutoSync", () => ({
  useAutoSync: vi.fn(),
}));

vi.mock("@/hooks/useNotificationScheduler", () => ({
  useNotificationScheduler: vi.fn(),
}));

vi.mock("@/features/classes/api", () => ({
  getClasses: vi.fn(() => []),
}));

vi.mock("@/db/database", () => ({
  db: {
    profile: { get: mocks.getProfile },
    classes: { get: mocks.getClass },
    students: { get: mocks.getStudent },
    subjects: { toArray: vi.fn(() => []) },
  },
}));

vi.mock("dexie-react-hooks", () => ({
  useLiveQuery: (query: () => unknown) => query(),
}));

function renderAt(initialPath: string) {
  return render(
    <ThemeProvider defaultTheme="light" storageKey="test-app-shell-theme">
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<div>Dashboard Page</div>} />
            <Route path="/profile" element={<div>Profile Page</div>} />
            <Route path="/subjects" element={<div>Subjects Page</div>} />
            <Route path="/classes" element={<div>Classes Page</div>} />
            <Route path="/classes/:id" element={<div>Class Detail Page</div>} />
            <Route path="/students" element={<div>Students Page</div>} />
            <Route path="/students/:id" element={<div>Student Detail Page</div>} />
            <Route path="/attendance" element={<div>Attendance Page</div>} />
            <Route path="/grades" element={<div>Grades Page</div>} />
            <Route path="/materials" element={<div>Materials Page</div>} />
            <Route path="/journals" element={<div>Journals Page</div>} />
            <Route path="/evaluations" element={<div>Evaluations Page</div>} />
            <Route path="/teaching-logs" element={<div>Teaching Logs Page</div>} />
            <Route path="/calendar" element={<div>Calendar Page</div>} />
            <Route path="/settings" element={<div>Settings Page</div>} />
            <Route path="/about" element={<div>About Page</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe("AppShell (AppLayout, Sidebar, Topbar)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    document.documentElement.classList.remove("light", "dark");
    act(() => {
      useUiStore.setState({
        language: "id",
        sidebarCollapsed: false,
        sidebarOpen: false,
      });
    });
    mocks.getProfile.mockReturnValue({
      id: "default",
      name: "Guru Contoh 01",
      role: "Pengajar Demo",
    });
    mocks.getClass.mockImplementation((id: string) =>
      id === "cls-1" ? { id: "cls-1", name: "Kelas Demo A" } : undefined
    );
    mocks.getStudent.mockImplementation((id: string) =>
      id === "stu-1" ? { id: "stu-1", name: "Siswa Contoh 01" } : undefined
    );
  });

  it("renders inset Sidebar with 3 navigation groups, footer links, calm offline badge, and persists collapse state in useUiStore", () => {
    const { container } = renderAt("/");

    const sidebarEl = container.querySelector('[data-slot="sidebar"]');
    expect(sidebarEl).toHaveAttribute("data-variant", "inset");
    expect(sidebarEl).toHaveAttribute("data-state", "expanded");

    expect(screen.getByText("Ringkasan")).toBeInTheDocument();
    expect(screen.getByText("Akademik")).toBeInTheDocument();
    expect(screen.getByText("Pengajaran")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Pengaturan (Backup)" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tentang / Bantuan" })).toBeInTheDocument();

    const offlineStatus = container.querySelector('[data-slot="sidebar-offline-status"]');
    expect(offlineStatus).toBeInTheDocument();
    expect(offlineStatus?.innerHTML).not.toContain("animate-pulse");

    fireEvent.click(screen.getByRole("button", { name: "Alihkan Sidebar" }));
    expect(useUiStore.getState().sidebarCollapsed).toBe(true);
    expect(sidebarEl).toHaveAttribute("data-state", "collapsed");
  });

  it("prefetches routes on pointer enter and focus", () => {
    renderAt("/");

    const classesLink = screen.getByRole("link", { name: "Kelas" });
    fireEvent.pointerEnter(classesLink);
    expect(mocks.preloadRoute).toHaveBeenCalledWith("/classes");

    const settingsLink = screen.getByRole("link", { name: "Pengaturan (Backup)" });
    fireEvent.focus(settingsLink);
    expect(mocks.preloadRoute).toHaveBeenCalledWith("/settings");
  });

  it("opens teacher profile dropdown to switch theme and navigate to /profile", async () => {
    renderAt("/");

    fireEvent.click(screen.getByRole("button", { name: "Menu Profil Pengajar" }));

    const darkOption = await screen.findByRole("menuitemradio", { name: "Gelap" });
    fireEvent.click(darkOption);
    await waitFor(() => {
      expect(document.documentElement.classList.contains("dark")).toBe(true);
    });

    if (!screen.queryByRole("menuitem", { name: /Profil/ })) {
      fireEvent.click(screen.getByRole("button", { name: "Menu Profil Pengajar" }));
    }
    const profileItem = await screen.findByRole("menuitem", { name: /Profil/ });
    fireEvent.click(profileItem);

    await waitFor(() => {
      expect(screen.getByText("Profile Page")).toBeInTheDocument();
    });
  });

  it.each([
    ["/", ["Dashboard"]],
    ["/calendar", ["Ringkasan", "Kalender"]],
    ["/classes", ["Akademik", "Kelas"]],
    ["/classes/", ["Akademik", "Kelas"]],
    ["/classes/cls-1", ["Akademik", "Kelas", "Kelas Demo A"]],
    ["/subjects", ["Akademik", "Mata Pelajaran"]],
    ["/students", ["Akademik", "Siswa"]],
    ["/students/stu-1", ["Akademik", "Siswa", "Siswa Contoh 01"]],
    ["/attendance", ["Akademik", "Absensi"]],
    ["/grades", ["Akademik", "Buku Nilai"]],
    ["/materials", ["Pengajaran", "Materi Ajar"]],
    ["/journals", ["Pengajaran", "Jurnal Guru"]],
    ["/evaluations", ["Pengajaran", "Soal Evaluasi"]],
    ["/teaching-logs", ["Pengajaran", "Log Mengajar"]],
    ["/profile", ["Profil"]],
    ["/settings", ["Pengaturan (Backup)"]],
    ["/about", ["Tentang / Bantuan"]],
  ])("renders dynamic breadcrumb accurately for route %s", (routePath, expectedTrail) => {
    renderAt(routePath);

    const nav = screen.getByRole("navigation", { name: "breadcrumb" });
    for (const label of expectedTrail) {
      expect(nav).toHaveTextContent(label);
    }

    const currentPage = nav.querySelector('[data-slot="breadcrumb-page"]');
    expect(currentPage).toHaveTextContent(expectedTrail[expectedTrail.length - 1]);
  });

  it("provides clickable parent links on detail route breadcrumbs", () => {
    renderAt("/classes/cls-1");
    const nav = screen.getByRole("navigation", { name: "breadcrumb" });
    const classesCrumb = nav.querySelector('a[href="/classes"]');
    expect(classesCrumb).toBeInTheDocument();
    expect(classesCrumb).toHaveTextContent("Kelas");
  });
});
