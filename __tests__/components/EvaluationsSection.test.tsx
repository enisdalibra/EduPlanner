import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db/database';
import { EvaluationsSection } from '@/features/notes/components/EvaluationsSection';
import { EvaluationEditView } from '@/features/notes/EvaluationEditView';
import { ThemeProvider } from '@/hooks/useTheme';
import { countQuizQuestions, hasQuizContent, parseQuiz } from '@/lib/quizParser';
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

function renderEvaluations(
  ui: React.ReactElement = <EvaluationsSection />,
  initialEntry = '/evaluations',
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/evaluations" element={ui} />
        <Route path="/classes/:id" element={ui} />
        <Route path="/evaluations/new" element={<EvaluationEditView />} />
        <Route path="/evaluations/:id/edit" element={<EvaluationEditView />} />
        <Route path="/evaluations/:id/quiz" element={<div data-testid="quiz-route">Interactive Quiz View</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function selectInsertMenuItem(name: RegExp, triggerName = /Sisipkan elemen/i) {
  await waitFor(() => {
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
  fireEvent.click(screen.getByRole('button', { name: triggerName }));
  fireEvent.click(await screen.findByRole('menuitem', { name }));
}

describe('EvaluationsSection & full-screen EvaluationEditView', () => {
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

  it('authors a multi-question quiz in full-screen Visual Mode using Insert (+) Quiz Template, saves pure Markdown, and passes quiz parser verification', async () => {
    renderEvaluations();

    fireEvent.click(screen.getByRole('button', { name: /Buat Soal/i }));

    expect(
      await screen.findByRole('toolbar', { name: 'Formatting Toolbar' }, { timeout: 5000 }),
    ).toBeInTheDocument();

    // Must render full-screen, not inside a modal dialog
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Defaults to Visual Mode with Markdown and Preview tabs
    expect(screen.getByRole('tab', { name: 'Visual' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Markdown' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('tab', { name: 'Pratinjau' })).toHaveAttribute('aria-selected', 'false');

    // Concise quiz format guide hint remains visible
    expect(screen.getByText(/Format kuis interaktif:/i)).toBeInTheDocument();

    // Fill title
    const titleInput = screen.getByRole('textbox', { name: 'Judul' }) as HTMLInputElement;
    expect(titleInput.maxLength).toBe(INPUT_LIMITS.title);
    fireEvent.change(titleInput, { target: { value: 'Kuis Visual Kelas Demo A' } });

    // Insert Quiz Template twice in Visual Mode — question numbering must increment accurately
    await selectInsertMenuItem(/Template Kuis/i);

    const visualEditor = screen.getByRole('textbox', { name: /Visual Mode/i });
    await waitFor(() => {
      expect(visualEditor).toHaveTextContent('Soal 1');
    });

    await selectInsertMenuItem(/Template Kuis/i);

    await waitFor(() => {
      expect(visualEditor).toHaveTextContent('Soal 2');
    });

    // Switch to Preview and verify rendered questions
    fireEvent.click(screen.getByRole('tab', { name: 'Pratinjau' }));
    expect(screen.getByText('Soal 1')).toBeInTheDocument();
    expect(screen.getByText('Soal 2')).toBeInTheDocument();

    // Save evaluation
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Catatan' }));

    let savedId = '';
    await waitFor(async () => {
      const saved = await db.notes.where('type').equals('evaluasi').toArray();
      expect(saved).toHaveLength(1);
      savedId = saved[0].id;
      expect(saved[0].title).toBe('Kuis Visual Kelas Demo A');
      expect(hasQuizContent(saved[0].content)).toBe(true);
      expect(countQuizQuestions(saved[0].content)).toBe(2);

      const parsed = parseQuiz(saved[0].content);
      expect(parsed).toHaveLength(2);
      expect(parsed[0].heading).toBe('Soal 1');
      expect(parsed[1].heading).toBe('Soal 2');
      expect(parsed[0].options.some((o) => o.isCorrect)).toBe(true);
      expect(parsed[1].options.some((o) => o.isCorrect)).toBe(true);
      expect(parsed[0].pointValue).toBe(50);
      expect(parsed[1].pointValue).toBe(50);
    });

    expect(toast.success).toHaveBeenCalledWith('Catatan disimpan');
    expect(savedId).not.toBe('');

    // Navigate back to evaluations list — card shows detected quiz count and launches interactive quiz view
    fireEvent.click(screen.getByRole('button', { name: /Kembali/i }));
    expect(await screen.findByText(/2\s+Soal/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mulai Kuis/i }));
    expect(await screen.findByTestId('quiz-route')).toBeInTheDocument();
  });

  it('inserts Quiz Template at cursor in Markdown Source Mode with incremented question numbering', async () => {
    renderEvaluations();

    fireEvent.click(screen.getByRole('button', { name: /Buat Soal/i }));
    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    fireEvent.change(screen.getByRole('textbox', { name: 'Judul' }), { target: { value: 'Kuis Markdown' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Markdown' }));

    const textarea = screen.getByRole('textbox', {
      name: /Markdown Source Mode/i,
    }) as HTMLTextAreaElement;
    expect(textarea.maxLength).toBe(INPUT_LIMITS.noteContent);

    fireEvent.change(textarea, { target: { value: 'Petunjuk Pengerjaan\n\nPenutup' } });
    textarea.setSelectionRange(19, 19);

    // Insert first question at cursor (between Petunjuk Pengerjaan and Penutup)
    await selectInsertMenuItem(/Template Kuis/i);

    await waitFor(() => {
      expect(textarea.value).toContain('## Soal 1');
      expect(textarea.value.indexOf('Petunjuk Pengerjaan')).toBeLessThan(
        textarea.value.indexOf('## Soal 1'),
      );
      expect(textarea.value.indexOf('## Soal 1')).toBeLessThan(
        textarea.value.indexOf('Penutup'),
      );
    });

    // Move cursor to end and insert second question -> should be ## Soal 2
    const endPos = textarea.value.length;
    textarea.setSelectionRange(endPos, endPos);

    await selectInsertMenuItem(/Template Kuis/i);

    await waitFor(() => {
      expect(textarea.value).toContain('## Soal 2');
      expect(countQuizQuestions(textarea.value)).toBe(2);
    });
  });

  it('round-trips existing quiz syntax (* and - markers, [*], math) through full-screen Visual Mode without escaping or corruption', async () => {
    const existingQuiz = [
      '## Soal 1',
      '',
      'Hitung nilai $2^3$:',
      '',
      '* 6',
      '* 8 [*]',
      '* 9',
      '',
      '## Soal 2',
      '',
      'Ibu kota Indonesia?',
      '',
      '- Jakarta [*]',
      '- Bandung',
    ].join('\n');

    await db.notes.add({
      id: 'eval-existing-1',
      title: 'Kuis Round-Trip',
      content: existingQuiz,
      type: 'evaluasi',
      classId: 'class-demo-a',
      subjectId: 'subj-math',
      createdAt: new Date('2026-07-10T08:00:00Z'),
    });

    renderEvaluations();

    expect(await screen.findByText('Kuis Round-Trip')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Catatan' }));

    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Existing quiz content renders directly in Visual Mode
    const visualEditor = screen.getByRole('textbox', { name: /Visual Mode/i });
    expect(visualEditor).toHaveTextContent('Hitung nilai $2^3$:');
    expect(visualEditor).toHaveTextContent('8 [*]');
    expect(visualEditor).toHaveTextContent('Jakarta [*]');

    // Edit existing quiz in Visual Mode via Formatting Toolbar (insert inline math at cursor)
    // and insert a 3rd question -> must number as Soal 3 and preserve Soal 1 & 2 intact
    await selectInsertMenuItem(/Rumus Inline/i);
    await waitFor(() => {
      expect(visualEditor).toHaveTextContent('$E = mc^2$');
    });

    await selectInsertMenuItem(/Template Kuis/i);

    await waitFor(() => {
      expect(visualEditor).toHaveTextContent('Soal 3');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Simpan Catatan' }));

    await waitFor(async () => {
      const updated = await db.notes.get('eval-existing-1');
      expect(updated).toBeDefined();
      expect(updated!.content).not.toContain('\\[*]');
      expect(updated!.content).toContain('$2^3$');
      expect(updated!.content).toContain('$E = mc^2$');
      expect(hasQuizContent(updated!.content)).toBe(true);
      expect(countQuizQuestions(updated!.content)).toBe(3);

      const parsed = parseQuiz(updated!.content);
      expect(parsed).toHaveLength(3);
      expect(parsed.find((q) => q.heading.includes('Soal 1'))?.options.find((o) => o.isCorrect)?.text).toBe('8');
      expect(parsed.find((q) => q.heading === 'Soal 2')?.options.find((o) => o.isCorrect)?.text).toBe('Jakarta');
      expect(parsed.find((q) => q.heading === 'Soal 3')?.options.some((o) => o.isCorrect)).toBe(true);
    });
    expect(toast.success).toHaveBeenCalledWith('Catatan diperbarui');
  });

  it('preserves scoped Class Detail mode, view dialog Content Zoom, and interactive quiz launch', async () => {
    await db.notes.add({
      id: 'eval-scoped-1',
      title: 'Evaluasi Terkait Kelas',
      content: '## Soal 1\n\nApa hasil 1 + 1?\n\n* 2 [*]\n* 3',
      type: 'evaluasi',
      classId: 'class-demo-a',
      createdAt: new Date('2026-07-12T08:00:00Z'),
    });

    renderEvaluations(
      <EvaluationsSection
        classId="class-demo-a"
        scopedClassName="Kelas Demo A"
        embedded
      />,
      '/classes/class-demo-a',
    );

    // Open view dialog and verify Content Zoom + Start Quiz button
    fireEvent.click(await screen.findByText('Evaluasi Terkait Kelas'));
    const viewport = await screen.findByTestId('evaluation-content-viewport');
    expect(viewport).toHaveAttribute('data-content-zoom', '1');

    fireEvent.click(screen.getByRole('button', { name: /Perbesar konten/i }));
    expect(viewport).toHaveAttribute('data-content-zoom', '1.1');

    // Close view dialog and open full-screen create editor in scoped Class Detail mode
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    fireEvent.click(screen.getByRole('button', { name: /Buat Soal/i }));
    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const scopedClassInput = screen.getByLabelText('Terkait Kelas (Opsional)') as HTMLInputElement;
    expect(scopedClassInput).toBeDisabled();
    expect(scopedClassInput.value).toBe('Kelas Demo A');

    fireEvent.change(screen.getByRole('textbox', { name: 'Judul' }), { target: { value: 'Evaluasi Baru Scoped' } });
    fireEvent.click(screen.getByRole('button', { name: /Sisipkan elemen/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Template Kuis/i }));
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /Visual Mode/i })).toHaveTextContent('Soal 1');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Simpan Catatan' }));

    await waitFor(async () => {
      const notes = await db.notes
        .where('[classId+type]')
        .equals(['class-demo-a', 'evaluasi'])
        .toArray();
      const created = notes.find((n) => n.title === 'Evaluasi Baru Scoped');
      expect(created).toBeDefined();
      expect(created?.classId).toBe('class-demo-a');
      expect(countQuizQuestions(created?.content ?? '')).toBe(1);
    });
  });

  it('enforces character limit validation on save without losing editor state', async () => {
    renderEvaluations();

    fireEvent.click(screen.getByRole('button', { name: /Buat Soal/i }));
    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    fireEvent.change(screen.getByRole('textbox', { name: 'Judul' }), { target: { value: 'Evaluasi Panjang' } });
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

    expect(screen.getByRole('textbox', { name: 'Judul' })).toHaveValue('Evaluasi Panjang');
    expect(await db.notes.count()).toBe(0);
  });

  it('renders cleanly in English and dark theme with English Quiz Template insertion', async () => {
    useUiStore.setState({ language: 'en' });

    render(
      <ThemeProvider defaultTheme="dark">
        <MemoryRouter initialEntries={['/evaluations']}>
          <Routes>
            <Route path="/evaluations" element={<EvaluationsSection />} />
            <Route path="/evaluations/new" element={<EvaluationEditView />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Write Question/i }));
    expect(await screen.findByRole('toolbar', { name: 'Formatting Toolbar' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Visual' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Markdown' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Preview' })).toBeInTheDocument();
    expect(screen.getByText(/Interactive quiz format:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Insert element/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Quiz Template/i }));

    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /Visual Mode/i })).toHaveTextContent('Question 1');
    });
    expect(screen.getByRole('button', { name: 'Save Note' })).toBeInTheDocument();
  });
});
