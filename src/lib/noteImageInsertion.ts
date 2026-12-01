import {
  ALLOWED_LOCAL_IMAGE_MIMES,
  buildAssetUri,
  LocalImageError,
} from '@/lib/localImageAsset';

export const LOCAL_IMAGE_ACCEPT = ALLOWED_LOCAL_IMAGE_MIMES.join(',');

const IMAGE_EXTENSION_RE = /\.(?:png|jpe?g|webp)$/i;
const LAYOUT_KEYWORDS = new Set(['kiri', 'left', 'kanan', 'right', 'center', 'tengah']);

/**
 * Sanitizes a filename into a safe Markdown alt-text label that will not break
 * `![alt](asset://...)` syntax or accidentally trigger `MarkdownImage` float keywords.
 */
export function formatLocalImageAlt(
  fileName: string | undefined,
  fallbackAlt: string,
): string {
  const raw = (fileName ?? '').trim();
  const safeFallback = fallbackAlt.trim() || 'image';
  if (!raw) return safeFallback;

  const stripped = raw.replace(IMAGE_EXTENSION_RE, '').trim();
  const candidate =
    stripped && !LAYOUT_KEYWORDS.has(stripped.toLowerCase()) ? stripped : raw;

  const sanitized = candidate
    .replace(/[\[\]|\\\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!sanitized || LAYOUT_KEYWORDS.has(sanitized.toLowerCase())) {
    return safeFallback;
  }

  return sanitized;
}

export function buildLocalImageMarkdown(
  assetId: string,
  fileName: string | undefined,
  fallbackAlt: string,
): string {
  const alt = formatLocalImageAlt(fileName, fallbackAlt);
  return `![${alt}](${buildAssetUri(assetId)})`;
}

export interface MarkdownInsertionResult {
  content: string;
  cursor: number;
}

/**
 * Inserts a Markdown block at `[selectionStart, selectionEnd]` with clean
 * blank-line separation from surrounding text and returns the next cursor offset.
 */
export function insertMarkdownAtSelection(
  content: string,
  snippet: string,
  selectionStart: number,
  selectionEnd: number,
): MarkdownInsertionResult {
  const clampedStart = Math.max(0, Math.min(selectionStart, content.length));
  const clampedEnd = Math.max(clampedStart, Math.min(selectionEnd, content.length));

  const before = content.slice(0, clampedStart);
  const after = content.slice(clampedEnd);

  let prefix = '';
  if (before.length > 0) {
    if (before.endsWith('\n\n')) {
      prefix = '';
    } else if (before.endsWith('\n')) {
      prefix = '\n';
    } else {
      prefix = '\n\n';
    }
  }

  let suffix = '';
  if (after.length > 0) {
    if (after.startsWith('\n\n')) {
      suffix = '';
    } else if (after.startsWith('\n')) {
      suffix = '\n';
    } else {
      suffix = '\n\n';
    }
  }

  const nextContent = `${before}${prefix}${snippet}${suffix}${after}`;
  const cursor = clampedStart + prefix.length + snippet.length;
  return { content: nextContent, cursor };
}

export function hasFileDrag(
  dataTransfer: Pick<DataTransfer, 'types' | 'files'> | null | undefined,
): boolean {
  if (!dataTransfer) return false;
  if (dataTransfer.files && dataTransfer.files.length > 0) return true;
  if (dataTransfer.types) {
    return Array.from(dataTransfer.types).includes('Files');
  }
  return false;
}

export function extractDroppedFiles(
  dataTransfer: Pick<DataTransfer, 'files' | 'items'> | null | undefined,
): File[] {
  if (!dataTransfer) return [];
  if (dataTransfer.files && dataTransfer.files.length > 0) {
    return Array.from(dataTransfer.files);
  }
  if (!dataTransfer.items) return [];

  const files: File[] = [];
  for (const item of Array.from(dataTransfer.items)) {
    if (item.kind === 'file') {
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }
  return files;
}

/**
 * Extracts only `image/*` file entries from clipboard data.
 * Returns an empty array for plain-text or HTML-only pastes so the caller
 * leaves native paste untouched.
 */
export function extractClipboardImageFiles(
  clipboardData: Pick<DataTransfer, 'files' | 'items'> | null | undefined,
): File[] {
  if (!clipboardData) return [];

  const files: File[] = [];
  if (clipboardData.items && clipboardData.items.length > 0) {
    for (const item of Array.from(clipboardData.items)) {
      if (item.kind === 'file' && item.type.trim().toLowerCase().startsWith('image/')) {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length > 0) {
      return files;
    }
  }

  if (clipboardData.files && clipboardData.files.length > 0) {
    for (const file of Array.from(clipboardData.files)) {
      if (file.type.trim().toLowerCase().startsWith('image/')) {
        files.push(file);
      }
    }
  }

  return files;
}

export function getLocalImageErrorTranslationKey(error: unknown): string {
  if (error instanceof LocalImageError) {
    switch (error.code) {
      case 'EMPTY_FILE':
        return 'notesPage.imageErrorEmpty';
      case 'UNSUPPORTED_MIME':
        return 'notesPage.imageErrorUnsupported';
      case 'INVALID_MAGIC_BYTES':
        return 'notesPage.imageErrorInvalidSignature';
      case 'MIME_MISMATCH':
        return 'notesPage.imageErrorMismatch';
      case 'SIZE_LIMIT_EXCEEDED':
        return 'notesPage.imageErrorTooLarge';
      case 'DECODE_FAILED':
      case 'ENCODE_FAILED':
      case 'CANVAS_UNAVAILABLE':
      default:
        return 'notesPage.imageErrorProcessFailed';
    }
  }
  return 'notesPage.imageErrorProcessFailed';
}
