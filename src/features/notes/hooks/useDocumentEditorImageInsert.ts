import { useCallback, useMemo, useRef } from 'react';
import type {
  DocumentEditorHandle,
  DocumentEditorMode,
  DocumentEditorProps,
} from '@/components/editor/DocumentEditor';
import { useLocalImageInsert } from './useLocalImageInsert';

export interface UseDocumentEditorImageInsertOptions {
  editorRef: React.RefObject<DocumentEditorHandle | null>;
  content: string;
  setContent: React.Dispatch<React.SetStateAction<string>>;
  editorMode: DocumentEditorMode;
  setEditorMode: React.Dispatch<React.SetStateAction<DocumentEditorMode>>;
  disabled?: boolean;
}

type DocumentEditorImageProps = Pick<
  DocumentEditorProps,
  | 'textareaRef'
  | 'onPasteImageFiles'
  | 'onPickLocalImage'
  | 'isInsertingLocalImage'
  | 'isDraggingImage'
  | 'onDragEnter'
  | 'onDragOver'
  | 'onDragLeave'
  | 'onDrop'
>;

export interface UseDocumentEditorImageInsertReturn {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  accept: string;
  isProcessing: boolean;
  openFilePicker: () => void;
  handleFileInputChange: (event: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  editorImageProps: DocumentEditorImageProps;
}

/**
 * Connects `useLocalImageInsert` to the shared `DocumentEditor` across note surfaces
 * (Materials, Class Journals, Evaluations) without duplicating glue callbacks or props.
 */
export function useDocumentEditorImageInsert({
  editorRef,
  content,
  setContent,
  editorMode,
  setEditorMode,
  disabled = false,
}: UseDocumentEditorImageInsertOptions): UseDocumentEditorImageInsertReturn {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleInsertImageSnippet = useCallback(
    (snippet: string) => {
      if (editorMode === 'visual' && editorRef.current) {
        editorRef.current.insertMarkdown(snippet);
        return true;
      }
      return false;
    },
    [editorMode, editorRef],
  );

  const handleAfterImageInsert = useCallback(() => {
    setEditorMode((current) => (current === 'preview' ? 'visual' : current));
  }, [setEditorMode]);

  const imageInsert = useLocalImageInsert({
    textareaRef,
    content,
    setContent,
    disabled,
    onInsertSnippet: handleInsertImageSnippet,
    onAfterInsert: handleAfterImageInsert,
  });

  const handlePasteImageFiles = useCallback(
    (files: File[]) => {
      void imageInsert.processFiles(files);
    },
    [imageInsert],
  );

  const editorImageProps = useMemo<DocumentEditorImageProps>(
    () => ({
      textareaRef,
      onPasteImageFiles: handlePasteImageFiles,
      onPickLocalImage: imageInsert.openFilePicker,
      isInsertingLocalImage: imageInsert.isProcessing,
      isDraggingImage: imageInsert.isDraggingOver,
      onDragEnter: imageInsert.handleDragEnter,
      onDragOver: imageInsert.handleDragOver,
      onDragLeave: imageInsert.handleDragLeave,
      onDrop: imageInsert.handleDrop,
    }),
    [
      handlePasteImageFiles,
      imageInsert.openFilePicker,
      imageInsert.isProcessing,
      imageInsert.isDraggingOver,
      imageInsert.handleDragEnter,
      imageInsert.handleDragOver,
      imageInsert.handleDragLeave,
      imageInsert.handleDrop,
    ],
  );

  return {
    fileInputRef: imageInsert.fileInputRef,
    accept: imageInsert.accept,
    isProcessing: imageInsert.isProcessing,
    openFilePicker: imageInsert.openFilePicker,
    handleFileInputChange: imageInsert.handleFileInputChange,
    editorImageProps,
  };
}
