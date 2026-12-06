import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bold,
  Code,
  GitBranch,
  HelpCircle,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  MoreHorizontal,
  Plus,
  Quote,
  Redo2,
  Sigma,
  SquareCode,
  Strikethrough,
  Table,
  Trash2,
  Undo2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/lib/utils';
import { ImageEmbedDialog } from './ImageEmbedDialog';
import { LinkPopover } from './LinkPopover';
import type { TextStyleValue, ToolbarActions, ToolbarSnapshot } from './toolbarTypes';

export interface FormattingToolbarProps {
  snapshot: ToolbarSnapshot;
  actions: ToolbarActions;
  isDark: boolean;
  disabled?: boolean;
  controlsId?: string;
  enableQuizTemplate?: boolean;
  onPickLocalImage?: () => void;
  isInsertingLocalImage?: boolean;
  linkPopoverOpen: boolean;
  onLinkPopoverOpenChange: (open: boolean) => void;
}

type ToolbarTier = 'full' | 'medium' | 'compact' | 'minimal';

const FULL_MIN_WIDTH = 760;
const MEDIUM_MIN_WIDTH = 460;
const COMPACT_MIN_WIDTH = 240;

function resolveTier(width: number): ToolbarTier {
  if (width === 0 || width >= FULL_MIN_WIDTH) return 'full';
  if (width >= MEDIUM_MIN_WIDTH) return 'medium';
  if (width >= COMPACT_MIN_WIDTH) return 'compact';
  return 'minimal';
}

function getToolbarFocusables(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>('button, select'));
}

interface ToolbarButtonProps {
  label: string;
  pressed?: boolean;
  disabled: boolean;
  onActivate: () => void;
  className: string;
  buttonRef?: React.Ref<HTMLButtonElement>;
  children: React.ReactNode;
}

function ToolbarButton({
  label,
  pressed,
  disabled,
  onActivate,
  className,
  buttonRef,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      aria-disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        if (!disabled) onActivate();
      }}
      className={className}
    >
      {children}
    </button>
  );
}

export function FormattingToolbar({
  snapshot,
  actions,
  isDark,
  disabled = false,
  controlsId,
  enableQuizTemplate = false,
  onPickLocalImage,
  isInsertingLocalImage = false,
  linkPopoverOpen,
  onLinkPopoverOpenChange,
}: FormattingToolbarProps) {
  const { t } = useTranslation();
  const toolbarRef = useRef<HTMLDivElement>(null);
  const linkButtonRef = useRef<HTMLButtonElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);

  const [tier, setTier] = useState<ToolbarTier>('full');
  const [insertMenuOpen, setInsertMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);

  // Measure available toolbar width so secondary controls collapse cleanly
  // into the More (...) overflow menu on narrow screens and modal containers.
  useEffect(() => {
    const bar = toolbarRef.current;
    if (!bar) return;

    const updateTier = (width: number) => {
      const next = resolveTier(Math.round(width));
      setTier((prev) => (prev === next ? prev : next));
    };

    updateTier(bar.getBoundingClientRect().width);

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      updateTier(entry.contentRect.width);
    });
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  // Roving tabindex fallback when native focusgroup is unsupported (modern-web-guidance)
  useEffect(() => {
    const bar = toolbarRef.current;
    if (!bar) return;
    if ('focusGroup' in HTMLElement.prototype) return;

    const items = getToolbarFocusables(bar);
    const active = document.activeElement as HTMLElement | null;
    const activeIndex = active ? items.indexOf(active) : -1;
    items.forEach((el, index) => {
      el.tabIndex = index === (activeIndex >= 0 ? activeIndex : 0) ? 0 : -1;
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
      const isSelect = target.tagName === 'SELECT';
      if (
        isSelect &&
        event.key !== 'ArrowLeft' &&
        event.key !== 'ArrowRight' &&
        event.key !== 'Home' &&
        event.key !== 'End'
      ) {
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
  }, [tier]);

  const handleTextStyleChange = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      if (disabled) return;
      actions.setTextStyle(event.target.value as TextStyleValue);
    },
    [actions, disabled],
  );

  const buttonBase = cn(
    'inline-flex items-center justify-center min-w-8 min-h-8 px-1.5 rounded-md text-sm transition-colors flex-none',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
    'text-muted-foreground hover:bg-muted hover:text-foreground',
    'aria-[pressed=true]:bg-primary/15 aria-[pressed=true]:text-primary aria-[pressed=true]:ring-1 aria-[pressed=true]:ring-primary/40',
    'aria-[disabled=true]:opacity-35 aria-[disabled=true]:cursor-not-allowed',
  );

  const insertTriggerCls = cn(
    'inline-flex items-center justify-center gap-1 min-h-8 px-2.5 rounded-md text-xs font-semibold transition-colors flex-none',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
    'border border-primary/25 bg-primary/10 text-primary hover:bg-primary/15',
    disabled && 'opacity-35 cursor-not-allowed pointer-events-none',
  );

  const separatorCls = 'mx-0.5 h-5 w-0 flex-none border-l border-border';

  const selectCls = cn(
    'min-h-8 flex-none rounded-md border border-input bg-background px-2 py-1 text-xs font-medium text-foreground outline-none transition-colors hover:border-ring/60',
    'focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50',
    disabled && 'opacity-40 cursor-not-allowed',
  );

  const undoDisabled = disabled || !snapshot.canUndo || !actions.undo;
  const redoDisabled = disabled || !snapshot.canRedo || !actions.redo;
  const formatDisabled = disabled;

  const showHistoryInline = tier !== 'minimal';
  const showPrimaryInline = tier !== 'minimal';
  const showTextStyleInline = tier === 'full' || tier === 'medium';
  const showSecondaryInline = tier === 'full';
  const showLinkInline = tier === 'full' || tier === 'medium';
  const showBulletInline = tier === 'full' || tier === 'medium';
  const hasOverflow = tier !== 'full';

  const linkAnchor = showLinkInline
    ? linkButtonRef.current ?? toolbarRef.current
    : moreButtonRef.current ?? toolbarRef.current;

  // Spread native focusgroup attribute without TypeScript JSX complaints
  const focusgroupAttrs = { focusgroup: 'toolbar wrap' } as Record<string, string>;

  return (
    <>
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label={t('documentEditor.formattingToolbar')}
        aria-controls={controlsId}
        data-toolbar-tier={tier}
        className="flex items-center gap-0.5 flex-nowrap min-w-0 flex-1"
        {...focusgroupAttrs}
      >
        {/* History group (collapses to More menu on minimal width) */}
        {showHistoryInline && (
          <>
            <div role="group" aria-label={t('documentEditor.historyGroup')} className="flex items-center gap-0.5 flex-none">
              <ToolbarButton
                label={t('documentEditor.undo')}
                disabled={undoDisabled}
                onActivate={() => actions.undo?.()}
                className={buttonBase}
              >
                <Undo2 className="size-4" aria-hidden="true" />
              </ToolbarButton>
              <ToolbarButton
                label={t('documentEditor.redo')}
                disabled={redoDisabled}
                onActivate={() => actions.redo?.()}
                className={buttonBase}
              >
                <Redo2 className="size-4" aria-hidden="true" />
              </ToolbarButton>
            </div>
            <span role="separator" aria-orientation="vertical" className={separatorCls} />
          </>
        )}

        {/* Text Style selector group (collapses to More menu on compact/minimal width) */}
        {showTextStyleInline && (
          <>
            <div role="group" aria-label={t('documentEditor.textStyleGroup')} className="flex items-center flex-none">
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
          </>
        )}

        {/* Inline formatting group (collapses to More menu on minimal width) */}
        {showPrimaryInline && (
          <div role="group" aria-label={t('documentEditor.inlineGroup')} className="flex items-center gap-0.5 flex-none">
            <ToolbarButton
              label={t('documentEditor.bold')}
              pressed={snapshot.isBold}
              disabled={formatDisabled}
              onActivate={actions.toggleBold}
              className={buttonBase}
            >
              <Bold className="size-4" aria-hidden="true" />
            </ToolbarButton>
            <ToolbarButton
              label={t('documentEditor.italic')}
              pressed={snapshot.isItalic}
              disabled={formatDisabled}
              onActivate={actions.toggleItalic}
              className={buttonBase}
            >
              <Italic className="size-4" aria-hidden="true" />
            </ToolbarButton>

            {showSecondaryInline && (
              <>
                <ToolbarButton
                  label={t('documentEditor.strike')}
                  pressed={snapshot.isStrike}
                  disabled={formatDisabled}
                  onActivate={actions.toggleStrike}
                  className={buttonBase}
                >
                  <Strikethrough className="size-4" aria-hidden="true" />
                </ToolbarButton>
                <ToolbarButton
                  label={t('documentEditor.inlineCode')}
                  pressed={snapshot.isCode}
                  disabled={formatDisabled}
                  onActivate={actions.toggleCode}
                  className={buttonBase}
                >
                  <Code className="size-4" aria-hidden="true" />
                </ToolbarButton>
              </>
            )}

            {showLinkInline && (
              <ToolbarButton
                buttonRef={linkButtonRef}
                label={t('documentEditor.link')}
                pressed={snapshot.isLink || linkPopoverOpen}
                disabled={formatDisabled}
                onActivate={() => onLinkPopoverOpenChange(!linkPopoverOpen)}
                className={buttonBase}
              >
                <Link2 className="size-4" aria-hidden="true" />
              </ToolbarButton>
            )}
          </div>
        )}

        {/* List & block formatting group */}
        {showBulletInline && (
          <>
            <span role="separator" aria-orientation="vertical" className={separatorCls} />
            <div role="group" aria-label={t('documentEditor.listGroup')} className="flex items-center gap-0.5 flex-none">
              <ToolbarButton
                label={t('documentEditor.bulletList')}
                pressed={snapshot.isBulletList}
                disabled={formatDisabled}
                onActivate={actions.toggleBulletList}
                className={buttonBase}
              >
                <List className="size-4" aria-hidden="true" />
              </ToolbarButton>

              {showSecondaryInline && (
                <>
                  <ToolbarButton
                    label={t('documentEditor.orderedList')}
                    pressed={snapshot.isOrderedList}
                    disabled={formatDisabled}
                    onActivate={actions.toggleOrderedList}
                    className={buttonBase}
                  >
                    <ListOrdered className="size-4" aria-hidden="true" />
                  </ToolbarButton>
                  <ToolbarButton
                    label={t('documentEditor.taskList')}
                    pressed={snapshot.isTaskList}
                    disabled={formatDisabled}
                    onActivate={actions.toggleTaskList}
                    className={buttonBase}
                  >
                    <ListTodo className="size-4" aria-hidden="true" />
                  </ToolbarButton>
                </>
              )}
            </div>
          </>
        )}

        {showSecondaryInline && (
          <>
            <span role="separator" aria-orientation="vertical" className={separatorCls} />
            <div role="group" aria-label={t('documentEditor.blockGroup')} className="flex items-center gap-0.5 flex-none">
              <ToolbarButton
                label={t('documentEditor.blockquote')}
                pressed={snapshot.isBlockquote}
                disabled={formatDisabled}
                onActivate={actions.toggleBlockquote}
                className={buttonBase}
              >
                <Quote className="size-4" aria-hidden="true" />
              </ToolbarButton>
              <ToolbarButton
                label={t('documentEditor.codeBlock')}
                pressed={snapshot.isCodeBlock}
                disabled={formatDisabled}
                onActivate={actions.toggleCodeBlock}
                className={buttonBase}
              >
                <SquareCode className="size-4" aria-hidden="true" />
              </ToolbarButton>
              <ToolbarButton
                label={t('documentEditor.horizontalRule')}
                disabled={formatDisabled}
                onActivate={actions.insertHorizontalRule}
                className={buttonBase}
              >
                <Minus className="size-4" aria-hidden="true" />
              </ToolbarButton>
            </div>
          </>
        )}

        {showPrimaryInline && (
          <span role="separator" aria-orientation="vertical" className={separatorCls} />
        )}

        {/* Insert (+) rich educational blocks menu */}
        <DropdownMenu open={insertMenuOpen} onOpenChange={setInsertMenuOpen}>
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                aria-label={t('documentEditor.insertMenu')}
                title={t('documentEditor.insertMenu')}
                disabled={formatDisabled}
                onMouseDown={(event) => event.preventDefault()}
                className={insertTriggerCls}
              />
            }
          >
            <Plus className="size-4" aria-hidden="true" />
            {tier === 'full' && <span>{t('documentEditor.insertShort')}</span>}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t('documentEditor.insertMenuTitle')}</DropdownMenuLabel>
              <DropdownMenuItem onClick={actions.insertTable}>
                <Table className="size-4" aria-hidden="true" />
                <span>{t('documentEditor.insertTable')}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={actions.insertInlineMath}>
                <Sigma className="size-4" aria-hidden="true" />
                <span>{t('documentEditor.insertInlineMath')}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={actions.insertBlockMath}>
                <Sigma className="size-4" aria-hidden="true" />
                <span>{t('documentEditor.insertBlockMath')}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={actions.insertMermaid}>
                <GitBranch className="size-4" aria-hidden="true" />
                <span>{t('documentEditor.insertMermaid')}</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  setInsertMenuOpen(false);
                  setImageDialogOpen(true);
                }}
              >
                <ImageIcon className="size-4" aria-hidden="true" />
                <span>{t('documentEditor.insertImage')}</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            {enableQuizTemplate && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={actions.insertQuizTemplate}>
                  <HelpCircle className="size-4" aria-hidden="true" />
                  <span>{t('documentEditor.insertQuizTemplate')}</span>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Responsive Overflow "More (...)" menu */}
        {hasOverflow && (
          <DropdownMenu open={moreMenuOpen} onOpenChange={setMoreMenuOpen}>
            <DropdownMenuTrigger
              render={
                <button
                  ref={moreButtonRef}
                  type="button"
                  aria-label={t('documentEditor.moreActions')}
                  title={t('documentEditor.moreActions')}
                  disabled={formatDisabled}
                  onMouseDown={(event) => event.preventDefault()}
                  className={buttonBase}
                />
              }
            >
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              {tier === 'minimal' && (
                <>
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>{t('documentEditor.historyGroup')}</DropdownMenuLabel>
                    <DropdownMenuItem disabled={undoDisabled} onClick={() => actions.undo?.()}>
                      <Undo2 className="size-4" aria-hidden="true" />
                      <span>{t('documentEditor.undo')}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled={redoDisabled} onClick={() => actions.redo?.()}>
                      <Redo2 className="size-4" aria-hidden="true" />
                      <span>{t('documentEditor.redo')}</span>
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                </>
              )}

              {(tier === 'compact' || tier === 'minimal') && (
                <>
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>{t('documentEditor.textStyleGroup')}</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => actions.setTextStyle('paragraph')}>
                      <span>{t('documentEditor.paragraph')}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => actions.setTextStyle('h1')}>
                      <span>{t('documentEditor.heading1')}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => actions.setTextStyle('h2')}>
                      <span>{t('documentEditor.heading2')}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => actions.setTextStyle('h3')}>
                      <span>{t('documentEditor.heading3')}</span>
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                </>
              )}

              <DropdownMenuGroup>
                <DropdownMenuLabel>{t('documentEditor.moreFormattingLabel')}</DropdownMenuLabel>
                {tier === 'minimal' && (
                  <>
                    <DropdownMenuItem onClick={actions.toggleBold}>
                      <Bold className="size-4" aria-hidden="true" />
                      <span>{t('documentEditor.bold')}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={actions.toggleItalic}>
                      <Italic className="size-4" aria-hidden="true" />
                      <span>{t('documentEditor.italic')}</span>
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuItem onClick={actions.toggleStrike}>
                  <Strikethrough className="size-4" aria-hidden="true" />
                  <span>{t('documentEditor.strike')}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={actions.toggleCode}>
                  <Code className="size-4" aria-hidden="true" />
                  <span>{t('documentEditor.inlineCode')}</span>
                </DropdownMenuItem>
                {(tier === 'compact' || tier === 'minimal') && (
                  <DropdownMenuItem
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onLinkPopoverOpenChange(true);
                    }}
                  >
                    <Link2 className="size-4" aria-hidden="true" />
                    <span>{t('documentEditor.link')}</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuGroup>

              <DropdownMenuSeparator />
              {(tier === 'compact' || tier === 'minimal') && (
                <DropdownMenuItem onClick={actions.toggleBulletList}>
                  <List className="size-4" aria-hidden="true" />
                  <span>{t('documentEditor.bulletList')}</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={actions.toggleOrderedList}>
                <ListOrdered className="size-4" aria-hidden="true" />
                <span>{t('documentEditor.orderedList')}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={actions.toggleTaskList}>
                <ListTodo className="size-4" aria-hidden="true" />
                <span>{t('documentEditor.taskList')}</span>
              </DropdownMenuItem>

              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={actions.toggleBlockquote}>
                <Quote className="size-4" aria-hidden="true" />
                <span>{t('documentEditor.blockquote')}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={actions.toggleCodeBlock}>
                <SquareCode className="size-4" aria-hidden="true" />
                <span>{t('documentEditor.codeBlock')}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={actions.insertHorizontalRule}>
                <Minus className="size-4" aria-hidden="true" />
                <span>{t('documentEditor.horizontalRule')}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* Controlled Link Popover (triggered by Link button, More menu, or Ctrl+K) */}
      <LinkPopover
        open={linkPopoverOpen}
        onOpenChange={onLinkPopoverOpenChange}
        anchorElement={linkAnchor}
        initialUrl={snapshot.activeLinkHref}
        initialLabel={snapshot.selectedText}
        isEditingExistingLink={snapshot.isLink}
        isDark={isDark}
        onApply={actions.applyLink}
        onRemove={actions.removeLink}
      />

      {/* Image Embed Dialog (URL + alt + float layout + optional Local Image Asset picker) */}
      <ImageEmbedDialog
        open={imageDialogOpen}
        onOpenChange={setImageDialogOpen}
        isDark={isDark}
        onInsertMarkdown={actions.insertImageMarkdown}
        onPickLocalImage={onPickLocalImage}
        isInsertingLocalImage={isInsertingLocalImage}
      />
    </>
  );
}

export interface TableControlsBarProps {
  snapshot: ToolbarSnapshot;
  actions: ToolbarActions;
  isDark: boolean;
  disabled?: boolean;
}

/**
 * Clean contextual row/column controls displayed only while the cursor is
 * inside a GFM table in Visual Mode.
 */
export function TableControlsBar({
  snapshot,
  actions,
  isDark,
  disabled = false,
}: TableControlsBarProps) {
  const { t } = useTranslation();

  if (!snapshot.isInTable) return null;

  return (
    <div
      role="toolbar"
      aria-label={t('documentEditor.tableControlsLabel')}
      className={cn(
        'flex items-center gap-1.5 overflow-x-auto border-b border-border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground sm:px-4',
        isDark ? 'dark' : 'light',
      )}
    >
      <span className="mr-1 inline-flex flex-none items-center gap-1 font-semibold text-foreground">
        <Table className="size-3.5 text-primary" aria-hidden="true" />
        <span>{t('documentEditor.tableLabel')}</span>
      </span>
      <Button
        type="button"
        variant="outline"
        size="xs"
        aria-label={t('documentEditor.tableAddRow')}
        disabled={disabled || !snapshot.canAddRow || !actions.addRowAfter}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => actions.addRowAfter?.()}
      >
        <Plus className="size-3" aria-hidden="true" />
        <span>{t('documentEditor.tableAddRow')}</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        size="xs"
        aria-label={t('documentEditor.tableDeleteRow')}
        disabled={disabled || !snapshot.canDeleteRow || !actions.deleteRow}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => actions.deleteRow?.()}
      >
        <Minus className="size-3" aria-hidden="true" />
        <span>{t('documentEditor.tableDeleteRow')}</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        size="xs"
        aria-label={t('documentEditor.tableAddColumn')}
        disabled={disabled || !snapshot.canAddColumn || !actions.addColumnAfter}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => actions.addColumnAfter?.()}
      >
        <Plus className="size-3" aria-hidden="true" />
        <span>{t('documentEditor.tableAddColumn')}</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        size="xs"
        aria-label={t('documentEditor.tableDeleteColumn')}
        disabled={disabled || !snapshot.canDeleteColumn || !actions.deleteColumn}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => actions.deleteColumn?.()}
      >
        <Minus className="size-3" aria-hidden="true" />
        <span>{t('documentEditor.tableDeleteColumn')}</span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        aria-label={t('documentEditor.tableDelete')}
        disabled={disabled || !snapshot.canDeleteTable || !actions.deleteTable}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => actions.deleteTable?.()}
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 className="size-3" aria-hidden="true" />
        <span>{t('documentEditor.tableDelete')}</span>
      </Button>
    </div>
  );
}
