import { useState } from "react";
import { useNavigate } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  CircleHelp,
  ClipboardList,
  Eye,
  Pencil,
  Play,
  Plus,
  Trash2,
} from "lucide-react";
import { format } from "date-fns";
import { id as localeId, enUS as localeEn } from "date-fns/locale";
import { toast } from "sonner";

import { db } from "@/db/database";
import { deleteNote, getNotes, getNotesByClass } from "../api";
import { useNotesFilter } from "../hooks/useNotesFilter";
import {
  NoteDeleteDialog,
  NotesFilterBar,
  NotesFilteredEmptyState,
  NotesLoadingGrid,
} from "./NotesHubShared";
import { PageHeader } from "@/components/shared/PageHeader";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import { ContentZoomControls } from "@/components/ui/ContentZoomControls";
import { useContentZoom } from "@/hooks/useContentZoom";
import { hasQuizContent, countQuizQuestions } from "@/lib/quizParser";
import { useTranslation } from "@/hooks/useTranslation";
import { NoteService } from "@/services/NoteService";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SimpleTooltip } from "@/components/ui/simple-tooltip";
import { cn } from "@/lib/utils";

interface EvaluationsSectionProps {
  /** When set, scopes displayed evaluations and new/edited evaluations strictly to this class. */
  classId?: string;
  /** Optional display name of the scoped class so the editor can prefill immediately without waiting on IndexedDB. */
  scopedClassName?: string;
  /** When true, disables creating, editing, and deleting evaluations (e.g. archived class). */
  readOnly?: boolean;
  /** When true, renders a compact tab-friendly layout instead of a full page header. */
  embedded?: boolean;
}

export function EvaluationsSection({
  classId,
  scopedClassName,
  readOnly = false,
  embedded = false,
}: EvaluationsSectionProps) {
  const navigate = useNavigate();
  const notes = useLiveQuery(
    () => (classId ? getNotesByClass(classId, "evaluasi") : getNotes("evaluasi")),
    [classId],
  );
  const classes = useLiveQuery(() =>
    db.classes.filter((cls) => !cls.archivedAt).toArray(),
  );
  const scopedClass = useLiveQuery(
    () => (classId ? db.classes.get(classId) : undefined),
    [classId],
  );
  const subjects = useLiveQuery(() => db.subjects.toArray());

  const { t, language } = useTranslation();
  const currentLocale = language === "id" ? localeId : localeEn;

  const {
    searchQuery,
    setSearchQuery,
    selectedClassId,
    setSelectedClassId,
    selectedSubjectId,
    setSelectedSubjectId,
    hasActiveFilters,
    resetFilters,
    filteredNotes,
  } = useNotesFilter(notes, { scopedClassId: classId });

  // View Dialog
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const contentZoom = useContentZoom("reader", { enabled: isViewOpen });

  // Delete AlertDialog
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const resolvedScopedClassName = scopedClassName ?? scopedClass?.name ?? "";

  const openNewEditor = () => {
    if (readOnly) return;
    const query = classId ? `?classId=${encodeURIComponent(classId)}` : "";
    navigate(`/evaluations/new${query}`, {
      state: classId ? { scopedClassName: resolvedScopedClassName } : undefined,
    });
  };

  const openEditEditor = (noteId: string) => {
    if (readOnly) return;
    setIsViewOpen(false);
    const query = classId ? `?classId=${encodeURIComponent(classId)}` : "";
    navigate(`/evaluations/${noteId}/edit${query}`, {
      state: classId ? { scopedClassName: resolvedScopedClassName } : undefined,
    });
  };

  const openViewDialog = (noteId: string) => {
    setViewingId(noteId);
    setIsViewOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (readOnly || !deletingId || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteNote(deletingId);
      if (viewingId === deletingId) {
        setIsViewOpen(false);
        setViewingId(null);
      }
      setDeletingId(null);
      toast.success(t("notesPage.successDelete"));
    } finally {
      setIsDeleting(false);
    }
  };

  const resolveClassName = (noteClassId?: string) => {
    if (!noteClassId) return null;
    if (classId && noteClassId === classId && resolvedScopedClassName) {
      return resolvedScopedClassName;
    }
    return classes?.find((c) => c.id === noteClassId)?.name ?? null;
  };

  const viewingNote = notes?.find((n) => n.id === viewingId);
  const viewingClsName = resolveClassName(viewingNote?.classId);
  const viewingSubj = viewingNote?.subjectId
    ? subjects?.find((s) => s.id === viewingNote.subjectId)
    : null;
  const viewingQuizCount = viewingNote ? countQuizQuestions(viewingNote.content) : 0;

  return (
    <div className={cn("space-y-6", !embedded && "pb-8")}>
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <ClipboardList className="size-4 text-primary" aria-hidden="true" />
            {t("classDetail.tabEvaluations")}
          </h3>
          <Button size="sm" onClick={openNewEditor} disabled={readOnly}>
            <Plus className="size-4" aria-hidden="true" />
            {t("evaluationsPage.btnNew")}
          </Button>
        </div>
      ) : (
        <PageHeader
          title={t("evaluationsPage.title")}
          description={t("evaluationsPage.desc")}
          actions={
            <Button onClick={openNewEditor} disabled={readOnly}>
              <Plus className="size-4" aria-hidden="true" />
              {t("evaluationsPage.btnNew")}
            </Button>
          }
        />
      )}

      {notes && notes.length > 0 && (
        <NotesFilterBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          selectedClassId={selectedClassId}
          onClassChange={setSelectedClassId}
          selectedSubjectId={selectedSubjectId}
          onSubjectChange={setSelectedSubjectId}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={resetFilters}
          classes={classes}
          subjects={subjects}
          hideClassFilter={Boolean(classId)}
        />
      )}

      {/* View Dialog */}
      <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
        <DialogContent className="flex max-h-[90vh] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
          <DialogHeader className="border-b border-border bg-muted/40 px-6 py-5">
            <DialogTitle className="font-heading text-xl font-semibold tracking-tight text-foreground">
              {viewingNote?.title}
            </DialogTitle>
            {viewingNote && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary" className="tabular-nums">
                    {format(viewingNote.createdAt, "d MMMM yyyy", {
                      locale: currentLocale,
                    })}
                  </Badge>
                  {viewingClsName && (
                    <Badge
                      variant="outline"
                      className="border-primary/25 bg-primary/5 text-primary"
                    >
                      {viewingClsName}
                    </Badge>
                  )}
                  {viewingSubj && <Badge variant="success">{viewingSubj.name}</Badge>}
                  {viewingQuizCount > 0 && (
                    <Badge variant="default" className="tabular-nums">
                      <CircleHelp className="size-3" aria-hidden="true" />
                      {t("quizView.badgeInteractive")} -{" "}
                      {t("quizView.badgeNQuestions", { n: viewingQuizCount })}
                    </Badge>
                  )}
                </div>
                <ContentZoomControls controller={contentZoom} variant="surface" />
              </div>
            )}
          </DialogHeader>
          <div className="flex-1 overflow-y-auto bg-background px-6 py-6">
            <div
              data-testid="evaluation-content-viewport"
              data-content-zoom={contentZoom.zoom}
              style={contentZoom.viewportStyle}
              className="content-zoom-viewport prose prose-neutral dark:prose-invert md:prose-base max-w-none markdown-body"
            >
              <MarkdownRenderer>{viewingNote?.content || ""}</MarkdownRenderer>
            </div>
          </div>
          <DialogFooter className="m-0 flex items-center justify-between border-t border-border bg-muted/40 px-6 py-4 sm:justify-between">
            {!readOnly ? (
              <Button
                variant="ghost"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => viewingNote && setDeletingId(viewingNote.id)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                {t("notesPage.btnDelete")}
              </Button>
            ) : (
              <div />
            )}
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setIsViewOpen(false)}>
                {t("notesPage.btnClose")}
              </Button>
              {!readOnly && (
                <Button
                  variant="ghost"
                  onClick={() => viewingNote && openEditEditor(viewingNote.id)}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                  {t("notesPage.btnEdit")}
                </Button>
              )}
              {viewingQuizCount > 0 && (
                <Button
                  onClick={() => {
                    setIsViewOpen(false);
                    navigate(`/evaluations/${viewingNote?.id}/quiz`);
                  }}
                >
                  <Play className="size-4" aria-hidden="true" />
                  {t("quizView.startQuiz")}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Notes Grid */}
      <div className="w-full">
        {!notes && <NotesLoadingGrid />}

        {notes && notes.length === 0 && (
          <Card className="border-dashed py-14 text-center">
            <CardContent className="flex flex-col items-center">
              <div className="mb-4 flex size-14 items-center justify-center rounded-xl bg-muted text-primary">
                <CircleHelp className="size-7" aria-hidden="true" />
              </div>
              <h3 className="font-heading text-lg font-semibold tracking-tight text-foreground">
                {embedded
                  ? t("classDetail.emptyEvaluations")
                  : t("evaluationsPage.emptyStateTitle")}
              </h3>
              <p className="mt-1.5 max-w-md text-sm text-muted-foreground leading-relaxed">
                {embedded
                  ? t("classDetail.createEvaluationPrompt")
                  : t("evaluationsPage.emptyStateDesc")}
              </p>
              {embedded && !readOnly && (
                <Button className="mt-6" onClick={openNewEditor}>
                  <Plus className="size-4" aria-hidden="true" />
                  {t("evaluationsPage.btnNew")}
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        {notes && notes.length > 0 && filteredNotes && filteredNotes.length === 0 && (
          <NotesFilteredEmptyState onResetFilters={resetFilters} />
        )}

        {filteredNotes && filteredNotes.length > 0 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredNotes.map((note) => {
              const clsName = resolveClassName(note.classId);
              const subj = note.subjectId
                ? subjects?.find((s) => s.id === note.subjectId)
                : null;
              const isInteractive = hasQuizContent(note.content);
              const quizCount = isInteractive ? countQuizQuestions(note.content) : 0;

              return (
                <Card
                  key={note.id}
                  className="group flex cursor-pointer flex-col transition-colors hover:border-primary/40"
                  onClick={() => openViewDialog(note.id)}
                >
                  <CardHeader className="pb-2">
                    <CardTitle className="line-clamp-2 text-base leading-snug transition-colors group-hover:text-primary">
                      {note.title}
                    </CardTitle>
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      <Badge variant="secondary" className="tabular-nums">
                        {format(note.createdAt, "d MMM yyyy", {
                          locale: currentLocale,
                        })}
                      </Badge>
                      {!classId && clsName && (
                        <Badge
                          variant="outline"
                          className="border-primary/25 bg-primary/5 text-primary"
                        >
                          {clsName}
                        </Badge>
                      )}
                      {subj && <Badge variant="success">{subj.name}</Badge>}
                      {isInteractive && quizCount > 0 && (
                        <Badge variant="default" className="tabular-nums">
                          <CircleHelp className="size-3" aria-hidden="true" />
                          {quizCount} {t("quizView.question")}
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="flex-1">
                    <p className="line-clamp-4 text-sm text-muted-foreground leading-relaxed">
                      {NoteService.getExcerpt(note.content, 200)}
                    </p>
                  </CardContent>
                  <CardFooter className="justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="xs"
                        className="text-primary hover:bg-primary/10 hover:text-primary"
                        onClick={(e) => {
                          e.stopPropagation();
                          openViewDialog(note.id);
                        }}
                      >
                        <Eye className="size-3.5" aria-hidden="true" />
                        {t("notesPage.btnReadFull")}
                      </Button>
                      {isInteractive && quizCount > 0 && (
                        <Button
                          size="xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/evaluations/${note.id}/quiz`);
                          }}
                        >
                          <Play className="size-3.5" aria-hidden="true" />
                          {t("quizView.startQuiz")}
                        </Button>
                      )}
                    </div>
                    {!readOnly && (
                      <div className="flex items-center gap-1">
                        <SimpleTooltip content={t("notesPage.tooltipEdit")}>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label={t("notesPage.tooltipEdit")}
                            className="text-muted-foreground hover:text-primary"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditEditor(note.id);
                            }}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content={t("notesPage.tooltipDelete")}>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label={t("notesPage.tooltipDelete")}
                            className="text-muted-foreground hover:text-destructive"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletingId(note.id);
                            }}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </Button>
                        </SimpleTooltip>
                      </div>
                    )}
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <NoteDeleteDialog
        open={deletingId !== null}
        isDeleting={isDeleting}
        onOpenChange={(open) => {
          if (!open) setDeletingId(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
