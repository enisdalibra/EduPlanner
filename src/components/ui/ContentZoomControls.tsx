import { ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ContentZoomController } from '@/hooks/useContentZoom';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/lib/utils';

export interface ContentZoomControlsProps {
  controller: ContentZoomController;
  /** Visual style for floating HUDs vs standard header/dialog surfaces. */
  variant?: 'surface' | 'hud';
  /** Explicit dark mode override (e.g. PresentationView). */
  isDark?: boolean;
  className?: string;
}

/**
 * Compact zoom toolbar placed inside UI Chrome to scale only the Content Viewport.
 */
export function ContentZoomControls({
  controller,
  variant = 'surface',
  isDark,
  className,
}: ContentZoomControlsProps) {
  const { t } = useTranslation();
  const { zoomPercent, canZoomIn, canZoomOut, isDefault, zoomIn, zoomOut, resetZoom } = controller;

  return (
    <div
      role="group"
      aria-label={t('contentZoom.toolbarLabel')}
      className={cn(
        'inline-flex items-center gap-0.5 rounded-lg border border-border p-0.5 select-none',
        variant === 'hud'
          ? 'bg-card/85 shadow-xs backdrop-blur-md'
          : 'bg-muted/80',
        isDark === true && 'dark',
        isDark === false && 'light',
        className,
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={zoomOut}
        disabled={!canZoomOut}
        aria-label={t('contentZoom.zoomOut')}
        title={t('contentZoom.zoomOut')}
        className="cursor-pointer text-muted-foreground hover:text-foreground"
      >
        <ZoomOut className="size-3.5" aria-hidden="true" />
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="xs"
        onClick={resetZoom}
        disabled={isDefault}
        data-testid="content-zoom-level"
        aria-label={t('contentZoom.reset')}
        title={t('contentZoom.reset')}
        className="min-w-[3rem] cursor-pointer px-2 text-xs font-semibold text-foreground tabular-nums disabled:opacity-100"
      >
        {zoomPercent}
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={zoomIn}
        disabled={!canZoomIn}
        aria-label={t('contentZoom.zoomIn')}
        title={t('contentZoom.zoomIn')}
        className="cursor-pointer text-muted-foreground hover:text-foreground"
      >
        <ZoomIn className="size-3.5" aria-hidden="true" />
      </Button>
    </div>
  );
}
