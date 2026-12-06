import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db/database";
import { AttendanceView } from "@/features/attendance/AttendanceView";
import { AttendanceSection } from "@/features/attendance/components/AttendanceSection";
import { GradebookView } from "@/features/grades/GradebookView";
import { GradebookTable } from "@/features/grades/components/GradebookTable";
import { GradeService } from "@/services/GradeService";
import { useUiStore } from "@/store/uiStore";
import { deleteTestDatabase, resetTestDatabase } from "../integration/testDatabase";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 56,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        key: index,
        start: index * 56,
        size: 56,
      })),
    scrollToIndex: vi.fn(),
  }),
}));

describe("ENI-184 Assessment Flows Redesigned Views", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    act(() => {
      useUiStore.setState({ language: "id" });
    });
    await db.classes.add({
      id: "class-demo",
      name: "Kelas Demo A",
      academicPeriodId: "period-demo",
    });
    await db.students.bulkAdd([
      { id: "student-1", name: "Siswa Contoh 01", nis: "DEMO-0001" },
      { id: "student-2", name: "Siswa Contoh 02", nis: "DEMO-0002" },
    ]);
    await db.classEnrollments.bulkAdd([
      {
        id: "enr-1",
        classId: "class-demo",
        studentId: "student-1",
        enrolledAt: "2026-07-01",
      },
      {
        id: "enr-2",
        classId: "class-demo",
        studentId: "student-2",
        enrolledAt: "2026-07-01",
      },
    ]);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await deleteTestDatabase();
  });

  describe("AttendanceView & AttendanceSection", () => {
    it("renders PageHeader and prompts to select a class when standalone", async () => {
      const { container } = render(<AttendanceView />);

      expect(
        await screen.findByRole("heading", { name: "Presensi" }),
      ).toBeInTheDocument();
      expect(
        container.querySelector('[data-slot="page-header"]'),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/pilih kelas terlebih dahulu/i),
      ).toBeInTheDocument();
    });

    it("renders neutral summary KPI cards and accessible segmented status buttons", async () => {
      render(<AttendanceSection classId="class-demo" embedded />);

      await waitFor(() => {
        expect(screen.getByText("Siswa Contoh 01")).toBeInTheDocument();
      });

      const statusGroups = screen.getAllByRole("group");
      expect(statusGroups).toHaveLength(2);

      const firstStudentHadir = screen.getAllByRole("button", {
        name: /^hadir$/i,
      })[0];
      const firstStudentSakit = screen.getAllByRole("button", {
        name: /^sakit$/i,
      })[0];

      expect(firstStudentHadir).toHaveAttribute("aria-pressed", "true");
      expect(firstStudentSakit).toHaveAttribute("aria-pressed", "false");

      fireEvent.click(firstStudentSakit);

      expect(firstStudentSakit).toHaveAttribute("aria-pressed", "true");
      expect(firstStudentHadir).toHaveAttribute("aria-pressed", "false");
    });
  });

  describe("GradebookView & GradebookTable", () => {
    it("renders PageHeader and empty state before a class is selected", () => {
      const { container } = render(<GradebookView />);

      expect(
        container.querySelector('[data-slot="page-header"]'),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Daftar Nilai" }),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/pilih kelas untuk melihat daftar nilai/i),
      ).toBeInTheDocument();
    });

    it("renders semantic KKM pass, fail, and ungraded badges with text labels", () => {
      const t = (key: string) => {
        const labels: Record<string, string> = {
          "gradebookPage.thNo": "No",
          "gradebookPage.thName": "Nama Siswa",
          "gradebookPage.average": "Rata-rata",
          "gradebookPage.kkmPass": "Tuntas",
          "gradebookPage.kkmFail": "Belum Tuntas",
          "gradebookPage.kkmPending": "Belum Dinilai",
          "gradebookPage.scoreBelowKkmHint": "Di bawah KKM",
          "gradebookPage.columnMenuLabel": "Aksi kolom",
          "gradebookPage.scoreInputLabel": "Nilai",
          "gradebookPage.rename": "Ubah Nama",
          "gradebookPage.deleteColumn": "Hapus Kolom",
          "gradebookPage.renameTitle": "Ubah Nama Kolom",
          "gradebookPage.renameDesc": "Masukkan nama baru",
          "gradebookPage.evalName": "Nama Evaluasi",
          "common.cancel": "Batal",
          "common.save": "Simpan",
        };
        return labels[key] ?? key;
      };

      render(
        <GradebookTable
          students={[
            { id: "s1", name: "Siswa Contoh 01" },
            { id: "s2", name: "Siswa Contoh 02" },
            { id: "s3", name: "Siswa Contoh 03" },
          ]}
          evaluations={["Tugas 1", "UTS"]}
          gradesMap={{
            s1: { "Tugas 1": "80", UTS: "90" },
            s2: { "Tugas 1": "60", UTS: "70" },
            s3: {},
          }}
          kkm={75}
          t={t}
          onScoreChange={vi.fn()}
          onScoreBlur={vi.fn()}
          onScoreFocus={vi.fn()}
          onRenameEval={vi.fn().mockResolvedValue(true)}
          onDeleteEval={vi.fn()}
        />,
      );

      expect(screen.getByText("85.0")).toBeInTheDocument();
      expect(screen.getByText("Tuntas")).toBeInTheDocument();
      expect(screen.getByText("65.0")).toBeInTheDocument();
      expect(screen.getByText("Belum Tuntas")).toBeInTheDocument();
      expect(screen.getByText("Belum Dinilai")).toBeInTheDocument();

      const belowKkmInput = screen.getByDisplayValue("60");
      const passingInput = screen.getByDisplayValue("80");
      expect(belowKkmInput).toHaveAttribute("aria-invalid", "true");
      expect(passingInput).not.toHaveAttribute("aria-invalid", "true");
    });

    it("calculates scoped evaluation averages accurately in GradeService", () => {
      expect(
        GradeService.calculateAverageForEvaluations(
          { "Tugas 1": "80", UTS: "90" },
          ["Tugas 1", "UTS"],
        ),
      ).toBe(85);
      expect(
        GradeService.calculateAverageForEvaluations(
          { "Tugas 1": "80", UTS: "90" },
          ["UTS"],
        ),
      ).toBe(90);
      expect(
        GradeService.calculateAverageForEvaluations({}, ["Tugas 1"]),
      ).toBeNull();
    });
  });
});
