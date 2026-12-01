import { useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";
import { INPUT_LIMITS } from "@/lib/validation";
import { useLocalImageInsert } from "../hooks/useLocalImageInsert";

interface NoteMarkdownEditorProps {
  content: string;
  setContent: React.Dispatch<React.SetStateAction<string>>;
  editorMode: "write" | "preview";
  setEditorMode: React.Dispatch<React.SetStateAction<"write" | "preview">>;
  placeholder: string;
  disabled?: boolean;
  toolbarActions?: React.ReactNode;
}

export function NoteMarkdownEditor({
  content,
  setContent,
  editorMode,
  setEditorMode,
  placeholder,
  disabled = false,
  toolbarActions,
}: NoteMarkdownEditorProps) {
  const { t } = useTranslation();
  const contentRef = useRef<HTMLTextAreaElement>(null);

  const handleAfterImageInsert = useCallback(() => {
    setEditorMode("write");
  }, [setEditorMode]);

  const imageInsert = useLocalImageInsert({
    textareaRef: contentRef,
    content,
    setContent,
    disabled,
    onAfterInsert: handleAfterImageInsert,
  });

  return (
    <div className="flex-1 flex flex-col bg-gray-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700 rounded-2xl overflow-hidden min-h-[400px]">
      <div className="bg-gray-100 dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700 flex flex-wrap px-2 py-1 items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn(
            "text-xs h-7 px-4",
            editorMode === "write" && "bg-white dark:bg-gray-700 shadow-sm text-primary dark:text-white"
          )}
          onClick={() => setEditorMode("write")}
        >
          {t("notesPage.btnWrite")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn(
            "text-xs h-7 px-4",
            editorMode === "preview" && "bg-white dark:bg-gray-700 shadow-sm text-primary dark:text-white"
          )}
          onClick={() => setEditorMode("preview")}
        >
          {t("notesPage.btnPreview")}
        </Button>

        <div className="ml-auto flex flex-wrap items-center gap-1">
          <input
            ref={imageInsert.fileInputRef}
            type="file"
            accept={imageInsert.accept}
            multiple
            className="hidden"
            aria-hidden="true"
            tabIndex={-1}
            onChange={imageInsert.handleFileInputChange}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={imageInsert.openFilePicker}
            disabled={disabled || imageInsert.isProcessing}
            aria-busy={imageInsert.isProcessing}
            aria-label={imageInsert.isProcessing ? t("notesPage.insertingImage") : t("notesPage.insertImage")}
            title={t("notesPage.insertImage")}
            className="text-xs h-7 px-3 text-gray-600 dark:text-gray-300 hover:text-primary hover:bg-primary/10 gap-1.5"
          >
            <Icon
              name={imageInsert.isProcessing ? "sync" : "add_photo_alternate"}
              className={cn("w-3.5 h-3.5", imageInsert.isProcessing && "motion-safe:animate-spin")}
            />
            <span>
              {imageInsert.isProcessing ? t("notesPage.insertingImage") : t("notesPage.insertImage")}
            </span>
          </Button>
          {toolbarActions}
        </div>
      </div>

      {editorMode === "write" ? (
        <div
          onDragEnter={imageInsert.handleDragEnter}
          onDragOver={imageInsert.handleDragOver}
          onDragLeave={imageInsert.handleDragLeave}
          onDrop={imageInsert.handleDrop}
          data-dragging-image={imageInsert.isDraggingOver ? "true" : undefined}
          className={cn(
            "relative flex-1 flex flex-col border-2 border-transparent transition-colors",
            imageInsert.isDraggingOver && "border-dashed border-primary bg-primary/5"
          )}
        >
          <Textarea
            ref={contentRef}
            maxLength={INPUT_LIMITS.noteContent}
            disabled={disabled}
            className={cn(
              "flex-1 resize-none border-0 rounded-none focus-visible:ring-0 p-6 font-mono text-sm bg-white dark:bg-gray-800",
              imageInsert.isDraggingOver && "bg-transparent dark:bg-transparent"
            )}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onPaste={imageInsert.handlePaste}
            placeholder={placeholder}
          />
          {imageInsert.isDraggingOver && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none absolute inset-x-4 bottom-4 flex items-center justify-center gap-2 rounded-full border border-primary/30 bg-white/95 dark:bg-gray-900/90 px-4 py-2 text-xs font-medium text-primary shadow-sm backdrop-blur-sm"
            >
              <Icon name="add_photo_alternate" className="w-4 h-4" />
              <span>{t("notesPage.dropImageHint")}</span>
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 p-8 bg-white dark:bg-gray-800 overflow-y-auto">
          <div className="prose prose-sm dark:prose-invert md:prose-base max-w-none markdown-body">
            {content ? (
              <MarkdownRenderer>{content}</MarkdownRenderer>
            ) : (
              <span className="text-gray-400 italic">{t("notesPage.previewEmpty")}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
