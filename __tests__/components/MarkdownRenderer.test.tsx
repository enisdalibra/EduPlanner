import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MarkdownRenderer } from '@/components/ui/MarkdownRenderer';
import { db } from '@/db/database';
import { ThemeProvider } from '@/hooks/useTheme';
import * as mermaidRenderer from '@/lib/mermaidRenderer';
import { parsePresentation } from '@/lib/presentationParser';
import { parseQuiz } from '@/lib/quizParser';

describe('MarkdownRenderer', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders standard markdown elements correctly', () => {
    const markdown = '# Judul Materi\n\nIni adalah teks **tebal** dan *miring*.';
    render(<MarkdownRenderer>{markdown}</MarkdownRenderer>);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Judul Materi');
    expect(screen.getByText('tebal')).toBeInTheDocument();
    expect(screen.getByText('miring')).toBeInTheDocument();
  });

  it('renders GFM tables, checklists, strikethrough, and fenced code blocks', () => {
    const markdown = [
      '| Kolom A | Kolom B |',
      '| --- | --- |',
      '| Nilai 1 | Nilai 2 |',
      '',
      '- [x] Selesai',
      '- [ ] Belum',
      '',
      'Teks ~~dicoret~~ di sini.',
      '',
      '```js',
      'const x = 42;',
      '```',
    ].join('\n');

    const { container } = render(<MarkdownRenderer>{markdown}</MarkdownRenderer>);

    expect(container.querySelector('table')).toBeInTheDocument();
    expect(screen.getByText('Kolom A')).toBeInTheDocument();
    expect(screen.getByText('Nilai 2')).toBeInTheDocument();

    const checkboxes = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0].checked).toBe(true);
    expect(checkboxes[1].checked).toBe(false);

    const del = container.querySelector('del');
    expect(del).toHaveTextContent('dicoret');

    const codeBlock = container.querySelector('pre code');
    expect(codeBlock).toHaveTextContent('const x = 42;');
  });

  it('automatically preprocesses Obsidian image syntax and hoists floated images without nesting figure inside p', () => {
    const markdown = 'Paragraf pembuka sebelum gambar.\n\n![[/images/sel.png|kanan|40%|Sel hewan]]';
    const { container } = render(<MarkdownRenderer>{markdown}</MarkdownRenderer>);

    const img = screen.getByRole('img', { name: 'Sel hewan' });
    expect(img).toHaveAttribute('src', '/images/sel.png');

    const figure = container.querySelector('figure');
    expect(figure).toBeInTheDocument();
    expect(figure?.style.float).toBe('right');
    expect(figure?.style.width).toBe('40%');
    // Standalone image must not be wrapped inside a <p> tag
    expect(figure?.closest('p')).toBeNull();
    // Block renderer encapsulates flow-root to contain hoisted floats
    expect(container.firstElementChild).toHaveClass('flow-root');

    // Floated image should be hoisted before the paragraph in DOM order
    const paragraph = screen.getByText('Paragraf pembuka sebelum gambar.');
    expect(
      Boolean(figure && (figure.compareDocumentPosition(paragraph) & Node.DOCUMENT_POSITION_FOLLOWING)),
    ).toBe(true);
  });

  it('applies responsive max-height constraints in presentationMode vs normal mode', () => {
    const centered = '![Diagram](/images/diagram.png)';
    const floated = '![kiri|Diagram kiri](/images/diagram.png)';

    const { unmount: unmountNormal } = render(<MarkdownRenderer>{centered}</MarkdownRenderer>);
    expect(screen.getByRole('img', { name: 'Diagram' })).toHaveClass('max-h-[60vh]');
    unmountNormal();

    const { unmount: unmountPresCentered } = render(
      <MarkdownRenderer presentationMode>{centered}</MarkdownRenderer>,
    );
    expect(screen.getByRole('img', { name: 'Diagram' })).toHaveClass('max-h-[55vh]');
    unmountPresCentered();

    const { unmount: unmountPresFloated } = render(
      <MarkdownRenderer presentationMode>{floated}</MarkdownRenderer>,
    );
    expect(screen.getByRole('img', { name: 'Diagram kiri' })).toHaveClass('max-h-[45vh]');
    unmountPresFloated();
  });

  it('syncs Light/Dark theme automatically from ThemeProvider and allows independent isDark override', () => {
    const markdown = '![Caption](/images/photo.png)';

    // Follows dark ThemeProvider when isDark prop is omitted
    const { unmount: unmountDark } = render(
      <ThemeProvider defaultTheme="dark">
        <MarkdownRenderer>{markdown}</MarkdownRenderer>
      </ThemeProvider>,
    );
    const darkFigure = screen.getByRole('img', { name: 'Caption' }).closest('figure');
    expect(darkFigure).toHaveAttribute('data-theme', 'dark');
    expect(darkFigure).toHaveClass('dark');
    unmountDark();

    // Explicit isDark={false} overrides dark ThemeProvider (independent presentation theme)
    const { unmount: unmountOverrideLight } = render(
      <ThemeProvider defaultTheme="dark">
        <MarkdownRenderer isDark={false}>{markdown}</MarkdownRenderer>
      </ThemeProvider>,
    );
    const lightOverrideFigure = screen.getByRole('img', { name: 'Caption' }).closest('figure');
    expect(lightOverrideFigure).toHaveAttribute('data-theme', 'light');
    expect(lightOverrideFigure).toHaveClass('light');
    unmountOverrideLight();

    // Explicit isDark={true} overrides light ThemeProvider
    const { unmount: unmountOverrideDark } = render(
      <ThemeProvider defaultTheme="light">
        <MarkdownRenderer isDark={true}>{markdown}</MarkdownRenderer>
      </ThemeProvider>,
    );
    const darkOverrideFigure = screen.getByRole('img', { name: 'Caption' }).closest('figure');
    expect(darkOverrideFigure).toHaveAttribute('data-theme', 'dark');
    expect(darkOverrideFigure).toHaveClass('dark');
    unmountOverrideDark();
  });

  it('reacts to live OS prefers-color-scheme changes when theme is system', () => {
    const listeners: Array<(event: MediaQueryListEvent) => void> = [];
    const originalMatchMedia = window.matchMedia;
    let prefersDark = false;

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: prefersDark,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: (_: string, cb: (event: MediaQueryListEvent) => void) => {
        listeners.push(cb);
      },
      removeEventListener: (_: string, cb: (event: MediaQueryListEvent) => void) => {
        const idx = listeners.indexOf(cb);
        if (idx >= 0) listeners.splice(idx, 1);
      },
      dispatchEvent: vi.fn(),
    }));

    try {
      const { unmount } = render(
        <ThemeProvider defaultTheme="system">
          <MarkdownRenderer>{'![System](/images/photo.png)'}</MarkdownRenderer>
        </ThemeProvider>,
      );

      expect(screen.getByRole('img', { name: 'System' }).closest('figure')).toHaveAttribute(
        'data-theme',
        'light',
      );

      act(() => {
        prefersDark = true;
        for (const listener of [...listeners]) {
          listener({ matches: true } as MediaQueryListEvent);
        }
      });

      expect(screen.getByRole('img', { name: 'System' }).closest('figure')).toHaveAttribute(
        'data-theme',
        'dark',
      );
      unmount();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('renders inline LaTeX math formulas with KaTeX', () => {
    const markdown = 'Rumus energi adalah $E = mc^2$ dari Einstein.';
    const { container } = render(<MarkdownRenderer>{markdown}</MarkdownRenderer>);

    const katexEl = container.querySelector('.katex');
    expect(katexEl).toBeInTheDocument();
    expect(container.textContent).toContain('E=mc2');
  });

  it('renders block/display LaTeX math formulas with KaTeX', () => {
    // Multi-line display math
    const multiline = 'Persamaan kuadrat:\n\n$$\nx = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\n$$\n';
    const { container: c1 } = render(<MarkdownRenderer>{multiline}</MarkdownRenderer>);
    const displayEl = c1.querySelector('.katex-display');
    expect(displayEl).toBeInTheDocument();
    expect(displayEl?.querySelector('.katex')).toBeInTheDocument();

    // Single-line display math
    const singleline = '$$E = mc^2$$';
    const { container: c2 } = render(<MarkdownRenderer>{singleline}</MarkdownRenderer>);
    expect(c2.querySelector('.katex')).toBeInTheDocument();
  });

  it('renders inline mode without paragraph wrapper for quiz options or buttons', () => {
    const markdown = 'Opsi $\\sqrt{16} = 4$';
    const { container } = render(<MarkdownRenderer inline>{markdown}</MarkdownRenderer>);

    // No <p> tags should be created in inline mode
    expect(container.querySelector('p')).toBeNull();
    expect(container.querySelector('.katex')).toBeInTheDocument();
  });

  it('does not corrupt text containing dollar amounts', () => {
    const markdown = 'Biaya pendaftaran adalah $50 per siswa.';
    const { container } = render(<MarkdownRenderer>{markdown}</MarkdownRenderer>);

    expect(container.textContent).toContain('$50 per siswa');
    // Not parsed as KaTeX math since there is no closing dollar
    expect(container.querySelector('.katex')).toBeNull();
  });

  it('renders complex math formulas including fractions, roots, and greek letters', () => {
    const markdown = '$\\alpha + \\beta = \\sum_{i=1}^n x_i$';
    const { container } = render(<MarkdownRenderer>{markdown}</MarkdownRenderer>);

    expect(container.querySelector('.katex')).toBeInTheDocument();
  });

  it('does not invoke Mermaid renderer for markdown without mermaid blocks', () => {
    const renderSpy = vi.spyOn(mermaidRenderer, 'renderMermaidDiagram');
    try {
      const markdown = 'Inline `mermaid` code.\n\n```ts\nconst ok = true;\n```';
      const { container } = render(<MarkdownRenderer>{markdown}</MarkdownRenderer>);

      expect(container.querySelector('pre code')).toHaveTextContent('const ok = true;');
      expect(renderSpy).not.toHaveBeenCalled();
    } finally {
      renderSpy.mockRestore();
    }
  });

  it('renders fenced mermaid blocks with synced theme and presentationMode without breaking sibling content on error', async () => {
    const renderSpy = vi
      .spyOn(mermaidRenderer, 'renderMermaidDiagram')
      .mockImplementation(async (code: string, isDark: boolean) => {
        if (code.includes('BROKEN')) {
          throw new Error('Invalid diagram syntax');
        }
        return `<svg data-testid="mermaid-svg" data-dark="${String(isDark)}">${code}</svg>`;
      });

    try {
      const markdown = [
        '# Alur Belajar',
        '',
        '```mermaid',
        'graph TD',
        '  Mulai --> Selesai',
        '```',
        '',
        '```mermaid',
        'BROKEN DIAGRAM',
        '```',
        '',
        'Paragraf penutup tetap tampil.',
      ].join('\n');

      const { container } = render(
        <ThemeProvider defaultTheme="light">
          <MarkdownRenderer isDark={true} presentationMode>
            {markdown}
          </MarkdownRenderer>
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('mermaid-svg')).toBeInTheDocument();
        expect(screen.getByRole('alert')).toBeInTheDocument();
      });

      expect(screen.getByTestId('mermaid-svg')).toHaveAttribute('data-dark', 'true');
      expect(container.querySelector('figure.mermaid-diagram')).toHaveClass('max-h-[55vh]');
      expect(screen.getByText('Invalid diagram syntax')).toBeInTheDocument();
      expect(screen.getByText('Paragraf penutup tetap tampil.')).toBeInTheDocument();
      expect(renderSpy).toHaveBeenCalledTimes(2);
    } finally {
      renderSpy.mockRestore();
    }
  });

  it('keeps MermaidDiagram mounted without loading flash when toggling theme', async () => {
    let resolveDark!: (svg: string) => void;
    const renderSpy = vi
      .spyOn(mermaidRenderer, 'renderMermaidDiagram')
      .mockResolvedValueOnce('<svg data-testid="light-mermaid">Light</svg>')
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            resolveDark = resolve;
          }),
      );

    try {
      const markdown = '```mermaid\ngraph TD\n  A --> B\n```';
      const { rerender } = render(<MarkdownRenderer isDark={false}>{markdown}</MarkdownRenderer>);

      await waitFor(() => {
        expect(screen.getByTestId('light-mermaid')).toBeInTheDocument();
      });

      // Toggle theme to dark: previous SVG stays visible while dark version renders (no status skeleton)
      rerender(<MarkdownRenderer isDark={true}>{markdown}</MarkdownRenderer>);
      expect(screen.getByTestId('light-mermaid')).toBeInTheDocument();
      expect(screen.queryByRole('status')).toBeNull();

      await act(async () => {
        resolveDark('<svg data-testid="dark-mermaid">Dark</svg>');
      });

      await waitFor(() => {
        expect(screen.getByTestId('dark-mermaid')).toBeInTheDocument();
      });
    } finally {
      renderSpy.mockRestore();
    }
  });

  describe('asset://<uuid> Local Image Asset rendering', () => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;

    afterEach(async () => {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
      vi.restoreAllMocks();
      await db.mediaAssets.clear();
    });

    it('renders standard and Obsidian floated asset://<uuid> images offline without external gate', async () => {
      const assetId = '550e8400-e29b-41d4-a716-446655440010';
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      await db.mediaAssets.add({
        id: assetId,
        mimeType: 'image/png',
        width: 800,
        height: 600,
        sizeBytes: pngBytes.length,
        blob: new Blob([pngBytes], { type: 'image/png' }),
        createdAt: new Date(),
      });

      const createObjectURL = vi.fn(() => 'blob:rendered-local-asset');
      const revokeObjectURL = vi.fn();
      URL.createObjectURL = createObjectURL;
      URL.revokeObjectURL = revokeObjectURL;

      const markdown = [
        'Paragraf pengantar materi.',
        '',
        `![[asset://${assetId}|kiri|40%|Siklus Air]]`,
        '',
        `![Diagram Standar](asset://${assetId})`,
      ].join('\n');

      const { container, unmount } = render(<MarkdownRenderer>{markdown}</MarkdownRenderer>);

      await waitFor(() => {
        expect(screen.getByRole('img', { name: 'Siklus Air' })).toHaveAttribute(
          'src',
          'blob:rendered-local-asset',
        );
        expect(screen.getByRole('img', { name: 'Diagram Standar' })).toHaveAttribute(
          'src',
          'blob:rendered-local-asset',
        );
      });

      expect(screen.queryByRole('button', { name: /muat gambar eksternal/i })).not.toBeInTheDocument();

      const figures = container.querySelectorAll('figure');
      expect(figures).toHaveLength(2);
      expect(figures[0].style.float).toBe('left');
      expect(figures[0].style.width).toBe('40%');
      expect(figures[0].closest('p')).toBeNull();

      unmount();
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:rendered-local-asset');
    });

    it('keeps asset: restricted to img src and preserves slide and quiz parsing compatibility', () => {
      const assetId = '550e8400-e29b-41d4-a716-446655440020';
      const { container } = render(
        <MarkdownRenderer>{`[Tautan tidak diizinkan](asset://${assetId})`}</MarkdownRenderer>,
      );

      const link = container.querySelector('a');
      expect(link?.getAttribute('href')).toBe('');

      const materialDoc = [
        '## Slide 1',
        `![kanan|40%|Peta](asset://${assetId})`,
        '',
        'Penjelasan singkat.',
        '',
        '## Soal 1',
        `![Gambar soal](asset://${assetId})`,
        'Apa nama proses pada gambar?',
        '',
        '* Fotosintesis [*]',
        '* Respirasi',
      ].join('\n');

      const slides = parsePresentation(materialDoc, 'Biologi');
      expect(slides).toHaveLength(2);
      expect(slides[0].kind).toBe('material');
      expect(slides[0].body).toContain(`asset://${assetId}`);
      expect(slides[1].kind).toBe('quiz');
      expect(slides[1].body).toContain(`asset://${assetId}`);

      const questions = parseQuiz(materialDoc);
      expect(questions).toHaveLength(1);
      expect(questions[0].questionMarkdown).toContain(`asset://${assetId}`);
    });
  });
});
