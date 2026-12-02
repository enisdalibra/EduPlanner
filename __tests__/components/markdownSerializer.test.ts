import { describe, expect, it } from 'vitest';
import {
  markdownToTipTapDoc,
  tipTapDocToMarkdown,
} from '@/components/editor/markdownSerializer';
import { parseQuiz } from '@/lib/quizParser';
import { parsePresentation } from '@/lib/presentationParser';
import { extractAssetReferences } from '@/lib/localImageAsset';

function roundTrip(markdown: string): string {
  return tipTapDocToMarkdown(markdownToTipTapDoc(markdown));
}

describe('markdownSerializer round-trip', () => {
  it('handles empty and whitespace-only strings', () => {
    expect(roundTrip('')).toBe('');
    expect(roundTrip('   \n\n  ')).toBe('');
  });

  it('preserves headings, paragraphs, bold, italic, strikethrough, inline code, and links', () => {
    const md = [
      '# Judul Utama',
      '',
      '## Subjudul Bab 1',
      '',
      '### Bagian Detail',
      '',
      'Paragraf dengan **tebal**, *miring*, ~~coret~~, `kode inline`, dan [tautan](https://example.org).',
    ].join('\n');

    expect(roundTrip(md)).toBe(md);
  });

  it('preserves bullet lists, ordered lists, task lists, and nested lists', () => {
    const md = [
      '- Poin pertama',
      '  - Sub-poin A',
      '  - Sub-poin B',
      '- Poin kedua',
      '',
      '1. Langkah satu',
      '2. Langkah dua',
      '',
      '- [ ] Tugas belum selesai',
      '- [x] Tugas selesai',
    ].join('\n');

    expect(roundTrip(md)).toBe(md);
  });

  it('preserves tab-indented nested list items without stripping list markers', () => {
    const md = [
      '- Poin utama',
      '\t- Sub-poin tab 1',
      '\t- Sub-poin tab 2',
      '- Poin kedua',
    ].join('\n');

    expect(roundTrip(md)).toBe([
      '- Poin utama',
      '  - Sub-poin tab 1',
      '  - Sub-poin tab 2',
      '- Poin kedua',
    ].join('\n'));
  });

  it('preserves EduPlanner quiz answer markers [*] without escaping or breaking quizParser', () => {
    const md = [
      '## Soal 1',
      '',
      'Hasil dari $2 + 3$ adalah?',
      '',
      '- 5 [*]',
      '- 4',
      '- 6',
    ].join('\n');

    const result = roundTrip(md);
    expect(result).toBe(md);
    expect(result).not.toContain('\\[\\*\\]');

    const questions = parseQuiz(result);
    expect(questions).toHaveLength(1);
    expect(questions[0].options).toEqual([
      { text: '5', isCorrect: true },
      { text: '4', isCorrect: false },
      { text: '6', isCorrect: false },
    ]);

    const slides = parsePresentation(result, 'Matematika');
    expect(slides).toHaveLength(1);
    expect(slides[0].kind).toBe('quiz');
  });

  it('preserves asterisk-style quiz options and marks them cleanly', () => {
    const md = [
      '## Soal 1',
      '',
      'Tulis pertanyaan di sini.',
      '',
      '* Pilihan jawaban benar [*]',
      '* Pilihan jawaban lain',
    ].join('\n');

    const result = roundTrip(md);
    expect(result).toContain('[*]');
    expect(result).not.toContain('\\[');

    const questions = parseQuiz(result);
    expect(questions).toHaveLength(1);
    expect(questions[0].options[0]).toEqual({
      text: 'Pilihan jawaban benar',
      isCorrect: true,
    });
  });

  it('preserves inline and block KaTeX math without escaping or emphasis corruption', () => {
    const md = [
      'Rumus energi adalah $E=mc^2$ dan indeks $a_1 * b_2 + c_3$.',
      '',
      '$$',
      'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
      '$$',
      '',
      '$$\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}$$',
    ].join('\n');

    expect(roundTrip(md)).toBe(md);
  });

  it('preserves Mermaid fenced code blocks verbatim', () => {
    const md = [
      '```mermaid',
      'graph TD',
      '  A[Mulai] --> B{Keputusan}',
      '  B -->|Ya| C[Selesai]',
      '```',
    ].join('\n');

    expect(roundTrip(md)).toBe(md);
  });

  it('preserves custom float image syntax, balanced-paren URLs, Obsidian wiki-images, and asset://<uuid>', () => {
    const assetUuid = '550e8400-e29b-41d4-a716-446655440000';
    const md = [
      '![kiri|40%|Sel darah merah](https://example.org/220px-Sel_(biologi).jpg)',
      '',
      '![[https://example.org/diagram.png|left]]',
      '',
      `![diagram-lokal](asset://${assetUuid})`,
      '',
      `![kanan|300px|Catatan lokal](asset://${assetUuid})`,
    ].join('\n');

    const result = roundTrip(md);
    expect(result).toBe(md);
    expect([...extractAssetReferences(result)]).toEqual([assetUuid]);
  });

  it('preserves blockquotes, horizontal rules, and GFM tables', () => {
    const md = [
      '> Kutipan penting dari buku teks.',
      '',
      '---',
      '',
      '| Kolom A | Kolom B |',
      '| --- | --- |',
      '| Nilai 1 | Nilai 2 |',
    ].join('\n');

    expect(roundTrip(md)).toBe(md);
  });

  it('does not corrupt snake_case identifiers into italic emphasis', () => {
    const md = 'Gunakan variabel `local_image_asset` atau teks my_var_name di sini.';
    expect(roundTrip(md)).toBe(md);
  });

  it('strips unsupported HTML-only marks such as underline during serialization', () => {
    const doc = {
      type: 'doc' as const,
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Teks polos',
              marks: [{ type: 'underline' }],
            },
          ],
        },
      ],
    };

    expect(tipTapDocToMarkdown(doc)).toBe('Teks polos');
  });
});
