import React from 'react';
import Image from '@tiptap/extension-image';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { MarkdownImage } from '@/components/ui/MarkdownImage';
import { useIsDark } from '@/hooks/useTheme';

function EduImageNodeView({ node, selected }: NodeViewProps) {
  const isDark = useIsDark();
  const src = typeof node.attrs.src === 'string' ? node.attrs.src : '';
  const alt = typeof node.attrs.alt === 'string' ? node.attrs.alt : '';

  return (
    <NodeViewWrapper
      as="span"
      className={
        selected
          ? 'inline-block max-w-full align-middle rounded-xl ring-2 ring-primary/60'
          : 'inline-block max-w-full align-middle'
      }
      data-edu-image-node=""
    >
      <MarkdownImage src={src} alt={alt} isDark={isDark} />
    </NodeViewWrapper>
  );
}

/**
 * TipTap Image extension that delegates rendering to EduPlanner's MarkdownImage
 * so `asset://<uuid>` Local Image Assets resolve offline from IndexedDB and
 * external HTTPS images continue obeying EduPlanner's consent & CSP policy.
 */
export const EduImageExtension = Image.extend({
  addOptions() {
    return {
      ...this.parent?.(),
      inline: true,
      allowBase64: false,
      HTMLAttributes: {},
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(EduImageNodeView);
  },
});
