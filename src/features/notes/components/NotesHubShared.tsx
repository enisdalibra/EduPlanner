import { RotateCcw, Search, SearchX } from "lucide-react";

import { useTranslation } from "@/hooks/useTranslation";
import type { Class, Subject } from "@/db/database";
import {
  ALL_FILTER,
  GENERAL_CLASS_FILTER,
  type ClassFilterValue,
  type SubjectFilterValue,
} from "../hooks/useNotesFilter";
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
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

interface NotesFilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedClassId: ClassFilterValue;
  onClassChange: (value: ClassFilterValue) => void;
  selectedSubjectId: SubjectFilterValue;
  onSubjectChange: (value: SubjectFilterValue) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  classes?: Class[];
  subjects?: Subject[];
  hideClassFilter?: boolean;
  includeGeneralClassOption?: boolean;
}

export function NotesFilterBar({
  searchQuery,
  onSearchChange,
  selectedClassId,
  onClassChange,
  selectedSubjectId,
  onSubjectChange,
  hasActiveFilters,
  onResetFilters,
  classes,
  subjects,
  hideClassFilter = false,
  includeGeneralClassOption = false,
}: NotesFilterBarProps) {
  const { t } = useTranslation();

  const resolveClassLabel = (value: string | null) => {
    if (!value || value === ALL_FILTER) return t("notesPage.filterAllClasses");
    if (includeGeneralClassOption && value === GENERAL_CLASS_FILTER) {
      return t("materialsPage.generalAccess");
    }
    return (
      classes?.find((cls) => cls.id === value)?.name ??
      t("notesPage.filterAllClasses")
    );
  };

  const resolveSubjectLabel = (value: string | null) => {
    if (!value || value === ALL_FILTER) return t("notesPage.filterAllSubjects");
    return (
      subjects?.find((subj) => subj.id === value)?.name ??
      t("notesPage.filterAllSubjects")
    );
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t("notesPage.searchPlaceholder")}
          aria-label={t("notesPage.searchPlaceholder")}
          className="pl-9"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!hideClassFilter && (
          <Select
            value={selectedClassId}
            onValueChange={(value) => onClassChange(value ?? ALL_FILTER)}
          >
            <SelectTrigger
              className="w-full sm:w-44"
              aria-label={t("notesPage.filterAllClasses")}
            >
              <SelectValue>{resolveClassLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>
                {t("notesPage.filterAllClasses")}
              </SelectItem>
              {includeGeneralClassOption && (
                <SelectItem value={GENERAL_CLASS_FILTER}>
                  {t("materialsPage.generalAccess")}
                </SelectItem>
              )}
              {classes?.map((cls) => (
                <SelectItem key={cls.id} value={cls.id}>
                  {cls.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Select
          value={selectedSubjectId}
          onValueChange={(value) => onSubjectChange(value ?? ALL_FILTER)}
        >
          <SelectTrigger
            className="w-full sm:w-44"
            aria-label={t("notesPage.filterAllSubjects")}
          >
            <SelectValue>{resolveSubjectLabel}</SelectValue>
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
          <Button variant="ghost" size="sm" onClick={onResetFilters}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            {t("notesPage.resetFilters")}
          </Button>
        )}
      </div>
    </div>
  );
}

export function NotesLoadingGrid() {
  return (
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
  );
}

export function NotesFilteredEmptyState({
  onResetFilters,
}: {
  onResetFilters: () => void;
}) {
  const { t } = useTranslation();

  return (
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
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          onClick={onResetFilters}
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          {t("notesPage.resetFilters")}
        </Button>
      </CardContent>
    </Card>
  );
}

interface NoteDeleteDialogProps {
  open: boolean;
  isDeleting: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function NoteDeleteDialog({
  open,
  isDeleting,
  onOpenChange,
  onConfirm,
}: NoteDeleteDialogProps) {
  const { t } = useTranslation();

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isDeleting) onOpenChange(false);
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
            onClick={onConfirm}
            disabled={isDeleting}
          >
            {t("notesPage.deleteDialogConfirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
