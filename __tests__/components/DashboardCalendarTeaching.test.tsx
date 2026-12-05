import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CalendarView } from "@/features/calendar/CalendarView";
import { TaskDialog } from "@/features/calendar/TaskDialog";
import { TeachingStatsChart } from "@/features/dashboard/components/TeachingStatsChart";
import { DashboardView } from "@/features/dashboard/DashboardView";
import { TeachingLogsView } from "@/features/teaching/TeachingLogsView";
import { useUiStore } from "@/store/uiStore";

const mocks = vi.hoisted(() => ({
  dashboardStats: vi.fn(),
  liveQueryResult: vi.fn(),
  deleteTeachingSession: vi.fn(() => Promise.resolve()),
  recordTeachingSession: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/features/dashboard/hooks/useDashboardStats", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/dashboard/hooks/useDashboardStats")
    >();
  return {
    ...actual,
    useDashboardStats: (...args: Parameters<typeof actual.useDashboardStats>) =>
      mocks.dashboardStats(...args),
  };
});

vi.mock("dexie-react-hooks", () => ({
  useLiveQuery: () => mocks.liveQueryResult(),
}));

vi.mock("@/features/teaching/api", () => ({
  deleteTeachingSession: mocks.deleteTeachingSession,
  recordTeachingSession: mocks.recordTeachingSession,
}));

vi.mock("@/features/calendar/api", () => ({
  createTask: vi.fn(() => Promise.resolve()),
  updateTask: vi.fn(() => Promise.resolve()),
  deleteTask: vi.fn(() => Promise.resolve()),
  toggleTaskStatus: vi.fn(() => Promise.resolve()),
}));

describe("ENI-182 Redesigned Views (Dashboard, Calendar, Teaching Logs)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    act(() => {
      useUiStore.setState({ language: "id" });
    });
  });

  describe("DashboardView", () => {
    it("renders PageHeader, neutral KPI cards with tabular-nums, and populated content", () => {
      mocks.dashboardStats.mockReturnValue({
        stats: {
          classes: 4,
          students: 120,
          notes: [
            {
              id: "note-1",
              title: "Materi Demo Aljabar",
              content: "Ringkasan materi demo",
              type: "materi",
              createdAt: new Date("2026-12-01T08:00:00Z").toISOString(),
            },
          ],
          tasks: [],
          activeTasks: 3,
          todayClasses: [],
          teachingSessions: [],
          subjects: [],
          bars: {
            attendance: { main: 80, other: 10 },
            grades: { main: 70, other: 85 },
            tasks: { main: 50, other: 50 },
            notes: { main: 40, other: 60 },
          },
        },
        teachingStats: {
          chartData: [{ month: "Des 2026", hours: 12.5, sessions: 8 }],
          totalHours: 12.5,
          totalSessions: 8,
        },
        storageUsage: { percent: 12, used: "4.2MB" },
        loadError: false,
      });

      const { container } = render(
        <MemoryRouter>
          <DashboardView />
        </MemoryRouter>,
      );

      expect(
        container.querySelector('[data-slot="page-header"]'),
      ).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Export Data" })).toBeInTheDocument();

      const cards = container.querySelectorAll('[data-slot="card"]');
      expect(cards.length).toBeGreaterThanOrEqual(4);
      expect(container.innerHTML).not.toContain("bg-gradient-to-br");
      expect(container.innerHTML).not.toContain("shadow-primary-glow");

      expect(screen.getByText("4")).toHaveClass("tabular-nums");
      expect(screen.getByText("120")).toHaveClass("tabular-nums");
      expect(screen.getByText("Materi Demo Aljabar")).toBeInTheDocument();
    });

    it("renders loading skeletons when stats are undefined", () => {
      mocks.dashboardStats.mockReturnValue({
        stats: undefined,
        teachingStats: { chartData: [], totalHours: 0, totalSessions: 0 },
        storageUsage: { percent: 0, used: "0MB" },
        loadError: false,
      });

      const { container } = render(
        <MemoryRouter>
          <DashboardView />
        </MemoryRouter>,
      );

      expect(
        container.querySelectorAll('[data-slot="skeleton"]').length,
      ).toBeGreaterThan(0);
    });

    it("renders destructive alert when loadError is true", () => {
      mocks.dashboardStats.mockReturnValue({
        stats: null,
        teachingStats: { chartData: [], totalHours: 0, totalSessions: 0 },
        storageUsage: { percent: 0, used: "0MB" },
        loadError: true,
      });

      render(
        <MemoryRouter>
          <DashboardView />
        </MemoryRouter>,
      );

      expect(screen.getByRole("alert")).toHaveTextContent(
        "Gagal memuat data dashboard",
      );
    });
  });

  describe("TeachingStatsChart", () => {
    it("renders empty state when data is empty", () => {
      render(
        <TeachingStatsChart
          data={[]}
          emptyLabel="Belum ada data"
          hoursLabel="Jam"
          titleLabel="Statistik Jam Mengajar"
        />,
      );

      expect(screen.getByText("Belum ada data")).toBeInTheDocument();
    });

    it("renders inside shadcn ChartContainer with --chart-2 token", () => {
      const { container } = render(
        <TeachingStatsChart
          data={[{ month: "Des 2026", hours: 6.5, sessions: 4 }]}
          emptyLabel="Belum ada data"
          hoursLabel="Jam"
          titleLabel="Statistik Jam Mengajar"
        />,
      );

      const chartEl = container.querySelector('[data-slot="chart"]');
      expect(chartEl).toBeInTheDocument();
      const styleEl = chartEl?.querySelector("style");
      expect(styleEl?.textContent).toContain("var(--chart-2)");
    });
  });

  describe("CalendarView & TaskDialog", () => {
    it("renders PageHeader, calendar Card, and month controls", () => {
      let callCount = 0;
      mocks.liveQueryResult.mockImplementation(() => {
        const index = callCount % 3;
        callCount += 1;
        if (index === 0) {
          return {
            tasks: [],
            classes: [{ id: "cls-1", name: "Kelas Demo A" }],
            subjects: [],
            schedules: [],
          };
        }
        return [];
      });

      const { container } = render(
        <MemoryRouter>
          <CalendarView />
        </MemoryRouter>,
      );

      expect(
        container.querySelector('[data-slot="page-header"]'),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Kalender & Tugas" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Bulan sebelumnya" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Bulan berikutnya" }),
      ).toBeInTheDocument();
    });

    it("renders TaskDialog with form fields and tag input", () => {
      mocks.liveQueryResult.mockReturnValue([]);

      render(
        <TaskDialog
          open={true}
          onOpenChange={vi.fn()}
          defaultDate={new Date("2026-12-06T00:00:00")}
        />,
      );

      expect(
        screen.getByText("Tambah Tugas / Agenda Baru"),
      ).toBeInTheDocument();
      expect(screen.getByLabelText("Judul Tugas / Agenda *")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Simpan" })).toBeInTheDocument();
    });
  });

  describe("TeachingLogsView", () => {
    it("renders PageHeader, neutral KPI cards, shadcn Table, and AlertDialog on delete", () => {
      const startTime = new Date("2026-12-06T08:00:00").getTime();
      const endTime = new Date("2026-12-06T09:30:00").getTime();

      mocks.liveQueryResult.mockReturnValue({
        teachingSessions: [
          {
            id: "sess-1",
            classId: "cls-1",
            date: "2026-12-06",
            startTime,
            endTime,
            durationMinutes: 90,
          },
        ],
        classes: [{ id: "cls-1", name: "Kelas Demo A" }],
        subjects: [],
        notes: [],
        enrollments: [],
      });

      const { container } = render(
        <MemoryRouter>
          <TeachingLogsView />
        </MemoryRouter>,
      );

      expect(
        container.querySelector('[data-slot="page-header"]'),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Log Mengajar" }),
      ).toBeInTheDocument();
      expect(container.querySelector('[data-slot="table"]')).toBeInTheDocument();
      expect(container.innerHTML).not.toContain("bg-gradient-to-br");

      const deleteButtons = screen.getAllByRole("button", { name: "Hapus" });
      fireEvent.click(deleteButtons[0]);

      expect(screen.getByText("Hapus Log Mengajar")).toBeInTheDocument();
      expect(
        screen.getByText(
          "Apakah Anda yakin ingin menghapus catatan log mengajar ini?",
        ),
      ).toBeInTheDocument();
    });

    it("renders loading skeletons when logsData is undefined", () => {
      mocks.liveQueryResult.mockReturnValue(undefined);

      const { container } = render(
        <MemoryRouter>
          <TeachingLogsView />
        </MemoryRouter>,
      );

      expect(
        container.querySelectorAll('[data-slot="skeleton"]').length,
      ).toBeGreaterThan(0);
    });
  });
});
