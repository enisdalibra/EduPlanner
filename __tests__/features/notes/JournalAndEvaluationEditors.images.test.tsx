import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';

import { db } from '@/db/database';
import { EvaluationEditView } from '@/features/notes/EvaluationEditView';
import { EvaluationsView } from '@/features/notes/EvaluationsView';
import { JournalEditView } from '@/features/notes/JournalEditView';
import { JournalsView } from '@/features/notes/JournalsView';
import { deleteTestDatabase, resetTestDatabase } from '../../integration/testDatabase';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    loading: vi.fn(() => 'loading-toast-id'),
    dismiss: vi.fn(),
  },
}));

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01,
]);

function makePngFile(name = 'diagram-kelas.png'): File {
  return new File([PNG_BYTES], name, { type: 'image/png' });
}

function makeJpegFile(name = 'grafik-evaluasi.jpg'): File {
  return new File([JPEG_BYTES], name, { type: 'image/jpeg' });
}

interface EditorTestConfig {
  name: string;
  renderView: () => ReturnType<typeof render>;
  newButtonLabel: RegExp;
  titlePlaceholder: RegExp;
  contentPlaceholder: RegExp;
  sampleTitle: string;
  detailViewportTestId: string;
}

const EDITOR_CONFIGS: EditorTestConfig[] = [
  {
    name: 'Journal editor (guru)',
    renderView: () =>
      render(
        <MemoryRouter initialEntries={['/journals']}>
          <Routes>
            <Route path="/journals" element={<JournalsView />} />
            <Route path="/journals/new" element={<JournalEditView />} />
            <Route path="/journals/:id/edit" element={<JournalEditView />} />
          </Routes>
        </MemoryRouter>,
      ),
    newButtonLabel: /Tulis Catatan/i,
    titlePlaceholder: /Jurnal Kelas XII/i,
    contentPlaceholder: /Tulis catatan jurnal/i,
    sampleTitle: 'Jurnal Kelas Demo A',
    detailViewportTestId: 'journal-content-viewport',
  },
  {
    name: 'Evaluation editor (evaluasi)',
    renderView: () =>
      render(
        <MemoryRouter initialEntries={['/evaluations']}>
          <Routes>
            <Route path="/evaluations" element={<EvaluationsView />} />
            <Route path="/evaluations/new" element={<EvaluationEditView />} />
            <Route path="/evaluations/:id/edit" element={<EvaluationEditView />} />
          </Routes>
        </MemoryRouter>,
      ),
    newButtonLabel: /Buat Soal/i,
    titlePlaceholder: /Soal UTS Matematika/i,
    contentPlaceholder: /Tulis butir soal evaluasi/i,
    sampleTitle: 'Evaluasi Kelas Demo A',
    detailViewportTestId: 'evaluation-content-viewport',
  },
];

describe.each(EDITOR_CONFIGS)(
  '$name Local Image Asset insertion (ENI-102)',
  ({
    renderView,
    newButtonLabel,
    titlePlaceholder,
    contentPlaceholder,
    sampleTitle,
    detailViewportTestId,
  }) => {
    const originalCreateImageBitmap = globalThis.createImageBitmap;
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;

    beforeEach(async () => {
      vi.clearAllMocks();
      await resetTestDatabase();

      globalThis.createImageBitmap = vi.fn().mockResolvedValue({
        width: 640,
        height: 480,
        close: vi.fn(),
      } as unknown as ImageBitmap);

      URL.createObjectURL = vi.fn(() => 'blob:https://eduplanner.local/mock-local-asset');
      URL.revokeObjectURL = vi.fn();
    });

    afterEach(async () => {
      globalThis.createImageBitmap = originalCreateImageBitmap;
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
      vi.restoreAllMocks();
      await deleteTestDatabase();
    });

    async function openFullScreenEditor() {
      const { container } = renderView();
      const newButton = await screen.findByRole('button', { name: newButtonLabel });
      fireEvent.click(newButton);

      const titleInput = (await screen.findByPlaceholderText(titlePlaceholder)) as HTMLInputElement;
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      const markdownTab = await screen.findByRole('tab', { name: 'Markdown' });
      fireEvent.click(markdownTab);
      const textarea = (await screen.findByPlaceholderText(
        contentPlaceholder,
      )) as HTMLTextAreaElement;

      return { container, titleInput, textarea };
    }

    it('inserts a Local Image Asset via file picker at cursor, resets input, and renders offline in Preview and Detail view', async () => {
      const { container, titleInput, textarea } = await openFullScreenEditor();

      fireEvent.change(titleInput, { target: { value: sampleTitle } });
      fireEvent.change(textarea, { target: { value: 'Paragraf awal\n\nParagraf akhir' } });
      textarea.setSelectionRange(13, 13);

      const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
      expect(fileInput).not.toBeNull();
      expect(fileInput.accept).toBe('image/png,image/jpeg,image/webp');
      expect(fileInput.multiple).toBe(true);

      const clickSpy = vi.spyOn(fileInput, 'click');
      fireEvent.click(screen.getByRole('button', { name: /Sisipkan elemen/i }));
      fireEvent.click(await screen.findByRole('menuitem', { name: /Gambar/i }));
      const pickLocalButton = await screen.findByRole('button', { name: /Pilih dari Perangkat/i });
      fireEvent.click(pickLocalButton);
      expect(clickSpy).toHaveBeenCalledTimes(1);

      fireEvent.change(fileInput, { target: { files: [makePngFile('diagram-kelas.png')] } });

      let assetId = '';
      await waitFor(async () => {
        const assets = await db.mediaAssets.toArray();
        expect(assets).toHaveLength(1);
        assetId = assets[0].id;
        expect(textarea.value).toBe(
          `Paragraf awal\n\n![diagram-kelas](asset://${assetId})\n\nParagraf akhir`,
        );
      });

      const expectedCursor = `Paragraf awal\n\n![diagram-kelas](asset://${assetId})`.length;
      await waitFor(() => {
        expect(textarea.selectionStart).toBe(expectedCursor);
        expect(textarea.selectionEnd).toBe(expectedCursor);
      });

      // File input value must be reset in finally so re-selecting the same file works
      expect(fileInput.value).toBe('');
      expect(toast.loading).toHaveBeenCalledTimes(1);
      expect(toast.dismiss).toHaveBeenCalledWith('loading-toast-id');
      expect(toast.success).toHaveBeenCalledTimes(1);

      // Preview tab renders the Local Image Asset offline via blob: ObjectURL
      fireEvent.click(screen.getByRole('tab', { name: /Pratinjau|Preview/i }));
      const previewImg = await screen.findByRole('img', { name: 'diagram-kelas' });
      expect(previewImg).toHaveAttribute('src', 'blob:https://eduplanner.local/mock-local-asset');

      // Save note, return to list, and verify offline rendering in Detail view dialog
      fireEvent.click(screen.getByRole('button', { name: /Simpan|Save/i }));
      await waitFor(async () => {
        expect(await db.notes.count()).toBe(1);
      });

      fireEvent.click(screen.getByRole('button', { name: /Kembali/i }));
      const savedCardTitle = await screen.findByText(sampleTitle);
      fireEvent.click(savedCardTitle);

      const detailViewport = await screen.findByTestId(detailViewportTestId);
      const detailImg = await within(detailViewport).findByRole('img', { name: 'diagram-kelas' });
      expect(detailImg).toHaveAttribute('src', 'blob:https://eduplanner.local/mock-local-asset');
    });

    it('supports drag-and-drop with visual drop-target indicator for multiple images', async () => {
      const { textarea } = await openFullScreenEditor();

      fireEvent.change(textarea, { target: { value: 'Pendahuluan' } });
      textarea.setSelectionRange(11, 11);

      const dropZone = textarea.closest('[data-document-editor]') as HTMLElement;
      const files = [makePngFile('gambar-1.png'), makeJpegFile('gambar-2.jpg')];

      fireEvent.dragEnter(dropZone, {
        dataTransfer: { types: ['Files'], files },
      });
      expect(dropZone).toHaveAttribute('data-dragging-image', 'true');
      expect(screen.getByRole('status')).toHaveTextContent(/Lepaskan gambar/i);

      fireEvent.drop(dropZone, {
        dataTransfer: { types: ['Files'], files },
      });

      await waitFor(async () => {
        const assets = await db.mediaAssets.toArray();
        expect(assets).toHaveLength(2);
        const pngAsset = assets.find((asset) => asset.mimeType === 'image/png');
        const jpegAsset = assets.find((asset) => asset.mimeType === 'image/jpeg');
        expect(pngAsset).toBeDefined();
        expect(jpegAsset).toBeDefined();
        expect(textarea.value).toBe(
          `Pendahuluan\n\n![gambar-1](asset://${pngAsset!.id})\n\n![gambar-2](asset://${jpegAsset!.id})`,
        );
      });

      expect(dropZone).not.toHaveAttribute('data-dragging-image');
      expect(toast.success).toHaveBeenCalledTimes(1);
    });

    it('handles Ctrl+V image paste in textarea without disrupting plain-text paste in textarea or title input', async () => {
      const { titleInput, textarea } = await openFullScreenEditor();

      // 1. Plain-text paste in textarea MUST NOT call preventDefault()
      const plainTextareaPaste = createEvent.paste(textarea, {
        clipboardData: {
          items: [{ kind: 'string', type: 'text/plain', getAsFile: () => null }],
          files: [],
        },
      });
      fireEvent(textarea, plainTextareaPaste);
      expect(plainTextareaPaste.defaultPrevented).toBe(false);
      expect(await db.mediaAssets.count()).toBe(0);

      // 2. Plain-text paste in title input MUST NOT call preventDefault()
      const plainTitlePaste = createEvent.paste(titleInput, {
        clipboardData: {
          items: [{ kind: 'string', type: 'text/plain', getAsFile: () => null }],
          files: [],
        },
      });
      fireEvent(titleInput, plainTitlePaste);
      expect(plainTitlePaste.defaultPrevented).toBe(false);

      // 3. Image paste in textarea calls preventDefault() and inserts Asset Reference at cursor
      fireEvent.change(textarea, { target: { value: 'Lampiran:' } });
      textarea.setSelectionRange(9, 9);

      const screenshot = makePngFile('tangkapan-layar.png');
      const imagePaste = createEvent.paste(textarea, {
        clipboardData: {
          items: [{ kind: 'file', type: 'image/png', getAsFile: () => screenshot }],
          files: [screenshot],
        },
      });
      fireEvent(textarea, imagePaste);
      expect(imagePaste.defaultPrevented).toBe(true);

      await waitFor(async () => {
        const assets = await db.mediaAssets.toArray();
        expect(assets).toHaveLength(1);
        expect(textarea.value).toBe(`Lampiran:\n\n![tangkapan-layar](asset://${assets[0].id})`);
      });
    });
  },
);
