import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useParams, useNavigate, useSearchParams, useLocation } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db/database";
import { createNote, updateNote } from "../api";
import {
  DocumentEditor,
  type DocumentEditorHandle,
  type DocumentEditorMode,
} from "@/components/editor/DocumentEditor";
import { useIsDark } from "@/hooks/useTheme";
import { useTranslation } from "@/hooks/useTranslation";
import { ArrowLeft, Loader2, PlusCircle, Save } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { INPUT_LIMITS } from "@/lib/validation";
import { getSubjectsForClass } from "@/lib/subjectRelations";
import { useDocumentEditorImageInsert } from "../hooks/useDocumentEditorImageInsert";

function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

export interface NoteEditViewProps {
  noteType: "guru" | "evaluasi";
  basePath: "/journals" | "/evaluations";
  classDetailTab: "journals" | "evaluations";
  backLabelKey: "journalsPage.title" | "evaluationsPage.title";
  titlePlaceholderKey: "journalsPage.placeholderTitle" | "evaluationsPage.placeholderTitle";
  contentPlaceholderKey: "journalsPage.placeholderContent" | "evaluationsPage.placeholderContent";
  enableQuizTemplate?: boolean;
  showQuizFormatHint?: boolean;
}

interface ScopedLocationState {
  scopedClassName?: string;
}

export function NoteEditView({
  noteType,
  basePath,
  classDetailTab,
  backLabelKey,
  titlePlaceholderKey,
  contentPlaceholderKey,
  enableQuizTemplate = false,
  showQuizFormatHint = false,
}: NoteEditViewProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const isDark = useIsDark();
  const { t, language } = useTranslation();

  const isNew = !id || id === "new";
  const scopedClassId = searchParams.get("classId") || undefined;
  const locationState = (location.state as ScopedLocationState | null) ?? null;

  const backPath = scopedClassId
    ? `/classes/${scopedClassId}?tab=${classDetailTab}`
    : basePath;

  // ── DB data ─────────────────────────────────────────────────────────────────
  const existingNote = useLiveQuery(
    async () => (isNew ? null : (await db.notes.get(id!)) ?? null),
    [id, isNew]
  );
  const allClasses = useLiveQuery(() => db.classes.toArray());
  const scopedClass = useLiveQuery(
    () => (scopedClassId ? db.classes.get(scopedClassId) : undefined),
    [scopedClassId]
  );
  const subjects = useLiveQuery(() => db.subjects.toArray());
  const enrollments = useLiveQuery(() => db.classEnrollments.toArray());

  // ── Form state ───────────────────────────────────────────────────────────────
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [selectedClassId, setSelectedClassId] = useState<string>(scopedClassId ?? "all");
  const [selectedSubjectId, setSelectedSubjectId] = useState("none");
  const [editorMode, setEditorMode] = useState<DocumentEditorMode>("visual");
  const [initialized, setInitialized] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const editorRef = useRef<DocumentEditorHandle>(null);
  const activeNoteIdRef = useRef<string | null>(!isNew && id ? id : null);
  const justCreatedIdRef = useRef<string | null>(null);

  const isReadOnly = Boolean(scopedClass?.archivedAt);

  const imageInsert = useDocumentEditorImageInsert({
    editorRef,
    content,
    setContent,
    editorMode,
    setEditorMode,
    disabled: isReadOnly || isSaving,
  });

  // Reset initialization when switching between routes (e.g. different note IDs),
  // but preserve current editor state right after replacing /new with /:id/edit on first save.
  useEffect(() => {
    activeNoteIdRef.current = !isNew && id ? id : null;
    if (id && justCreatedIdRef.current === id) {
      justCreatedIdRef.current = null;
      return;
    }
    setInitialized(false);
  }, [id, isNew, noteType]);

  // Populate form when editing existing note or creating new note
  useEffect(() => {
    if (initialized) return;
    if (isNew) {
      setTitle("");
      setContent("");
      setSelectedClassId(scopedClassId ?? "all");
      setSelectedSubjectId("none");
      setEditorMode("visual");
      setInitialized(true);
      return;
    }
    if (existingNote === undefined) return; // Still loading from IndexedDB
    if (existingNote === null || existingNote.type !== noteType) {
      navigate(backPath, { replace: true });
      return;
    }
    setTitle(existingNote.title);
    setContent(existingNote.content);
    setSelectedClassId(scopedClassId ?? existingNote.classId ?? "all");
    setSelectedSubjectId(existingNote.subjectId || "none");
    setEditorMode("visual");
    setInitialized(true);
  }, [existingNote, isNew, initialized, scopedClassId, noteType, navigate, backPath]);

  const activeClassId = scopedClassId ?? selectedClassId;

  // Filter subjects that have at least one student from the selected class assigned to them
  const availableSubjects = useMemo(() => {
    if (activeClassId === "all" || !subjects || !enrollments) return subjects || [];
    return getSubjectsForClass(subjects, activeClassId, enrollments);
  }, [subjects, activeClassId, enrollments]);

  // Reset subject if not available for the currently selected class
  useEffect(() => {
    if (!initialized) return;
    if (activeClassId !== "all" && selectedSubjectId !== "none" && subjects && enrollments) {
      if (!availableSubjects.some((s) => s.id === selectedSubjectId)) {
        setSelectedSubjectId("none");
      }
    }
  }, [initialized, activeClassId, availableSubjects, selectedSubjectId, subjects, enrollments]);

  const classes = useMemo(() => {
    if (!allClasses) return undefined;
    return allClasses.filter((cls) => !cls.archivedAt || cls.id === activeClassId);
  }, [allClasses, activeClassId]);

  const resolvedScopedClassName = locationState?.scopedClassName ?? scopedClass?.name ?? "";

  // ── Save ─────────────────────────────────────────────────────────────────────
  const handleSave = useCallback(async () => {
    if (isSaving || isReadOnly) return;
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

    const cId = scopedClassId ?? (selectedClassId === "all" ? undefined : selectedClassId);
    const sId = selectedSubjectId === "none" ? undefined : selectedSubjectId;

    setIsSaving(true);
    try {
      const targetId = !isNew && id ? id : activeNoteIdRef.current;
      if (targetId) {
        await updateNote(targetId, {
          title,
          content,
          classId: cId,
          subjectId: sId,
        });
        toast.success(t("notesPage.successUpdate"));
      } else {
        // After the first save, immediately store the generated ID and replace
        // the URL with the real edit route so subsequent Ctrl+S calls updateNote
        // instead of duplicating even before the router transition settles.
        const newNote = await createNote(title, content, noteType, cId, sId);
        activeNoteIdRef.current = newNote.id;
        justCreatedIdRef.current = newNote.id;
        toast.success(t("notesPage.successSave"));
        navigate(`${basePath}/${newNote.id}/edit${location.search}`, {
          replace: true,
          state: location.state,
        });
      }
    } catch (error) {
      console.error(`Failed to save ${noteType} note`, error);
      toast.error(t("notesPage.errorSave"), {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setIsSaving(false);
    }
  }, [
    isSaving,
    isReadOnly,
    title,
    content,
    language,
    scopedClassId,
    selectedClassId,
    selectedSubjectId,
    isNew,
    id,
    noteType,
    basePath,
    location.search,
    location.state,
    t,
    navigate,
  ]);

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
        navigate(backPath);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleSave, navigate, backPath]);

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
          onClick={() => navigate(backPath)}
          title={t("materialsPage.backShortcut")}
          aria-label={t("materialsPage.backShortcut")}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">{t(backLabelKey)}</span>
        </Button>

        <Separator orientation="vertical" className="h-5 flex-none" />

        {/* Title input — takes remaining space */}
        <input
          maxLength={INPUT_LIMITS.title}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={isReadOnly}
          placeholder={t(titlePlaceholderKey)}
          aria-label={t("notesPage.labelTitle")}
          className="min-w-0 flex-1 border-0 bg-transparent font-heading text-base font-semibold text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground/60 focus:outline-none focus:ring-0 disabled:cursor-not-allowed disabled:opacity-60"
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
          disabled={isSaving || isReadOnly}
          aria-busy={isSaving}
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
          {t("notesPage.labelClass")}
        </span>
        {scopedClassId ? (
          <input
            type="text"
            value={resolvedScopedClassName}
            disabled
            aria-label={t("notesPage.labelClass")}
            className="h-7 cursor-not-allowed rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground opacity-75"
          />
        ) : (
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            disabled={isReadOnly}
            aria-label={t("notesPage.labelClass")}
            className="h-7 rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <option value="all">{t("notesPage.allClasses")}</option>
            {classes?.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        )}

        <span className="flex-none text-xs font-medium text-muted-foreground">
          {t("notesPage.labelSubject")}
        </span>
        <select
          value={selectedSubjectId}
          onChange={(e) => setSelectedSubjectId(e.target.value)}
          disabled={isReadOnly}
          aria-label={t("notesPage.labelSubject")}
          className="h-7 rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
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
        placeholder={t(contentPlaceholderKey)}
        maxLength={INPUT_LIMITS.noteContent}
        isDark={isDark}
        autoFocus
        disabled={isReadOnly || isSaving}
        enableQuizTemplate={enableQuizTemplate}
        {...imageInsert.editorImageProps}
      />

      {/* ── Optional Quiz Format Guide Hint ── */}
      {showQuizFormatHint && (
        <div className="flex-none border-t border-primary/20 bg-primary/5 px-4 py-1.5 text-xs leading-relaxed text-primary dark:border-primary/25 dark:bg-primary/10">
          <span className="font-semibold">{t("evaluationsPage.quizFormatTitle")} </span>
          {t("evaluationsPage.quizFormatUse")}{" "}
          <code className="rounded bg-primary/10 px-1 font-mono">{t("evaluationsPage.quizFormatQuestionExample")}</code>{" "}
          {t("evaluationsPage.quizFormatQuestion")}
          <code className="ml-1 rounded bg-primary/10 px-1 font-mono">{t("evaluationsPage.quizFormatOptionExample")}</code>{" "}
          {t("evaluationsPage.quizFormatOption")}
          <code className="ml-1 rounded bg-primary/10 px-1 font-mono">[*]</code> {t("evaluationsPage.quizFormatCorrect")}
        </div>
      )}

      {/* ── Status bar ── */}
      <footer className="flex flex-none items-center justify-between gap-4 border-t border-border bg-card/90 px-4 py-1.5 backdrop-blur-sm">
        <div className="hidden items-center gap-1.5 text-[11px] text-muted-foreground md:flex">
          <PlusCircle className="size-3.5 opacity-70" aria-hidden="true" />
          <span>{t("documentEditor.insertFooterHint")}</span>
        </div>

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
