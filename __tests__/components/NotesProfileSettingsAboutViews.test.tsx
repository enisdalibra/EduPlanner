import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db/database";
import { AboutView } from "@/features/about/AboutView";
import { EvaluationsView } from "@/features/notes/EvaluationsView";
import { JournalsView } from "@/features/notes/JournalsView";
import { MaterialsView } from "@/features/notes/MaterialsView";
import { ProfileView } from "@/features/profile/ProfileView";
import { SettingsView } from "@/features/settings/SettingsView";
import { ThemeProvider } from "@/hooks/useTheme";
import { useSyncStore } from "@/store/syncStore";
import { useUiStore } from "@/store/uiStore";
import { deleteTestDatabase, resetTestDatabase } from "../integration/testDatabase";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

import { toast } from "sonner";

describe("ENI-185 Notes Hubs, Profile, Settings, & About views", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    useUiStore.setState({ language: "id", showNotificationDetails: false });
    useSyncStore.setState({
      provider: "disconnected",
      autoSyncEnabled: false,
      isSyncing: false,
    });
    await resetTestDatabase();

    await db.classes.add({
      id: "class-demo-a",
      name: "Kelas Demo A",
      academicPeriodId: "period-test",
    });
    await db.subjects.add({
      id: "subj-math",
      name: "Matematika",
      assignedStudents: [],
      classIds: ["class-demo-a"],
    });
  });

  afterEach(async () => {
    await deleteTestDatabase();
  });

  it("MaterialsView filters materials by search query and deletes via AlertDialog", async () => {
    await db.notes.bulkAdd([
      {
        id: "mat-1",
        title: "Aljabar Linear",
        content: "Matriks dan vektor",
        type: "materi",
        classIds: ["class-demo-a"],
        subjectId: "subj-math",
        createdAt: new Date("2026-08-01T08:00:00Z"),
      },
      {
        id: "mat-2",
        title: "Geometri Ruang",
        content: "Kubus dan limas",
        type: "materi",
        createdAt: new Date("2026-08-02T08:00:00Z"),
      },
    ]);

    render(
      <MemoryRouter>
        <MaterialsView />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Aljabar Linear")).toBeInTheDocument();
    expect(screen.getByText("Geometri Ruang")).toBeInTheDocument();

    // Filter triggers display localized labels rather than raw sentinel keys
    expect(screen.getByRole("combobox", { name: "Semua Kelas" })).toHaveTextContent(
      "Semua Kelas",
    );
    expect(screen.getByRole("combobox", { name: "Semua Mapel" })).toHaveTextContent(
      "Semua Mapel",
    );
    expect(screen.queryByText("__all__")).not.toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText("Cari judul atau isi catatan...");
    fireEvent.change(searchInput, { target: { value: "Aljabar" } });

    expect(screen.getByText("Aljabar Linear")).toBeInTheDocument();
    expect(screen.queryByText("Geometri Ruang")).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "TidakAdaSamaSekali" } });
    expect(screen.getByText("Tidak ada catatan yang cocok")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: /Reset Filter/i })[0]);
    expect(screen.getByText("Aljabar Linear")).toBeInTheDocument();
    expect(screen.getByText("Geometri Ruang")).toBeInTheDocument();

    // Delete first card via AlertDialog
    const deleteButtons = screen.getAllByRole("button", { name: "Hapus Catatan" });
    fireEvent.click(deleteButtons[0]);

    expect(await screen.findByText("Hapus Catatan?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hapus Permanen" }));

    await waitFor(async () => {
      expect(await db.notes.where("type").equals("materi").count()).toBe(1);
    });
    expect(toast.success).toHaveBeenCalledWith("Dihapus");
  });

  it("JournalsView and EvaluationsView support search filtering and AlertDialog deletion", async () => {
    await db.notes.bulkAdd([
      {
        id: "jour-1",
        title: "Jurnal Pertemuan 1",
        content: "Refleksi mengajar kelas demo",
        type: "guru",
        classId: "class-demo-a",
        subjectId: "subj-math",
        createdAt: new Date("2026-08-03T08:00:00Z"),
      },
      {
        id: "eval-1",
        title: "Evaluasi Bab 1",
        content: "## Soal 1\nBerapa 2 + 2?\n\n* 4 [*]\n* 5",
        type: "evaluasi",
        classId: "class-demo-a",
        subjectId: "subj-math",
        createdAt: new Date("2026-08-04T08:00:00Z"),
      },
    ]);

    const { unmount } = render(
      <MemoryRouter>
        <JournalsView />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Jurnal Pertemuan 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hapus Catatan" }));
    expect(await screen.findByText("Hapus Catatan?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hapus Permanen" }));

    await waitFor(async () => {
      expect(await db.notes.where("type").equals("guru").count()).toBe(0);
    });
    unmount();

    render(
      <MemoryRouter>
        <EvaluationsView />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Evaluasi Bab 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hapus Catatan" }));
    expect(await screen.findByText("Hapus Catatan?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hapus Permanen" }));

    await waitFor(async () => {
      expect(await db.notes.where("type").equals("evaluasi").count()).toBe(0);
    });
  });

  it("ProfileView validates required full name and persists profile updates to IndexedDB", async () => {
    render(<ProfileView />);

    // Submitting with empty name triggers validation error
    fireEvent.click(screen.getByRole("button", { name: /Simpan/i }));
    expect(toast.error).toHaveBeenCalledWith("Nama lengkap wajib diisi");

    fireEvent.change(screen.getByLabelText(/Nama Lengkap/i), {
      target: { value: "Guru Demo, M.Pd." },
    });
    fireEvent.change(screen.getByLabelText(/Asal Sekolah/i), {
      target: { value: "SMA Demo Nusantara" },
    });
    fireEvent.change(screen.getByLabelText(/Jabatan/i), {
      target: { value: "Wali Kelas" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Simpan/i }));

    await waitFor(async () => {
      const saved = await db.profile.get("default");
      expect(saved?.name).toBe("Guru Demo, M.Pd.");
      expect(saved?.school).toBe("SMA Demo Nusantara");
      expect(saved?.role).toBe("Wali Kelas");
    });
    expect(toast.success).toHaveBeenCalledWith("Profil berhasil disimpan");
  });

  it("SettingsView toggles notification privacy Switch and renders backup/restore sections in dark mode", () => {
    render(
      <ThemeProvider defaultTheme="dark">
        <SettingsView />
      </ThemeProvider>,
    );

    expect(screen.getByRole("heading", { name: "Pengaturan & Backup" })).toBeInTheDocument();
    expect(screen.getByText("Detail Disembunyikan")).toBeInTheDocument();
    expect(screen.getByText("Bahasa Indonesia")).toBeInTheDocument();
    expect(screen.getByText("Gelap (Dark)")).toBeInTheDocument();
    expect(screen.getByText("Tidak Terhubung")).toBeInTheDocument();

    const privacySwitch = screen.getByRole("switch", { name: "Privasi Notifikasi" });
    fireEvent.click(privacySwitch);

    expect(useUiStore.getState().showNotificationDetails).toBe(true);
    expect(screen.getByText("Detail Ditampilkan")).toBeInTheDocument();

    expect(screen.getByRole("button", { name: /Download Backup/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Pilih file backup JSON")).toBeInTheDocument();
  });

  it("AboutView renders keyboard shortcuts table and developer info cleanly in English", () => {
    useUiStore.setState({ language: "en" });

    render(<AboutView />);

    expect(screen.getByRole("heading", { name: "About EduPlanner" })).toBeInTheDocument();
    expect(screen.getByText("Keyboard Accessibility")).toBeInTheDocument();
    expect(screen.getByText("Enisda Libra")).toBeInTheDocument();
  });
});
