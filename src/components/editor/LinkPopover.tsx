import React, { useEffect, useId, useRef, useState } from 'react';
import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/lib/utils';
import { validateSafeLinkUrl } from './editorHelpers';

export interface LinkPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchorElement: HTMLElement | null;
  initialUrl: string;
  initialLabel: string;
  isEditingExistingLink: boolean;
  isDark: boolean;
  onApply: (url: string, label?: string) => void;
  onRemove: () => void;
}

export function LinkPopover({
  open,
  onOpenChange,
  anchorElement,
  initialUrl,
  initialLabel,
  isEditingExistingLink,
  isDark,
  onApply,
  onRemove,
}: LinkPopoverProps) {
  const { t } = useTranslation();
  const urlInputId = useId();
  const labelInputId = useId();
  const errorId = useId();
  const urlInputRef = useRef<HTMLInputElement>(null);

  const [url, setUrl] = useState(initialUrl);
  const [label, setLabel] = useState(initialLabel);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setUrl(initialUrl);
      setLabel(initialLabel);
      setErrorKey(null);
      requestAnimationFrame(() => {
        urlInputRef.current?.focus();
        urlInputRef.current?.select();
      });
    }
  }, [open, initialUrl, initialLabel]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateSafeLinkUrl(url);
    if ('errorKey' in validation) {
      setErrorKey(validation.errorKey);
      urlInputRef.current?.focus();
      return;
    }
    onApply(validation.url, label.trim() || undefined);
    onOpenChange(false);
  };

  const handleRemove = () => {
    onRemove();
    onOpenChange(false);
  };

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner
          anchor={anchorElement}
          align="start"
          side="bottom"
          sideOffset={6}
          className="isolate z-[100]"
        >
          <PopoverPrimitive.Popup
            data-slot="popover-content"
            aria-label={
              isEditingExistingLink
                ? t('documentEditor.editLinkTitle')
                : t('documentEditor.insertLinkTitle')
            }
            className={cn(
              'z-[100] w-80 max-w-[calc(100vw-2rem)] origin-(--transform-origin) rounded-2xl border p-4 text-sm shadow-xl outline-none duration-150',
              isDark
                ? 'bg-gray-900 border-white/15 text-white'
                : 'bg-white border-gray-200 text-gray-900',
            )}
          >
            <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">
                  {isEditingExistingLink
                    ? t('documentEditor.editLinkTitle')
                    : t('documentEditor.insertLinkTitle')}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  aria-label={t('common.close')}
                  className={cn(
                    'inline-flex h-6 w-6 items-center justify-center rounded-full transition-colors',
                    isDark
                      ? 'text-white/60 hover:bg-white/10 hover:text-white'
                      : 'text-gray-400 hover:bg-gray-100 hover:text-gray-700',
                  )}
                >
                  <Icon name="close" className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor={urlInputId} className="text-xs">
                  {t('documentEditor.linkUrlLabel')}
                </Label>
                <Input
                  ref={urlInputRef}
                  id={urlInputId}
                  type="url"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (errorKey) setErrorKey(null);
                  }}
                  placeholder={t('documentEditor.linkUrlPlaceholder')}
                  aria-invalid={errorKey ? 'true' : undefined}
                  aria-describedby={errorKey ? errorId : undefined}
                  className={cn(
                    'h-9 rounded-xl text-xs',
                    isDark
                      ? 'bg-gray-950 border-white/15 text-white placeholder:text-white/30'
                      : 'bg-white border-gray-200 text-gray-900',
                  )}
                />
                {errorKey && (
                  <p id={errorId} role="alert" className="text-xs text-danger">
                    {t(errorKey)}
                  </p>
                )}
              </div>

              {!isEditingExistingLink && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={labelInputId} className="text-xs">
                    {t('documentEditor.linkTextLabel')}
                  </Label>
                  <Input
                    id={labelInputId}
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder={t('documentEditor.linkTextPlaceholder')}
                    className={cn(
                      'h-9 rounded-xl text-xs',
                      isDark
                        ? 'bg-gray-950 border-white/15 text-white placeholder:text-white/30'
                        : 'bg-white border-gray-200 text-gray-900',
                    )}
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                {isEditingExistingLink ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleRemove}
                    className="rounded-full text-xs"
                  >
                    <Icon name="link_off" className="w-3.5 h-3.5" />
                    {t('documentEditor.removeLink')}
                  </Button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenChange(false)}
                    className="rounded-full text-xs"
                  >
                    {t('common.cancel')}
                  </Button>
                  <Button type="submit" size="sm" className="rounded-full text-xs">
                    {t('documentEditor.applyLink')}
                  </Button>
                </div>
              </div>
            </form>
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
