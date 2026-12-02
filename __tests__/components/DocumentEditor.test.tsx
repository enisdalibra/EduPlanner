import React, { useRef, useState } from 'react';
import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  DocumentEditor,
  type DocumentEditorHandle,
} from '@/components/editor/DocumentEditor';

function ControlledEditor({
  initialValue = '',
  onHandle,
  onPasteImageFiles,
  enableQuizTemplate = false,
  onPickLocalImage,
  isDark,
}: {
  initialValue?: string;
  onHandle?: (handle: DocumentEditorHandle | null) => void;
  onPasteImageFiles?: (files: File[]) => void;
  enableQuizTemplate?: boolean;
  onPickLocalImage?: () => void;
  isDark?: boolean;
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
        onPasteImageFiles={onPasteImageFiles}
        enableQuizTemplate={enableQuizTemplate}
        onPickLocalImage={onPickLocalImage}
        isDark={isDark}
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

  it('forwards Ctrl+V image paste in Visual Mode to onPasteImageFiles without wiping handlePaste', async () => {
    const onPasteImageFiles = vi.fn();
    render(<ControlledEditor initialValue="Paragraf visual" onPasteImageFiles={onPasteImageFiles} />);

    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });
    const visualTextbox = screen.getByRole('textbox', { name: /Visual Mode/i });

    const imageFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'diagram.png', {
      type: 'image/png',
    });
    const pasteEvent = createEvent.paste(visualTextbox, {
      clipboardData: {
        getData: () => '',
        items: [{ kind: 'file', type: 'image/png', getAsFile: () => imageFile }],
        files: [imageFile],
      },
    });
    fireEvent(visualTextbox, pasteEvent);

    expect(pasteEvent.defaultPrevented).toBe(true);
    expect(onPasteImageFiles).toHaveBeenCalledTimes(1);
    expect(onPasteImageFiles).toHaveBeenCalledWith([imageFile]);
  });

  it('supports Ordered List and Redo controls in Formatting Toolbar', async () => {
    render(<ControlledEditor initialValue="Langkah pertama" />);

    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    const orderedBtn = screen.getByRole('button', { name: /Daftar Bernomor/i });
    fireEvent.click(orderedBtn);

    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toBe('1. Langkah pertama');
    });
    expect(orderedBtn).toHaveAttribute('aria-pressed', 'true');

    const undoBtn = screen.getByRole('button', { name: /Urungkan/i });
    fireEvent.click(undoBtn);
    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toBe('Langkah pertama');
    });

    const redoBtn = screen.getByRole('button', { name: /Ulangi/i });
    expect(redoBtn).toHaveAttribute('aria-disabled', 'false');
    fireEvent.click(redoBtn);
    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toBe('1. Langkah pertama');
    });
  });

  it('supports extended formatting controls (Task List, Blockquote, Code Block, Horizontal Rule, and Ctrl+K Link validation) in Visual Mode', async () => {
    render(<ControlledEditor initialValue="Item penting" />);
    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    // Task List
    fireEvent.click(screen.getByRole('button', { name: /Daftar Tugas/i }));
    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toBe('- [ ] Item penting');
    });
    // Toggle off Task List back to paragraph
    fireEvent.click(screen.getByRole('button', { name: /Daftar Tugas/i }));
    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toBe('Item penting');
    });

    // Blockquote
    fireEvent.click(screen.getByRole('button', { name: /Kutipan/i }));
    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toBe('> Item penting');
    });
    fireEvent.click(screen.getByRole('button', { name: /Kutipan/i }));

    // Code Block
    fireEvent.click(screen.getByRole('button', { name: /Blok Kode/i }));
    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toContain('```\nItem penting\n```');
    });
    fireEvent.click(screen.getByRole('button', { name: /Blok Kode/i }));

    // Horizontal Rule
    fireEvent.click(screen.getByRole('button', { name: /Garis Pemisah/i }));
    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toContain('---');
    });

    // Ctrl+K Link popover with unsafe URL rejection then safe URL insertion
    const visualTextbox = screen.getByRole('textbox', { name: /Visual Mode/i });
    fireEvent.keyDown(visualTextbox, { key: 'k', ctrlKey: true });

    const urlInput = await screen.findByLabelText(/URL Tautan/i);
    fireEvent.change(urlInput, { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: /Terapkan/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    fireEvent.change(urlInput, { target: { value: 'https://eduplanner.id/panduan' } });
    const textInput = screen.getByLabelText(/Teks Tautan/i);
    fireEvent.change(textInput, { target: { value: 'Panduan Guru' } });
    fireEvent.click(screen.getByRole('button', { name: /Terapkan/i }));

    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toContain(
        '[Panduan Guru](https://eduplanner.id/panduan)',
      );
    });
  });

  it('collapses secondary controls into the accessible More (...) overflow menu on narrow containers without wrapping', async () => {
    const callbacks: ResizeObserverCallback[] = [];
    const OriginalRO = globalThis.ResizeObserver;

    class MockResizeObserver {
      private cb: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb;
        callbacks.push(cb);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }

    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

    try {
      render(<ControlledEditor initialValue="Teks responsif" />);
      const toolbar = await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });
      expect(toolbar).toHaveAttribute('data-toolbar-tier', 'full');
      expect(screen.queryByRole('button', { name: /Lainnya/i })).not.toBeInTheDocument();

      // Simulate narrow modal / mobile toolbar width (360px -> compact tier)
      act(() => {
        callbacks.forEach((cb) =>
          cb(
            [{ contentRect: { width: 360 } } as ResizeObserverEntry],
            {} as ResizeObserver,
          ),
        );
      });

      expect(toolbar).toHaveAttribute('data-toolbar-tier', 'compact');
      expect(screen.queryByRole('button', { name: /Kutipan/i })).not.toBeInTheDocument();

      const moreBtn = screen.getByRole('button', { name: /Lainnya/i });
      fireEvent.click(moreBtn);

      const blockquoteItem = await screen.findByRole('menuitem', { name: /Kutipan/i });
      fireEvent.click(blockquoteItem);

      await waitFor(() => {
        expect(screen.getByTestId('markdown-output').textContent).toBe('> Teks responsif');
      });

      // Simulate ultra-narrow 320px mobile / 200% zoom toolbar slot (160px -> minimal tier)
      act(() => {
        callbacks.forEach((cb) =>
          cb(
            [{ contentRect: { width: 160 } } as ResizeObserverEntry],
            {} as ResizeObserver,
          ),
        );
      });

      expect(toolbar).toHaveAttribute('data-toolbar-tier', 'minimal');
      expect(screen.queryByRole('button', { name: /Tebal/i })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Sisipkan elemen/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Lainnya/i })).toBeInTheDocument();
    } finally {
      globalThis.ResizeObserver = OriginalRO;
    }
  });

  it('inserts GFM Table with contextual row/column controls, KaTeX, Mermaid, Image, and Quiz Template from Insert (+) menu in Visual Mode', async () => {
    const onPickLocalImage = vi.fn();
    render(
      <ControlledEditor
        initialValue=""
        enableQuizTemplate
        onPickLocalImage={onPickLocalImage}
        isDark
      />,
    );

    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    // 1. Insert GFM Table + verify contextual table controls bar
    fireEvent.click(screen.getByRole('button', { name: /Sisipkan elemen/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Tabel \(GFM\)/i }));

    const tableControls = await screen.findByRole('toolbar', { name: /Kontrol tabel/i });
    expect(tableControls).toBeInTheDocument();

    // Add a row and a column via contextual controls
    fireEvent.click(screen.getByRole('button', { name: /^Baris$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Kolom$/i }));

    await waitFor(() => {
      const md = screen.getByTestId('markdown-output').textContent ?? '';
      // 4 columns -> 4 separator dashes
      expect(md).toContain('| --- | --- | --- | --- |');
    });

    // Delete table via contextual control
    fireEvent.click(screen.getByRole('button', { name: /Hapus Tabel/i }));
    await waitFor(() => {
      expect(screen.queryByRole('toolbar', { name: /Kontrol tabel/i })).not.toBeInTheDocument();
    });

    // 2. Insert Inline KaTeX & Mermaid
    fireEvent.click(screen.getByRole('button', { name: /Sisipkan elemen/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Rumus Inline/i }));
    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toContain('$E = mc^2$');
    });

    fireEvent.click(screen.getByRole('button', { name: /Sisipkan elemen/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Diagram Mermaid/i }));
    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toContain('```mermaid');
    });

    // 3. Open Image Embed Dialog, validate unsafe URL, then insert float-left HTTPS image
    fireEvent.click(screen.getByRole('button', { name: /Sisipkan elemen/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Gambar/i }));

    const imageUrlInput = await screen.findByLabelText(/URL Gambar/i);
    fireEvent.change(imageUrlInput, { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: /Sisipkan Gambar/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    fireEvent.change(imageUrlInput, { target: { value: 'https://example.org/sel.png' } });
    fireEvent.change(screen.getByLabelText(/Teks Alternatif/i), {
      target: { value: 'Diagram Sel' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Apung Kiri/i }));
    fireEvent.click(screen.getByRole('button', { name: /Sisipkan Gambar/i }));

    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toContain(
        '![kiri|40%|Diagram Sel](https://example.org/sel.png)',
      );
    });

    // 4. Insert Quiz Template (enabled via prop)
    fireEvent.click(screen.getByRole('button', { name: /Sisipkan elemen/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Template Kuis/i }));
    await waitFor(() => {
      const md = screen.getByTestId('markdown-output').textContent ?? '';
      expect(md).toContain('## Soal 1');
      expect(md).toContain('[*]');
    });

    // 5. Local Image Asset extension button inside Image Embed dialog
    fireEvent.click(screen.getByRole('button', { name: /Sisipkan elemen/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Gambar/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Pilih dari Perangkat/i }));
    expect(onPickLocalImage).toHaveBeenCalledTimes(1);
  });

  it('supports Insert (+) menu and Ctrl+K Link insertion at cursor in Markdown Source Mode', async () => {
    render(<ControlledEditor initialValue="Paragraf awal" enableQuizTemplate />);
    await screen.findByRole('toolbar', { name: 'Formatting Toolbar' });

    fireEvent.click(screen.getByRole('tab', { name: 'Markdown' }));
    const textarea = screen.getByRole('textbox', {
      name: /Markdown Source Mode/i,
    }) as HTMLTextAreaElement;
    textarea.setSelectionRange(13, 13);

    // Insert Block KaTeX in Markdown Source Mode
    fireEvent.click(screen.getByRole('button', { name: /Sisipkan elemen/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Rumus Blok/i }));

    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toContain('$$');
    });

    // Insert GFM Table in Markdown Source Mode
    fireEvent.click(screen.getByRole('button', { name: /Sisipkan elemen/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Tabel \(GFM\)/i }));

    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toContain('| Kolom 1 | Kolom 2 | Kolom 3 |');
    });

    // Ctrl+K Link popover in Markdown Source Mode
    fireEvent.keyDown(textarea, { key: 'k', ctrlKey: true });
    const urlInput = await screen.findByLabelText(/URL Tautan/i);
    fireEvent.change(urlInput, { target: { value: 'https://eduplanner.id' } });
    fireEvent.change(screen.getByLabelText(/Teks Tautan/i), { target: { value: 'EduPlanner' } });
    fireEvent.click(screen.getByRole('button', { name: /Terapkan/i }));

    await waitFor(() => {
      expect(screen.getByTestId('markdown-output').textContent).toContain(
        '[EduPlanner](https://eduplanner.id)',
      );
    });
  });
});
