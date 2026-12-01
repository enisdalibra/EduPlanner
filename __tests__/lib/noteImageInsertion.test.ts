import { describe, expect, it } from 'vitest';
import { LocalImageError } from '@/lib/localImageAsset';
import {
  buildLocalImageMarkdown,
  extractClipboardImageFiles,
  extractDroppedFiles,
  formatLocalImageAlt,
  getLocalImageErrorTranslationKey,
  hasFileDrag,
  insertMarkdownAtSelection,
} from '@/lib/noteImageInsertion';

describe('noteImageInsertion helpers', () => {
  describe('formatLocalImageAlt', () => {
    it('strips common image extensions for clean alt text', () => {
      expect(formatLocalImageAlt('diagram-sel.png', 'gambar')).toBe('diagram-sel');
      expect(formatLocalImageAlt('foto-kelas.JPEG', 'gambar')).toBe('foto-kelas');
      expect(formatLocalImageAlt('skema.webp', 'gambar')).toBe('skema');
    });

    it('sanitizes Markdown control characters and pipe delimiters', () => {
      expect(formatLocalImageAlt('kiri|40%|[diagram]\nbaru.png', 'gambar')).toBe(
        'kiri 40% diagram baru',
      );
    });

    it('keeps filename extension when stripped base name collides with a layout keyword', () => {
      expect(formatLocalImageAlt('kiri.png', 'gambar')).toBe('kiri.png');
      expect(formatLocalImageAlt('RIGHT.jpg', 'gambar')).toBe('RIGHT.jpg');
    });

    it('falls back when filename is missing or empty', () => {
      expect(formatLocalImageAlt(undefined, 'gambar')).toBe('gambar');
      expect(formatLocalImageAlt('   ', 'image')).toBe('image');
      expect(formatLocalImageAlt('.png', 'gambar')).toBe('.png');
    });
  });

  describe('buildLocalImageMarkdown', () => {
    it('builds a Markdown Asset Reference with sanitized alt text', () => {
      expect(buildLocalImageMarkdown('abc-123', 'grafik-suhu.png', 'gambar')).toBe(
        '![grafik-suhu](asset://abc-123)',
      );
    });
  });

  describe('insertMarkdownAtSelection', () => {
    const snippet = '![diagram](asset://1111)';

    it('inserts into an empty document without extra newlines', () => {
      const result = insertMarkdownAtSelection('', snippet, 0, 0);
      expect(result.content).toBe(snippet);
      expect(result.cursor).toBe(snippet.length);
    });

    it('adds blank-line separation when inserting after existing text', () => {
      const result = insertMarkdownAtSelection('Paragraf 1', snippet, 10, 10);
      expect(result.content).toBe(`Paragraf 1\n\n${snippet}`);
      expect(result.cursor).toBe(`Paragraf 1\n\n${snippet}`.length);
    });

    it('avoids duplicate blank lines when surrounding newlines already exist', () => {
      const singleAfter = insertMarkdownAtSelection('Paragraf 1\n', snippet, 11, 11);
      expect(singleAfter.content).toBe(`Paragraf 1\n\n${snippet}`);

      const doubleAfter = insertMarkdownAtSelection('Paragraf 1\n\n', snippet, 12, 12);
      expect(doubleAfter.content).toBe(`Paragraf 1\n\n${snippet}`);

      const between = insertMarkdownAtSelection('Paragraf 1\n\nParagraf 2', snippet, 10, 10);
      expect(between.content).toBe(`Paragraf 1\n\n${snippet}\n\nParagraf 2`);
      expect(between.cursor).toBe(`Paragraf 1\n\n${snippet}`.length);
    });

    it('inserts neatly in the middle of text and replaces active selection', () => {
      const middle = insertMarkdownAtSelection('Awal Akhir', snippet, 4, 5);
      expect(middle.content).toBe(`Awal\n\n${snippet}\n\nAkhir`);
      expect(middle.cursor).toBe(`Awal\n\n${snippet}`.length);
    });

    it('clamps out-of-range selection bounds safely', () => {
      const result = insertMarkdownAtSelection('Halo', snippet, 999, 1200);
      expect(result.content).toBe(`Halo\n\n${snippet}`);
      expect(result.cursor).toBe(result.content.length);
    });
  });

  describe('drag-and-drop and clipboard extraction', () => {
    it('detects file drags and ignores plain-text drags', () => {
      expect(hasFileDrag({ types: ['Files'], files: [] as unknown as FileList })).toBe(true);
      expect(hasFileDrag({ types: ['text/plain'], files: [] as unknown as FileList })).toBe(false);
      expect(hasFileDrag(null)).toBe(false);
    });

    it('extracts dropped files from files or items', () => {
      const file = new File(['abc'], 'foto.png', { type: 'image/png' });
      expect(
        extractDroppedFiles({
          files: [file] as unknown as FileList,
          items: [] as unknown as DataTransferItemList,
        }),
      ).toEqual([file]);

      expect(
        extractDroppedFiles({
          files: [] as unknown as FileList,
          items: [
            { kind: 'file', getAsFile: () => file },
            { kind: 'string', getAsFile: () => null },
          ] as unknown as DataTransferItemList,
        }),
      ).toEqual([file]);
    });

    it('extracts only image/* files from clipboard and returns empty for plain text', () => {
      const imgFile = new File(['png'], 'screenshot.png', { type: 'image/png' });
      const pdfFile = new File(['pdf'], 'doc.pdf', { type: 'application/pdf' });

      expect(
        extractClipboardImageFiles({
          files: [] as unknown as FileList,
          items: [
            { kind: 'string', type: 'text/plain', getAsFile: () => null },
          ] as unknown as DataTransferItemList,
        }),
      ).toEqual([]);

      expect(
        extractClipboardImageFiles({
          files: [pdfFile] as unknown as FileList,
          items: [
            { kind: 'file', type: 'application/pdf', getAsFile: () => pdfFile },
          ] as unknown as DataTransferItemList,
        }),
      ).toEqual([]);

      expect(
        extractClipboardImageFiles({
          files: [] as unknown as FileList,
          items: [
            { kind: 'file', type: 'image/png', getAsFile: () => imgFile },
          ] as unknown as DataTransferItemList,
        }),
      ).toEqual([imgFile]);

      expect(
        extractClipboardImageFiles({
          files: [imgFile, pdfFile] as unknown as FileList,
          items: [] as unknown as DataTransferItemList,
        }),
      ).toEqual([imgFile]);
    });
  });

  describe('getLocalImageErrorTranslationKey', () => {
    it('maps every LocalImageErrorCode to its localized translation key', () => {
      expect(getLocalImageErrorTranslationKey(new LocalImageError('EMPTY_FILE', 'empty'))).toBe(
        'notesPage.imageErrorEmpty',
      );
      expect(
        getLocalImageErrorTranslationKey(new LocalImageError('UNSUPPORTED_MIME', 'bad mime')),
      ).toBe('notesPage.imageErrorUnsupported');
      expect(
        getLocalImageErrorTranslationKey(new LocalImageError('INVALID_MAGIC_BYTES', 'bad sig')),
      ).toBe('notesPage.imageErrorInvalidSignature');
      expect(
        getLocalImageErrorTranslationKey(new LocalImageError('MIME_MISMATCH', 'mismatch')),
      ).toBe('notesPage.imageErrorMismatch');
      expect(
        getLocalImageErrorTranslationKey(new LocalImageError('SIZE_LIMIT_EXCEEDED', 'too big')),
      ).toBe('notesPage.imageErrorTooLarge');
      expect(
        getLocalImageErrorTranslationKey(new LocalImageError('DECODE_FAILED', 'decode')),
      ).toBe('notesPage.imageErrorProcessFailed');
      expect(getLocalImageErrorTranslationKey(new Error('generic'))).toBe(
        'notesPage.imageErrorProcessFailed',
      );
    });
  });
});
