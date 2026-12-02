import React, { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/lib/utils';
import { buildImageEmbedMarkdown, validateSafeImageUrl } from './editorHelpers';
import type { ImageEmbedLayout } from './toolbarTypes';

export interface ImageEmbedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isDark: boolean;
  onInsertMarkdown: (markdown: string) => void;
  /** Optional extension hook for Local Image Asset offline file picker */
  onPickLocalImage?: () => void;
  isInsertingLocalImage?: boolean;
}

const LAYOUT_OPTIONS: readonly ImageEmbedLayout[] = ['default', 'kiri', 'kanan'];

export function ImageEmbedDialog({
  open,
  onOpenChange,
  isDark,
  onInsertMarkdown,
  onPickLocalImage,
  isInsertingLocalImage = false,
}: ImageEmbedDialogProps) {
  const { t } = useTranslation();
  const urlInputId = useId();
  const altInputId = useId();
  const widthInputId = useId();
  const errorId = useId();
  const urlInputRef = useRef<HTMLInputElement>(null);

  const [url, setUrl] = useState('');
  const [alt, setAlt] = useState('');
  const [layout, setLayout] = useState<ImageEmbedLayout>('default');
  const [width, setWidth] = useState('40%');
  const [errorKey, setErrorKey] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setUrl('');
      setAlt('');
      setLayout('default');
      setWidth('40%');
      setErrorKey(null);
      requestAnimationFrame(() => {
        urlInputRef.current?.focus();
      });
    }
  }, [open]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateSafeImageUrl(url);
    if ('errorKey' in validation) {
      setErrorKey(validation.errorKey);
      urlInputRef.current?.focus();
      return;
    }

    const markdown = buildImageEmbedMarkdown({
      url: validation.url,
      alt,
      layout,
      width: layout === 'default' ? '' : width,
    });
    onInsertMarkdown(markdown);
    onOpenChange(false);
  };

  const handleChooseLocalImage = () => {
    if (!onPickLocalImage || isInsertingLocalImage) return;
    onOpenChange(false);
    onPickLocalImage();
  };

  const layoutLabel = (value: ImageEmbedLayout) => {
    if (value === 'kiri') return t('documentEditor.imageLayoutLeft');
    if (value === 'kanan') return t('documentEditor.imageLayoutRight');
    return t('documentEditor.imageLayoutDefault');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('documentEditor.imageDialogTitle')}</DialogTitle>
          <DialogDescription>
            {t('documentEditor.imageDialogDesc')}
          </DialogDescription>
        </DialogHeader>

        {onPickLocalImage && (
          <div
            className={cn(
              'flex items-center justify-between gap-3 rounded-2xl border p-3.5',
              isDark
                ? 'bg-gray-900/60 border-white/10'
                : 'bg-gray-50 border-gray-200',
            )}
          >
            <div className="min-w-0">
              <p className="text-sm font-medium">
                {t('documentEditor.imageLocalAssetTitle')}
              </p>
              <p className="text-xs text-muted-foreground">
                {t('documentEditor.imageLocalAssetDesc')}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isInsertingLocalImage}
              onClick={handleChooseLocalImage}
              className="rounded-full flex-none"
            >
              <Icon
                name={isInsertingLocalImage ? 'sync' : 'add_photo_alternate'}
                className={cn('w-4 h-4', isInsertingLocalImage && 'motion-safe:animate-spin')}
              />
              {isInsertingLocalImage
                ? t('notesPage.insertingImage')
                : t('documentEditor.imageChooseLocal')}
            </Button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={urlInputId}>{t('documentEditor.imageUrlLabel')}</Label>
            <Input
              ref={urlInputRef}
              id={urlInputId}
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (errorKey) setErrorKey(null);
              }}
              placeholder={t('documentEditor.imageUrlPlaceholder')}
              aria-invalid={errorKey ? 'true' : undefined}
              aria-describedby={errorKey ? errorId : undefined}
              className="rounded-xl"
            />
            {errorKey && (
              <p id={errorId} role="alert" className="text-xs text-danger">
                {t(errorKey)}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={altInputId}>{t('documentEditor.imageAltLabel')}</Label>
            <Input
              id={altInputId}
              type="text"
              value={alt}
              onChange={(e) => setAlt(e.target.value)}
              placeholder={t('documentEditor.imageAltPlaceholder')}
              className="rounded-xl"
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">
              {t('documentEditor.imageLayoutLabel')}
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('documentEditor.imageLayoutLabel')}>
              {LAYOUT_OPTIONS.map((option) => {
                const selected = layout === option;
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setLayout(option)}
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
                      selected
                        ? 'bg-primary text-white border-primary'
                        : isDark
                          ? 'bg-gray-900 border-white/15 text-white/80 hover:border-white/30'
                          : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300',
                    )}
                  >
                    {layoutLabel(option)}
                  </button>
                );
              })}
            </div>
          </div>

          {layout !== 'default' && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={widthInputId}>
                {t('documentEditor.imageWidthLabel')}
              </Label>
              <Input
                id={widthInputId}
                type="text"
                value={width}
                onChange={(e) => setWidth(e.target.value)}
                placeholder="40%"
                className="rounded-xl max-w-40"
              />
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="rounded-full"
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" className="rounded-full">
              <Icon name="image" className="w-4 h-4" />
              {t('documentEditor.insertImageSubmit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
