import { getImageSourcePolicy } from '@/components/ui/MarkdownImage';
import { isAssetUri } from '@/lib/localImageAsset';
import { insertMarkdownAtSelection } from '@/lib/noteImageInsertion';
import { countQuizQuestions } from '@/lib/quizParser';
import type { ImageEmbedLayout, TextStyleValue } from './toolbarTypes';

type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

export type UrlValidationResult =
  | { ok: true; url: string }
  | { ok: false; errorKey: string };

const SAFE_LINK_PROTOCOLS = new Set(['https:', 'http:', 'mailto:']);
const IMAGE_WIDTH_RE = /^\d+(?:px|%)?$/i;

/**
 * Validates that a link URL is safe for Markdown insertion and free from
 * script/data injection schemes (`javascript:`, `data:`, `vbscript:`, etc.).
 */
export function validateSafeLinkUrl(raw: string): UrlValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, errorKey: 'documentEditor.linkErrorEmpty' };
  }

  if (/[\s\u0000-\u001f\u007f]/.test(trimmed)) {
    return { ok: false, errorKey: 'documentEditor.linkErrorUnsafe' };
  }

  // Allow safe relative paths and in-page anchors
  if (
    trimmed.startsWith('#') ||
    (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../')
  ) {
    return { ok: true, url: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (!SAFE_LINK_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return { ok: false, errorKey: 'documentEditor.linkErrorUnsafe' };
    }
    return { ok: true, url: trimmed };
  } catch {
    return { ok: false, errorKey: 'documentEditor.linkErrorUnsafe' };
  }
}

/**
 * Validates that an image URL is allowed under EduPlanner's CSP and
 * Local Image Asset policy (`https://`, same-origin, or `asset://<uuid>`).
 */
export function validateSafeImageUrl(raw: string): UrlValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, errorKey: 'documentEditor.imageErrorEmpty' };
  }

  if (/[\s\u0000-\u001f\u007f]/.test(trimmed)) {
    return { ok: false, errorKey: 'documentEditor.imageErrorUnsafe' };
  }

  if (isAssetUri(trimmed)) {
    return { ok: true, url: trimmed };
  }

  if (/^data:/i.test(trimmed) || /^blob:/i.test(trimmed)) {
    return { ok: false, errorKey: 'documentEditor.imageErrorUnsafe' };
  }

  const policy = getImageSourcePolicy(trimmed);
  if (policy === 'blocked') {
    return { ok: false, errorKey: 'documentEditor.imageErrorUnsafe' };
  }

  return { ok: true, url: trimmed };
}

/**
 * Builds an EduPlanner-compatible Markdown image string supporting optional
 * float layout (`kiri` / `kanan`) and width (`40%` / `300px`).
 */
export function buildImageEmbedMarkdown(options: {
  url: string;
  alt?: string;
  layout?: ImageEmbedLayout;
  width?: string;
}): string {
  const url = options.url.trim();
  const cleanAlt = (options.alt ?? '')
    .replace(/[\[\]|\\\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const layout = options.layout ?? 'default';
  const rawWidth = (options.width ?? '').trim();
  const cleanWidth = IMAGE_WIDTH_RE.test(rawWidth) ? rawWidth : '';

  if (layout === 'kiri' || layout === 'kanan') {
    const parts: string[] = [layout];
    if (cleanWidth) parts.push(cleanWidth);
    if (cleanAlt) parts.push(cleanAlt);
    return `![${parts.join('|')}](${url})`;
  }

  return `![${cleanAlt}](${url})`;
}

// ─── Rich Educational Block Templates ─────────────────────────────────────────

export const INLINE_MATH_TEMPLATE = '$E = mc^2$';

export const BLOCK_MATH_TEMPLATE = '$$\nx = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\n$$';

export function buildGfmTableTemplate(t: TranslateFn): string {
  const col = t('documentEditor.tableColumn');
  const cell = t('documentEditor.tableCell');
  return [
    `| ${col} 1 | ${col} 2 | ${col} 3 |`,
    '| --- | --- | --- |',
    `| ${cell} 1 | ${cell} 2 | ${cell} 3 |`,
    `| ${cell} 4 | ${cell} 5 | ${cell} 6 |`,
  ].join('\n');
}

export function buildMermaidTemplate(t: TranslateFn): string {
  const start = t('documentEditor.mermaidStart');
  const process = t('documentEditor.mermaidProcess');
  const end = t('documentEditor.mermaidEnd');
  return [
    '```mermaid',
    'graph TD',
    `  A[${start}] --> B[${process}]`,
    `  B --> C[${end}]`,
    '```',
  ].join('\n');
}

export function buildQuizTemplate(currentMarkdown: string, t: TranslateFn): string {
  const questionNumber = countQuizQuestions(currentMarkdown) + 1;
  return [
    `## ${t('materialsPage.quizTemplateQuestion', { n: questionNumber })}`,
    '',
    t('materialsPage.quizTemplatePrompt'),
    '',
    `* ${t('materialsPage.quizTemplateCorrect')} [*]`,
    `* ${t('materialsPage.quizTemplateOther')}`,
    `* ${t('materialsPage.quizTemplateOther')}`,
  ].join('\n');
}

// ─── Keyboard Shortcut Helper ─────────────────────────────────────────────────

export function isLinkShortcut(event: {
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  key: string;
}): boolean {
  return (
    (event.ctrlKey || event.metaKey) &&
    event.key.toLowerCase() === 'k' &&
    !event.shiftKey &&
    !event.altKey
  );
}

// ─── Markdown Source Mode Textarea Editing Helpers ────────────────────────────

export interface TextareaEditResult {
  content: string;
  selectionStart: number;
  selectionEnd: number;
}

function clampSelection(
  content: string,
  selectionStart: number,
  selectionEnd: number,
): { start: number; end: number } {
  const start = Math.max(0, Math.min(selectionStart, content.length));
  const end = Math.max(start, Math.min(selectionEnd, content.length));
  return { start, end };
}

function getLineRange(
  content: string,
  selectionStart: number,
  selectionEnd: number,
): { lineStart: number; lineEnd: number } {
  const { start, end } = clampSelection(content, selectionStart, selectionEnd);
  const lineStart = content.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const lineEndIndex = content.indexOf('\n', end);
  const lineEnd = lineEndIndex === -1 ? content.length : lineEndIndex;
  return { lineStart, lineEnd };
}

export function insertMarkdownInlineAtSelection(
  content: string,
  snippet: string,
  selectionStart: number,
  selectionEnd: number,
): TextareaEditResult {
  const { start, end } = clampSelection(content, selectionStart, selectionEnd);
  const nextContent = `${content.slice(0, start)}${snippet}${content.slice(end)}`;
  const cursor = start + snippet.length;
  return { content: nextContent, selectionStart: cursor, selectionEnd: cursor };
}

export function applyMarkdownInlineFormat(
  content: string,
  marker: string,
  placeholder: string,
  selectionStart: number,
  selectionEnd: number,
): TextareaEditResult {
  const { start, end } = clampSelection(content, selectionStart, selectionEnd);
  const selected = content.slice(start, end);
  const inner = selected || placeholder;
  const wrapped = `${marker}${inner}${marker}`;
  const nextContent = `${content.slice(0, start)}${wrapped}${content.slice(end)}`;
  return {
    content: nextContent,
    selectionStart: start + marker.length,
    selectionEnd: start + marker.length + inner.length,
  };
}

export function insertMarkdownLinkAtSelection(
  content: string,
  url: string,
  label: string | undefined,
  selectionStart: number,
  selectionEnd: number,
): TextareaEditResult {
  const { start, end } = clampSelection(content, selectionStart, selectionEnd);
  const selected = content.slice(start, end);
  const resolvedLabel = (label?.trim() || selected.trim() || url).replace(/[\[\]]/g, '');
  const snippet = `[${resolvedLabel}](${url})`;
  return insertMarkdownInlineAtSelection(content, snippet, start, end);
}

export function applyMarkdownHeadingAtSelection(
  content: string,
  style: TextStyleValue,
  selectionStart: number,
  selectionEnd: number,
): TextareaEditResult {
  const { lineStart, lineEnd } = getLineRange(content, selectionStart, selectionEnd);
  const line = content.slice(lineStart, lineEnd);
  const stripped = line.replace(/^#{1,6}\s+/, '');
  const prefix =
    style === 'h1' ? '# ' : style === 'h2' ? '## ' : style === 'h3' ? '### ' : '';
  const replaced = `${prefix}${stripped}`;
  const nextContent = `${content.slice(0, lineStart)}${replaced}${content.slice(lineEnd)}`;
  const cursor = lineStart + replaced.length;
  return { content: nextContent, selectionStart: cursor, selectionEnd: cursor };
}

export function applyMarkdownLinePrefixAtSelection(
  content: string,
  prefix: string,
  selectionStart: number,
  selectionEnd: number,
  numbered = false,
): TextareaEditResult {
  const { lineStart, lineEnd } = getLineRange(content, selectionStart, selectionEnd);
  const block = content.slice(lineStart, lineEnd);
  const lines = block.split('\n');
  const transformed = lines
    .map((line, idx) => `${numbered ? `${idx + 1}. ` : prefix}${line}`)
    .join('\n');

  const nextContent = `${content.slice(0, lineStart)}${transformed}${content.slice(lineEnd)}`;
  const cursor = lineStart + transformed.length;
  return { content: nextContent, selectionStart: cursor, selectionEnd: cursor };
}

export function applyMarkdownCodeBlockAtSelection(
  content: string,
  selectionStart: number,
  selectionEnd: number,
): TextareaEditResult {
  const { start, end } = clampSelection(content, selectionStart, selectionEnd);
  const selected = content.slice(start, end);
  const snippet = selected ? `\`\`\`\n${selected}\n\`\`\`` : '```\n\n```';
  const result = insertMarkdownAtSelection(content, snippet, start, end);
  const cursor = selected ? result.cursor : result.cursor - 4;
  return {
    content: result.content,
    selectionStart: cursor,
    selectionEnd: cursor,
  };
}
