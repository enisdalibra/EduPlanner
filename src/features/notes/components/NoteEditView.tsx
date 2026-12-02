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
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";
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

  // ── Theme tokens ─────────────────────────────────────────────────────────────
  const bg        = isDark ? "bg-gray-950" : "bg-white";
  const text      = isDark ? "text-white" : "text-gray-900";
  const textMuted = isDark ? "text-white/40" : "text-gray-400";
  const border    = isDark ? "border-white/10" : "border-gray-200";
  const toolbarBg = isDark ? "bg-gray-900 border-white/10" : "bg-gray-50 border-gray-200";
  const selectBg  = isDark ? "bg-gray-900 border-white/10 text-white" : "bg-white border-gray-200 text-gray-900";
  const btnGhost  = isDark ? "text-white/60 hover:text-white hover:bg-white/10" : "text-gray-500 hover:text-gray-800 hover:bg-gray-100";
  const btnSave   = isSaving || isReadOnly
    ? "bg-primary/60 text-white cursor-not-allowed"
    : "bg-primary hover:bg-primary/90 text-white shadow-sm shadow-primary/30";
  const statusBg  = isDark ? "bg-gray-900/80 border-white/10" : "bg-gray-50/90 border-gray-100";

  const wordCount = countWords(content);

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (!initialized) {
    return (
      <div className={cn("min-h-screen flex items-center justify-center", bg)}>
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className={cn("h-screen flex flex-col overflow-hidden", bg, text)}>

      {/* ── Header bar (UI Chrome) ── */}
      <header className={cn("flex-none flex items-center gap-3 px-4 py-2.5 border-b", toolbarBg)}>
        {/* Back */}
        <button
          type="button"
          onClick={() => navigate(backPath)}
          className={cn("flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium transition-all", btnGhost)}
          title={t("materialsPage.backShortcut")}
          aria-label={t("materialsPage.backShortcut")}
        >
          <Icon name="arrow_back" className="w-4 h-4" />
          <span className="hidden sm:inline">{t(backLabelKey)}</span>
        </button>

        <div className={cn("w-px h-5 flex-none", isDark ? "bg-white/10" : "bg-gray-200")} />

        {/* Title input — takes remaining space */}
        <input
          maxLength={INPUT_LIMITS.title}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={isReadOnly}
          placeholder={t(titlePlaceholderKey)}
          aria-label={t("notesPage.labelTitle")}
          className={cn(
            "flex-1 min-w-0 bg-transparent border-0 outline-none focus:outline-none focus:ring-0 font-semibold text-base",
            text,
            "placeholder:font-normal",
            isDark ? "placeholder:text-white/25" : "placeholder:text-gray-300"
          )}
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
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || isReadOnly}
          aria-busy={isSaving}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all flex-none",
            btnSave
          )}
          title={t("materialsPage.saveShortcut")}
          aria-label={isSaving ? t("materialsPage.saving") : t("notesPage.btnSave")}
        >
          <Icon name={isSaving ? "sync" : "save"} className={cn("w-4 h-4", isSaving && "animate-spin")} />
          <span className="hidden sm:inline">
            {isSaving ? t("materialsPage.saving") : t("notesPage.btnSave")}
          </span>
        </button>
      </header>

      {/* ── Metadata bar ── */}
      <div className={cn("flex-none flex flex-wrap items-center gap-3 px-4 py-2 border-b", border, isDark ? "bg-gray-900/50" : "bg-gray-50/80")}>
        <span className={cn("text-xs font-medium flex-none", textMuted)}>
          {t("notesPage.labelClass")}
        </span>
        {scopedClassId ? (
          <input
            type="text"
            value={resolvedScopedClassName}
            disabled
            aria-label={t("notesPage.labelClass")}
            className={cn(
              "text-xs border rounded-lg px-2 py-1 opacity-75 cursor-not-allowed",
              selectBg
            )}
          />
        ) : (
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            disabled={isReadOnly}
            aria-label={t("notesPage.labelClass")}
            className={cn(
              "text-xs border rounded-lg px-2 py-1 outline-none focus:ring-1 focus:ring-primary/50 transition-all",
              selectBg
            )}
          >
            <option value="all">{t("notesPage.allClasses")}</option>
            {classes?.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        )}

        <span className={cn("text-xs font-medium flex-none", textMuted)}>
          {t("notesPage.labelSubject")}
        </span>
        <select
          value={selectedSubjectId}
          onChange={(e) => setSelectedSubjectId(e.target.value)}
          disabled={isReadOnly}
          aria-label={t("notesPage.labelSubject")}
          className={cn(
            "text-xs border rounded-lg px-2 py-1 outline-none focus:ring-1 focus:ring-primary/50 transition-all",
            selectBg
          )}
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
        <div
          className={cn(
            "flex-none px-4 py-1.5 border-t text-xs leading-relaxed",
            isDark
              ? "bg-primary/10 border-primary/25 text-primary"
              : "bg-primary/5 border-primary/20 text-primary"
          )}
        >
          <span className="font-bold">{t("evaluationsPage.quizFormatTitle")} </span>
          {t("evaluationsPage.quizFormatUse")}{" "}
          <code className="bg-primary/10 px-1 rounded font-mono">{t("evaluationsPage.quizFormatQuestionExample")}</code>{" "}
          {t("evaluationsPage.quizFormatQuestion")}
          <code className="bg-primary/10 px-1 rounded font-mono ml-1">{t("evaluationsPage.quizFormatOptionExample")}</code>{" "}
          {t("evaluationsPage.quizFormatOption")}
          <code className="bg-primary/10 px-1 rounded font-mono ml-1">[*]</code> {t("evaluationsPage.quizFormatCorrect")}
        </div>
      )}

      {/* ── Status bar ── */}
      <footer className={cn(
        "flex-none flex items-center justify-between gap-4 px-4 py-1.5 border-t backdrop-blur-sm",
        statusBg
      )}>
        <div className={cn("text-[11px] hidden md:flex items-center gap-1.5", textMuted)}>
          <Icon name="add_circle" className="w-3.5 h-3.5 opacity-70" />
          <span>{t("documentEditor.insertFooterHint")}</span>
        </div>

        <div className={cn("flex items-center gap-4 text-[10px] ml-auto", textMuted)}>
          <span className="hidden sm:inline opacity-60">{t("materialsPage.shortcutsHint")}</span>
          <span className="font-mono tabular-nums">
            {wordCount.toLocaleString()} {t("materialsPage.words")}
          </span>
        </div>
      </footer>
    </div>
  );
}
