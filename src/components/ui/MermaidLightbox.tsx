import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/lib/utils';

export type MermaidCopyStatus = 'idle' | 'copied' | 'error';

export interface MermaidCopyButtonProps {
  status: MermaidCopyStatus;
  isDark?: boolean;
  onClick: () => void;
  size?: 'sm' | 'md';
  showIdleLabel?: boolean;
}

export function MermaidCopyButton({
  status,
  isDark = false,
  onClick,
  size = 'sm',
  showIdleLabel = false,
}: MermaidCopyButtonProps) {
  const { t } = useTranslation();

  const label =
    status === 'copied'
      ? t('mermaid.copied')
      : status === 'error'
        ? t('mermaid.copyError')
        : t('mermaid.copyCode');

  const IconComponent =
    status === 'copied' ? Check : status === 'error' ? AlertCircle : Copy;

  const toneClass =
    status === 'copied'
      ? 'bg-success/15 text-success hover:bg-success/20 hover:text-success'
      : status === 'error'
        ? 'bg-destructive/15 text-destructive hover:bg-destructive/20 hover:text-destructive'
        : 'text-muted-foreground hover:text-foreground';

  return (
    <Button
      type="button"
      variant="ghost"
      size={size === 'sm' ? 'xs' : 'sm'}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        size === 'sm' ? 'h-7 gap-1 px-2 text-xs' : 'h-8 gap-1.5 px-2.5 text-xs',
        isDark ? 'dark' : 'light',
        toneClass,
      )}
    >
      <IconComponent
        className={size === 'sm' ? 'size-3.5' : 'size-4'}
        aria-hidden="true"
      />
      {status !== 'idle' ? (
        <span className={size === 'sm' ? 'text-[11px]' : undefined}>{label}</span>
      ) : (
        showIdleLabel && <span className="hidden sm:inline">{label}</span>
      )}
    </Button>
  );
}

export interface MermaidLightboxProps {
  /** Sanitized Mermaid SVG markup to inspect. */
  svg: string;
  /** Effective dark theme (supports independent PresentationView theme). */
  isDark?: boolean;
  /** Current copy feedback state. */
  copyStatus?: MermaidCopyStatus;
  /** Callback to copy the raw Mermaid source code. */
  onCopy: () => void;
  /** Callback to close the lightbox. */
  onClose: () => void;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;

function clampZoom(value: number): number {
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
  return Math.round(clamped * 100) / 100;
}

export function MermaidLightbox({
  svg,
  isDark = false,
  copyStatus = 'idle',
  onCopy,
  onClose,
}: MermaidLightboxProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const dragOriginRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const pressedOutsideRef = useRef(false);

  const zoomIn = useCallback(() => {
    setZoom((prev) => clampZoom(prev + ZOOM_STEP));
  }, []);

  const zoomOut = useCallback(() => {
    setZoom((prev) => clampZoom(prev - ZOOM_STEP));
  }, []);

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  // Open native modal <dialog> (with jsdom fallback) and keep inner keydowns isolated
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.setAttribute('closedby', 'any');

    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    }

    // Prevent keydowns originating inside the dialog (e.g. Arrow keys, Space)
    // from bubbling out to window listeners in PresentationView or QuizView.
    const stopKeyLeak = (e: KeyboardEvent) => {
      e.stopPropagation();
    };
    dialog.addEventListener('keydown', stopKeyLeak);

    return () => {
      dialog.removeEventListener('keydown', stopKeyLeak);
      if (dialog.open) {
        if (typeof dialog.close === 'function') {
          dialog.close();
        } else {
          dialog.removeAttribute('open');
        }
      }
    };
  }, []);

  // Non-passive wheel listener so preventDefault() blocks scroll without browser warnings
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.deltaY === 0) return;
      e.preventDefault();
      if (e.deltaY < 0) {
        zoomIn();
      } else {
        zoomOut();
      }
    };

    stage.addEventListener('wheel', handleWheel, { passive: false });
    return () => stage.removeEventListener('wheel', handleWheel);
  }, [zoomIn, zoomOut]);

  // Capture-phase keyboard handler: ensures Escape only closes the lightbox
  // without triggering window bubble listeners in PresentationView or MaterialEditView.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        e.stopPropagation();
        zoomIn();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        e.stopPropagation();
        zoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        e.stopPropagation();
        resetView();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose, zoomIn, zoomOut, resetView]);

  const handleDialogCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    onClose();
  };

  // Light-dismiss fallback for browsers without native `closedby="any"` support
  const isOutsideDialog = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || e.target !== dialog) return false;
    const rect = dialog.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  const handleDialogPointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    pressedOutsideRef.current = isOutsideDialog(e);
  };

  const handleDialogPointerUp = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    if (pressedOutsideRef.current && isOutsideDialog(e)) {
      onClose();
    }
    pressedOutsideRef.current = false;
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragOriginRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    setPan({
      x: origin.panX + (e.clientX - origin.startX),
      y: origin.panY + (e.clientY - origin.startY),
    });
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    dragOriginRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const zoomPercent = `${Math.round(zoom * 100)}%`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={handleDialogCancel}
      onClose={onClose}
      onPointerDown={handleDialogPointerDown}
      onPointerUp={handleDialogPointerUp}
      className={cn(
        'mermaid-lightbox m-auto h-[88vh] w-[94vw] max-w-6xl flex-col overflow-hidden rounded-xl border border-border bg-card p-0 text-card-foreground shadow-2xl outline-none open:flex',
        isDark ? 'dark' : 'light',
      )}
    >
      {/* Top Toolbar */}
      <header className="flex flex-none flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-3 sm:px-5">
        <h1 id={titleId} className="font-heading text-sm font-semibold tracking-tight sm:text-base">
          {t('mermaid.lightboxTitle')}
        </h1>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={zoomOut}
            disabled={zoom <= MIN_ZOOM}
            aria-label={t('mermaid.zoomOut')}
            title={t('mermaid.zoomOut')}
          >
            <ZoomOut className="size-4" aria-hidden="true" />
          </Button>

          <span
            data-testid="mermaid-zoom-level"
            className="min-w-[3.25rem] text-center font-mono text-xs font-medium text-muted-foreground tabular-nums select-none"
          >
            {zoomPercent}
          </span>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={zoomIn}
            disabled={zoom >= MAX_ZOOM}
            aria-label={t('mermaid.zoomIn')}
            title={t('mermaid.zoomIn')}
          >
            <ZoomIn className="size-4" aria-hidden="true" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={resetView}
            aria-label={t('mermaid.resetZoom')}
            title={t('mermaid.resetZoom')}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
          </Button>

          <Separator orientation="vertical" className="mx-1 h-5" />

          <MermaidCopyButton
            status={copyStatus}
            isDark={isDark}
            onClick={onCopy}
            size="md"
            showIdleLabel
          />

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            autoFocus
            aria-label={t('mermaid.closeLightbox')}
            title={t('mermaid.closeLightbox')}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </header>

      {/* Interactive Zoom & Pan Stage */}
      <div
        ref={stageRef}
        data-testid="mermaid-lightbox-stage"
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={resetView}
        className={cn(
          'mermaid-lightbox-stage relative flex flex-1 items-center justify-center overflow-hidden bg-muted/25 p-6 touch-none select-none',
          isDragging ? 'cursor-grabbing' : 'cursor-grab',
        )}
      >
        <div
          data-testid="mermaid-lightbox-transform"
          className={cn(
            'will-change-transform',
            isDragging ? 'transition-none' : 'transition-transform duration-150 ease-out',
          )}
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
          // SVG is sanitized by Mermaid with securityLevel: 'strict' (DOMPurify).
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>

      {/* Subtle Bottom Hint */}
      <footer className="flex flex-none items-center justify-between border-t border-border bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground sm:px-5">
        <span>{t('mermaid.panHint')}</span>
        <Kbd className="hidden sm:inline-flex">Esc</Kbd>
      </footer>
    </dialog>
  );
}
