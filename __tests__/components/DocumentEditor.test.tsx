import React, { useRef, useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  DocumentEditor,
  type DocumentEditorHandle,
} from '@/components/editor/DocumentEditor';

function ControlledEditor({
  initialValue = '',
  onHandle,
}: {
  initialValue?: string;
  onHandle?: (handle: DocumentEditorHandle | null) => void;
}) {
  const [value, setValue] = useState(initialValue);
  const editorRef = useRef<DocumentEditorHandle>(null);

  return (
    <div>
      <button
        type="button"
        onClick={() => onHandle?.(editorRef.current)}
      >
        capture-handle
      </button>
      <DocumentEditor
        ref={editorRef}
        value={value}
        onChange={setValue}
        placeholder="Tulis materi..."
      />
      <output data-testid="markdown-output">{value}</output>
    </div>
  );
}

describe('DocumentEditor', () => {
  it('renders Visual Mode by default with lazy-loaded Formatting Toolbar and three mode tabs', async () => {
    render(<ControlledEditor initialValue="Halo EduPlanner" />);

    const visualTab = await screen.findByRole('tab', { name: 'Visual' });
    const markdownTab = screen.getByRole('tab', { name: 'Markdown' });
    const previewTab = screen.getByRole('tab', { name: 'Pratinjau' });

    expect(visualTab).toHaveAttribute('aria-selected', 'true');
    expect(markdownTab).toHaveAttribute('aria-selected', 'false');
    expect(previewTab).toHaveAttribute('aria-selected', 'false');

    const toolbar = await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });
    expect(toolbar).toBeInTheDocument();

    // Core formatting controls
    expect(screen.getByRole('button', { name: /Urungkan/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ulangi/i })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /Gaya teks/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tebal/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Miring/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Coret/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Kode Inline/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Daftar Poin/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Daftar Bernomor/i })).toBeInTheDocument();

    // Raw HTML formatting intentionally excluded
    expect(screen.queryByRole('button', { name: /Underline|Garis bawah/i })).not.toBeInTheDocument();
  });

  it('synchronizes content across Visual, Markdown Source, and Preview modes without losing EduPlanner syntax', async () => {
    const sample = [
      '## Soal 1',
      '',
      'Hitung $E=mc^2$ untuk diagram berikut:',
      '',
      '![kiri|40%|Diagram](asset://550e8400-e29b-41d4-a716-446655440000)',
      '',
      '![[https://example.org/ilustrasi.png|left]]',
      '',
      '- Jawaban benar [*]',
      '- Jawaban lain',
      '',
      '```mermaid',
      'graph TD',
      '  A --> B',
      '```',
    ].join('\n');

    render(<ControlledEditor initialValue={sample} />);

    // Wait for Visual Mode to mount
    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    // Switch to Markdown Source Mode
    fireEvent.click(screen.getByRole('tab', { name: 'Markdown' }));
    const textarea = screen.getByRole('textbox', { name: /Markdown Source Mode/i }) as HTMLTextAreaElement;
    expect(textarea.value).toBe(sample);

    // Edit in Markdown Source Mode
    const updated = `${sample}\n\nParagraf tambahan.`;
    fireEvent.change(textarea, { target: { value: updated } });
    expect(screen.getByTestId('markdown-output').textContent).toBe(updated);

    // Switch to Preview
    fireEvent.click(screen.getByRole('tab', { name: 'Pratinjau' }));
    expect(screen.getByText('Paragraf tambahan.')).toBeInTheDocument();

    // Switch back to Visual Mode and verify state stayed synchronized
    fireEvent.click(screen.getByRole('tab', { name: 'Visual' }));
    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });
    expect(screen.getByTestId('markdown-output').textContent).toBe(updated);
  });

  it('applies Text Style and List formatting from the Formatting Toolbar and updates Markdown', async () => {
    render(<ControlledEditor initialValue="Materi Biologi" />);

    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    const textStyleSelect = screen.getByRole('combobox', { name: /Gaya teks/i });
    fireEvent.change(textStyleSelect, { target: { value: 'h2' } });

    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toBe('## Materi Biologi');
    });
    expect((textStyleSelect as HTMLSelectElement).value).toBe('h2');

    // Switch back to paragraph and toggle bullet list
    fireEvent.change(textStyleSelect, { target: { value: 'paragraph' } });
    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toBe('Materi Biologi');
    });

    const bulletBtn = screen.getByRole('button', { name: /Daftar Poin/i });
    fireEvent.click(bulletBtn);

    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toBe('- Materi Biologi');
    });
    expect(bulletBtn).toHaveAttribute('aria-pressed', 'true');

    // Undo should now be enabled and revert the bullet list
    const undoBtn = screen.getByRole('button', { name: /Urungkan/i });
    expect(undoBtn).toHaveAttribute('aria-disabled', 'false');
    fireEvent.click(undoBtn);

    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toBe('Materi Biologi');
    });
  });

  it('inserts Markdown snippets via imperative handle in Visual Mode (e.g. Quiz Template)', async () => {
    let captured: DocumentEditorHandle | null = null;
    render(
      <ControlledEditor
        initialValue=""
        onHandle={(h) => {
          captured = h;
        }}
      />,
    );

    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });
    fireEvent.click(screen.getByText('capture-handle'));
    expect(captured).not.toBeNull();

    act(() => {
      captured!.insertMarkdown(
        '## Soal 1\n\nTulis pertanyaan di sini.\n\n* Pilihan benar [*]\n* Pilihan lain',
      );
    });

    await waitFor(() => {
      const output = screen.getByTestId('markdown-output').textContent ?? '';
      expect(output).toContain('## Soal 1');
      expect(output).toContain('Pilihan benar [*]');
    });
  });

  it('shows empty preview message when document is empty', async () => {
    render(<ControlledEditor initialValue="" />);
    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    fireEvent.click(screen.getByRole('tab', { name: 'Pratinjau' }));
    expect(screen.getByText('Pratinjau kosong...')).toBeInTheDocument();
  });
});
