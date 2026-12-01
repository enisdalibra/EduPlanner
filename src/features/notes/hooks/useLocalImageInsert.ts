import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { LocalImageAsset } from '@/db/database';
import { useTranslation } from '@/hooks/useTranslation';
import {
  buildLocalImageMarkdown,
  extractClipboardImageFiles,
  extractDroppedFiles,
  getLocalImageErrorTranslationKey,
  hasFileDrag,
  insertMarkdownAtSelection,
  LOCAL_IMAGE_ACCEPT,
} from '@/lib/noteImageInsertion';
import { INPUT_LIMITS } from '@/lib/validation';
import {
  deleteLocalImageAssets,
  saveLocalImageAsset,
} from '@/services/MediaAssetService';

export interface UseLocalImageInsertOptions {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  content: string;
  setContent: React.Dispatch<React.SetStateAction<string>>;
  disabled?: boolean;
  maxLength?: number;
  /** Optional custom inserter (e.g. Visual Mode cursor insertion). Return true if handled. */
  onInsertSnippet?: (snippet: string) => boolean;
  onAfterInsert?: () => void;
}

export interface UseLocalImageInsertReturn {
  isProcessing: boolean;
  isDraggingOver: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  accept: string;
  processFiles: (files: Iterable<File> | FileList) => Promise<LocalImageAsset[]>;
  openFilePicker: () => void;
  handleFileInputChange: (event: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  handlePaste: (event: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  handleDragEnter: (event: React.DragEvent<HTMLElement>) => void;
  handleDragOver: (event: React.DragEvent<HTMLElement>) => void;
  handleDragLeave: (event: React.DragEvent<HTMLElement>) => void;
  handleDrop: (event: React.DragEvent<HTMLElement>) => void;
}

/**
 * Shared single-funnel Local Image Asset input pipeline for note editors
 * (file picker, drag-and-drop, and paste-safe Ctrl+V).
 */
export function useLocalImageInsert({
  textareaRef,
  content,
  setContent,
  disabled = false,
  maxLength = INPUT_LIMITS.noteContent,
  onInsertSnippet,
  onAfterInsert,
}: UseLocalImageInsertOptions): UseLocalImageInsertReturn {
  const { t } = useTranslation();

  const [isProcessing, setIsProcessing] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isProcessingRef = useRef(false);
  const dragDepthRef = useRef(0);
  const isMountedRef = useRef(true);
  const latestContentRef = useRef(content);
  latestContentRef.current = content;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (disabled) {
      dragDepthRef.current = 0;
      setIsDraggingOver(false);
    }
  }, [disabled]);

  const processFiles = useCallback(
    async (files: Iterable<File> | FileList): Promise<LocalImageAsset[]> => {
      const fileList = Array.from(files);
      if (disabled || fileList.length === 0 || isProcessingRef.current) {
        return [];
      }

      isProcessingRef.current = true;
      setIsProcessing(true);

      const textarea = textareaRef.current;
      const capturedSelection = textarea
        ? {
            start: textarea.selectionStart ?? latestContentRef.current.length,
            end: textarea.selectionEnd ?? textarea.selectionStart ?? latestContentRef.current.length,
          }
        : null;

      const loadingToastId = toast.loading?.(t('notesPage.insertingImage'));

      try {
        const inserted: Array<{ asset: LocalImageAsset; markdown: string }> = [];
        const errorKeys = new Set<string>();
        const fallbackAlt = t('notesPage.defaultImageAlt');

        for (const file of fileList) {
          try {
            const asset = await saveLocalImageAsset(file);
            inserted.push({
              asset,
              markdown: buildLocalImageMarkdown(asset.id, file.name, fallbackAlt),
            });
          } catch (error) {
            errorKeys.add(getLocalImageErrorTranslationKey(error));
          }
        }

        if (!isMountedRef.current) {
          return inserted.map((entry) => entry.asset);
        }

        let committedAssets: LocalImageAsset[] = [];

        if (inserted.length > 0) {
          const snippet = inserted.map((entry) => entry.markdown).join('\n\n');
          const currentContent = latestContentRef.current;
          const start = capturedSelection?.start ?? currentContent.length;
          const end = capturedSelection?.end ?? start;

          const next = insertMarkdownAtSelection(currentContent, snippet, start, end);
          if (next.content.length > maxLength) {
            void deleteLocalImageAssets(inserted.map((entry) => entry.asset.id)).catch(() => {});
            errorKeys.add('notesPage.imageErrorContentLimit');
          } else {
            committedAssets = inserted.map((entry) => entry.asset);
            const handledByCustomInserter = onInsertSnippet?.(snippet) ?? false;
            if (!handledByCustomInserter) {
              latestContentRef.current = next.content;
              setContent(next.content);

              requestAnimationFrame(() => {
                if (!isMountedRef.current) return;
                const target = textareaRef.current;
                if (!target) return;
                target.focus();
                target.setSelectionRange(next.cursor, next.cursor);
              });
            }
            onAfterInsert?.();

            toast.success(
              inserted.length === 1
                ? t('notesPage.imageInsertSuccess')
                : t('notesPage.imageInsertSuccessMultiple', { count: inserted.length }),
            );
          }
        }

        for (const key of errorKeys) {
          toast.error(t(key));
        }

        return committedAssets;
      } finally {
        if (loadingToastId !== undefined) {
          toast.dismiss?.(loadingToastId);
        }
        isProcessingRef.current = false;
        if (isMountedRef.current) {
          setIsProcessing(false);
        }
      }
    },
    [disabled, maxLength, onAfterInsert, onInsertSnippet, setContent, t, textareaRef],
  );

  const openFilePicker = useCallback(() => {
    if (disabled || isProcessingRef.current) return;
    fileInputRef.current?.click();
  }, [disabled]);

  const handleFileInputChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      const files = input.files ? Array.from(input.files) : [];
      try {
        if (files.length > 0) {
          await processFiles(files);
        }
      } finally {
        input.value = '';
      }
    },
    [processFiles],
  );

  const handlePaste = useCallback(
    (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
      if (disabled) return;
      const imageFiles = extractClipboardImageFiles(event.clipboardData);
      if (imageFiles.length === 0) {
        return;
      }
      event.preventDefault();
      void processFiles(imageFiles);
    },
    [disabled, processFiles],
  );

  const handleDragEnter = useCallback(
    (event: React.DragEvent<HTMLElement>) => {
      if (disabled || !hasFileDrag(event.dataTransfer)) return;
      event.preventDefault();
      if (isProcessingRef.current) return;
      dragDepthRef.current += 1;
      setIsDraggingOver(true);
    },
    [disabled],
  );

  const handleDragOver = useCallback(
    (event: React.DragEvent<HTMLElement>) => {
      if (disabled || !hasFileDrag(event.dataTransfer)) return;
      event.preventDefault();
      if (isProcessingRef.current) {
        if (event.dataTransfer) {
          event.dataTransfer.dropEffect = 'none';
        }
        return;
      }
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy';
      }
      if (!isDraggingOver) {
        setIsDraggingOver(true);
      }
    },
    [disabled, isDraggingOver],
  );

  const handleDragLeave = useCallback(
    (event: React.DragEvent<HTMLElement>) => {
      if (!isDraggingOver && dragDepthRef.current === 0) return;
      event.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDraggingOver(false);
      }
    },
    [isDraggingOver],
  );

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLElement>) => {
      dragDepthRef.current = 0;
      setIsDraggingOver(false);

      if (disabled) return;
      const droppedFiles = extractDroppedFiles(event.dataTransfer);
      if (droppedFiles.length === 0 && !hasFileDrag(event.dataTransfer)) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      if (droppedFiles.length > 0) {
        void processFiles(droppedFiles);
      }
    },
    [disabled, processFiles],
  );

  return {
    isProcessing,
    isDraggingOver,
    fileInputRef,
    accept: LOCAL_IMAGE_ACCEPT,
    processFiles,
    openFilePicker,
    handleFileInputChange,
    handlePaste,
    handleDragEnter,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  };
}
