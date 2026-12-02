import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { db } from '@/db/database';
import { MaterialEditView } from '@/features/notes/MaterialEditView';
import { countQuizQuestions } from '@/lib/quizParser';
import { INPUT_LIMITS } from '@/lib/validation';
import { deleteTestDatabase, resetTestDatabase } from '../../integration/testDatabase';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

import { toast } from 'sonner';

vi.mock('@/hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', setTheme: vi.fn() }),
  useIsDark: () => false,
}));

function renderMaterialEdit(route: string) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route path="/materials/new" element={<MaterialEditView />} />
        <Route path="/materials/:id/edit" element={<MaterialEditView />} />
        <Route path="/materials" element={<div>Materials List</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('MaterialEditView multi-class and subject assignment', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await resetTestDatabase();
    await db.classes.bulkAdd([
      { id: 'kelas-xb', name: 'Kelas XB', academicPeriodId: 'period-test' },
      { id: 'kelas-xa', name: 'KelasXA', academicPeriodId: 'period-test' },
      {
        id: 'kelas-arsip',
        name: 'Kelas Arsip',
        academicPeriodId: 'period-test',
        archivedAt: '2026-06-30T00:00:00.000Z',
      },
    ]);
    await db.subjects.bulkAdd([
      { id: 'subj-info', name: 'Informatika X' },
      { id: 'subj-math', name: 'Matematika X' },
    ]);
  });

  afterEach(async () => {
    await deleteTestDatabase();
  });

  it('allows assigning a material to two classes and a subject directly even without student enrollments', async () => {
    renderMaterialEdit('/materials/new');

    const titleInput = await screen.findByPlaceholderText(/Misal: Bab 1/i);
    fireEvent.change(titleInput, { target: { value: 'CS10.1 — Pengantar Ilmu Komputer' } });

    const btnXB = await screen.findByRole('button', { name: 'Kelas XB' });
    const btnXA = await screen.findByRole('button', { name: 'KelasXA' });
    fireEvent.click(btnXB);
    fireEvent.click(btnXA);

    const subjectSelect = screen.getByRole('combobox', { name: /Mata Pelajaran|Subject/i }) as HTMLSelectElement;
    // Subject must remain selectable even when the selected classes have no student enrollments yet
    expect(screen.getByRole('option', { name: 'Informatika X' })).toBeInTheDocument();
    fireEvent.change(subjectSelect, { target: { value: 'subj-info' } });
    expect(subjectSelect.value).toBe('subj-info');

    const saveButton = screen.getByRole('button', { name: /simpan|save/i });
    fireEvent.click(saveButton);

    await waitFor(async () => {
      const notes = await db.notes.where('type').equals('materi').toArray();
      expect(notes).toHaveLength(1);
      expect(notes[0]).toMatchObject({
        title: 'CS10.1 — Pengantar Ilmu Komputer',
        classIds: ['kelas-xb', 'kelas-xa'],
        subjectId: 'subj-info',
      });
    });
  });

  it('preserves existing subject selection in UI and DB when assigning two classes without student enrollments', async () => {
    await db.notes.add({
      id: 'mat-1',
      title: 'CS10.1',
      content: 'Konten materi',
      type: 'materi',
      classIds: [],
      subjectId: 'subj-info',
      createdAt: new Date('2026-11-23T00:00:00.000Z'),
    });

    renderMaterialEdit('/materials/mat-1/edit');

    const subjectSelect = (await screen.findByRole('combobox', { name: /Mata Pelajaran|Subject/i })) as HTMLSelectElement;
    await waitFor(() => {
      expect(subjectSelect.value).toBe('subj-info');
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Kelas XB' }));
    fireEvent.click(await screen.findByRole('button', { name: 'KelasXA' }));

    // Must NOT fall back to "none" ("Tidak Terikat Mapel") visually or in state
    expect(subjectSelect.value).toBe('subj-info');

    fireEvent.click(screen.getByRole('button', { name: /simpan|save/i }));

    await waitFor(async () => {
      const updated = await db.notes.get('mat-1');
      expect(updated).toMatchObject({
        classIds: ['kelas-xb', 'kelas-xa'],
        subjectId: 'subj-info',
      });
    });
  });

  it('surfaces archived classes already assigned to a material so they can be toggled off', async () => {
    await db.notes.add({
      id: 'mat-archived',
      title: 'Materi Lama',
      content: 'Konten',
      type: 'materi',
      classIds: ['kelas-arsip', 'kelas-xa'],
      createdAt: new Date('2026-11-23T00:00:00.000Z'),
    });

    renderMaterialEdit('/materials/mat-archived/edit');

    const archivedBtn = await screen.findByRole('button', { name: /Kelas Arsip/i });
    expect(archivedBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('supports title editing, Quiz Template insertion via Insert menu, word count, and Ctrl+S save in Visual Mode', async () => {
    renderMaterialEdit('/materials/new');

    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    // Header shortcut buttons for image and quiz are removed in favor of the Insert (+) menu
    expect(screen.queryByRole('button', { name: 'Sisipkan Gambar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sisipkan Kuis' })).not.toBeInTheDocument();

    const titleInput = screen.getByRole('textbox', { name: 'Judul' });
    fireEvent.change(titleInput, { target: { value: 'Bab 1 - Ekosistem' } });

    fireEvent.click(screen.getByRole('button', { name: /Sisipkan elemen/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Template Kuis/i }));

    await waitFor(() => {
      const wordCounter = screen.getByText(/kata$/);
      expect(wordCounter.textContent).not.toBe('0 kata');
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Markdown' }));
    const markdownArea = screen.getByRole('textbox', { name: /Markdown Source Mode/i }) as HTMLTextAreaElement;
    expect(markdownArea.value).toContain('## Soal 1');
    expect(markdownArea.value).toContain('[*]');

    fireEvent.keyDown(window, { key: 's', ctrlKey: true });

    await waitFor(async () => {
      const savedNotes = await db.notes.where('type').equals('materi').toArray();
      expect(savedNotes).toHaveLength(1);
      expect(savedNotes[0].title).toBe('Bab 1 - Ekosistem');
      expect(savedNotes[0].content).toContain('## Soal 1');
      expect(savedNotes[0].content).toContain('[*]');
    });
  });

  it('inserts consecutive Quiz Templates at top-level via Insert menu in Visual Mode', async () => {
    renderMaterialEdit('/materials/new');

    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    fireEvent.click(screen.getByRole('button', { name: /Sisipkan elemen/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Template Kuis/i }));

    const visualEditor = screen.getByRole('textbox', { name: /Visual Mode/i });
    await waitFor(() => {
      expect(visualEditor).toHaveTextContent('Soal 1');
    });

    // Cursor is now inside the bulletList of Soal 1; inserting a second quiz must stay top-level
    fireEvent.click(screen.getByRole('button', { name: /Sisipkan elemen/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Template Kuis/i }));

    await waitFor(() => {
      expect(visualEditor).toHaveTextContent('Soal 2');
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Markdown' }));
    const markdownArea = screen.getByRole('textbox', { name: /Markdown Source Mode/i }) as HTMLTextAreaElement;
    expect(markdownArea.value).toContain('## Soal 1');
    expect(markdownArea.value).toContain('## Soal 2');
    expect(countQuizQuestions(markdownArea.value)).toBe(2);
  });

  it('shows localized error toast when content exceeds INPUT_LIMITS.noteContent on save', async () => {
    renderMaterialEdit('/materials/new');

    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    fireEvent.change(screen.getByRole('textbox', { name: 'Judul' }), {
      target: { value: 'Materi Terlalu Panjang' },
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Markdown' }));
    const markdownArea = screen.getByRole('textbox', { name: /Markdown Source Mode/i });
    fireEvent.change(markdownArea, {
      target: { value: 'a'.repeat(INPUT_LIMITS.noteContent + 1) },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Simpan Catatan' }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        `Isi catatan melebihi batas maksimum ${INPUT_LIMITS.noteContent.toLocaleString('id-ID')} karakter.`,
      );
    });
    expect(await db.notes.where('type').equals('materi').count()).toBe(0);
  });
});
