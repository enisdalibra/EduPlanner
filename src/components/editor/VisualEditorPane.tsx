import React, { forwardRef, useEffect, useId, useImperativeHandle, useMemo, useRef } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Placeholder } from '@tiptap/extensions';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { EduImageExtension } from './EduImageExtension';
import { FormattingToolbar } from './FormattingToolbar';
import {
  markdownToTipTapDoc,
  tipTapDocToMarkdown,
  type TipTapDoc,
} from './markdownSerializer';
import { useTranslation } from '@/hooks/useTranslation';
import { extractClipboardImageFiles, hasFileDrag } from '@/lib/noteImageInsertion';
import { cn } from '@/lib/utils';

export interface VisualEditorPaneHandle {
  insertMarkdown: (snippet: string) => void;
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
  modeSwitcher: React.ReactNode;
  toolbarBarClassName?: string;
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
      modeSwitcher,
      toolbarBarClassName,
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

    const initialContent = useMemo(() => markdownToTipTapDoc(value), []); // eslint-disable-line react-hooks/exhaustive-deps

    const extensions = useMemo(
      () => [
        StarterKit.configure({
          // Explicitly disable underline (HTML-only) per ADR-0004
          underline: false,
          heading: {
            levels: [1, 2, 3, 4, 5, 6],
          },
          link: {
            openOnClick: false,
            autolink: false,
          },
        }),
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

    const editor = useEditor({
      extensions,
      content: initialContent,
      editable: !disabled,
      autofocus: autoFocus ? 'end' : false,
      editorProps: {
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
        handlePaste: (_view, event) => {
          const handler = onPasteImageFilesRef.current;
          if (!handler) return false;
          const imageFiles = extractClipboardImageFiles(event.clipboardData);
          if (imageFiles.length === 0) return false;
          event.preventDefault();
          handler(imageFiles);
          return true;
        },
        handleDrop: (_view, event) => {
          if (hasFileDrag(event.dataTransfer)) {
            // Let the outer DocumentEditor dropzone handle Local Image Asset files
            return true;
          }
          return false;
        },
      },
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

    // Sync theme classes on the ProseMirror root when theme toggles
    useEffect(() => {
      if (!editor) return;
      editor.setOptions({
        editorProps: {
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
        },
      });
    }, [editor, editorAreaId, isDark, minHeightClassName, t]);

    // Sync external Markdown updates (initial async DB load, template insertion, etc.)
    useEffect(() => {
      if (!editor) return;
      if (value !== lastSerializedRef.current) {
        lastSerializedRef.current = value;
        editor.commands.setContent(markdownToTipTapDoc(value), { emitUpdate: false });
      }
    }, [editor, value]);

    useImperativeHandle(
      ref,
      () => ({
        insertMarkdown(snippet: string) {
          if (!editor) return;
          const parsed = markdownToTipTapDoc(snippet);
          editor.chain().focus().insertContent(parsed.content).run();
        },
        focus() {
          editor?.commands.focus();
        },
      }),
      [editor],
    );

    return (
      <div className="flex flex-col flex-1 min-h-0">
        {/* Sticky UI Chrome bar: Formatting Toolbar + Mode Switcher */}
        <div
          className={cn(
            'sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b backdrop-blur-sm',
            isDark
              ? 'bg-gray-900/95 border-white/10'
              : 'bg-gray-50/95 border-gray-200',
            toolbarBarClassName,
          )}
        >
          <FormattingToolbar
            editor={editor}
            isDark={isDark}
            disabled={disabled}
            controlsId={editorAreaId}
          />
          <div className="flex items-center gap-2 ml-auto flex-none">
            {modeSwitcher}
          </div>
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
