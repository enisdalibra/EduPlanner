import type { LocalImageMime } from '@/db/database';
import {
  calculateTargetDimensions,
  isAllowedLocalImageMime,
  LocalImageError,
  MAX_LOCAL_IMAGE_BYTES,
  MAX_LOCAL_IMAGE_DIMENSION,
  validateLocalImageFile,
} from '@/lib/localImageAsset';

const LOSSY_QUALITY_STEPS = [0.85, 0.72, 0.58, 0.45] as const;

export interface OptimizedLocalImage {
  blob: Blob;
  mimeType: LocalImageMime;
  width: number;
  height: number;
  sizeBytes: number;
}

export interface OptimizeLocalImageOptions {
  maxDimension?: number;
  maxBytes?: number;
}

interface DecodedImageHandle {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImage(blob: Blob): Promise<DecodedImageHandle> {
  if (typeof globalThis.createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await globalThis.createImageBitmap(blob);
      if (bitmap.width <= 0 || bitmap.height <= 0) {
        bitmap.close();
        bitmap = null;
        throw new LocalImageError('DECODE_FAILED', 'Decoded image bitmap has invalid dimensions.');
      }
      const ownedBitmap = bitmap;
      return {
        source: ownedBitmap,
        width: ownedBitmap.width,
        height: ownedBitmap.height,
        cleanup: () => ownedBitmap.close(),
      };
    } catch (error) {
      if (bitmap) {
        bitmap.close();
      }
      if (error instanceof LocalImageError) {
        throw error;
      }
      throw new LocalImageError('DECODE_FAILED', 'Unable to decode image bitmap.');
    }
  }

  if (typeof Image === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new LocalImageError('DECODE_FAILED', 'No browser image decoder is available.');
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new LocalImageError('DECODE_FAILED', 'Unable to decode image.'));
      element.src = objectUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (width <= 0 || height <= 0) {
      URL.revokeObjectURL(objectUrl);
      throw new LocalImageError('DECODE_FAILED', 'Decoded image has invalid dimensions.');
    }

    return {
      source: img,
      width,
      height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    if (error instanceof LocalImageError) {
      throw error;
    }
    throw new LocalImageError('DECODE_FAILED', 'Unable to decode image.');
  }
}

function encodeCanvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: LocalImageMime,
  quality?: number,
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (!result || result.size <= 0) {
          reject(new LocalImageError('DECODE_FAILED', `Failed to encode image as ${mimeType}.`));
          return;
        }
        resolve(result);
      },
      mimeType,
      quality,
    );
  });
}

async function encodeWithinLimit(
  canvas: HTMLCanvasElement,
  preferredMime: LocalImageMime,
  maxBytes: number,
): Promise<{ blob: Blob; mimeType: LocalImageMime }> {
  if (preferredMime === 'image/webp' || preferredMime === 'image/jpeg') {
    for (const quality of LOSSY_QUALITY_STEPS) {
      const blob = await encodeCanvasToBlob(canvas, preferredMime, quality);
      const actualMime = isAllowedLocalImageMime(blob.type) ? blob.type : preferredMime;
      if (blob.size <= maxBytes) {
        return { blob, mimeType: actualMime };
      }
    }
    throw new LocalImageError(
      'SIZE_LIMIT_EXCEEDED',
      `Optimized image exceeds maximum size of ${maxBytes} bytes.`,
    );
  }

  // PNG: try lossless PNG first.
  const pngBlob = await encodeCanvasToBlob(canvas, 'image/png');
  if (pngBlob.size <= maxBytes) {
    const actualMime = isAllowedLocalImageMime(pngBlob.type) ? pngBlob.type : 'image/png';
    return { blob: pngBlob, mimeType: actualMime };
  }

  // PNG fallback compression: try WebP first, then JPEG if WebP encoding is unsupported or still too large.
  for (const quality of LOSSY_QUALITY_STEPS) {
    const webpBlob = await encodeCanvasToBlob(canvas, 'image/webp', quality);
    if (webpBlob.type && webpBlob.type.toLowerCase() !== 'image/webp') {
      break;
    }
    if (webpBlob.size <= maxBytes) {
      return { blob: webpBlob, mimeType: 'image/webp' };
    }
  }

  for (const quality of LOSSY_QUALITY_STEPS) {
    const jpegBlob = await encodeCanvasToBlob(canvas, 'image/jpeg', quality);
    if (jpegBlob.size <= maxBytes) {
      const actualMime = isAllowedLocalImageMime(jpegBlob.type) ? jpegBlob.type : 'image/jpeg';
      return { blob: jpegBlob, mimeType: actualMime };
    }
  }

  throw new LocalImageError(
    'SIZE_LIMIT_EXCEEDED',
    `Optimized image exceeds maximum size of ${maxBytes} bytes.`,
  );
}

/**
 * Validates and optimizes a Local Image Asset on the client:
 * - Rejects empty files, unsupported MIME types, and invalid/mismatched magic bytes.
 * - Proportionally downscales images whose longest side exceeds `maxDimension` (default 1600px).
 * - Preserves WebP without force-converting to PNG/JPEG.
 * - Enforces a post-optimization size limit of `maxBytes` (default 2 MB) with fallback compression.
 * - Always releases decoded `ImageBitmap` / `ObjectURL` handles in a `finally` block.
 */
export async function optimizeLocalImage(
  file: Blob,
  options: OptimizeLocalImageOptions = {},
): Promise<OptimizedLocalImage> {
  const maxDimension = options.maxDimension ?? MAX_LOCAL_IMAGE_DIMENSION;
  const maxBytes = options.maxBytes ?? MAX_LOCAL_IMAGE_BYTES;

  const detectedMime = await validateLocalImageFile(file);
  const decoded = await decodeImage(file);

  try {
    const { width, height, resized } = calculateTargetDimensions(
      decoded.width,
      decoded.height,
      maxDimension,
    );

    if (!resized && file.size <= maxBytes) {
      const normalizedBlob =
        file.type.trim().toLowerCase() === detectedMime
          ? file
          : new Blob([file], { type: detectedMime });
      return {
        blob: normalizedBlob,
        mimeType: detectedMime,
        width,
        height,
        sizeBytes: normalizedBlob.size,
      };
    }

    if (typeof document === 'undefined') {
      throw new LocalImageError('CANVAS_UNAVAILABLE', 'Canvas API is unavailable in this environment.');
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    try {
      const context = canvas.getContext('2d');
      if (!context) {
        throw new LocalImageError('CANVAS_UNAVAILABLE', 'Unable to acquire 2D canvas context.');
      }

      context.drawImage(decoded.source, 0, 0, width, height);
      const { blob, mimeType } = await encodeWithinLimit(canvas, detectedMime, maxBytes);

      return {
        blob,
        mimeType,
        width,
        height,
        sizeBytes: blob.size,
      };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    decoded.cleanup();
  }
}
