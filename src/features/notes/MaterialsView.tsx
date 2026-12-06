import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  BookOpen,
  Eye,
  Pencil,
  Plus,
  Presentation,
  RotateCcw,
  Search,
  SearchX,
  Trash2,
} from "lucide-react";
import { format } from "date-fns";
import { id as localeId, enUS as localeEn } from "date-fns/locale";
import { toast } from "sonner";

import { db } from "@/db/database";
import { deleteNote } from "./api";
import { useTranslation } from "@/hooks/useTranslation";
import { NoteService } from "@/services/NoteService";
import { PageHeader } from "@/components/shared/PageHeader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SimpleTooltip } from "@/components/ui/simple-tooltip";
import { Skeleton } from "@/components/ui/skeleton";

const ALL_FILTER = "__all__";
const GENERAL_CLASS_FILTER = "__general__";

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

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedClassId, setSelectedClassId] = useState(ALL_FILTER);
  const [selectedSubjectId, setSelectedSubjectId] = useState(ALL_FILTER);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    selectedClassId !== ALL_FILTER ||
    selectedSubjectId !== ALL_FILTER;

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedClassId(ALL_FILTER);
    setSelectedSubjectId(ALL_FILTER);
  };

  const filteredNotes = useMemo(() => {
    if (!notes) return undefined;
    const query = searchQuery.trim().toLowerCase();
    return notes.filter((note) => {
      if (query) {
        const titleMatch = note.title.toLowerCase().includes(query);
        const contentMatch = note.content.toLowerCase().includes(query);
        if (!titleMatch && !contentMatch) return false;
      }

      const noteClassIds = note.classIds ?? (note.classId ? [note.classId] : []);
      if (selectedClassId === GENERAL_CLASS_FILTER) {
        if (noteClassIds.length > 0) return false;
      } else if (selectedClassId !== ALL_FILTER) {
        if (!noteClassIds.includes(selectedClassId)) return false;
      }

      if (selectedSubjectId !== ALL_FILTER && note.subjectId !== selectedSubjectId) {
        return false;
      }

      return true;
    });
  }, [notes, searchQuery, selectedClassId, selectedSubjectId]);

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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("notesPage.searchPlaceholder")}
              aria-label={t("notesPage.searchPlaceholder")}
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={selectedClassId}
              onValueChange={(value) => setSelectedClassId(value ?? ALL_FILTER)}
            >
              <SelectTrigger
                className="w-full sm:w-44"
                aria-label={t("notesPage.filterAllClasses")}
              >
                <SelectValue placeholder={t("notesPage.filterAllClasses")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>
                  {t("notesPage.filterAllClasses")}
                </SelectItem>
                <SelectItem value={GENERAL_CLASS_FILTER}>
                  {t("materialsPage.generalAccess")}
                </SelectItem>
                {classes?.map((cls) => (
                  <SelectItem key={cls.id} value={cls.id}>
                    {cls.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={selectedSubjectId}
              onValueChange={(value) => setSelectedSubjectId(value ?? ALL_FILTER)}
            >
              <SelectTrigger
                className="w-full sm:w-44"
                aria-label={t("notesPage.filterAllSubjects")}
              >
                <SelectValue placeholder={t("notesPage.filterAllSubjects")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>
                  {t("notesPage.filterAllSubjects")}
                </SelectItem>
                {subjects?.map((subj) => (
                  <SelectItem key={subj.id} value={subj.id}>
                    {subj.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                {t("notesPage.resetFilters")}
              </Button>
            )}
          </div>
        </div>
      )}

      <div>
        {!notes && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card key={i}>
                <CardHeader>
                  <Skeleton className="h-5 w-3/4" />
                  <div className="flex gap-2 pt-2">
                    <Skeleton className="h-5 w-20" />
                    <Skeleton className="h-5 w-16" />
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                  <Skeleton className="h-4 w-2/3" />
                </CardContent>
                <CardFooter className="justify-between">
                  <Skeleton className="h-7 w-28" />
                  <Skeleton className="h-7 w-14" />
                </CardFooter>
              </Card>
            ))}
          </div>
        )}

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
          <Card className="border-dashed py-12 text-center">
            <CardContent className="flex flex-col items-center">
              <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <SearchX className="size-6" aria-hidden="true" />
              </div>
              <h3 className="font-heading text-base font-semibold tracking-tight text-foreground">
                {t("notesPage.filterEmptyTitle")}
              </h3>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {t("notesPage.filterEmptyDesc")}
              </p>
              <Button variant="outline" size="sm" className="mt-4" onClick={resetFilters}>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                {t("notesPage.resetFilters")}
              </Button>
            </CardContent>
          </Card>
        )}

        {filteredNotes && filteredNotes.length > 0 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredNotes.map((note) => {
              const assignedClasses = (note.classIds ?? (note.classId ? [note.classId] : []))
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
                        {format(note.createdAt, "d MMM yyyy", { locale: currentLocale })}
                      </Badge>
                      {assignedClasses.map((cls) => (
                        <Badge key={cls.id} variant="outline" className="border-primary/25 bg-primary/5 text-primary">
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

      <AlertDialog
        open={deletingId !== null}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeletingId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("notesPage.deleteDialogTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("notesPage.deleteDialogDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>
              {t("notesPage.btnCancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
            >
              {t("notesPage.deleteDialogConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
