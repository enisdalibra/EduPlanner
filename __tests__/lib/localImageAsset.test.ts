import { describe, expect, it } from 'vitest';
import {
  buildAssetUri,
  calculateTargetDimensions,
  detectImageMimeFromBytes,
  extractAssetReferences,
  isAssetUri,
  LocalImageError,
  parseAssetUri,
  validateLocalImageFile,
} from '@/lib/localImageAsset';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, // RIFF
  0x24, 0x00, 0x00, 0x00, // size
  0x57, 0x45, 0x42, 0x50, // WEBP
]);
const GIF_BYTES = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);

describe('localImageAsset', () => {
  describe('asset URI helpers', () => {
    it('parses and validates well-formed asset://<uuid> references', () => {
      const id = '550e8400-e29b-41d4-a716-446655440000';
      const uri = buildAssetUri(id);

      expect(uri).toBe(`asset://${id}`);
      expect(isAssetUri(uri)).toBe(true);
      expect(parseAssetUri(uri)).toBe(id);
      expect(parseAssetUri(`  ${uri}  `)).toBe(id);
    });

    it('rejects malformed or unsafe asset URIs', () => {
      const invalid = [
        '',
        'asset://',
        'asset://../secret',
        'asset://foo/bar',
        'asset://foo?query=1',
        'asset://javascript:alert(1)',
        'asset://has space',
        'https://example.com/img.png',
      ];

      for (const value of invalid) {
        expect(isAssetUri(value)).toBe(false);
        expect(parseAssetUri(value)).toBeNull();
      }
    });
  });

  describe('extractAssetReferences', () => {
    it('extracts IDs from standard Markdown and Obsidian image syntaxes', () => {
      const id1 = '550e8400-e29b-41d4-a716-446655440001';
      const id2 = '550e8400-e29b-41d4-a716-446655440002';
      const id3 = '550e8400-e29b-41d4-a716-446655440003';
      const id4 = '550e8400-e29b-41d4-a716-446655440004';
      const id5 = '550e8400-e29b-41d4-a716-446655440005';
      const id6 = '550e8400-e29b-41d4-a716-446655440006';
      const id7 = '550e8400-e29b-41d4-a716-446655440007';

      const markdown = [
        `![Diagram Sel](asset://${id1})`,
        `![kiri|40%|Caption](asset://${id2} "Judul Gambar")`,
        `![](<asset://${id3}>)`,
        `[![fig \\[1\\]](asset://${id4})](https://example.com)`,
        `![Diagram [1] dan [2]](asset://${id7})`,
        `![[asset://${id5}]]`,
        `![[ asset://${id6} | kanan | 300px | Keterangan ]]`,
        // Duplicate reference in different syntax should be deduplicated
        `![[asset://${id1}|left]]`,
      ].join('\n\n');

      const refs = extractAssetReferences(markdown);
      expect(refs).toEqual(new Set([id1, id2, id3, id4, id5, id6, id7]));
    });

    it('ignores invalid references, non-image links, external URLs, and fenced code blocks', () => {
      const validId = '550e8400-e29b-41d4-a716-446655440099';
      const markdown = [
        `asset://bare-text-id`,
        `[regular link](asset://link-only-id)`,
        `[[asset://wiki-link-id]]`,
        `![external](https://example.com/photo.png)`,
        `![empty](asset://)`,
        `![traversal](asset://../secret)`,
        `![slash](asset://foo/bar)`,
        `![query](asset://foo?x=1)`,
        `![space](asset://has space)`,
        `![[asset://]]`,
        `![[asset://foo/bar|left]]`,
        `![[asset://has space|left]]`,
        '```markdown',
        `![in-backtick-fence](asset://fenced-backtick-id)`,
        `![[asset://fenced-obsidian-id|left]]`,
        '```',
        '~~~',
        `![in-tilde-fence](asset://fenced-tilde-id)`,
        '~~~',
        `![valid](asset://${validId})`,
      ].join('\n');

      expect(extractAssetReferences(markdown)).toEqual(new Set([validId]));
      expect(extractAssetReferences('')).toEqual(new Set());
      expect(extractAssetReferences(undefined)).toEqual(new Set());
      expect(extractAssetReferences(null)).toEqual(new Set());
    });
  });

  describe('magic bytes detection and validation', () => {
    it('detects PNG, JPEG, and WebP magic bytes accurately', () => {
      expect(detectImageMimeFromBytes(PNG_BYTES)).toBe('image/png');
      expect(detectImageMimeFromBytes(JPEG_BYTES)).toBe('image/jpeg');
      expect(detectImageMimeFromBytes(WEBP_BYTES)).toBe('image/webp');
      expect(detectImageMimeFromBytes(GIF_BYTES)).toBeNull();
      expect(detectImageMimeFromBytes(new Uint8Array([0x52, 0x49, 0x46, 0x46]))).toBeNull();
    });

    it('accepts valid PNG, JPEG, and WebP blobs with matching MIME types', async () => {
      expect(await validateLocalImageFile(new Blob([PNG_BYTES], { type: 'image/png' }))).toBe('image/png');
      expect(await validateLocalImageFile(new Blob([JPEG_BYTES], { type: 'image/jpeg' }))).toBe('image/jpeg');
      expect(await validateLocalImageFile(new Blob([WEBP_BYTES], { type: 'image/webp' }))).toBe('image/webp');
    });

    it('infers MIME from magic bytes when declared file.type is empty', async () => {
      expect(await validateLocalImageFile(new Blob([WEBP_BYTES]))).toBe('image/webp');
    });

    it('rejects empty files', async () => {
      const empty = new Blob([], { type: 'image/png' });
      await expect(validateLocalImageFile(empty)).rejects.toMatchObject({
        name: 'LocalImageError',
        code: 'EMPTY_FILE',
      });
    });

    it('rejects unsupported MIME types such as GIF or SVG', async () => {
      const gif = new Blob([GIF_BYTES], { type: 'image/gif' });
      const svg = new Blob(['<svg></svg>'], { type: 'image/svg+xml' });

      await expect(validateLocalImageFile(gif)).rejects.toMatchObject({
        code: 'UNSUPPORTED_MIME',
      });
      await expect(validateLocalImageFile(svg)).rejects.toMatchObject({
        code: 'UNSUPPORTED_MIME',
      });
    });

    it('rejects files whose binary signature does not match any allowed image format', async () => {
      const fakePng = new Blob([new TextEncoder().encode('<script>alert(1)</script>')], {
        type: 'image/png',
      });

      await expect(validateLocalImageFile(fakePng)).rejects.toBeInstanceOf(LocalImageError);
      await expect(validateLocalImageFile(fakePng)).rejects.toMatchObject({
        code: 'INVALID_MAGIC_BYTES',
      });
    });

    it('rejects files whose declared MIME type mismatches their magic bytes', async () => {
      const pngClaimingJpeg = new Blob([PNG_BYTES], { type: 'image/jpeg' });
      const webpClaimingPng = new Blob([WEBP_BYTES], { type: 'image/png' });

      await expect(validateLocalImageFile(pngClaimingJpeg)).rejects.toMatchObject({
        code: 'MIME_MISMATCH',
      });
      await expect(validateLocalImageFile(webpClaimingPng)).rejects.toMatchObject({
        code: 'MIME_MISMATCH',
      });
    });

    it('validates file extension against magic bytes even when file.type is empty', async () => {
      const validPngFile = new File([PNG_BYTES], 'diagram.png', { type: '' });
      const fakeJpgExt = new File([PNG_BYTES], 'diagram.jpg', { type: '' });
      const unsupportedExt = new File([PNG_BYTES], 'diagram.gif', { type: '' });

      expect(await validateLocalImageFile(validPngFile)).toBe('image/png');
      await expect(validateLocalImageFile(fakeJpgExt)).rejects.toMatchObject({
        code: 'MIME_MISMATCH',
      });
      await expect(validateLocalImageFile(unsupportedExt)).rejects.toMatchObject({
        code: 'UNSUPPORTED_MIME',
      });
    });
  });

  describe('calculateTargetDimensions', () => {
    it('keeps dimensions within 1600px unchanged', () => {
      expect(calculateTargetDimensions(1600, 900)).toEqual({
        width: 1600,
        height: 900,
        resized: false,
      });
      expect(calculateTargetDimensions(800, 1200)).toEqual({
        width: 800,
        height: 1200,
        resized: false,
      });
    });

    it('proportionally downscales landscape and portrait images larger than 1600px', () => {
      expect(calculateTargetDimensions(3200, 1600)).toEqual({
        width: 1600,
        height: 800,
        resized: true,
      });
      expect(calculateTargetDimensions(1200, 2400)).toEqual({
        width: 800,
        height: 1600,
        resized: true,
      });
    });

    it('rejects non-positive dimensions', () => {
      expect(() => calculateTargetDimensions(0, 100)).toThrow(LocalImageError);
      expect(() => calculateTargetDimensions(100, -10)).toThrow(LocalImageError);
    });
  });
});
