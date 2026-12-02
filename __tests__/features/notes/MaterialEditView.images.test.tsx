import { createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';

import { db } from '@/db/database';
import { MaterialEditView } from '@/features/notes/MaterialEditView';
import { MAX_LOCAL_IMAGE_BYTES } from '@/lib/localImageAsset';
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

vi.mock('@/hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', setTheme: vi.fn() }),
  useIsDark: () => false,
}));

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01,
]);

function makePngFile(name = 'diagram-sel.png'): File {
  return new File([PNG_BYTES], name, { type: 'image/png' });
}

function makeJpegFile(name = 'grafik-suhu.jpg'): File {
  return new File([JPEG_BYTES], name, { type: 'image/jpeg' });
}

function renderMaterialEdit(route = '/materials/new') {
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

async function openMarkdownSourceTextarea(): Promise<HTMLTextAreaElement> {
  const markdownTab = await screen.findByRole('tab', { name: 'Markdown' });
  fireEvent.click(markdownTab);
  return (await screen.findByPlaceholderText(
    /Tulis materi ajar Anda/i,
  )) as HTMLTextAreaElement;
}

describe('MaterialEditView Local Image Asset insertion (ENI-100)', () => {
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

    URL.createObjectURL = vi.fn(() => 'blob:https://eduplanner.local/mock-preview-asset');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(async () => {
    globalThis.createImageBitmap = originalCreateImageBitmap;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
    await deleteTestDatabase();
  });

  it('inserts a Local Image Asset via toolbar file picker at cursor, resets input value, and renders offline in Preview', async () => {
    const { container } = renderMaterialEdit();

    const textarea = await openMarkdownSourceTextarea();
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

    const file = makePngFile('diagram-sel.png');
    fireEvent.change(fileInput, { target: { files: [file] } });

    let firstAssetId = '';
    await waitFor(async () => {
      const assets = await db.mediaAssets.toArray();
      expect(assets).toHaveLength(1);
      firstAssetId = assets[0].id;
      expect(textarea.value).toBe(
        `Paragraf awal\n\n![diagram-sel](asset://${firstAssetId})\n\nParagraf akhir`,
      );
    });

    const expectedCursor = `Paragraf awal\n\n![diagram-sel](asset://${firstAssetId})`.length;
    await waitFor(() => {
      expect(textarea.selectionStart).toBe(expectedCursor);
      expect(textarea.selectionEnd).toBe(expectedCursor);
    });

    // Input value must be reset in finally so selecting the same file again still fires onChange
    expect(fileInput.value).toBe('');
    expect(toast.loading).toHaveBeenCalledTimes(1);
    expect(toast.dismiss).toHaveBeenCalledWith('loading-toast-id');
    expect(toast.success).toHaveBeenCalledTimes(1);

    // Re-selecting the same file works again
    fireEvent.change(fileInput, { target: { files: [makePngFile('diagram-sel.png')] } });
    await waitFor(async () => {
      expect(await db.mediaAssets.count()).toBe(2);
    });

    // Switching to Preview renders the Local Image Asset offline via blob: ObjectURL
    fireEvent.click(screen.getByRole('tab', { name: /Pratinjau|Preview/i }));
    const previewImages = await screen.findAllByRole('img', { name: 'diagram-sel' });
    expect(previewImages.length).toBeGreaterThanOrEqual(1);
    expect(previewImages[0]).toHaveAttribute(
      'src',
      'blob:https://eduplanner.local/mock-preview-asset',
    );
  });

  it('supports drag-and-drop with visual drop target feedback for multiple images', async () => {
    renderMaterialEdit();

    const textarea = await openMarkdownSourceTextarea();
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

  it('handles Ctrl+V image paste in textarea while leaving plain-text paste in textarea and title input untouched', async () => {
    renderMaterialEdit();

    const titleInput = (await screen.findByPlaceholderText(
      /Misal: Bab 1/i,
    )) as HTMLInputElement;
    const textarea = await openMarkdownSourceTextarea();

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

    // 3. Image paste in textarea calls preventDefault() and inserts Asset Reference
    fireEvent.change(textarea, { target: { value: 'Catatan:' } });
    textarea.setSelectionRange(8, 8);

    const screenshot = makePngFile('screenshot.png');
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
      expect(textarea.value).toBe(`Catatan:\n\n![screenshot](asset://${assets[0].id})`);
    });
  });

  it('rejects unsupported types, spoofed magic bytes, and oversized images with toast errors without corrupting text', async () => {
    const { container } = renderMaterialEdit();

    const textarea = await openMarkdownSourceTextarea();
    const originalText = 'Teks materi yang tidak boleh rusak';
    fireEvent.change(textarea, { target: { value: originalText } });

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    // 1. Unsupported MIME (GIF)
    const gifFile = new File(['GIF89a'], 'animasi.gif', { type: 'image/gif' });
    fireEvent.change(fileInput, { target: { files: [gifFile] } });

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Format berkas tidak didukung/i));
    });
    expect(textarea.value).toBe(originalText);
    expect(await db.mediaAssets.count()).toBe(0);
    expect(fileInput.value).toBe('');

    // 2. Spoofed magic bytes (plain text pretending to be PNG)
    const spoofedPng = new File(['not-a-real-png-binary'], 'palsu.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [spoofedPng] } });

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringMatching(/bukan gambar PNG, JPEG, atau WebP yang valid/i),
      );
    });
    expect(textarea.value).toBe(originalText);
    expect(await db.mediaAssets.count()).toBe(0);

    // 3. Oversized image (>2 MB) that cannot be compressed below limit
    const oversizedBytes = new Uint8Array(MAX_LOCAL_IMAGE_BYTES + 1024);
    oversizedBytes.set(PNG_BYTES, 0);
    const oversizedPng = new File([oversizedBytes], 'terlalu-besar.png', { type: 'image/png' });

    const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((callback, type) => {
        callback(new Blob([oversizedBytes], { type: type || 'image/png' }));
      });

    fireEvent.change(fileInput, { target: { files: [oversizedPng] } });

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/melebihi batas maksimum 2 MB/i));
    });
    expect(textarea.value).toBe(originalText);
    expect(await db.mediaAssets.count()).toBe(0);

    getContextSpy.mockRestore();
    toBlobSpy.mockRestore();
  });

  it('locks duplicate image insertion interactions while a Local Image Asset is still processing', async () => {
    let resolveBitmap!: (bitmap: ImageBitmap) => void;
    globalThis.createImageBitmap = vi.fn(
      () =>
        new Promise<ImageBitmap>((resolve) => {
          resolveBitmap = resolve;
        }),
    );

    const { container } = renderMaterialEdit();
    const textarea = await openMarkdownSourceTextarea();
    const dropZone = textarea.closest('[data-document-editor]') as HTMLElement;
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    // Start first Local Image Asset insertion
    fireEvent.change(fileInput, { target: { files: [makePngFile('pertama.png')] } });

    await waitFor(() => {
      expect(toast.loading).toHaveBeenCalledTimes(1);
    });

    // Dragging files while locked must not activate the drop-target overlay
    const secondFile = makePngFile('kedua.png');
    fireEvent.dragEnter(dropZone, {
      dataTransfer: { types: ['Files'], files: [secondFile] },
    });
    expect(dropZone).not.toHaveAttribute('data-dragging-image');

    // Attempt second insertion via paste while locked — must be ignored
    fireEvent.paste(textarea, {
      clipboardData: {
        items: [{ kind: 'file', type: 'image/png', getAsFile: () => secondFile }],
        files: [secondFile],
      },
    });

    // Resolve first insertion
    resolveBitmap({ width: 400, height: 300, close: vi.fn() } as unknown as ImageBitmap);

    await waitFor(async () => {
      expect(toast.dismiss).toHaveBeenCalledWith('loading-toast-id');
      expect(await db.mediaAssets.count()).toBe(1);
    });

    expect(textarea.value).toContain('![pertama](asset://');
    expect(textarea.value).not.toContain('![kedua](');
  });
});
