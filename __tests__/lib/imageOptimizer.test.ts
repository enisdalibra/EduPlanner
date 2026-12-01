import { afterEach, describe, expect, it, vi } from 'vitest';
import { optimizeLocalImage } from '@/lib/imageOptimizer';
import { LocalImageError, MAX_LOCAL_IMAGE_BYTES } from '@/lib/localImageAsset';

const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const WEBP_HEADER = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

function makeImageBlob(header: Uint8Array, totalSize: number, type: string): Blob {
  const bytes = new Uint8Array(Math.max(header.length, totalSize));
  bytes.set(header, 0);
  return new Blob([bytes], { type });
}

describe('optimizeLocalImage', () => {
  const originalCreateImageBitmap = globalThis.createImageBitmap;
  const originalCreateElement = document.createElement.bind(document);
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalImage = globalThis.Image;

  afterEach(() => {
    globalThis.createImageBitmap = originalCreateImageBitmap;
    vi.restoreAllMocks();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    globalThis.Image = originalImage;
  });

  function mockCanvas(
    toBlobImpl: (cb: BlobCallback, type?: string, quality?: number) => void,
  ) {
    const drawImage = vi.fn();
    const toBlob = vi.fn(toBlobImpl);
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({ drawImage })),
      toBlob,
    } as unknown as HTMLCanvasElement;

    vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
      if (tagName.toLowerCase() === 'canvas') {
        return canvas;
      }
      return originalCreateElement(tagName);
    }) as typeof document.createElement);

    return { canvas, drawImage, toBlob };
  }

  it('keeps images within 1600px and 2 MB unchanged and always closes ImageBitmap', async () => {
    const close = vi.fn();
    globalThis.createImageBitmap = vi.fn().mockResolvedValue({
      width: 1200,
      height: 900,
      close,
    } as unknown as ImageBitmap);

    const file = makeImageBlob(WEBP_HEADER, 1024, 'image/webp');
    const result = await optimizeLocalImage(file);

    expect(result.mimeType).toBe('image/webp');
    expect(result.width).toBe(1200);
    expect(result.height).toBe(900);
    expect(result.sizeBytes).toBe(1024);
    expect(result.blob).toBe(file);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('proportionally downscales images larger than 1600px and preserves WebP format', async () => {
    const close = vi.fn();
    globalThis.createImageBitmap = vi.fn().mockResolvedValue({
      width: 3200,
      height: 1600,
      close,
    } as unknown as ImageBitmap);

    const { drawImage, toBlob, canvas } = mockCanvas((cb, type) => {
      cb(makeImageBlob(WEBP_HEADER, 4096, type ?? 'image/webp'));
    });

    const file = makeImageBlob(WEBP_HEADER, 50_000, 'image/webp');
    const result = await optimizeLocalImage(file);

    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 800);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', 0.85);
    expect(result.mimeType).toBe('image/webp');
    expect(result.width).toBe(1600);
    expect(result.height).toBe(800);
    expect(result.sizeBytes).toBe(4096);
    expect(close).toHaveBeenCalledTimes(1);
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
  });

  it('falls back to WebP/JPEG compression when a PNG exceeds 2 MB', async () => {
    const close = vi.fn();
    globalThis.createImageBitmap = vi.fn().mockResolvedValue({
      width: 1400,
      height: 1000,
      close,
    } as unknown as ImageBitmap);

    const { toBlob } = mockCanvas((cb, type, quality) => {
      if (type === 'image/png') {
        cb(makeImageBlob(PNG_HEADER, MAX_LOCAL_IMAGE_BYTES + 100, 'image/png'));
        return;
      }
      if (type === 'image/webp') {
        const size = (quality ?? 1) > 0.75 ? MAX_LOCAL_IMAGE_BYTES + 50 : 500_000;
        cb(makeImageBlob(WEBP_HEADER, size, 'image/webp'));
        return;
      }
      cb(null);
    });

    const oversizedPng = makeImageBlob(PNG_HEADER, MAX_LOCAL_IMAGE_BYTES + 500, 'image/png');
    const result = await optimizeLocalImage(oversizedPng);

    expect(toBlob).toHaveBeenNthCalledWith(1, expect.any(Function), 'image/png', undefined);
    expect(toBlob).toHaveBeenNthCalledWith(2, expect.any(Function), 'image/webp', 0.85);
    expect(toBlob).toHaveBeenNthCalledWith(3, expect.any(Function), 'image/webp', 0.72);
    expect(result.mimeType).toBe('image/webp');
    expect(result.sizeBytes).toBe(500_000);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('rejects with SIZE_LIMIT_EXCEEDED and still closes ImageBitmap in finally when optimization cannot reach <= 2 MB', async () => {
    const close = vi.fn();
    globalThis.createImageBitmap = vi.fn().mockResolvedValue({
      width: 2000,
      height: 2000,
      close,
    } as unknown as ImageBitmap);

    mockCanvas((cb, type) => {
      cb(makeImageBlob(WEBP_HEADER, MAX_LOCAL_IMAGE_BYTES + 1, type ?? 'image/webp'));
    });

    const file = makeImageBlob(WEBP_HEADER, MAX_LOCAL_IMAGE_BYTES + 1024, 'image/webp');
    await expect(optimizeLocalImage(file)).rejects.toMatchObject({
      name: 'LocalImageError',
      code: 'SIZE_LIMIT_EXCEEDED',
    });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('uses HTMLImageElement + ObjectURL fallback and always revokes ObjectURL in finally', async () => {
    // Force fallback path by removing createImageBitmap
    globalThis.createImageBitmap = undefined as unknown as typeof createImageBitmap;

    const createObjectURL = vi.fn(() => 'blob:mock-decode-url');
    const revokeObjectURL = vi.fn();
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    class MockImage {
      naturalWidth = 2400;
      naturalHeight = 1200;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    globalThis.Image = MockImage as unknown as typeof Image;

    mockCanvas((cb, type) => {
      cb(makeImageBlob(PNG_HEADER, MAX_LOCAL_IMAGE_BYTES + 10, type ?? 'image/png'));
    });

    const file = makeImageBlob(PNG_HEADER, 2048, 'image/png');
    await expect(optimizeLocalImage(file)).rejects.toBeInstanceOf(LocalImageError);

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-decode-url');
  });

  it('falls back to JPEG when PNG exceeds 2 MB and WebP encoding returns null', async () => {
    const close = vi.fn();
    globalThis.createImageBitmap = vi.fn().mockResolvedValue({
      width: 1200,
      height: 800,
      close,
    } as unknown as ImageBitmap);

    const jpegHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    const { toBlob } = mockCanvas((cb, type) => {
      if (type === 'image/png') {
        cb(makeImageBlob(PNG_HEADER, MAX_LOCAL_IMAGE_BYTES + 100, 'image/png'));
        return;
      }
      if (type === 'image/webp') {
        cb(null);
        return;
      }
      if (type === 'image/jpeg') {
        cb(makeImageBlob(jpegHeader, 400_000, 'image/jpeg'));
        return;
      }
      cb(null);
    });

    const oversizedPng = makeImageBlob(PNG_HEADER, MAX_LOCAL_IMAGE_BYTES + 200, 'image/png');
    const result = await optimizeLocalImage(oversizedPng);

    expect(toBlob).toHaveBeenNthCalledWith(1, expect.any(Function), 'image/png', undefined);
    expect(toBlob).toHaveBeenNthCalledWith(2, expect.any(Function), 'image/webp', 0.85);
    expect(toBlob).toHaveBeenNthCalledWith(3, expect.any(Function), 'image/jpeg', 0.85);
    expect(result.mimeType).toBe('image/jpeg');
    expect(result.sizeBytes).toBe(400_000);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('throws ENCODE_FAILED when canvas.toBlob returns null for all attempts', async () => {
    const close = vi.fn();
    globalThis.createImageBitmap = vi.fn().mockResolvedValue({
      width: 2400,
      height: 1200,
      close,
    } as unknown as ImageBitmap);

    mockCanvas((cb) => cb(null));

    const file = makeImageBlob(WEBP_HEADER, 2048, 'image/webp');
    await expect(optimizeLocalImage(file)).rejects.toMatchObject({
      name: 'LocalImageError',
      code: 'ENCODE_FAILED',
    });
    expect(close).toHaveBeenCalledTimes(1);
  });
});
