import { Mark, mergeAttributes } from '@tiptap/core';
import { validateSafeLinkUrl } from './editorHelpers';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    link: {
      setLink: (attributes: { href: string; target?: string | null; rel?: string | null }) => ReturnType;
      unsetLink: () => ReturnType;
    };
  }
}

/**
 * Lightweight, CSP-safe TipTap Link mark that avoids bundling `linkifyjs`
 * (~87 KiB) since EduPlanner disables autolinking and handles link insertion
 * explicitly via the Ctrl+K LinkPopover with URL validation.
 */
export const EduLinkExtension = Mark.create({
  name: 'link',
  priority: 1000,
  keepOnSplit: false,
  inclusive: false,

  addAttributes() {
    return {
      href: {
        default: null,
        parseHTML: (element) => element.getAttribute('href'),
      },
      target: {
        default: null,
        parseHTML: (element) => element.getAttribute('target'),
      },
      rel: {
        default: 'noopener noreferrer nofollow',
        parseHTML: (element) => element.getAttribute('rel') ?? 'noopener noreferrer nofollow',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'a[href]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const rawHref = typeof HTMLAttributes.href === 'string' ? HTMLAttributes.href : '';
    const validation = validateSafeLinkUrl(rawHref);
    const safeAttrs = validation.ok
      ? {
          ...HTMLAttributes,
          href: validation.url,
          rel: HTMLAttributes.rel || 'noopener noreferrer nofollow',
        }
      : {
          ...HTMLAttributes,
          href: null,
        };

    return ['a', mergeAttributes(safeAttrs), 0];
  },

  addCommands() {
    return {
      setLink:
        (attributes) =>
        ({ chain }) =>
          chain()
            .setMark(this.name, {
              href: attributes.href,
              target: attributes.target ?? null,
              rel: attributes.rel ?? 'noopener noreferrer nofollow',
            })
            .setMeta('preventAutolink', true)
            .run(),

      unsetLink:
        () =>
        ({ chain }) =>
          chain()
            .unsetMark(this.name, { extendEmptyMarkRange: true })
            .setMeta('preventAutolink', true)
            .run(),
    };
  },
});
