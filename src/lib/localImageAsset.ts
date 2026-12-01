import type { LocalImageMime } from '@/db/database';

export const ASSET_URI_PREFIX = 'asset://';
export const MAX_LOCAL_IMAGE_DIMENSION = 1600;
export const MAX_LOCAL_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

export const ALLOWED_LOCAL_IMAGE_MIMES: readonly LocalImageMime[] = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const IMAGE_LAYOUT_KEYWORDS: ReadonlySet<string> = new Set([
  'kiri',
  'left',
  'kanan',
  'right',
  'center',
  'tengah',
]);

const ALLOWED_MIME_SET = new Set<string>(ALLOWED_LOCAL_IMAGE_MIMES);
const ASSET_URI_RE = /^asset:\/\/([a-zA-Z0-9_-]+)$/i;

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const JPEG_MAGIC = [0xff, 0xd8, 0xff] as const;
const RIFF_MAGIC = [0x52, 0x49, 0x46, 0x46] as const;
const WEBP_MAGIC = [0x57, 0x45, 0x42, 0x50] as const;

export type LocalImageErrorCode =
  | 'EMPTY_FILE'
  | 'UNSUPPORTED_MIME'
  | 'INVALID_MAGIC_BYTES'
  | 'MIME_MISMATCH'
  | 'DECODE_FAILED'
  | 'ENCODE_FAILED'
  | 'SIZE_LIMIT_EXCEEDED'
  | 'CANVAS_UNAVAILABLE';

const EXTENSION_TO_MIME: Readonly<Record<string, LocalImageMime>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

function getFileExtension(file: Blob): string | null {
  if (!('name' in file) || typeof (file as File).name !== 'string') {
    return null;
  }
  const name = (file as File).name.trim();
  const dotIndex = name.lastIndexOf('.');
  if (dotIndex <= 0 || dotIndex === name.length - 1) {
    return null;
  }
  return name.slice(dotIndex + 1).toLowerCase();
}

export class LocalImageError extends Error {
  readonly code: LocalImageErrorCode;

  constructor(code: LocalImageErrorCode, message: string) {
    super(message);
    this.name = 'LocalImageError';
    this.code = code;
  }
}

export function isAllowedLocalImageMime(mime: string): mime is LocalImageMime {
  return ALLOWED_MIME_SET.has(mime.trim().toLowerCase());
}

export function parseAssetUri(src: string): string | null {
  const match = ASSET_URI_RE.exec(src.trim());
  return match ? match[1] : null;
}

export function isAssetUri(src: string): boolean {
  return parseAssetUri(src) !== null;
}

export function buildAssetUri(id: string): string {
  return `${ASSET_URI_PREFIX}${id}`;
}

function matchesAt(bytes: Uint8Array, offset: number, expected: readonly number[]): boolean {
  if (bytes.length < offset + expected.length) return false;
  for (let i = 0; i < expected.length; i += 1) {
    if (bytes[offset + i] !== expected[i]) return false;
  }
  return true;
}

/**
 * Detects an allowed Local Image Asset MIME type strictly from binary magic bytes:
 * - PNG:  89 50 4E 47 0D 0A 1A 0A
 * - JPEG: FF D8 FF
 * - WebP: RIFF....WEBP
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): LocalImageMime | null {
  if (matchesAt(bytes, 0, PNG_MAGIC)) {
    return 'image/png';
  }
  if (matchesAt(bytes, 0, JPEG_MAGIC)) {
    return 'image/jpeg';
  }
  if (matchesAt(bytes, 0, RIFF_MAGIC) && matchesAt(bytes, 8, WEBP_MAGIC)) {
    return 'image/webp';
  }
  return null;
}

/**
 * Validates that a file/blob is non-empty, uses an allowed PNG/JPEG/WebP MIME type,
 * and has magic bytes matching the declared MIME type (if any).
 */
export async function validateLocalImageFile(file: Blob): Promise<LocalImageMime> {
  if (!file || file.size <= 0) {
    throw new LocalImageError('EMPTY_FILE', 'Image file is empty.');
  }

  const declaredMime = file.type.trim().toLowerCase();
  if (declaredMime && !isAllowedLocalImageMime(declaredMime)) {
    throw new LocalImageError(
      'UNSUPPORTED_MIME',
      `Unsupported image MIME type "${declaredMime}". Only PNG, JPEG, and WebP are allowed.`,
    );
  }

  const extension = getFileExtension(file);
  const extensionMime = extension ? EXTENSION_TO_MIME[extension] : undefined;
  if (extension && !extensionMime) {
    throw new LocalImageError(
      'UNSUPPORTED_MIME',
      `Unsupported image file extension ".${extension}". Only PNG, JPEG, and WebP are allowed.`,
    );
  }

  const headerBuffer = await file.slice(0, 12).arrayBuffer();
  const detectedMime = detectImageMimeFromBytes(new Uint8Array(headerBuffer));
  if (!detectedMime) {
    throw new LocalImageError(
      'INVALID_MAGIC_BYTES',
      'Image file signature does not match a valid PNG, JPEG, or WebP file.',
    );
  }

  if (declaredMime && declaredMime !== detectedMime) {
    throw new LocalImageError(
      'MIME_MISMATCH',
      `Declared MIME type "${declaredMime}" does not match binary signature "${detectedMime}".`,
    );
  }

  if (extensionMime && extensionMime !== detectedMime) {
    throw new LocalImageError(
      'MIME_MISMATCH',
      `File extension ".${extension}" does not match binary signature "${detectedMime}".`,
    );
  }

  return detectedMime;
}

export interface TargetDimensions {
  width: number;
  height: number;
  resized: boolean;
}

export function calculateTargetDimensions(
  width: number,
  height: number,
  maxDimension: number = MAX_LOCAL_IMAGE_DIMENSION,
): TargetDimensions {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new LocalImageError('DECODE_FAILED', 'Decoded image has invalid dimensions.');
  }

  const longestSide = Math.max(width, height);
  if (longestSide <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height), resized: false };
  }

  const scale = maxDimension / longestSide;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    resized: true,
  };
}
