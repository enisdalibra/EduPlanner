import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db/database';
import { JournalsSection } from '@/features/notes/components/JournalsSection';
import { JournalEditView } from '@/features/notes/JournalEditView';
import { ThemeProvider } from '@/hooks/useTheme';
import { INPUT_LIMITS } from '@/lib/validation';
import { DEFAULT_CONTENT_ZOOM, useUiStore } from '@/store/uiStore';
import { deleteTestDatabase, resetTestDatabase } from '../integration/testDatabase';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
  },
}));

import { toast } from 'sonner';

function renderJournals(
  ui: React.ReactElement = <JournalsSection />,
  initialEntry = '/journals',
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/journals" element={ui} />
        <Route path="/classes/:id" element={ui} />
        <Route path="/journals/new" element={<JournalEditView />} />
        <Route path="/journals/:id/edit" element={<JournalEditView />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('JournalsSection & full-screen JournalEditView', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    useUiStore.setState({ language: 'id', contentZoom: { ...DEFAULT_CONTENT_ZOOM } });
    await resetTestDatabase();
    await db.classes.add({
      id: 'class-demo-a',
      name: 'Kelas Demo A',
      academicPeriodId: 'period-test',
    });
    await db.subjects.add({
      id: 'subj-math',
      name: 'Matematika',
      assignedStudents: [],
      classIds: ['class-demo-a'],
    });
  });

  afterEach(async () => {
    useUiStore.setState({ language: 'id', contentZoom: { ...DEFAULT_CONTENT_ZOOM } });
    await deleteTestDatabase();
  });

  it('opens full-screen editor (not modal dialog) in Visual Mode and saves pure Markdown to IndexedDB', async () => {
    renderJournals();

    // Navigate to full-screen New Journal editor
    fireEvent.click(screen.getByRole('button', { name: /Tulis Catatan/i }));

    // Wait for lazy VisualEditorPane to mount
    expect(
      await screen.findByRole('toolbar', { name: 'Formatting Toolbar' }, { timeout: 5000 }),
    ).toBeInTheDocument();

    // Must render full-screen, not inside a modal dialog
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const visualTab = screen.getByRole('tab', { name: 'Visual' });
    const markdownTab = screen.getByRole('tab', { name: 'Markdown' });
    const previewTab = screen.getByRole('tab', { name: 'Pratinjau' });

    expect(visualTab).toHaveAttribute('aria-selected', 'true');
    expect(markdownTab).toHaveAttribute('aria-selected', 'false');
    expect(previewTab).toHaveAttribute('aria-selected', 'false');

    // Fill title
    const titleInput = screen.getByRole('textbox', { name: 'Judul' }) as HTMLInputElement;
    expect(titleInput.maxLength).toBe(INPUT_LIMITS.title);
    fireEvent.change(titleInput, { target: { value: 'Jurnal Kelas Demo A - Pertemuan 1' } });

    // Switch to Markdown Source Mode to verify maxLength and enter Markdown content
    fireEvent.click(markdownTab);
    const markdownTextarea = screen.getByRole('textbox', {
      name: /Markdown Source Mode/i,
    }) as HTMLTextAreaElement;
    expect(markdownTextarea.maxLength).toBe(INPUT_LIMITS.noteContent);

    const markdownBody = '## Ringkasan Pertemuan\n\n- Siswa aktif berdiskusi\n- Latihan soal **selesai**';
    fireEvent.change(markdownTextarea, { target: { value: markdownBody } });

    // Switch to Preview and verify rendered content
    fireEvent.click(screen.getByRole('tab', { name: 'Pratinjau' }));
    expect(screen.getByText('Ringkasan Pertemuan')).toBeInTheDocument();
    expect(screen.getByText('selesai')).toBeInTheDocument();

    // Save journal
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Catatan' }));

    await waitFor(async () => {
      const saved = await db.notes.where('type').equals('guru').toArray();
      expect(saved).toHaveLength(1);
      expect(saved[0].title).toBe('Jurnal Kelas Demo A - Pertemuan 1');
      expect(saved[0].content).toBe(markdownBody);
    });
    expect(toast.success).toHaveBeenCalledWith('Catatan disimpan');

    // Wait for save cycle and route replacement to settle before subsequent Ctrl+S
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Simpan Catatan' })).toBeEnabled();
    });

    // Subsequent Ctrl+S updates the same note instead of creating a duplicate
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    await waitFor(async () => {
      expect(toast.success).toHaveBeenCalledWith('Catatan diperbarui');
      expect(await db.notes.where('type').equals('guru').count()).toBe(1);
    });

    // Navigate back to list via Back button
    fireEvent.click(screen.getByRole('button', { name: /Kembali/i }));
    expect(await screen.findByText('Jurnal Kelas Demo A - Pertemuan 1')).toBeInTheDocument();
  });

  it('opens an existing Markdown journal cleanly in full-screen Visual Mode and saves updates back as pure Markdown', async () => {
    const existingMarkdown = [
      '## Evaluasi Harian',
      '',
      'Rumus $a^2 + b^2 = c^2$ sudah dipahami.',
      '',
      '![kiri|40%|Papan Tulis](asset://550e8400-e29b-41d4-a716-446655440000)',
      '',
      '- Siswa Contoh 01 hadir',
    ].join('\n');

    await db.notes.add({
      id: 'journal-existing-1',
      title: 'Jurnal Awal',
      content: existingMarkdown,
      type: 'guru',
      classId: 'class-demo-a',
      subjectId: 'subj-math',
      createdAt: new Date('2026-07-10T08:00:00Z'),
    });

    renderJournals();

    // Wait for journal card to appear and click its Edit button
    expect(await screen.findByText('Jurnal Awal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Catatan' }));

    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Verify existing Markdown rendered directly in Visual Mode before switching tabs
    const visualEditor = screen.getByRole('textbox', { name: /Visual Mode/i });
    expect(visualEditor).toHaveTextContent('Evaluasi Harian');
    expect(visualEditor).toHaveTextContent('Rumus $a^2 + b^2 = c^2$ sudah dipahami.');
    expect(visualEditor).toHaveTextContent('Siswa Contoh 01 hadir');

    // Verify existing Markdown is preserved in Markdown Source Mode
    fireEvent.click(screen.getByRole('tab', { name: 'Markdown' }));
    const textarea = screen.getByRole('textbox', {
      name: /Markdown Source Mode/i,
    }) as HTMLTextAreaElement;
    expect(textarea.value).toBe(existingMarkdown);

    // Update title and append Markdown paragraph
    const updatedMarkdown = `${existingMarkdown}\n\nTindak lanjut: latihan tambahan.`;
    fireEvent.change(screen.getByRole('textbox', { name: 'Judul' }), { target: { value: 'Jurnal Diperbarui' } });
    fireEvent.change(textarea, { target: { value: updatedMarkdown } });

    // Switch back to Visual Mode before saving to ensure Visual Mode stays synced
    fireEvent.click(screen.getByRole('tab', { name: 'Visual' }));
    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    fireEvent.click(screen.getByRole('button', { name: 'Simpan Catatan' }));

    await waitFor(async () => {
      const updated = await db.notes.get('journal-existing-1');
      expect(updated?.title).toBe('Jurnal Diperbarui');
      expect(updated?.content).toBe(updatedMarkdown);
      expect(updated?.classId).toBe('class-demo-a');
      expect(updated?.subjectId).toBe('subj-math');
    });
    expect(toast.success).toHaveBeenCalledWith('Catatan diperbarui');
  });

  it('preserves scoped class mode from Class Detail and view dialog Content Zoom', async () => {
    await db.notes.add({
      id: 'journal-scoped-1',
      title: 'Jurnal Terkait Kelas',
      content: '## Catatan Kelas\n\nSemua siswa mengikuti praktikum.',
      type: 'guru',
      classId: 'class-demo-a',
      createdAt: new Date('2026-07-12T08:00:00Z'),
    });

    renderJournals(
      <JournalsSection
        classId="class-demo-a"
        scopedClassName="Kelas Demo A"
        embedded
      />,
      '/classes/class-demo-a',
    );

    // Open view dialog and verify Content Zoom controls work
    fireEvent.click(await screen.findByText('Jurnal Terkait Kelas'));
    const viewport = await screen.findByTestId('journal-content-viewport');
    expect(viewport).toHaveAttribute('data-content-zoom', '1');

    fireEvent.click(screen.getByRole('button', { name: /Perbesar konten/i }));
    expect(viewport).toHaveAttribute('data-content-zoom', '1.1');

    // Close view dialog and open New Journal in scoped class mode
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    fireEvent.click(screen.getByRole('button', { name: /Tulis Catatan/i }));
    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const scopedClassInput = screen.getByLabelText('Terkait Kelas (Opsional)') as HTMLInputElement;
    expect(scopedClassInput).toBeDisabled();
    expect(scopedClassInput.value).toBe('Kelas Demo A');

    fireEvent.change(screen.getByRole('textbox', { name: 'Judul' }), { target: { value: 'Jurnal Baru Scoped' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Markdown' }));
    fireEvent.change(screen.getByRole('textbox', { name: /Markdown Source Mode/i }), {
      target: { value: 'Isi jurnal scoped.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Catatan' }));

    await waitFor(async () => {
      const notes = await db.notes.where('[classId+type]').equals(['class-demo-a', 'guru']).toArray();
      expect(notes.some((n) => n.title === 'Jurnal Baru Scoped' && n.classId === 'class-demo-a')).toBe(true);
    });
  });

  it('enforces character limit validation on save without losing editor state', async () => {
    renderJournals();

    fireEvent.click(screen.getByRole('button', { name: /Tulis Catatan/i }));
    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    fireEvent.change(screen.getByRole('textbox', { name: 'Judul' }), { target: { value: 'Jurnal Panjang' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Markdown' }));
    const textarea = screen.getByRole('textbox', { name: /Markdown Source Mode/i });
    const oversizedContent = 'a'.repeat(INPUT_LIMITS.noteContent + 1);
    fireEvent.change(textarea, { target: { value: oversizedContent } });

    fireEvent.click(screen.getByRole('button', { name: 'Simpan Catatan' }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        `Isi catatan melebihi batas maksimum ${INPUT_LIMITS.noteContent.toLocaleString('id-ID')} karakter.`,
      );
    });

    // Editor stays open with state intact and nothing was written to IndexedDB
    expect(screen.getByRole('textbox', { name: 'Judul' })).toHaveValue('Jurnal Panjang');
    expect(await db.notes.count()).toBe(0);
  });

  it('renders cleanly in English and dark theme', async () => {
    useUiStore.setState({ language: 'en' });

    render(
      <ThemeProvider defaultTheme="dark">
        <MemoryRouter initialEntries={['/journals']}>
          <Routes>
            <Route path="/journals" element={<JournalsSection />} />
            <Route path="/journals/new" element={<JournalEditView />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Write Note/i }));
    expect(await screen.findByRole('toolbar', { name: 'Formatting Toolbar' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Visual' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Markdown' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Preview' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save Note' })).toBeInTheDocument();
  });
});
