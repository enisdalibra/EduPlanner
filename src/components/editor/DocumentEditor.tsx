import React, {
  Suspense,
  forwardRef,
  useCallback,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Icon } from '@/components/ui/icon';
import { MarkdownRenderer } from '@/components/ui/MarkdownRenderer';
import { useIsDark } from '@/hooks/useTheme';
import { useTranslation } from '@/hooks/useTranslation';
import {
  extractClipboardImageFiles,
  insertMarkdownAtSelection,
} from '@/lib/noteImageInsertion';
import { cn } from '@/lib/utils';
import { FormattingToolbar } from './FormattingToolbar';
import {
  BLOCK_MATH_TEMPLATE,
  INLINE_MATH_TEMPLATE,
  applyMarkdownCodeBlockAtSelection,
  applyMarkdownHeadingAtSelection,
  applyMarkdownInlineFormat,
  applyMarkdownLinePrefixAtSelection,
  buildGfmTableTemplate,
  buildMermaidTemplate,
  buildQuizTemplate,
  insertMarkdownInlineAtSelection,
  insertMarkdownLinkAtSelection,
  isLinkShortcut,
  type TextareaEditResult,
} from './editorHelpers';
import {
  DEFAULT_TOOLBAR_SNAPSHOT,
  type TextStyleValue,
  type ToolbarActions,
  type ToolbarSnapshot,
} from './toolbarTypes';
import type { VisualEditorPaneHandle } from './VisualEditorPane';

const LazyVisualEditorPane = React.lazy(() => import('./VisualEditorPane'));

export type DocumentEditorMode = 'visual' | 'markdown' | 'preview';

export function getStickyChromeBarClass(isDark: boolean): string {
  return cn(
    'flex flex-nowrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b backdrop-blur-sm',
    isDark
      ? 'bg-gray-900/95 border-white/10'
      : 'bg-gray-50/95 border-gray-200',
  );
}

export interface DocumentEditorHandle {
  insertMarkdown: (snippet: string) => void;
  insertQuizTemplate: () => void;
  focus: () => void;
}

export interface DocumentEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  defaultMode?: DocumentEditorMode;
  mode?: DocumentEditorMode;
  onModeChange?: (mode: DocumentEditorMode) => void;
  isDark?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  minHeightClassName?: string;
  contentMaxWidthClassName?: string;
  previewMaxWidthClassName?: string;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  onPasteImageFiles?: (files: File[]) => void;
  /** Shows Quiz Template item in the Insert (+) menu (Teaching Material & Evaluation editors). */
  enableQuizTemplate?: boolean;
  /** Optional extension hook for Local Image Asset picker inside the Image Embed dialog. */
  onPickLocalImage?: () => void;
  isInsertingLocalImage?: boolean;
  isDraggingImage?: boolean;
  onDragEnter?: (event: React.DragEvent<HTMLElement>) => void;
  onDragOver?: (event: React.DragEvent<HTMLElement>) => void;
  onDragLeave?: (event: React.DragEvent<HTMLElement>) => void;
  onDrop?: (event: React.DragEvent<HTMLElement>) => void;
  className?: string;
}

const MODES: readonly DocumentEditorMode[] = ['visual', 'markdown', 'preview'];

export const DocumentEditor = forwardRef<DocumentEditorHandle, DocumentEditorProps>(
  function DocumentEditor(
    {
      value,
      onChange,
      placeholder,
      maxLength,
      defaultMode = 'visual',
      mode: controlledMode,
      onModeChange,
      isDark: isDarkProp,
      disabled = false,
      autoFocus = false,
      minHeightClassName = 'min-h-[60vh]',
      contentMaxWidthClassName = 'max-w-4xl',
      previewMaxWidthClassName = 'max-w-3xl',
      textareaRef: externalTextareaRef,
      onPasteImageFiles,
      enableQuizTemplate = false,
      onPickLocalImage,
      isInsertingLocalImage = false,
      isDraggingImage = false,
      onDragEnter,
      onDragOver,
      onDragLeave,
      onDrop,
      className,
    },
    ref,
  ) {
    const resolvedIsDark = useIsDark();
    const isDark = isDarkProp ?? resolvedIsDark;
    const { t } = useTranslation();
    const markdownTextareaId = useId();

    const [internalMode, setInternalMode] = useState<DocumentEditorMode>(defaultMode);
    const activeMode = controlledMode ?? internalMode;
    const [markdownLinkPopoverOpen, setMarkdownLinkPopoverOpen] = useState(false);
    const [markdownSelectedText, setMarkdownSelectedText] = useState('');

    const visualPaneRef = useRef<VisualEditorPaneHandle>(null);
    const internalTextareaRef = useRef<HTMLTextAreaElement | null>(null);
    const activeTextareaRef = externalTextareaRef ?? internalTextareaRef;
    const latestValueRef = useRef(value);
    latestValueRef.current = value;

    const setMode = useCallback(
      (nextMode: DocumentEditorMode) => {
        if (controlledMode === undefined) {
          setInternalMode(nextMode);
        }
        onModeChange?.(nextMode);
      },
      [controlledMode, onModeChange],
    );

    const applyTextareaEdit = useCallback(
      (editFn: (current: string, start: number, end: number) => TextareaEditResult) => {
        const current = latestValueRef.current;
        const textarea = activeTextareaRef.current;
        const start = textarea?.selectionStart ?? current.length;
        const end = textarea?.selectionEnd ?? start;
        const next = editFn(current, start, end);
        onChange(next.content);

        requestAnimationFrame(() => {
          const target = activeTextareaRef.current;
          if (!target) return;
          target.focus();
          target.setSelectionRange(next.selectionStart, next.selectionEnd);
        });
      },
      [activeTextareaRef, onChange],
    );

    const insertBlockInMarkdown = useCallback(
      (snippet: string) => {
        applyTextareaEdit((current, start, end) => {
          const res = insertMarkdownAtSelection(current, snippet, start, end);
          return { content: res.content, selectionStart: res.cursor, selectionEnd: res.cursor };
        });
      },
      [applyTextareaEdit],
    );

    useImperativeHandle(
      ref,
      () => ({
        insertMarkdown(snippet: string) {
          if (activeMode === 'visual' && visualPaneRef.current) {
            visualPaneRef.current.insertMarkdown(snippet);
            return;
          }

          const current = latestValueRef.current;
          const textarea = activeTextareaRef.current;
          const start = textarea?.selectionStart ?? current.length;
          const end = textarea?.selectionEnd ?? start;
          const next = insertMarkdownAtSelection(current, snippet, start, end);
          onChange(next.content);

          if (activeMode === 'preview') {
            setMode('visual');
          } else {
            requestAnimationFrame(() => {
              const target = activeTextareaRef.current;
              if (!target) return;
              target.focus();
              target.setSelectionRange(next.cursor, next.cursor);
            });
          }
        },
        insertQuizTemplate() {
          if (activeMode === 'visual' && visualPaneRef.current) {
            visualPaneRef.current.insertQuizTemplate();
            return;
          }

          const current = latestValueRef.current;
          const snippet = buildQuizTemplate(current, t);
          const textarea = activeTextareaRef.current;
          const start = textarea?.selectionStart ?? current.length;
          const end = textarea?.selectionEnd ?? start;
          const next = insertMarkdownAtSelection(current, snippet, start, end);
          onChange(next.content);

          if (activeMode === 'preview') {
            setMode('visual');
          } else {
            requestAnimationFrame(() => {
              const target = activeTextareaRef.current;
              if (!target) return;
              target.focus();
              target.setSelectionRange(next.cursor, next.cursor);
            });
          }
        },
        focus() {
          if (activeMode === 'visual') {
            visualPaneRef.current?.focus();
          } else if (activeMode === 'markdown') {
            activeTextareaRef.current?.focus();
          }
        },
      }),
      [activeMode, activeTextareaRef, onChange, setMode, t],
    );

    const handleMarkdownLinkPopoverOpenChange = useCallback(
      (open: boolean) => {
        if (open) {
          const textarea = activeTextareaRef.current;
          if (textarea) {
            const selected = textarea.value.slice(textarea.selectionStart, textarea.selectionEnd);
            setMarkdownSelectedText(selected);
          } else {
            setMarkdownSelectedText('');
          }
        }
        setMarkdownLinkPopoverOpen(open);
      },
      [activeTextareaRef],
    );

    const markdownToolbarSnapshot = useMemo<ToolbarSnapshot>(
      () => ({
        ...DEFAULT_TOOLBAR_SNAPSHOT,
        selectedText: markdownSelectedText,
      }),
      [markdownSelectedText],
    );

    const markdownToolbarActions = useMemo<ToolbarActions>(
      () => ({
        setTextStyle: (style: TextStyleValue) => {
          applyTextareaEdit((current, start, end) =>
            applyMarkdownHeadingAtSelection(current, style, start, end),
          );
        },
        toggleBold: () => {
          applyTextareaEdit((current, start, end) =>
            applyMarkdownInlineFormat(current, '**', t('documentEditor.boldPlaceholder'), start, end),
          );
        },
        toggleItalic: () => {
          applyTextareaEdit((current, start, end) =>
            applyMarkdownInlineFormat(current, '*', t('documentEditor.italicPlaceholder'), start, end),
          );
        },
        toggleStrike: () => {
          applyTextareaEdit((current, start, end) =>
            applyMarkdownInlineFormat(current, '~~', t('documentEditor.strikePlaceholder'), start, end),
          );
        },
        toggleCode: () => {
          applyTextareaEdit((current, start, end) =>
            applyMarkdownInlineFormat(current, '`', t('documentEditor.codePlaceholder'), start, end),
          );
        },
        applyLink: (url: string, label?: string) => {
          applyTextareaEdit((current, start, end) =>
            insertMarkdownLinkAtSelection(current, url, label, start, end),
          );
        },
        toggleBulletList: () => {
          applyTextareaEdit((current, start, end) =>
            applyMarkdownLinePrefixAtSelection(current, '- ', start, end),
          );
        },
        toggleOrderedList: () => {
          applyTextareaEdit((current, start, end) =>
            applyMarkdownLinePrefixAtSelection(current, '1. ', start, end, true),
          );
        },
        toggleTaskList: () => {
          applyTextareaEdit((current, start, end) =>
            applyMarkdownLinePrefixAtSelection(current, '- [ ] ', start, end),
          );
        },
        toggleBlockquote: () => {
          applyTextareaEdit((current, start, end) =>
            applyMarkdownLinePrefixAtSelection(current, '> ', start, end),
          );
        },
        toggleCodeBlock: () => {
          applyTextareaEdit((current, start, end) =>
            applyMarkdownCodeBlockAtSelection(current, start, end),
          );
        },
        insertHorizontalRule: () => {
          insertBlockInMarkdown('---');
        },
        insertTable: () => {
          insertBlockInMarkdown(buildGfmTableTemplate(t));
        },
        insertInlineMath: () => {
          applyTextareaEdit((current, start, end) =>
            insertMarkdownInlineAtSelection(current, INLINE_MATH_TEMPLATE, start, end),
          );
        },
        insertBlockMath: () => {
          insertBlockInMarkdown(BLOCK_MATH_TEMPLATE);
        },
        insertMermaid: () => {
          insertBlockInMarkdown(buildMermaidTemplate(t));
        },
        insertImageMarkdown: (markdown: string) => {
          insertBlockInMarkdown(markdown);
        },
        insertQuizTemplate: () => {
          insertBlockInMarkdown(buildQuizTemplate(latestValueRef.current, t));
        },
      }),
      [applyTextareaEdit, insertBlockInMarkdown, t],
    );

    const handleMarkdownKeyDown = useCallback(
      (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (disabled || activeMode !== 'markdown') return;
        if (isLinkShortcut(event)) {
          event.preventDefault();
          handleMarkdownLinkPopoverOpenChange(true);
        }
      },
      [activeMode, disabled, handleMarkdownLinkPopoverOpenChange],
    );

    const handleMarkdownPaste = useCallback(
      (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
        if (disabled || !onPasteImageFiles) return;
        const imageFiles = extractClipboardImageFiles(event.clipboardData);
        if (imageFiles.length === 0) return;
        event.preventDefault();
        onPasteImageFiles(imageFiles);
      },
      [disabled, onPasteImageFiles],
    );

    const tabActive = isDark
      ? 'bg-white/12 text-white shadow-sm'
      : 'bg-white text-primary shadow-sm';
    const tabInactive = isDark
      ? 'text-white/50 hover:text-white/80'
      : 'text-gray-500 hover:text-gray-800';
    const textMuted = isDark ? 'text-white/40' : 'text-gray-400';

    const modeSwitcher = (
      <div
        role="tablist"
        aria-label={t('documentEditor.modeSwitcherLabel')}
        className={cn(
          'inline-flex rounded-full p-0.5 gap-0.5 flex-none',
          isDark ? 'bg-white/5 border border-white/10' : 'bg-gray-200/70',
        )}
      >
        {MODES.map((m) => {
          const selected = activeMode === m;
          const label =
            m === 'visual'
              ? t('documentEditor.modeVisual')
              : m === 'markdown'
                ? t('documentEditor.modeMarkdown')
                : t('documentEditor.modePreview');
          return (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setMode(m)}
              className={cn(
                'px-2.5 sm:px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
                selected ? tabActive : tabInactive,
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
    );

    const visualFallback = (
      <div className="flex flex-col flex-1 min-h-0">
        <div className={cn('sticky top-0 z-10', getStickyChromeBarClass(isDark))}>
          <span className={cn('text-xs font-medium truncate', textMuted)}>
            {t('documentEditor.loadingEditor')}
          </span>
          {modeSwitcher}
        </div>
        <div
          role="status"
          aria-live="polite"
          className={cn(
            'flex-1 flex items-center justify-center py-16 text-sm',
            textMuted,
          )}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full motion-safe:animate-spin" />
            <span>{t('documentEditor.loadingEditor')}</span>
          </div>
        </div>
      </div>
    );

    return (
      <div
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        data-document-editor=""
        data-dragging-image={isDraggingImage ? 'true' : undefined}
        className={cn(
          'relative flex flex-col flex-1 min-h-0 transition-colors',
          isDraggingImage && 'ring-2 ring-inset ring-primary bg-primary/5',
          className,
        )}
      >
        {activeMode === 'visual' ? (
          <Suspense fallback={visualFallback}>
            <LazyVisualEditorPane
              ref={visualPaneRef}
              value={value}
              onChange={onChange}
              placeholder={placeholder}
              isDark={isDark}
              disabled={disabled}
              autoFocus={autoFocus}
              minHeightClassName={minHeightClassName}
              contentMaxWidthClassName={contentMaxWidthClassName}
              onPasteImageFiles={onPasteImageFiles}
              enableQuizTemplate={enableQuizTemplate}
              onPickLocalImage={onPickLocalImage}
              isInsertingLocalImage={isInsertingLocalImage}
              modeSwitcher={modeSwitcher}
            />
          </Suspense>
        ) : (
          <div className="flex flex-col flex-1 min-h-0" onKeyDown={handleMarkdownKeyDown}>
            {/* Sticky UI Chrome bar for Markdown Source Mode / Preview */}
            <div className={cn('sticky top-0 z-10', getStickyChromeBarClass(isDark))}>
              {activeMode === 'markdown' ? (
                <FormattingToolbar
                  snapshot={markdownToolbarSnapshot}
                  actions={markdownToolbarActions}
                  isDark={isDark}
                  disabled={disabled}
                  controlsId={markdownTextareaId}
                  enableQuizTemplate={enableQuizTemplate}
                  onPickLocalImage={onPickLocalImage}
                  isInsertingLocalImage={isInsertingLocalImage}
                  linkPopoverOpen={markdownLinkPopoverOpen}
                  onLinkPopoverOpenChange={handleMarkdownLinkPopoverOpenChange}
                />
              ) : (
                <span className={cn('text-xs font-medium truncate', textMuted)}>
                  {t('documentEditor.previewHint')}
                </span>
              )}
              <div className="flex items-center gap-2 ml-2 flex-none">
                {modeSwitcher}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              <div
                className={cn(
                  'mx-auto px-6 sm:px-10 py-8 min-h-full flex flex-col',
                  activeMode === 'markdown'
                    ? contentMaxWidthClassName
                    : previewMaxWidthClassName,
                )}
              >
                {activeMode === 'markdown' ? (
                  <textarea
                    id={markdownTextareaId}
                    ref={activeTextareaRef}
                    maxLength={maxLength}
                    value={value}
                    disabled={disabled}
                    onChange={(e) => onChange(e.target.value)}
                    onPaste={handleMarkdownPaste}
                    placeholder={placeholder}
                    aria-label={t('documentEditor.markdownEditorLabel')}
                    className={cn(
                      'flex-1 w-full resize-none border-0 outline-none focus:outline-none focus:ring-0 font-mono text-sm leading-relaxed bg-transparent',
                      minHeightClassName,
                      isDark
                        ? 'text-white/90 placeholder:text-white/25 caret-primary'
                        : 'text-gray-800 placeholder:text-gray-400 caret-primary',
                    )}
                    spellCheck={false}
                    autoFocus={autoFocus}
                  />
                ) : value ? (
                  <div
                    className={cn(
                      'prose md:prose-lg dark:prose-invert max-w-none markdown-body',
                      isDark && 'prose-invert',
                    )}
                  >
                    <MarkdownRenderer isDark={isDark}>{value}</MarkdownRenderer>
                  </div>
                ) : (
                  <div className={cn('text-center py-24 text-sm', textMuted)}>
                    <Icon name="edit_note" className="w-12 h-12 mx-auto mb-4 opacity-30" />
                    <p>{t('notesPage.previewEmpty')}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {isDraggingImage && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              'pointer-events-none absolute inset-x-6 bottom-6 z-10 flex items-center justify-center gap-2 rounded-full border border-primary/30 px-4 py-2 text-xs font-medium shadow-sm backdrop-blur-sm',
              isDark
                ? 'bg-gray-900/95 text-primary'
                : 'bg-white/95 text-primary',
            )}
          >
            <Icon name="add_photo_alternate" className="w-4 h-4" />
            <span>{t('notesPage.dropImageHint')}</span>
          </div>
        )}
      </div>
    );
  },
);
