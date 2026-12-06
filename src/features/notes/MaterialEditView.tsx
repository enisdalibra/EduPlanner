import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, Check, Loader2, PlusCircle, Save } from "lucide-react";
import { db } from "@/db/database";
import { createNote, updateNote } from "./api";
import {
  DocumentEditor,
  type DocumentEditorHandle,
  type DocumentEditorMode,
} from "@/components/editor/DocumentEditor";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useIsDark } from "@/hooks/useTheme";
import { useTranslation } from "@/hooks/useTranslation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { INPUT_LIMITS } from "@/lib/validation";
import { partitionSubjectsForClasses } from "@/lib/subjectRelations";
import { useDocumentEditorImageInsert } from "./hooks/useDocumentEditorImageInsert";

// ─── Word counter ─────────────────────────────────────────────────────────────

function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function MaterialEditView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isDark = useIsDark();
  const { t, language } = useTranslation();

  const isNew = !id || id === "new";

  // ── DB data ─────────────────────────────────────────────────────────────────
  const existingNote = useLiveQuery(
    () => (isNew ? Promise.resolve(undefined) : db.notes.get(id!)),
    [id, isNew]
  );
  const allClasses = useLiveQuery(() => db.classes.toArray());
  const subjects = useLiveQuery(() => db.subjects.toArray());
  const enrollments = useLiveQuery(() => db.classEnrollments.toArray());

  // ── Form state ───────────────────────────────────────────────────────────────
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [classIds, setClassIds] = useState<string[]>([]);
  const [subjectId, setSubjectId] = useState("none");
  const [editorMode, setEditorMode] = useState<DocumentEditorMode>("visual");
  const [initialized, setInitialized] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const editorRef = useRef<DocumentEditorHandle>(null);

  const imageInsert = useDocumentEditorImageInsert({
    editorRef,
    content,
    setContent,
    editorMode,
    setEditorMode,
  });

  // Populate form when editing existing note
  useEffect(() => {
    if (!initialized && existingNote) {
      setTitle(existingNote.title);
      setContent(existingNote.content);
      setClassIds(existingNote.classIds ?? (existingNote.classId ? [existingNote.classId] : []));
      setSubjectId(existingNote.subjectId || "none");
      setInitialized(true);
    }
    if (!initialized && isNew) {
      setInitialized(true);
    }
  }, [existingNote, isNew, initialized]);

  // ── Available subjects for selected class ───────────────────────────────────
  const availableSubjects = useMemo(() => {
    const { shared, other } = partitionSubjectsForClasses(subjects || [], classIds, enrollments || []);
    return [...shared, ...other];
  }, [subjects, classIds, enrollments]);

  const classes = useMemo(() => {
    if (!allClasses) return undefined;
    return allClasses.filter((cls) => !cls.archivedAt || classIds.includes(cls.id));
  }, [allClasses, classIds]);

  // ── Save ─────────────────────────────────────────────────────────────────────
  const handleSave = useCallback(async () => {
    if (isSaving) return;
    if (!title.trim()) {
      toast.error(t("notesPage.errorEmptyTitle"));
      return;
    }
    if (content.length > INPUT_LIMITS.noteContent) {
      toast.error(
        t("notesPage.errorContentLimit", {
          max: INPUT_LIMITS.noteContent.toLocaleString(language === "id" ? "id-ID" : "en-US"),
        }),
      );
      return;
    }
    const sId = subjectId === "none" ? undefined : subjectId;

    setIsSaving(true);
    try {
      if (!isNew && id) {
        await updateNote(id, {
          title,
          content,
          classId: undefined,
          classIds,
          taughtClassIds: existingNote?.taughtClassIds?.filter((assignedClassId) => classIds.includes(assignedClassId)),
          subjectId: sId,
        });
        toast.success(t("notesPage.successUpdate"));
      } else {
        // createNote returns the full note object with the generated ID.
        // After the first save we immediately replace the URL with the real
        // edit route so that every subsequent Ctrl+S calls updateNote instead
        // of createNote — preventing duplicate entries.
        const newNote = await createNote(title, content, "materi", undefined, sId, classIds);
        toast.success(t("notesPage.successSave"));
        navigate(`/materials/${newNote.id}/edit`, { replace: true });
      }
    } catch (error) {
      console.error("Failed to save teaching material", error);
      toast.error(t("notesPage.errorSave"), {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setIsSaving(false);
    }
  }, [isSaving, title, content, language, classIds, subjectId, existingNote?.taughtClassIds, isNew, id, t, navigate]);

  // ── Keyboard shortcuts ──────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && !e.shiftKey) {
        e.preventDefault();
        handleSave();
      }
      if (e.key === "Escape") {
        if (
          e.defaultPrevented ||
          document.querySelector(
            '[data-slot="dialog-content"], [data-slot="popover-content"], [data-slot="dropdown-menu-content"]'
          )
        ) {
          return;
        }
        navigate("/materials");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleSave, navigate]);

  const wordCount = countWords(content);

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (!initialized) {
    return (
      <div className={cn("flex min-h-screen items-center justify-center bg-background", isDark && "dark")}>
        <Loader2 className="size-8 text-primary motion-safe:animate-spin" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className={cn("flex h-screen flex-col overflow-hidden bg-background text-foreground", isDark && "dark")}>

      {/* ── Header bar (UI Chrome) ── */}
      <header className="flex flex-none items-center gap-3 border-b border-border bg-card px-4 py-2.5">
        {/* Back */}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => navigate("/materials")}
          title={t("materialsPage.backShortcut")}
          aria-label={t("materialsPage.backShortcut")}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">{t("materialsPage.title")}</span>
        </Button>

        <Separator orientation="vertical" className="h-5 flex-none" />

        {/* Title input — takes remaining space */}
        <input
          maxLength={INPUT_LIMITS.title}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t("materialsPage.placeholderTitle")}
          aria-label={t("notesPage.labelTitle")}
          className="min-w-0 flex-1 border-0 bg-transparent font-heading text-base font-semibold text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground/60 focus:outline-none focus:ring-0"
        />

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

        {/* Save button */}
        <Button
          type="button"
          size="sm"
          onClick={handleSave}
          disabled={isSaving}
          title={t("materialsPage.saveShortcut")}
          aria-label={isSaving ? t("materialsPage.saving") : t("notesPage.btnSave")}
        >
          {isSaving ? (
            <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <Save className="size-4" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">
            {isSaving ? t("materialsPage.saving") : t("notesPage.btnSave")}
          </span>
        </Button>
      </header>

      {/* ── Metadata bar ── */}
      <div className="flex flex-none flex-wrap items-center gap-3 border-b border-border bg-muted/40 px-4 py-2">
        <span className="flex-none text-xs font-medium text-muted-foreground">
          {t("materialsPage.classAccess")}
        </span>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant={classIds.length === 0 ? "default" : "outline"}
            size="xs"
            onClick={() => setClassIds([])}
            title={t("materialsPage.classAccessHint")}
          >
            {t("materialsPage.generalAccess")}
          </Button>
          {classes?.map((c) => {
            const selected = classIds.includes(c.id);
            return (
              <Button
                key={c.id}
                type="button"
                variant={selected ? "default" : "outline"}
                size="xs"
                aria-pressed={selected}
                onClick={() => setClassIds((current) =>
                  selected ? current.filter((classId) => classId !== c.id) : [...current, c.id]
                )}
              >
                {selected && <Check className="size-3" aria-hidden="true" />}
                {c.name}
              </Button>
            );
          })}
        </div>

        <span className="flex-none text-xs font-medium text-muted-foreground">
          {t("notesPage.labelSubject")}
        </span>
        <select
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          aria-label={t("notesPage.labelSubject")}
          className="h-7 rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <option value="none">{t("notesPage.noSubject")}</option>
          {availableSubjects.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      {/* ── Hybrid Document Editor (Visual / Markdown / Preview) ── */}
      <DocumentEditor
        ref={editorRef}
        value={content}
        onChange={setContent}
        mode={editorMode}
        onModeChange={setEditorMode}
        placeholder={t("materialsPage.placeholderContent")}
        maxLength={INPUT_LIMITS.noteContent}
        isDark={isDark}
        autoFocus
        enableQuizTemplate
        {...imageInsert.editorImageProps}
      />

      {/* ── Status bar ── */}
      <footer className="flex flex-none items-center justify-between gap-4 border-t border-border bg-card/90 px-4 py-1.5 backdrop-blur-sm">
        {/* Discoverable Insert (+) hint replacing raw syntax cheat-sheet */}
        <div className="hidden items-center gap-1.5 text-[11px] text-muted-foreground md:flex">
          <PlusCircle className="size-3.5 opacity-70" aria-hidden="true" />
          <span>{t("documentEditor.insertFooterHint")}</span>
        </div>

        {/* Right: shortcuts + word count */}
        <div className="ml-auto flex items-center gap-4 text-[11px] text-muted-foreground">
          <span className="hidden opacity-75 sm:inline">{t("materialsPage.shortcutsHint")}</span>
          <span className="font-mono tabular-nums">
            {wordCount.toLocaleString()} {t("materialsPage.words")}
          </span>
        </div>
      </footer>
    </div>
  );
}
