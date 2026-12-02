import { useState } from "react";
import { useNavigate } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db/database";
import { deleteNote, getNotes, getNotesByClass } from "../api";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import { ContentZoomControls } from "@/components/ui/ContentZoomControls";
import { useContentZoom } from "@/hooks/useContentZoom";
import { hasQuizContent, countQuizQuestions } from "@/lib/quizParser";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { SimpleTooltip } from "@/components/ui/simple-tooltip";
import { toast } from "sonner";
import { format } from "date-fns";
import { id as localeId, enUS as localeEn } from "date-fns/locale";
import { useTranslation } from "@/hooks/useTranslation";
import { NoteService } from "@/services/NoteService";
import { Icon } from "@/components/ui/icon";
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
    [classId]
  );
  const classes = useLiveQuery(() => db.classes.filter((cls) => !cls.archivedAt).toArray());
  const scopedClass = useLiveQuery(() => (classId ? db.classes.get(classId) : undefined), [classId]);
  const subjects = useLiveQuery(() => db.subjects.toArray());

  const { t, language } = useTranslation();
  const currentLocale = language === "id" ? localeId : localeEn;

  // View Dialog
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const contentZoom = useContentZoom("reader", { enabled: isViewOpen });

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

  const handleDelete = async (id: string) => {
    if (readOnly) return;
    if (confirm(t("notesPage.confirmDelete"))) {
      await deleteNote(id);
      setIsViewOpen(false);
      toast.success(t("notesPage.successDelete"));
    }
  };

  const resolveClassName = (noteClassId?: string) => {
    if (!noteClassId) return null;
    if (classId && noteClassId === classId && resolvedScopedClassName) return resolvedScopedClassName;
    return classes?.find((c) => c.id === noteClassId)?.name ?? null;
  };

  const viewingNote = notes?.find((n) => n.id === viewingId);
  const viewingClsName = resolveClassName(viewingNote?.classId);
  const viewingSubj = viewingNote?.subjectId ? subjects?.find((s) => s.id === viewingNote.subjectId) : null;
  const viewingQuizCount = viewingNote ? countQuizQuestions(viewingNote.content) : 0;

  return (
    <div className={cn("space-y-6", !embedded && "view-enter pb-8")}>
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h3 className="text-sm font-bold uppercase tracking-wider text-gray-400 flex items-center gap-2">
            <Icon name="analytics" className="w-5 h-5 text-primary" /> {t("classDetail.tabEvaluations")}
          </h3>
          <Button onClick={openNewEditor} disabled={readOnly} className="shadow-lg shadow-primary/20">
            <Icon name="add" className="w-4 h-4 mr-2" />
            {t("evaluationsPage.btnNew")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="page-title">{t("evaluationsPage.title")}</h1>
            <p className="page-description">{t("evaluationsPage.desc")}</p>
          </div>
          <Button size="lg" onClick={openNewEditor} disabled={readOnly} className="shadow-lg shadow-primary/20">
            <Icon name="add" className="w-5 h-5 mr-2" />
            {t("evaluationsPage.btnNew")}
          </Button>
        </div>
      )}

      {/* View Dialog */}
      <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
        <DialogContent className="sm:max-w-4xl w-full max-h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="px-8 py-6 border-b bg-gray-50 dark:bg-gray-900">
            <DialogTitle className="text-2xl font-bold tracking-tight text-text dark:text-white leading-relaxed">
              {viewingNote?.title}
            </DialogTitle>
            {viewingNote && (
              <div className="flex flex-wrap gap-2 mt-4 items-center">
                <div className="text-xs font-bold uppercase tracking-wider text-gray-400 bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-full">
                  {format(viewingNote.createdAt, "d MMMM yyyy", { locale: currentLocale })}
                </div>
                {viewingClsName && (
                  <div className="text-xs font-bold uppercase tracking-wider text-primary bg-primary/10 px-3 py-1 rounded-full">
                    {viewingClsName}
                  </div>
                )}
                {viewingSubj && (
                  <div className="text-xs font-bold uppercase tracking-wider text-success bg-success/10 px-3 py-1 rounded-full">
                    {viewingSubj.name}
                  </div>
                )}
                {viewingQuizCount > 0 && (
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white bg-primary px-3 py-1 rounded-full">
                    <Icon name="quiz" className="w-3 h-3" />
                    {t("quizView.badgeInteractive")} - {t("quizView.badgeNQuestions", { n: viewingQuizCount })}
                  </div>
                )}
                <ContentZoomControls
                  controller={contentZoom}
                  variant="surface"
                  className="ml-auto"
                />
              </div>
            )}
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-8 py-8 bg-white dark:bg-gray-800">
            <div
              data-testid="evaluation-content-viewport"
              data-content-zoom={contentZoom.zoom}
              style={contentZoom.viewportStyle}
              className="content-zoom-viewport prose prose-slate dark:prose-invert md:prose-base max-w-none markdown-body"
            >
              <MarkdownRenderer>{viewingNote?.content || ""}</MarkdownRenderer>
            </div>
          </div>
          <DialogFooter className="px-8 py-4 border-t bg-gray-50 dark:bg-gray-900 flex justify-between items-center sm:justify-between m-0 -mx-0 -mb-0">
            {!readOnly ? (
              <Button
                variant="ghost"
                className="text-danger hover:text-danger-hover hover:bg-danger/10"
                onClick={() => viewingNote && handleDelete(viewingNote.id)}
              >
                <Icon name="delete" className="w-5 h-5 mr-2" /> {t("notesPage.btnDelete")}
              </Button>
            ) : (
              <div />
            )}
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setIsViewOpen(false)}>
                {t("notesPage.btnClose")}
              </Button>
              {!readOnly && (
                <Button variant="ghost" onClick={() => viewingNote && openEditEditor(viewingNote.id)}>
                  <Icon name="edit" className="w-5 h-5 mr-2" /> {t("notesPage.btnEdit")}
                </Button>
              )}
              {viewingQuizCount > 0 && (
                <Button
                  className="shadow-lg shadow-primary/20"
                  onClick={() => {
                    setIsViewOpen(false);
                    navigate(`/evaluations/${viewingNote?.id}/quiz`);
                  }}
                >
                  <Icon name="play_circle" className="w-5 h-5 mr-2" />
                  {t("quizView.startQuiz")}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Notes Grid */}
      <div className={cn("w-full", !embedded && "mt-4")}>
        {!notes && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="panel h-64 animate-pulse" />
            ))}
          </div>
        )}

        {notes && notes.length === 0 && (
          <div className="panel py-20 text-center border-dashed">
            <div className="w-24 h-24 bg-gray-50 dark:bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-6">
              <Icon name="quiz" className="text-[48px] text-primary" />
            </div>
            <h3 className="text-2xl font-bold text-text dark:text-white tracking-tight mb-3">
              {embedded ? t("classDetail.emptyEvaluations") : t("evaluationsPage.emptyStateTitle")}
            </h3>
            <p className="text-gray-500 dark:text-gray-400 max-w-md mx-auto leading-relaxed">
              {embedded ? t("classDetail.createEvaluationPrompt") : t("evaluationsPage.emptyStateDesc")}
            </p>
            {embedded && !readOnly && (
              <Button className="mt-6 shadow-md shadow-primary/10" onClick={openNewEditor}>
                <Icon name="add" className="w-4 h-4 mr-2" />
                {t("evaluationsPage.btnNew")}
              </Button>
            )}
          </div>
        )}

        {notes && notes.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {notes.map((note) => {
              const clsName = resolveClassName(note.classId);
              const subj = note.subjectId ? subjects?.find((s) => s.id === note.subjectId) : null;
              const isInteractive = hasQuizContent(note.content);
              const quizCount = isInteractive ? countQuizQuestions(note.content) : 0;

              return (
                <Card
                  key={note.id}
                  className="group cursor-pointer hover:border-primary/30 flex flex-col"
                  onClick={() => openViewDialog(note.id)}
                >
                  <CardHeader className="pb-3">
                    <div className="flex justify-between items-start gap-4">
                      <CardTitle className="text-lg font-bold leading-tight line-clamp-2 group-hover:text-primary transition-colors">
                        {note.title}
                      </CardTitle>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded-full">
                        {format(note.createdAt, "d MMM yyyy", { locale: currentLocale })}
                      </div>
                      {!classId && clsName && (
                        <div className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-2 py-1 rounded-full">
                          {clsName}
                        </div>
                      )}
                      {subj && (
                        <div className="text-[10px] font-bold uppercase tracking-wider text-success bg-success/10 px-2 py-1 rounded-full">
                          {subj.name}
                        </div>
                      )}
                      {isInteractive && quizCount > 0 && (
                        <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white bg-primary px-2 py-1 rounded-full">
                          <Icon name="quiz" className="w-2.5 h-2.5" />
                          {quizCount} {t("quizView.question")}
                        </div>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="flex-1 relative pb-10">
                    <div className="text-sm text-gray-500 dark:text-gray-400 line-clamp-4 leading-relaxed">
                      {NoteService.getExcerpt(note.content, 200)}
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-white dark:from-gray-800 to-transparent pointer-events-none" />
                  </CardContent>
                  <CardFooter className="pt-4 border-t border-gray-100 dark:border-gray-700 flex justify-between gap-2">
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="xs"
                        className="text-primary hover:text-primary-hover hover:bg-primary/10"
                        onClick={(e) => {
                          e.stopPropagation();
                          openViewDialog(note.id);
                        }}
                      >
                        <Icon name="visibility" className="w-4 h-4 mr-1.5" />
                        {t("notesPage.btnReadFull")}
                      </Button>
                      {isInteractive && quizCount > 0 && (
                        <Button
                          size="xs"
                          className="shadow-sm shadow-primary/20"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/evaluations/${note.id}/quiz`);
                          }}
                        >
                          <Icon name="play_arrow" className="w-4 h-4 mr-1" />
                          {t("quizView.startQuiz")}
                        </Button>
                      )}
                    </div>
                    {!readOnly && (
                      <div className="flex gap-1">
                        <SimpleTooltip content={t("notesPage.tooltipEdit")}>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label={t("notesPage.tooltipEdit")}
                            className="text-gray-400 group-hover:text-primary"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditEditor(note.id);
                            }}
                          >
                            <Icon name="edit" className="w-4 h-4" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content={t("notesPage.tooltipDelete")}>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label={t("notesPage.tooltipDelete")}
                            className="text-gray-400 hover:text-danger"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(note.id);
                            }}
                          >
                            <Icon name="delete" className="w-4 h-4" />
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
    </div>
  );
}
