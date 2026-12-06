import { useState } from "react";
import { useNavigate } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { BookOpen, Eye, Pencil, Plus, Presentation, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { id as localeId, enUS as localeEn } from "date-fns/locale";
import { toast } from "sonner";

import { db } from "@/db/database";
import { deleteNote } from "./api";
import { useNotesFilter } from "./hooks/useNotesFilter";
import {
  NoteDeleteDialog,
  NotesFilterBar,
  NotesFilteredEmptyState,
  NotesLoadingGrid,
} from "./components/NotesHubShared";
import { useTranslation } from "@/hooks/useTranslation";
import { NoteService } from "@/services/NoteService";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SimpleTooltip } from "@/components/ui/simple-tooltip";

export function MaterialsView() {
  const navigate = useNavigate();
  const notes = useLiveQuery(
    () => db.notes.where("type").equals("materi").reverse().sortBy("createdAt"),
    [],
  );
  const classes = useLiveQuery(() => db.classes.toArray());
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
  } = useNotesFilter(notes, { multiClass: true });

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!deletingId || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteNote(deletingId);
      setDeletingId(null);
      toast.success(t("notesPage.successDelete"));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title={t("materialsPage.title")}
        description={t("materialsPage.desc")}
        actions={
          <Button onClick={() => navigate("/materials/new")}>
            <Plus className="size-4" aria-hidden="true" />
            {t("materialsPage.btnNew")}
          </Button>
        }
      />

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
          includeGeneralClassOption
        />
      )}

      <div>
        {!notes && <NotesLoadingGrid />}

        {notes && notes.length === 0 && (
          <Card className="border-dashed py-14 text-center">
            <CardContent className="flex flex-col items-center">
              <div className="mb-4 flex size-14 items-center justify-center rounded-xl bg-muted text-primary">
                <BookOpen className="size-7" aria-hidden="true" />
              </div>
              <h3 className="font-heading text-lg font-semibold tracking-tight text-foreground">
                {t("materialsPage.emptyStateTitle")}
              </h3>
              <p className="mt-1.5 max-w-md text-sm text-muted-foreground leading-relaxed">
                {t("materialsPage.emptyStateDesc")}
              </p>
              <Button className="mt-6" onClick={() => navigate("/materials/new")}>
                <Plus className="size-4" aria-hidden="true" />
                {t("materialsPage.btnNew")}
              </Button>
            </CardContent>
          </Card>
        )}

        {notes && notes.length > 0 && filteredNotes && filteredNotes.length === 0 && (
          <NotesFilteredEmptyState onResetFilters={resetFilters} />
        )}

        {filteredNotes && filteredNotes.length > 0 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredNotes.map((note) => {
              const assignedClasses = (
                note.classIds ?? (note.classId ? [note.classId] : [])
              )
                .map((classId) => classes?.find((c) => c.id === classId))
                .filter((cls): cls is NonNullable<typeof cls> => Boolean(cls));
              const subj = note.subjectId
                ? subjects?.find((s) => s.id === note.subjectId)
                : null;

              return (
                <Card
                  key={note.id}
                  className="group flex cursor-pointer flex-col transition-colors hover:border-primary/40"
                  onClick={() => navigate(`/materials/${note.id}/view`)}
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
                      {assignedClasses.map((cls) => (
                        <Badge
                          key={cls.id}
                          variant="outline"
                          className="border-primary/25 bg-primary/5 text-primary"
                        >
                          {cls.name}
                        </Badge>
                      ))}
                      {assignedClasses.length === 0 && (
                        <Badge variant="outline">
                          {t("materialsPage.generalAccess")}
                        </Badge>
                      )}
                      {subj && <Badge variant="success">{subj.name}</Badge>}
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
                          navigate(`/materials/${note.id}/view`);
                        }}
                      >
                        <Eye className="size-3.5" aria-hidden="true" />
                        {t("notesPage.btnReadFull")}
                      </Button>
                      <Button
                        size="xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/materials/${note.id}/present`);
                        }}
                      >
                        <Presentation className="size-3.5" aria-hidden="true" />
                        {t("materialsPage.presentBtn")}
                      </Button>
                    </div>
                    <div className="flex items-center gap-1">
                      <SimpleTooltip content={t("notesPage.tooltipEdit")}>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label={t("notesPage.tooltipEdit")}
                          className="text-muted-foreground hover:text-primary"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/materials/${note.id}/edit`);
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
