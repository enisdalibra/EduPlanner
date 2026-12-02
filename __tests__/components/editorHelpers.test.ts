import { describe, expect, it } from 'vitest';
import {
  BLOCK_MATH_TEMPLATE,
  INLINE_MATH_TEMPLATE,
  applyMarkdownCodeBlockAtSelection,
  applyMarkdownHeadingAtSelection,
  applyMarkdownInlineFormat,
  applyMarkdownLinePrefixAtSelection,
  buildGfmTableTemplate,
  buildImageEmbedMarkdown,
  buildMermaidTemplate,
  buildQuizTemplate,
  insertMarkdownInlineAtSelection,
  insertMarkdownLinkAtSelection,
  validateSafeImageUrl,
  validateSafeLinkUrl,
} from '@/components/editor/editorHelpers';
import {
  markdownToTipTapDoc,
  tipTapDocToMarkdown,
} from '@/components/editor/markdownSerializer';
import { parsePresentation } from '@/lib/presentationParser';
import { parseQuiz } from '@/lib/quizParser';

const mockT = (key: string, params?: Record<string, string | number>) => {
  const map: Record<string, string> = {
    'documentEditor.tableColumn': 'Kolom',
    'documentEditor.tableCell': 'Sel',
    'documentEditor.mermaidStart': 'Mulai',
    'documentEditor.mermaidProcess': 'Proses',
    'documentEditor.mermaidEnd': 'Selesai',
    'materialsPage.quizTemplateQuestion': `Soal ${params?.n ?? 1}`,
    'materialsPage.quizTemplatePrompt': 'Tulis pertanyaan di sini.',
    'materialsPage.quizTemplateCorrect': 'Pilihan jawaban benar',
    'materialsPage.quizTemplateOther': 'Pilihan jawaban lain',
  };
  return map[key] ?? key;
};

describe('editorHelpers URL validation and Markdown builders', () => {
  it('validates safe link URLs and blocks unsafe schemes', () => {
    expect(validateSafeLinkUrl('https://eduplanner.id/materi')).toEqual({
      ok: true,
      url: 'https://eduplanner.id/materi',
    });
    expect(validateSafeLinkUrl('http://localhost:3000/docs')).toEqual({
      ok: true,
      url: 'http://localhost:3000/docs',
    });
    expect(validateSafeLinkUrl('mailto:guru@sekolah.sch.id')).toEqual({
      ok: true,
      url: 'mailto:guru@sekolah.sch.id',
    });
    expect(validateSafeLinkUrl('#bagian-1')).toEqual({ ok: true, url: '#bagian-1' });
    expect(validateSafeLinkUrl('/materi/1')).toEqual({ ok: true, url: '/materi/1' });

    expect(validateSafeLinkUrl('')).toEqual({ ok: false, errorKey: 'documentEditor.linkErrorEmpty' });
    expect(validateSafeLinkUrl('javascript:alert(1)')).toEqual({
      ok: false,
      errorKey: 'documentEditor.linkErrorUnsafe',
    });
    expect(validateSafeLinkUrl('data:text/html,<script>alert(1)</script>')).toEqual({
      ok: false,
      errorKey: 'documentEditor.linkErrorUnsafe',
    });
    expect(validateSafeLinkUrl('//evil.example/phish')).toEqual({
      ok: false,
      errorKey: 'documentEditor.linkErrorUnsafe',
    });
  });

  it('validates safe image URLs including HTTPS and Local Image Asset references', () => {
    expect(validateSafeImageUrl('https://cdn.example.org/diagram.png')).toEqual({
      ok: true,
      url: 'https://cdn.example.org/diagram.png',
    });
    expect(
      validateSafeImageUrl('asset://550e8400-e29b-41d4-a716-446655440000'),
    ).toEqual({
      ok: true,
      url: 'asset://550e8400-e29b-41d4-a716-446655440000',
    });

    expect(validateSafeImageUrl('')).toEqual({
      ok: false,
      errorKey: 'documentEditor.imageErrorEmpty',
    });
    expect(validateSafeImageUrl('javascript:alert(1)')).toEqual({
      ok: false,
      errorKey: 'documentEditor.imageErrorUnsafe',
    });
    expect(validateSafeImageUrl('data:image/png;base64,AAAA')).toEqual({
      ok: false,
      errorKey: 'documentEditor.imageErrorUnsafe',
    });
    expect(validateSafeImageUrl('http://insecure.example.org/a.png')).toEqual({
      ok: false,
      errorKey: 'documentEditor.imageErrorUnsafe',
    });
  });

  it('builds EduPlanner float image Markdown cleanly and sanitizes brackets/pipes', () => {
    expect(
      buildImageEmbedMarkdown({
        url: 'https://example.org/sel.png',
        alt: 'Diagram [Sel] | Inti',
        layout: 'default',
      }),
    ).toBe('![Diagram Sel Inti](https://example.org/sel.png)');

    expect(
      buildImageEmbedMarkdown({
        url: 'https://example.org/sel.png',
        alt: 'Fotosintesis',
        layout: 'kiri',
        width: '40%',
      }),
    ).toBe('![kiri|40%|Fotosintesis](https://example.org/sel.png)');

    expect(
      buildImageEmbedMarkdown({
        url: 'asset://550e8400-e29b-41d4-a716-446655440000',
        alt: 'Grafik',
        layout: 'kanan',
        width: 'invalid-width',
      }),
    ).toBe('![kanan|Grafik](asset://550e8400-e29b-41d4-a716-446655440000)');
  });

  it('applies Markdown Source Mode textarea formatting helpers accurately', () => {
    const bold = applyMarkdownInlineFormat('Halo dunia', '**', 'teks', 5, 10);
    expect(bold.content).toBe('Halo **dunia**');

    const link = insertMarkdownLinkAtSelection('Baca panduan ini', 'https://example.org', undefined, 5, 12);
    expect(link.content).toBe('Baca [panduan](https://example.org) ini');

    const heading = applyMarkdownHeadingAtSelection('Topik Utama', 'h2', 0, 5);
    expect(heading.content).toBe('## Topik Utama');

    const task = applyMarkdownLinePrefixAtSelection('Item A\nItem B', '- [ ] ', 0, 13);
    expect(task.content).toBe('- [ ] Item A\n- [ ] Item B');

    const codeBlock = applyMarkdownCodeBlockAtSelection('const x = 1;', 0, 12);
    expect(codeBlock.content).toBe('```\nconst x = 1;\n```');

    const inlineMath = insertMarkdownInlineAtSelection('Rumus: ', INLINE_MATH_TEMPLATE, 7, 7);
    expect(inlineMath.content).toBe('Rumus: $E = mc^2$');
  });

  it('round-trips all inserted rich blocks across TipTap, Presentation slides, and Quiz parsing', () => {
    const table = buildGfmTableTemplate(mockT);
    const mermaid = buildMermaidTemplate(mockT);
    const image = buildImageEmbedMarkdown({
      url: 'https://example.org/cell.png',
      alt: 'Sel Hewan',
      layout: 'kiri',
      width: '40%',
    });
    const quiz = buildQuizTemplate('', mockT);

    const docMarkdown = [
      '## Materi Inti',
      '',
      `Perhatikan rumus ${INLINE_MATH_TEMPLATE} dan persamaan berikut:`,
      '',
      BLOCK_MATH_TEMPLATE,
      '',
      table,
      '',
      mermaid,
      '',
      image,
      '',
      '- [x] Selesai dibaca',
      '- [ ] Kerjakan latihan',
      '',
      '> Catatan penting guru',
      '',
      '---',
      '',
      quiz,
    ].join('\n');

    const roundTripped = tipTapDocToMarkdown(markdownToTipTapDoc(docMarkdown));

    // Verify all inserted blocks survived TipTap JSON round-trip
    expect(roundTripped).toContain('$E = mc^2$');
    expect(roundTripped).toContain('$$');
    expect(roundTripped).toContain('\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');
    expect(roundTripped).toContain('| Kolom 1 | Kolom 2 | Kolom 3 |');
    expect(roundTripped).toContain('```mermaid');
    expect(roundTripped).toContain('![kiri|40%|Sel Hewan](https://example.org/cell.png)');
    expect(roundTripped).toContain('- [x] Selesai dibaca');
    expect(roundTripped).toContain('- [ ] Kerjakan latihan');
    expect(roundTripped).toContain('> Catatan penting guru');
    expect(roundTripped).toContain('---');
    expect(roundTripped).toContain('[*]');

    // Verify downstream presentation slide & interactive quiz parsers
    const slides = parsePresentation(roundTripped, 'Biologi');
    expect(slides.length).toBe(2);
    expect(slides[0].kind).toBe('material');
    expect(slides[1].kind).toBe('quiz');

    const questions = parseQuiz(roundTripped);
    expect(questions).toHaveLength(1);
    expect(questions[0].heading).toBe('Soal 1');
    expect(questions[0].options.some((o) => o.isCorrect)).toBe(true);
  });
});
