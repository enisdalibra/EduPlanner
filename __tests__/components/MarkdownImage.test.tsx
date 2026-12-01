import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import {
  getImageSourcePolicy,
  MarkdownImage,
  parseImageAlt,
} from '@/components/ui/MarkdownImage';
import { db } from '@/db/database';
import { preprocessMarkdown } from '@/lib/preprocessMarkdown';
import { useUiStore } from '@/store/uiStore';

const IMAGE_FORMATS = [
  { ext: 'png', mime: 'image/png', desc: 'PNG' },
  { ext: 'jpg', mime: 'image/jpeg', desc: 'JPG' },
  { ext: 'jpeg', mime: 'image/jpeg', desc: 'JPEG' },
  { ext: 'webp', mime: 'image/webp', desc: 'WebP' },
  { ext: 'svg', mime: 'image/svg+xml', desc: 'SVG' },
  { ext: 'gif', mime: 'image/gif', desc: 'GIF' },
] as const;

describe('MarkdownImage security policy', () => {
  beforeEach(() => useUiStore.setState({ language: 'id' }));

  it('classifies local, external HTTPS, and unsafe sources', () => {
    expect(getImageSourcePolicy('/images/local.png', 'https://school.test')).toBe('local');
    expect(getImageSourcePolicy('asset://550e8400-e29b-41d4-a716-446655440000', 'https://school.test')).toBe('local');
    expect(getImageSourcePolicy('asset://', 'https://school.test')).toBe('blocked');
    expect(getImageSourcePolicy('asset://../bad', 'https://school.test')).toBe('blocked');
    expect(getImageSourcePolicy('data:image/png;base64,AA==', 'https://school.test')).toBe('local');
    expect(getImageSourcePolicy('blob:https://school.test/id', 'https://school.test')).toBe('local');
    expect(getImageSourcePolicy('https://images.example/photo.png', 'https://school.test')).toBe('remote');
    expect(getImageSourcePolicy('http://images.example/photo.png', 'https://school.test')).toBe('blocked');
    expect(getImageSourcePolicy('javascript:alert(1)', 'https://school.test')).toBe('blocked');
  });

  it('classifies remote HTTPS sources for all image formats', () => {
    for (const { ext } of IMAGE_FORMATS) {
      expect(
        getImageSourcePolicy(`https://images.example/photo.${ext}`, 'https://school.test'),
      ).toBe('remote');
    }
  });

  it('classifies local data URLs for all image formats', () => {
    for (const { mime } of IMAGE_FORMATS) {
      expect(
        getImageSourcePolicy(`data:${mime};base64,AA==`, 'https://school.test'),
      ).toBe('local');
    }
  });

  it('parses layout metadata without exposing it as the caption', () => {
    expect(parseImageAlt('kanan|40%|Diagram')).toEqual({
      layout: 'right',
      width: '40%',
      caption: 'Diagram',
    });
  });

  it('parses layout metadata for all image formats in caption', () => {
    for (const { desc } of IMAGE_FORMATS) {
      expect(parseImageAlt(`kanan|40%|${desc} diagram`)).toEqual({
        layout: 'right',
        width: '40%',
        caption: `${desc} diagram`,
      });
    }
  });

  it('renders local images immediately with a no-referrer policy', () => {
    const { unmount } = render(<MarkdownImage src="/images/local.png" alt="Diagram" />);

    expect(screen.getByRole('img', { name: 'Diagram' })).toHaveAttribute(
      'referrerpolicy',
      'no-referrer',
    );
    unmount();
  });

  it('renders local images of all formats with no-referrer policy', () => {
    for (const { ext } of IMAGE_FORMATS) {
      const { unmount } = render(<MarkdownImage src={`/images/local.${ext}`} alt="Test" />);
      expect(screen.getByRole('img', { name: 'Test' })).toHaveAttribute(
        'referrerpolicy',
        'no-referrer',
      );
      unmount();
    }
  });

  it('renders local data URLs of all formats immediately', () => {
    for (const { mime, desc } of IMAGE_FORMATS) {
      const { unmount } = render(<MarkdownImage src={`data:${mime};base64,AA==`} alt={desc} />);
      expect(screen.getByRole('img', { name: desc })).toBeInTheDocument();
      expect(screen.getByRole('img', { name: desc })).toHaveAttribute(
        'referrerpolicy',
        'no-referrer',
      );
      unmount();
    }
  });

  it('requires explicit consent before creating a remote image element', () => {
    const { rerender, unmount } = render(
      <MarkdownImage src="https://images.example/one.png" alt="External" />,
    );

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /muat gambar eksternal/i }));
    expect(screen.getByRole('img', { name: 'External' })).toHaveAttribute(
      'src',
      'https://images.example/one.png',
    );

    rerender(<MarkdownImage src="https://images.example/two.png" alt="Other" />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    unmount();
  });

  it('requires explicit consent for remote images of all formats', () => {
    for (const { ext } of IMAGE_FORMATS) {
      const { unmount } = render(<MarkdownImage src={`https://images.example/photo.${ext}`} alt="External" />);
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /muat gambar eksternal/i })).toBeInTheDocument();
      unmount();
    }
  });

  it('loads remote image after consent for all formats', () => {
    for (const { ext } of IMAGE_FORMATS) {
      const { rerender, unmount } = render(
        <MarkdownImage src={`https://images.example/photo.${ext}`} alt="External" />,
      );
      fireEvent.click(screen.getByRole('button', { name: /muat gambar eksternal/i }));
      expect(screen.getByRole('img', { name: 'External' })).toHaveAttribute(
        'src',
        `https://images.example/photo.${ext}`,
      );
      rerender(<MarkdownImage src="https://images.example/other.png" alt="Other" />);
      unmount();
    }
  });

  it('never offers to load an unsafe source', () => {
    const { unmount } = render(<MarkdownImage src="http://images.example/photo.png" alt="Unsafe" />);

    expect(screen.getByRole('alert')).toHaveTextContent(/tidak aman/i);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    unmount();
  });

  it('blocks unsafe HTTP sources for all image formats', () => {
    for (const { ext } of IMAGE_FORMATS) {
      const { unmount } = render(<MarkdownImage src={`http://images.example/photo.${ext}`} alt="Unsafe" />);
      expect(screen.getByRole('alert')).toHaveTextContent(/tidak aman/i);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('blocks javascript: and other unsafe protocols', () => {
    const unsafeProtocols = [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
    ];
    for (const src of unsafeProtocols) {
      const { unmount } = render(<MarkdownImage src={src} alt="Unsafe" />);
      expect(screen.getByRole('alert')).toHaveTextContent(/tidak aman|blocked/i);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      unmount();
    }
  });
});

describe('MarkdownImage rendering pipeline (integration)', () => {
  beforeEach(() => useUiStore.setState({ language: 'id' }));

  const markdownComponents = {
    img: ({ src, alt }: { src?: string; alt?: string }) => (
      <MarkdownImage src={src} alt={alt} isDark={false} presentationMode />
    ),
  };

  it('creates an <img> for every format through the real markdown pipeline', () => {
    for (const { ext, desc } of IMAGE_FORMATS) {
      const { unmount } = render(
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
          {preprocessMarkdown(`![kanan|40%|${desc}](/images/photo.${ext})`)}
        </ReactMarkdown>,
      );
      expect(screen.getByRole('img', { name: desc })).toHaveAttribute(
        'src',
        `/images/photo.${ext}`,
      );
      unmount();
    }
  });

  it('creates an <img> for a JPG URL containing balanced parentheses', () => {
    const url = 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2a/Sel_(biologi).jpg/320px-Sel_(biologi).jpg';
    const { unmount } = render(
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {preprocessMarkdown(`![kanan|40%|Foto](${url})`)}
      </ReactMarkdown>,
    );
    // With the old [^)]+ hoisting regex this markdown was truncated into literal
    // text and no <img> was created at all.
    fireEvent.click(screen.getByRole('button', { name: /muat gambar eksternal/i }));
    expect(screen.getByRole('img', { name: 'Foto' })).toHaveAttribute('src', url);
    unmount();
  });
});

describe('MarkdownImage local asset://<uuid> lifecycle', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(async () => {
    useUiStore.setState({ language: 'id' });
    await db.mediaAssets.clear();
  });

  afterEach(async () => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
    await db.mediaAssets.clear();
  });

  it('resolves asset://<uuid> from IndexedDB offline without external gate and revokes ObjectURL on change/unmount', async () => {
    const id1 = '550e8400-e29b-41d4-a716-446655440001';
    const id2 = '550e8400-e29b-41d4-a716-446655440002';
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    await db.mediaAssets.bulkAdd([
      {
        id: id1,
        mimeType: 'image/png',
        width: 400,
        height: 300,
        sizeBytes: pngBytes.length,
        blob: new Blob([pngBytes], { type: 'image/png' }),
        createdAt: new Date(),
      },
      {
        id: id2,
        mimeType: 'image/png',
        width: 400,
        height: 300,
        sizeBytes: pngBytes.length,
        blob: new Blob([pngBytes], { type: 'image/png' }),
        createdAt: new Date(),
      },
    ]);

    let counter = 0;
    const createObjectURL = vi.fn(() => `blob:local-asset-${++counter}`);
    const revokeObjectURL = vi.fn();
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    const { rerender, unmount } = render(
      <MarkdownImage src={`asset://${id1}`} alt="Diagram Lokal 1" />,
    );

    expect(screen.queryByRole('button', { name: /muat gambar eksternal/i })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Diagram Lokal 1' })).toHaveAttribute(
        'src',
        'blob:local-asset-1',
      );
    });

    rerender(<MarkdownImage src={`asset://${id2}`} alt="Diagram Lokal 2" />);

    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Diagram Lokal 2' })).toHaveAttribute(
        'src',
        'blob:local-asset-2',
      );
    });
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:local-asset-1');

    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:local-asset-2');
  });

  it('shows a safe missing-image indicator when asset://<uuid> does not exist in IndexedDB', async () => {
    const createObjectURL = vi.fn();
    URL.createObjectURL = createObjectURL;

    const missingUri = 'asset://550e8400-e29b-41d4-a716-446655449999';
    render(<MarkdownImage src={missingUri} alt="Diagram Hilang" />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/gambar lokal tidak ditemukan/i);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(missingUri);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(createObjectURL).not.toHaveBeenCalled();
  });
});