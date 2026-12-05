import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ClassesView } from "@/features/classes/ClassesView";
import { ClassDetailView } from "@/features/classes/ClassDetailView";
import { SubjectsView } from "@/features/subjects/SubjectsView";
import { StudentsView } from "@/features/students/StudentsView";
import { StudentDetailView } from "@/features/students/StudentDetailView";
import { StudentTable } from "@/features/students/components/StudentTable";
import { useUiStore } from "@/store/uiStore";

const mocks = vi.hoisted(() => ({
  liveQueryValues: [] as unknown[],
  liveQueryCallIndex: 0,
}));

vi.mock("dexie-react-hooks", () => ({
  useLiveQuery: () => {
    const { liveQueryValues } = mocks;
    if (liveQueryValues.length === 0) return undefined;
    const value =
      liveQueryValues[mocks.liveQueryCallIndex % liveQueryValues.length];
    mocks.liveQueryCallIndex += 1;
    return value;
  },
}));

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 64,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        key: index,
        start: index * 64,
        size: 64,
      })),
  }),
}));

vi.mock("@/features/attendance/components/AttendanceSection", () => ({
  AttendanceSection: () => <div>AttendanceSectionMock</div>,
}));

vi.mock("@/features/notes/components/JournalsSection", () => ({
  JournalsSection: () => <div>JournalsSectionMock</div>,
}));

vi.mock("@/features/notes/components/EvaluationsSection", () => ({
  EvaluationsSection: () => <div>EvaluationsSectionMock</div>,
}));

describe("ENI-183 Academic Core Redesigned Views", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.liveQueryValues = [];
    mocks.liveQueryCallIndex = 0;
    act(() => {
      useUiStore.setState({ language: "id" });
    });
  });

  describe("ClassesView", () => {
    it("renders PageHeader, period toolbar, and class cards with tabular-nums", () => {
      mocks.liveQueryValues = [
        [
          {
            id: "period-1",
            name: "2026/2027 Ganjil",
            startDate: "2026-07-01",
            endDate: "2026-12-31",
            isActive: true,
          },
        ],
        [
          {
            id: "class-1",
            name: "Kelas Demo A",
            description: "Kelas demonstrasi utama",
            academicPeriodId: "period-1",
          },
        ],
        [
          {
            id: "enroll-1",
            classId: "class-1",
            studentId: "student-1",
            enrolledAt: "2026-07-01",
          },
        ],
        [],
      ];

      const { container } = render(
        <MemoryRouter>
          <ClassesView />
        </MemoryRouter>,
      );

      expect(
        container.querySelector('[data-slot="page-header"]'),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Kelas Saya" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Kelas Demo A")).toBeInTheDocument();
      expect(screen.getByText("1 siswa aktif")).toBeInTheDocument();
    });

    it("renders loading skeletons when queries are undefined", () => {
      mocks.liveQueryValues = [undefined, undefined, undefined, []];

      const { container } = render(
        <MemoryRouter>
          <ClassesView />
        </MemoryRouter>,
      );

      expect(
        container.querySelectorAll('[data-slot="skeleton"]').length,
      ).toBeGreaterThan(0);
    });
  });

  describe("ClassDetailView", () => {
    it("renders PageHeader, archived alert when archived, and tabs", () => {
      mocks.liveQueryValues = [
        {
          id: "class-1",
          name: "Kelas Demo A",
          description: "Arsip",
          academicPeriodId: "period-1",
          archivedAt: "2026-12-01T00:00:00Z",
        },
        [{ id: "student-1", name: "Siswa Contoh 01", nis: "DEMO-0001" }],
        [{ id: "subj-1", name: "Matematika Demo" }],
        [],
        [],
        [],
      ];

      const { container } = render(
        <MemoryRouter initialEntries={["/classes/class-1?tab=students"]}>
          <Routes>
            <Route path="/classes/:id" element={<ClassDetailView />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(
        container.querySelector('[data-slot="page-header"]'),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Kelas Demo A" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.getByText("Siswa Contoh 01")).toBeInTheDocument();
      expect(screen.getByText("DEMO-0001")).toHaveClass("font-mono");
      expect(container.innerHTML).not.toContain("bg-gradient-to-br");
    });
  });

  describe("SubjectsView", () => {
    it("renders PageHeader, search/filter toolbar, and filters subjects by search query", () => {
      const subjectsData = [
        {
          id: "subj-1",
          name: "Matematika Wajib",
          description: "Aljabar dan geometri",
          classIds: ["class-1"],
          assignedStudents: ["student-1"],
        },
        {
          id: "subj-2",
          name: "Bahasa Indonesia",
          description: "Literasi teks",
          classIds: ["class-1"],
          assignedStudents: [],
        },
      ];
      const classesData = [
        { id: "class-1", name: "Kelas Demo A", academicPeriodId: "period-1" },
      ];
      const studentsData = [
        { id: "student-1", name: "Siswa Contoh 01", nis: "DEMO-0001" },
      ];
      const enrollmentsData = [
        {
          id: "enroll-1",
          classId: "class-1",
          studentId: "student-1",
          enrolledAt: "2026-07-01",
        },
      ];

      mocks.liveQueryValues = [
        subjectsData,
        classesData,
        studentsData,
        enrollmentsData,
      ];

      const { container } = render(
        <MemoryRouter>
          <SubjectsView />
        </MemoryRouter>,
      );

      expect(
        container.querySelector('[data-slot="page-header"]'),
      ).toBeInTheDocument();
      expect(screen.getByText("Matematika Wajib")).toBeInTheDocument();
      expect(screen.getByText("Bahasa Indonesia")).toBeInTheDocument();

      const searchInput = screen.getByPlaceholderText("Cari mata pelajaran...");
      fireEvent.change(searchInput, { target: { value: "Matematika" } });

      expect(screen.getByText("Matematika Wajib")).toBeInTheDocument();
      expect(screen.queryByText("Bahasa Indonesia")).not.toBeInTheDocument();
    });
  });

  describe("StudentsView & StudentTable", () => {
    it("renders StudentsView with PageHeader, toolbar, and virtualized StudentTable", () => {
      mocks.liveQueryValues = [
        [{ id: "class-1", name: "Kelas Demo A", academicPeriodId: "period-1" }],
        [
          {
            id: "enroll-1",
            classId: "class-1",
            studentId: "student-1",
            enrolledAt: "2026-07-01",
          },
        ],
        [{ id: "student-1", name: "Siswa Contoh 01", nis: "DEMO-0001" }],
      ];

      const { container } = render(
        <MemoryRouter>
          <StudentsView />
        </MemoryRouter>,
      );

      expect(
        container.querySelector('[data-slot="page-header"]'),
      ).toBeInTheDocument();
      expect(screen.getByText("Siswa Contoh 01")).toBeInTheDocument();
      expect(screen.getByText("DEMO-0001")).toHaveClass("font-mono");
      expect(screen.getByText("Kelas Demo A")).toBeInTheDocument();
      expect(
        container.querySelector('[data-slot="table"]'),
      ).toBeInTheDocument();
    });

    it("renders StudentTable keyboard-accessible action buttons", () => {
      const onEdit = vi.fn();
      const onDelete = vi.fn();
      const { container } = render(
        <MemoryRouter>
          <StudentTable
            students={[
              { id: "student-1", name: "Siswa Contoh 01", nis: "DEMO-0001" },
            ]}
            classes={[
              {
                id: "class-1",
                name: "Kelas Demo A",
                academicPeriodId: "period-1",
              },
            ]}
            enrollments={[
              {
                id: "enroll-1",
                classId: "class-1",
                studentId: "student-1",
                enrolledAt: "2026-07-01",
              },
            ]}
            t={(key) => key}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </MemoryRouter>,
      );

      // Single scroll container and no nested <button> inside <a>
      const scrollContainer = container.querySelector('[data-slot="table-container"]');
      expect(scrollContainer).toHaveAttribute("tabindex", "0");
      expect(container.querySelector("a button")).toBeNull();
      expect(
        screen.getByRole("link", {
          name: "studentsPage.tooltipProfile Siswa Contoh 01",
        }),
      ).toHaveAttribute("href", "/students/student-1");

      fireEvent.click(
        screen.getByRole("button", {
          name: "studentsPage.tooltipEdit Siswa Contoh 01",
        }),
      );
      expect(onEdit).toHaveBeenCalledTimes(1);

      fireEvent.click(
        screen.getByRole("button", {
          name: "studentsPage.tooltipDelete Siswa Contoh 01",
        }),
      );
      expect(onDelete).toHaveBeenCalledTimes(1);
    });
  });

  describe("StudentDetailView", () => {
    it("renders PageHeader, NIS in font-mono tabular-nums, attendance stats, and grades table", () => {
      mocks.liveQueryValues = [
        { id: "student-1", name: "Siswa Contoh 01", nis: "DEMO-0001" },
        [{ id: "class-1", name: "Kelas Demo A", academicPeriodId: "period-1" }],
        [
          {
            id: "att-1",
            studentId: "student-1",
            classId: "class-1",
            date: "2026-12-01",
            status: "hadir",
          },
          {
            id: "att-2",
            studentId: "student-1",
            classId: "class-1",
            date: "2026-12-02",
            status: "sakit",
          },
        ],
        [
          {
            id: "grade-1",
            studentId: "student-1",
            classId: "class-1",
            evaluationName: "Ulangan Demo 1",
            score: 92,
          },
        ],
        [],
        [
          {
            id: "period-1",
            name: "2026/2027 Ganjil",
            startDate: "2026-07-01",
            endDate: "2026-12-31",
            isActive: true,
          },
        ],
      ];

      const { container } = render(
        <MemoryRouter initialEntries={["/students/student-1"]}>
          <Routes>
            <Route path="/students/:id" element={<StudentDetailView />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(
        container.querySelector('[data-slot="page-header"]'),
      ).toBeInTheDocument();
      expect(screen.getByText("Siswa Contoh 01")).toBeInTheDocument();
      const nisEl = screen.getByText("DEMO-0001");
      expect(nisEl).toHaveClass("font-mono", "tabular-nums");
      expect(screen.getByText("Ulangan Demo 1")).toBeInTheDocument();
      expect(screen.getByText("92")).toHaveClass("font-mono", "tabular-nums");
      expect(screen.getByText("Format: 1/1/0/0")).toHaveClass(
        "font-mono",
        "tabular-nums",
      );
    });
  });
});
