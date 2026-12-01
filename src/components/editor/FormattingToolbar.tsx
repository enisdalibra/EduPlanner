import React, { useCallback, useEffect, useRef } from 'react';
import { useEditorState, type Editor } from '@tiptap/react';
import { Icon } from '@/components/ui/icon';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/lib/utils';

export interface FormattingToolbarProps {
  editor: Editor | null;
  isDark: boolean;
  disabled?: boolean;
  controlsId?: string;
}

type TextStyleValue = 'paragraph' | 'h1' | 'h2' | 'h3';

interface ToolbarEditorSnapshot {
  canUndo: boolean;
  canRedo: boolean;
  textStyle: TextStyleValue;
  isBold: boolean;
  isItalic: boolean;
  isStrike: boolean;
  isCode: boolean;
  isBulletList: boolean;
  isOrderedList: boolean;
}

const DEFAULT_SNAPSHOT: ToolbarEditorSnapshot = {
  canUndo: false,
  canRedo: false,
  textStyle: 'paragraph',
  isBold: false,
  isItalic: false,
  isStrike: false,
  isCode: false,
  isBulletList: false,
  isOrderedList: false,
};

function getToolbarFocusables(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(
    container.querySelectorAll<HTMLElement>('button, select'),
  );
}

export function FormattingToolbar({
  editor,
  isDark,
  disabled = false,
  controlsId,
}: FormattingToolbarProps) {
  const { t } = useTranslation();
  const toolbarRef = useRef<HTMLDivElement>(null);

  const snapshot = useEditorState<ToolbarEditorSnapshot>({
    editor,
    selector: ({ editor: current }) => {
      if (!current) return DEFAULT_SNAPSHOT;
      let textStyle: TextStyleValue = 'paragraph';
      if (current.isActive('heading', { level: 1 })) textStyle = 'h1';
      else if (current.isActive('heading', { level: 2 })) textStyle = 'h2';
      else if (current.isActive('heading', { level: 3 })) textStyle = 'h3';

      return {
        canUndo: current.can().undo(),
        canRedo: current.can().redo(),
        textStyle,
        isBold: current.isActive('bold'),
        isItalic: current.isActive('italic'),
        isStrike: current.isActive('strike'),
        isCode: current.isActive('code'),
        isBulletList: current.isActive('bulletList'),
        isOrderedList: current.isActive('orderedList'),
      };
    },
  }) ?? DEFAULT_SNAPSHOT;

  // Roving tabindex fallback when native focusgroup is unsupported (modern-web-guidance)
  useEffect(() => {
    const bar = toolbarRef.current;
    if (!bar) return;
    if ('focusGroup' in HTMLElement.prototype) return;

    const items = getToolbarFocusables(bar);
    items.forEach((el, index) => {
      el.tabIndex = index === 0 ? 0 : -1;
    });

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const currentItems = getToolbarFocusables(bar);
      if (!currentItems.includes(target)) return;
      currentItems.forEach((el) => {
        el.tabIndex = el === target ? 0 : -1;
      });
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      // Let native <select> handle Up/Down and selection keys
      const isSelect = target.tagName === 'SELECT';
      if (isSelect && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') {
        return;
      }

      const currentItems = getToolbarFocusables(bar);
      const currentIndex = currentItems.indexOf(target);
      if (currentIndex === -1) return;

      const rtl = getComputedStyle(bar).direction === 'rtl';
      let nextIndex: number | null = null;
      if (event.key === 'ArrowRight') {
        nextIndex = (currentIndex + (rtl ? -1 : 1) + currentItems.length) % currentItems.length;
      } else if (event.key === 'ArrowLeft') {
        nextIndex = (currentIndex + (rtl ? 1 : -1) + currentItems.length) % currentItems.length;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = currentItems.length - 1;
      }

      if (nextIndex !== null) {
        event.preventDefault();
        currentItems.forEach((el, idx) => {
          el.tabIndex = idx === nextIndex ? 0 : -1;
        });
        currentItems[nextIndex]?.focus();
      }
    };

    bar.addEventListener('focusin', handleFocusIn);
    bar.addEventListener('keydown', handleKeyDown);
    return () => {
      bar.removeEventListener('focusin', handleFocusIn);
      bar.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleTextStyleChange = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      if (!editor || disabled) return;
      const value = event.target.value as TextStyleValue;
      if (value === 'paragraph') {
        editor.chain().focus().setParagraph().run();
      } else {
        const level = Number.parseInt(value.slice(1), 10) as 1 | 2 | 3;
        editor.chain().focus().setHeading({ level }).run();
      }
    },
    [editor, disabled],
  );

  const preventSelectionLoss = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
  };

  const buttonBase = cn(
    'inline-flex items-center justify-center min-w-8 min-h-8 px-1.5 rounded-lg text-sm transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
    isDark
      ? 'text-white/75 hover:bg-white/10 hover:text-white aria-[pressed=true]:bg-primary/25 aria-[pressed=true]:text-primary aria-[pressed=true]:ring-1 aria-[pressed=true]:ring-primary/50'
      : 'text-gray-600 hover:bg-gray-200/70 hover:text-gray-900 aria-[pressed=true]:bg-primary/12 aria-[pressed=true]:text-primary aria-[pressed=true]:ring-1 aria-[pressed=true]:ring-primary/35',
    'aria-[disabled=true]:opacity-35 aria-[disabled=true]:cursor-not-allowed',
  );

  const separatorCls = cn(
    'h-5 w-0 border-l mx-1 flex-none',
    isDark ? 'border-white/15' : 'border-gray-200',
  );

  const selectCls = cn(
    'min-h-8 rounded-lg border px-2 py-1 text-xs font-medium outline-none transition-colors',
    'focus-visible:ring-2 focus-visible:ring-primary/60',
    isDark
      ? 'bg-gray-900 border-white/15 text-white/90 hover:border-white/25'
      : 'bg-white border-gray-200 text-gray-800 hover:border-gray-300',
    disabled && 'opacity-40 cursor-not-allowed',
  );

  const undoDisabled = disabled || !editor || !snapshot.canUndo;
  const redoDisabled = disabled || !editor || !snapshot.canRedo;
  const formatDisabled = disabled || !editor;

  // Spread native focusgroup attribute without TypeScript JSX complaints
  const focusgroupAttrs = { focusgroup: 'toolbar wrap' } as Record<string, string>;

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label={t('documentEditor.formattingToolbar')}
      aria-controls={controlsId}
      className="flex items-center gap-0.5 flex-wrap min-w-0"
      {...focusgroupAttrs}
    >
      {/* History group */}
      <div role="group" aria-label={t('documentEditor.historyGroup')} className="flex items-center gap-0.5">
        <button
          type="button"
          aria-label={t('documentEditor.undo')}
          title={t('documentEditor.undo')}
          aria-disabled={undoDisabled}
          onMouseDown={preventSelectionLoss}
          onClick={() => {
            if (!undoDisabled) editor?.chain().focus().undo().run();
          }}
          className={buttonBase}
        >
          <Icon name="undo" className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label={t('documentEditor.redo')}
          title={t('documentEditor.redo')}
          aria-disabled={redoDisabled}
          onMouseDown={preventSelectionLoss}
          onClick={() => {
            if (!redoDisabled) editor?.chain().focus().redo().run();
          }}
          className={buttonBase}
        >
          <Icon name="redo" className="w-4 h-4" />
        </button>
      </div>

      <span role="separator" aria-orientation="vertical" className={separatorCls} />

      {/* Text Style selector group */}
      <div role="group" aria-label={t('documentEditor.textStyleGroup')} className="flex items-center">
        <select
          aria-label={t('documentEditor.textStyle')}
          title={t('documentEditor.textStyle')}
          value={snapshot.textStyle}
          disabled={formatDisabled}
          onChange={handleTextStyleChange}
          className={selectCls}
        >
          <option value="paragraph">{t('documentEditor.paragraph')}</option>
          <option value="h1">{t('documentEditor.heading1')}</option>
          <option value="h2">{t('documentEditor.heading2')}</option>
          <option value="h3">{t('documentEditor.heading3')}</option>
        </select>
      </div>

      <span role="separator" aria-orientation="vertical" className={separatorCls} />

      {/* Inline formatting group */}
      <div role="group" aria-label={t('documentEditor.inlineGroup')} className="flex items-center gap-0.5">
        <button
          type="button"
          aria-label={t('documentEditor.bold')}
          title={t('documentEditor.bold')}
          aria-pressed={snapshot.isBold}
          aria-disabled={formatDisabled}
          onMouseDown={preventSelectionLoss}
          onClick={() => {
            if (!formatDisabled) editor?.chain().focus().toggleBold().run();
          }}
          className={buttonBase}
        >
          <Icon name="format_bold" className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label={t('documentEditor.italic')}
          title={t('documentEditor.italic')}
          aria-pressed={snapshot.isItalic}
          aria-disabled={formatDisabled}
          onMouseDown={preventSelectionLoss}
          onClick={() => {
            if (!formatDisabled) editor?.chain().focus().toggleItalic().run();
          }}
          className={buttonBase}
        >
          <Icon name="format_italic" className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label={t('documentEditor.strike')}
          title={t('documentEditor.strike')}
          aria-pressed={snapshot.isStrike}
          aria-disabled={formatDisabled}
          onMouseDown={preventSelectionLoss}
          onClick={() => {
            if (!formatDisabled) editor?.chain().focus().toggleStrike().run();
          }}
          className={buttonBase}
        >
          <Icon name="strikethrough_s" className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label={t('documentEditor.inlineCode')}
          title={t('documentEditor.inlineCode')}
          aria-pressed={snapshot.isCode}
          aria-disabled={formatDisabled}
          onMouseDown={preventSelectionLoss}
          onClick={() => {
            if (!formatDisabled) editor?.chain().focus().toggleCode().run();
          }}
          className={buttonBase}
        >
          <Icon name="code" className="w-4 h-4" />
        </button>
      </div>

      <span role="separator" aria-orientation="vertical" className={separatorCls} />

      {/* List formatting group */}
      <div role="group" aria-label={t('documentEditor.listGroup')} className="flex items-center gap-0.5">
        <button
          type="button"
          aria-label={t('documentEditor.bulletList')}
          title={t('documentEditor.bulletList')}
          aria-pressed={snapshot.isBulletList}
          aria-disabled={formatDisabled}
          onMouseDown={preventSelectionLoss}
          onClick={() => {
            if (!formatDisabled) editor?.chain().focus().toggleBulletList().run();
          }}
          className={buttonBase}
        >
          <Icon name="format_list_bulleted" className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label={t('documentEditor.orderedList')}
          title={t('documentEditor.orderedList')}
          aria-pressed={snapshot.isOrderedList}
          aria-disabled={formatDisabled}
          onMouseDown={preventSelectionLoss}
          onClick={() => {
            if (!formatDisabled) editor?.chain().focus().toggleOrderedList().run();
          }}
          className={buttonBase}
        >
          <Icon name="format_list_numbered" className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
