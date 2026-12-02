import React, {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { Blockquote } from '@tiptap/extension-blockquote';
import { Bold } from '@tiptap/extension-bold';
import { Code } from '@tiptap/extension-code';
import { CodeBlock } from '@tiptap/extension-code-block';
import { Document } from '@tiptap/extension-document';
import { HardBreak } from '@tiptap/extension-hard-break';
import { Heading } from '@tiptap/extension-heading';
import { HorizontalRule } from '@tiptap/extension-horizontal-rule';
import { Italic } from '@tiptap/extension-italic';
import {
  BulletList,
  ListItem,
  ListKeymap,
  OrderedList,
  TaskItem,
  TaskList,
} from '@tiptap/extension-list';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Strike } from '@tiptap/extension-strike';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { Text } from '@tiptap/extension-text';
import {
  Dropcursor,
  Gapcursor,
  Placeholder,
  TrailingNode,
  UndoRedo,
} from '@tiptap/extensions';
import { EduImageExtension } from './EduImageExtension';
import { EduLinkExtension } from './EduLinkExtension';
import { FormattingToolbar, TableControlsBar } from './FormattingToolbar';
import {
  BLOCK_MATH_TEMPLATE,
  INLINE_MATH_TEMPLATE,
  buildMermaidTemplate,
  buildQuizTemplate,
  isLinkShortcut,
} from './editorHelpers';
import {
  markdownToTipTapDoc,
  tipTapDocToMarkdown,
  type TipTapDoc,
} from './markdownSerializer';
import {
  DEFAULT_TOOLBAR_SNAPSHOT,
  type TextStyleValue,
  type ToolbarActions,
  type ToolbarSnapshot,
} from './toolbarTypes';
import { getStickyChromeBarClass } from './DocumentEditor';
import { useTranslation } from '@/hooks/useTranslation';
import { extractClipboardImageFiles, hasFileDrag } from '@/lib/noteImageInsertion';
import { cn } from '@/lib/utils';

export interface VisualEditorPaneHandle {
  insertMarkdown: (snippet: string) => void;
  insertQuizTemplate: () => void;
  focus: () => void;
}

export interface VisualEditorPaneProps {
  value: string;
  onChange: (markdown: string) => void;
  placeholder?: string;
  isDark: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  minHeightClassName?: string;
  contentMaxWidthClassName?: string;
  onPasteImageFiles?: (files: File[]) => void;
  enableQuizTemplate?: boolean;
  onPickLocalImage?: () => void;
  isInsertingLocalImage?: boolean;
  modeSwitcher: React.ReactNode;
}

const VisualEditorPane = forwardRef<VisualEditorPaneHandle, VisualEditorPaneProps>(
  function VisualEditorPane(
    {
      value,
      onChange,
      placeholder,
      isDark,
      disabled = false,
      autoFocus = false,
      minHeightClassName = 'min-h-[60vh]',
      contentMaxWidthClassName = 'max-w-4xl',
      onPasteImageFiles,
      enableQuizTemplate = false,
      onPickLocalImage,
      isInsertingLocalImage = false,
      modeSwitcher,
    },
    ref,
  ) {
    const { t } = useTranslation();
    const editorAreaId = useId();
    const lastSerializedRef = useRef<string>(value);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const onPasteImageFilesRef = useRef(onPasteImageFiles);
    onPasteImageFilesRef.current = onPasteImageFiles;

    const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);

    const initialContent = useMemo(() => markdownToTipTapDoc(value), []); // eslint-disable-line react-hooks/exhaustive-deps

    const extensions = useMemo(
      () => [
        // Composed directly without StarterKit to omit HTML-only Underline (ADR-0004)
        // and @tiptap/extension-link's unused linkifyjs dependency (~87 KiB).
        Document,
        Paragraph,
        Text,
        Bold,
        Italic,
        Strike,
        Code,
        Heading.configure({
          levels: [1, 2, 3, 4, 5, 6],
        }),
        Blockquote,
        CodeBlock,
        HorizontalRule,
        HardBreak,
        BulletList,
        OrderedList,
        ListItem,
        ListKeymap,
        Dropcursor,
        Gapcursor,
        TrailingNode,
        UndoRedo,
        EduLinkExtension,
        Placeholder.configure({
          placeholder: placeholder ?? '',
        }),
        TaskList,
        TaskItem.configure({
          nested: true,
        }),
        Table.configure({
          resizable: false,
        }),
        TableRow,
        TableHeader,
        TableCell,
        EduImageExtension,
      ],
      [placeholder],
    );

    const editorProps = useMemo(
      () => ({
        attributes: {
          id: editorAreaId,
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-label': t('documentEditor.visualEditorLabel'),
          class: cn(
            'tiptap outline-none focus:outline-none',
            'prose md:prose-lg max-w-none',
            isDark && 'prose-invert',
            minHeightClassName,
          ),
        },
        handlePaste: (_view: unknown, event: ClipboardEvent) => {
          const handler = onPasteImageFilesRef.current;
          if (!handler) return false;
          const imageFiles = extractClipboardImageFiles(event.clipboardData);
          if (imageFiles.length === 0) return false;
          event.preventDefault();
          handler(imageFiles);
          return true;
        },
        handleDrop: (_view: unknown, event: DragEvent) => {
          if (hasFileDrag(event.dataTransfer)) {
            // Let the outer DocumentEditor dropzone handle Local Image Asset files
            return true;
          }
          return false;
        },
      }),
      [editorAreaId, isDark, minHeightClassName, t],
    );

    const editor = useEditor({
      extensions,
      content: initialContent,
      editable: !disabled,
      autofocus: autoFocus ? 'end' : false,
      editorProps,
      onUpdate: ({ editor: activeEditor }) => {
        const serialized = tipTapDocToMarkdown(activeEditor.getJSON() as TipTapDoc);
        if (serialized !== lastSerializedRef.current) {
          lastSerializedRef.current = serialized;
          onChangeRef.current(serialized);
        }
      },
    });

    // Keep editable state synced with disabled prop
    useEffect(() => {
      if (editor && editor.isEditable === disabled) {
        editor.setEditable(!disabled);
      }
    }, [editor, disabled]);

    // Sync theme/locale attributes on the ProseMirror root while preserving handlePaste & handleDrop
    useEffect(() => {
      if (!editor) return;
      editor.setOptions({ editorProps });
    }, [editor, editorProps]);

    // Sync external Markdown updates (initial async DB load, template insertion, etc.)
    useEffect(() => {
      if (!editor) return;
      if (value !== lastSerializedRef.current) {
        lastSerializedRef.current = value;
        editor.commands.setContent(markdownToTipTapDoc(value), { emitUpdate: false });
      }
    }, [editor, value]);

    const insertMarkdown = useCallback(
      (snippet: string) => {
        if (!editor) return;
        const parsed = markdownToTipTapDoc(snippet);
        editor.chain().focus().insertContent(parsed.content).run();
      },
      [editor],
    );

    const insertQuizTemplate = useCallback(() => {
      if (!editor) return;
      const snippet = buildQuizTemplate(lastSerializedRef.current, t);
      const parsed = markdownToTipTapDoc(snippet);
      const { $from } = editor.state.selection;
      // Insert outside enclosing nested blocks (e.g. a bulletList from a previous question)
      // or top-level headings so `## Soal N` stays top-level without splitting a heading.
      if ($from.depth > 1) {
        const insertPos = $from.after(1);
        editor.chain().focus().insertContentAt({ from: insertPos, to: insertPos }, parsed.content).run();
      } else if ($from.depth === 1 && $from.parent.type.name === 'heading') {
        const isQuestionHeading = $from.parent.attrs?.level === 2;
        const insertPos =
          isQuestionHeading || $from.parentOffset === 0
            ? $from.before(1)
            : $from.after(1);
        editor.chain().focus().insertContentAt({ from: insertPos, to: insertPos }, parsed.content).run();
      } else {
        editor.chain().focus().insertContent(parsed.content).run();
      }
    }, [editor, t]);

    useImperativeHandle(
      ref,
      () => ({
        insertMarkdown,
        insertQuizTemplate,
        focus() {
          editor?.commands.focus();
        },
      }),
      [editor, insertMarkdown, insertQuizTemplate],
    );

    const snapshot =
      useEditorState<ToolbarSnapshot>({
        editor,
        selector: ({ editor: current }) => {
          if (!current) return DEFAULT_TOOLBAR_SNAPSHOT;
          let textStyle: TextStyleValue = 'paragraph';
          if (current.isActive('heading', { level: 1 })) textStyle = 'h1';
          else if (current.isActive('heading', { level: 2 })) textStyle = 'h2';
          else if (current.isActive('heading', { level: 3 })) textStyle = 'h3';

          const { from, to } = current.state.selection;
          const selectedText = from === to ? '' : current.state.doc.textBetween(from, to, ' ');
          const linkAttrs = current.getAttributes('link');
          const activeLinkHref = typeof linkAttrs?.href === 'string' ? linkAttrs.href : '';

          return {
            canUndo: current.can().undo(),
            canRedo: current.can().redo(),
            textStyle,
            isBold: current.isActive('bold'),
            isItalic: current.isActive('italic'),
            isStrike: current.isActive('strike'),
            isCode: current.isActive('code'),
            isLink: current.isActive('link'),
            activeLinkHref,
            selectedText,
            isBulletList: current.isActive('bulletList'),
            isOrderedList: current.isActive('orderedList'),
            isTaskList: current.isActive('taskList'),
            isBlockquote: current.isActive('blockquote'),
            isCodeBlock: current.isActive('codeBlock'),
            isInTable: current.isActive('table'),
            canAddRow: current.can().addRowAfter(),
            canDeleteRow: current.can().deleteRow(),
            canAddColumn: current.can().addColumnAfter(),
            canDeleteColumn: current.can().deleteColumn(),
            canDeleteTable: current.can().deleteTable(),
          };
        },
      }) ?? DEFAULT_TOOLBAR_SNAPSHOT;

    const actions = useMemo<ToolbarActions>(
      () => ({
        undo: () => {
          editor?.chain().focus().undo().run();
        },
        redo: () => {
          editor?.chain().focus().redo().run();
        },
        setTextStyle: (style: TextStyleValue) => {
          if (!editor) return;
          if (style === 'paragraph') {
            editor.chain().focus().setParagraph().run();
          } else {
            const level = Number.parseInt(style.slice(1), 10) as 1 | 2 | 3;
            editor.chain().focus().setHeading({ level }).run();
          }
        },
        toggleBold: () => {
          editor?.chain().focus().toggleBold().run();
        },
        toggleItalic: () => {
          editor?.chain().focus().toggleItalic().run();
        },
        toggleStrike: () => {
          editor?.chain().focus().toggleStrike().run();
        },
        toggleCode: () => {
          editor?.chain().focus().toggleCode().run();
        },
        applyLink: (url: string, label?: string) => {
          if (!editor) return;
          if (editor.isActive('link')) {
            editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
            return;
          }
          const { empty, from, to } = editor.state.selection;
          const trimmedLabel = label?.trim();
          if (!empty) {
            const selectedText = editor.state.doc.textBetween(from, to, ' ').trim();
            if (trimmedLabel && trimmedLabel !== selectedText) {
              editor
                .chain()
                .focus()
                .insertContent({
                  type: 'text',
                  text: trimmedLabel,
                  marks: [{ type: 'link', attrs: { href: url } }],
                })
                .run();
              return;
            }
            editor.chain().focus().setLink({ href: url }).run();
            return;
          }
          editor
            .chain()
            .focus()
            .insertContent({
              type: 'text',
              text: trimmedLabel || url,
              marks: [{ type: 'link', attrs: { href: url } }],
            })
            .run();
        },
        removeLink: () => {
          editor?.chain().focus().extendMarkRange('link').unsetLink().run();
        },
        toggleBulletList: () => {
          editor?.chain().focus().toggleBulletList().run();
        },
        toggleOrderedList: () => {
          editor?.chain().focus().toggleOrderedList().run();
        },
        toggleTaskList: () => {
          editor?.chain().focus().toggleTaskList().run();
        },
        toggleBlockquote: () => {
          editor?.chain().focus().toggleBlockquote().run();
        },
        toggleCodeBlock: () => {
          editor?.chain().focus().toggleCodeBlock().run();
        },
        insertHorizontalRule: () => {
          editor?.chain().focus().setHorizontalRule().run();
        },
        insertTable: () => {
          editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
        },
        addRowAfter: () => {
          editor?.chain().focus().addRowAfter().run();
        },
        deleteRow: () => {
          editor?.chain().focus().deleteRow().run();
        },
        addColumnAfter: () => {
          editor?.chain().focus().addColumnAfter().run();
        },
        deleteColumn: () => {
          editor?.chain().focus().deleteColumn().run();
        },
        deleteTable: () => {
          editor?.chain().focus().deleteTable().run();
        },
        insertInlineMath: () => {
          editor?.chain().focus().insertContent(INLINE_MATH_TEMPLATE).run();
        },
        insertBlockMath: () => {
          insertMarkdown(BLOCK_MATH_TEMPLATE);
        },
        insertMermaid: () => {
          insertMarkdown(buildMermaidTemplate(t));
        },
        insertImageMarkdown: (markdown: string) => {
          insertMarkdown(markdown);
        },
        insertQuizTemplate,
      }),
      [editor, insertMarkdown, insertQuizTemplate, t],
    );

    const handleKeyDown = useCallback(
      (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (disabled) return;
        if (isLinkShortcut(event)) {
          event.preventDefault();
          setLinkPopoverOpen(true);
        }
      },
      [disabled],
    );

    return (
      <div className="flex flex-col flex-1 min-h-0" onKeyDown={handleKeyDown}>
        {/* Sticky UI Chrome wrapper: single-row Formatting Toolbar + Mode Switcher + contextual Table controls */}
        <div className="sticky top-0 z-10 flex flex-col">
          <div className={getStickyChromeBarClass(isDark)}>
            <FormattingToolbar
              snapshot={snapshot}
              actions={actions}
              isDark={isDark}
              disabled={disabled || !editor}
              controlsId={editorAreaId}
              enableQuizTemplate={enableQuizTemplate}
              onPickLocalImage={onPickLocalImage}
              isInsertingLocalImage={isInsertingLocalImage}
              linkPopoverOpen={linkPopoverOpen}
              onLinkPopoverOpenChange={setLinkPopoverOpen}
            />
            <div className="flex items-center gap-2 ml-2 flex-none">
              {modeSwitcher}
            </div>
          </div>

          <TableControlsBar
            snapshot={snapshot}
            actions={actions}
            isDark={isDark}
            disabled={disabled || !editor}
          />
        </div>

        {/* Visual editing canvas */}
        <div className="flex-1 overflow-y-auto">
          <div
            className={cn(
              'edu-visual-editor mx-auto px-6 sm:px-10 py-8 min-h-full',
              contentMaxWidthClassName,
            )}
          >
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>
    );
  },
);

export default VisualEditorPane;
