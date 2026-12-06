import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, Maximize2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  MermaidCopyButton,
  MermaidLightbox,
  type MermaidCopyStatus,
} from '@/components/ui/MermaidLightbox';
import { useTranslation } from '@/hooks/useTranslation';
import { getCachedMermaidSvg, renderMermaidDiagram } from '@/lib/mermaidRenderer';
import { cn } from '@/lib/utils';

export interface MermaidDiagramProps {
  /** Raw Mermaid diagram definition from a fenced ```mermaid block. */
  code: string;
  /** Effective dark theme (supports both global ThemeProvider and independent PresentationView theme). */
  isDark?: boolean;
  /** Constrain height for presentation slides so diagrams fit comfortably in the viewport. */
  presentationMode?: boolean;
  /** Debounce duration (ms) for live code edits after initial render. */
  debounceMs?: number;
}

interface DiagramState {
  svg: string | null;
  hasError: boolean;
  errorDetail: string | null;
  isRendering: boolean;
}

const DEFAULT_DEBOUNCE_MS = 250;
const COPY_FEEDBACK_MS = 2000;

async function copyTextToClipboard(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand?.('copy') ?? false;
    textarea.remove();
    if (ok) return;
  }

  throw new Error('Clipboard API unavailable');
}

export function MermaidDiagram({
  code,
  isDark = false,
  presentationMode = false,
  debounceMs = DEFAULT_DEBOUNCE_MS,
}: MermaidDiagramProps) {
  const { t } = useTranslation();
  const instanceId = useId();
  const trimmedCode = code.trim();

  const [state, setState] = useState<DiagramState>(() => {
    const initialSvg = trimmedCode ? getCachedMermaidSvg(trimmedCode, isDark, instanceId) : null;
    return {
      svg: initialSvg,
      hasError: false,
      errorDetail: null,
      isRendering: Boolean(trimmedCode && !initialSvg),
    };
  });

  const hasMountedRef = useRef(false);
  const prevCodeRef = useRef(trimmedCode);
  const copyTimerRef = useRef<number | null>(null);

  const [copyStatus, setCopyStatus] = useState<MermaidCopyStatus>('idle');
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const scheduleCopyReset = useCallback(() => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyStatus('idle');
      copyTimerRef.current = null;
    }, COPY_FEEDBACK_MS);
  }, []);

  const handleCopyCode = useCallback(async () => {
    try {
      await copyTextToClipboard(code);
      setCopyStatus('copied');
      toast.success(t('mermaid.copySuccess'));
      scheduleCopyReset();
    } catch {
      setCopyStatus('error');
      toast.error(t('mermaid.copyError'));
      scheduleCopyReset();
    }
  }, [code, scheduleCopyReset, t]);

  const handleCloseLightbox = useCallback(() => {
    setIsLightboxOpen(false);
  }, []);

  useEffect(() => {
    const codeChanged = prevCodeRef.current !== trimmedCode;
    const isInitialMount = !hasMountedRef.current;
    hasMountedRef.current = true;
    prevCodeRef.current = trimmedCode;

    if (!trimmedCode) {
      setState({
        svg: null,
        hasError: false,
        errorDetail: null,
        isRendering: false,
      });
      return;
    }

    const cached = getCachedMermaidSvg(trimmedCode, isDark, instanceId);
    if (cached) {
      setState({
        svg: cached,
        hasError: false,
        errorDetail: null,
        isRendering: false,
      });
      return;
    }

    let cancelled = false;
    setState((prev) => ({ ...prev, isRendering: true }));

    const executeRender = () => {
      renderMermaidDiagram(trimmedCode, isDark, instanceId)
        .then((renderedSvg) => {
          if (cancelled) return;
          setState({
            svg: renderedSvg,
            hasError: false,
            errorDetail: null,
            isRendering: false,
          });
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          const detail = err instanceof Error ? err.message.trim() : '';
          setState((prev) => ({
            ...prev,
            hasError: true,
            errorDetail: detail || null,
            isRendering: false,
          }));
        });
    };

    // Render immediately on initial mount or theme toggle; debounce subsequent live code edits
    const shouldDebounce = !isInitialMount && codeChanged && debounceMs > 0;
    if (shouldDebounce) {
      const timerId = window.setTimeout(executeRender, debounceMs);
      return () => {
        cancelled = true;
        window.clearTimeout(timerId);
      };
    }

    executeRender();
    return () => {
      cancelled = true;
    };
  }, [trimmedCode, isDark, debounceMs, instanceId]);

  if (!trimmedCode || state.hasError) {
    return (
      <div
        role="alert"
        data-mermaid-state="error"
        className={cn(
          'not-prose my-4 rounded-xl border border-warning/35 bg-warning/10 p-4 text-left text-foreground shadow-xs',
          isDark ? 'dark' : 'light',
        )}
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 size-5 shrink-0 text-warning"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <div className="text-sm font-semibold leading-snug text-foreground">
                {!trimmedCode ? t('mermaid.emptyCode') : t('mermaid.errorTitle')}
              </div>
              {trimmedCode && (
                <div className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {t('mermaid.errorHint')}
                </div>
              )}
            </div>

            {state.errorDetail && (
              <div className="rounded-lg border border-warning/30 bg-card/80 px-3 py-2 font-mono text-xs leading-relaxed break-words text-foreground">
                {state.errorDetail}
              </div>
            )}

            {code.length > 0 && (
              <pre className="overflow-x-auto rounded-lg border border-border bg-card p-3 font-mono text-xs leading-relaxed text-foreground">
                <code>{code}</code>
              </pre>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!state.svg) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-mermaid-state="loading"
        className={cn(
          'not-prose my-4 flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-8 text-xs font-medium text-muted-foreground',
          isDark ? 'dark' : 'light',
        )}
      >
        <span>{t('mermaid.loading')}</span>
      </div>
    );
  }

  const lightboxSvg = isLightboxOpen
    ? (getCachedMermaidSvg(trimmedCode, isDark, `${instanceId}-lightbox`) ?? state.svg)
    : null;

  return (
    <>
      <figure
        aria-label={t('mermaid.diagramLabel')}
        data-mermaid-state={state.isRendering ? 'updating' : 'rendered'}
        className={cn(
          'not-prose mermaid-diagram relative my-4 overflow-x-auto rounded-xl border border-border bg-card p-4 shadow-xs transition-opacity duration-150',
          isDark ? 'dark' : 'light',
          presentationMode && 'mermaid-diagram--presentation max-h-[55vh] overflow-y-auto',
          state.isRendering && 'opacity-80',
        )}
      >
        <div
          className="absolute top-2.5 right-2.5 z-10 flex items-center gap-0.5 rounded-lg border border-border bg-card/90 p-1 text-muted-foreground shadow-xs backdrop-blur-sm transition-opacity duration-150 opacity-85 hover:opacity-100 focus-within:opacity-100"
        >
          <MermaidCopyButton
            status={copyStatus}
            isDark={isDark}
            onClick={handleCopyCode}
            size="sm"
          />

          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => setIsLightboxOpen(true)}
            aria-label={t('mermaid.expandDiagram')}
            title={t('mermaid.expandDiagram')}
            className="size-7 text-muted-foreground hover:text-foreground"
          >
            <Maximize2 className="size-3.5" aria-hidden="true" />
          </Button>
        </div>

        {copyStatus !== 'idle' && (
          <span role="status" aria-live="polite" className="sr-only">
            {copyStatus === 'copied' ? t('mermaid.copySuccess') : t('mermaid.copyError')}
          </span>
        )}

        <div
          className="flex justify-center"
          // SVG is sanitized by Mermaid with securityLevel: 'strict' (DOMPurify).
          dangerouslySetInnerHTML={{ __html: state.svg }}
        />
      </figure>

      {isLightboxOpen && lightboxSvg && (
        <MermaidLightbox
          svg={lightboxSvg}
          isDark={isDark}
          copyStatus={copyStatus}
          onCopy={handleCopyCode}
          onClose={handleCloseLightbox}
        />
      )}
    </>
  );
}
