import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { format } from "date-fns";
import { enUS as localeEn, id as localeId } from "date-fns/locale";
import {
  ArrowLeft,
  ClipboardCheck,
  GraduationCap,
  Plus,
  StickyNote,
  Trash2,
} from "lucide-react";

import { db } from "@/db/database";
import { useTranslation } from "@/hooks/useTranslation";
import { addStudentNote, deleteStudentNote } from "./api";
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { INPUT_LIMITS } from "@/lib/validation";

export function StudentDetailView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, language } = useTranslation();
  const currentLocale = language === "id" ? localeId : localeEn;

  const student = useLiveQuery(() => db.students.get(id || ""), [id]);
  const studentClasses = useLiveQuery(async () => {
    if (!student) return [];
    const enrollments = await db.classEnrollments
      .where("studentId")
      .equals(student.id)
      .toArray();
    return (
      await db.classes.bulkGet(enrollments.map(({ classId }) => classId))
    ).filter((cls): cls is NonNullable<typeof cls> => Boolean(cls));
  }, [student]);

  const attendances = useLiveQuery(
    () => db.attendances.where("studentId").equals(id || "").toArray(),
    [id],
  );
  const grades = useLiveQuery(
    () => db.grades.where("studentId").equals(id || "").toArray(),
    [id],
  );
  const notes = useLiveQuery(
    () => db.studentNotes.where("studentId").equals(id || "").toArray(),
    [id],
  );
  const periods = useLiveQuery(() => db.academicPeriods.toArray());

  const [newNote, setNewNote] = useState("");
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [noteToDeleteId, setNoteToDeleteId] = useState<string | null>(null);
  const [isDeletingNote, setIsDeletingNote] = useState(false);

  if (!id || student === undefined) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 pb-10">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <Card>
            <CardContent className="flex flex-col items-center space-y-3 py-8">
              <Skeleton className="size-16 rounded-full" />
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-24" />
            </CardContent>
          </Card>
          <Card className="md:col-span-2">
            <CardContent className="space-y-3 py-6">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-28 w-full" />
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (student === null) {
    return (
      <div className="py-12">
        <Card className="mx-auto max-w-md text-center">
          <CardContent className="space-y-4 py-10">
            <p className="text-sm text-muted-foreground">
              {t("studentDetail.notFound")}
            </p>
            <Button variant="outline" onClick={() => navigate(-1)}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              {t("studentDetail.backAria")}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  let hadir = 0;
  let sakit = 0;
  let izin = 0;
  let alpa = 0;
  if (attendances) {
    attendances.forEach((a) => {
      if (a.status === "hadir") hadir++;
      else if (a.status === "sakit") sakit++;
      else if (a.status === "izin") izin++;
      else if (a.status === "alpa") alpa++;
    });
  }

  const handleAddNote = async () => {
    if (!newNote.trim()) return;
    setIsSavingNote(true);
    try {
      await addStudentNote(id, newNote);
      setNewNote("");
    } finally {
      setIsSavingNote(false);
    }
  };

  const confirmDeleteNote = async () => {
    if (!noteToDeleteId) return;
    setIsDeletingNote(true);
    try {
      await deleteStudentNote(noteToDeleteId);
      setNoteToDeleteId(null);
    } finally {
      setIsDeletingNote(false);
    }
  };

  const sortedNotes = notes
    ? [...notes].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    : [];

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10 view-enter">
      <PageHeader
        title={t("studentDetail.studentProfile")}
        description={t("studentDetail.profileDesc")}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(-1)}
            aria-label={t("studentDetail.backAria")}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t("studentDetail.backAria")}
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {/* Left Column: Profile & Attendance Summary */}
        <div className="space-y-6 md:col-span-1">
          <Card>
            <CardContent className="flex flex-col items-center py-6 text-center">
              <Avatar className="mb-4 size-16">
                <AvatarFallback className="bg-primary/10 font-heading text-2xl font-semibold text-primary">
                  {student.name.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <h2 className="font-heading text-lg font-semibold text-foreground">
                {student.name}
              </h2>
              <p className="mt-0.5 font-mono text-sm text-muted-foreground tabular-nums">
                {student.nis}
              </p>
              <div className="mt-4 w-full border-t border-border pt-4">
                <div className="flex flex-wrap justify-center gap-1.5">
                  {studentClasses?.length ? (
                    studentClasses.map((cls) => (
                      <Badge key={cls.id} variant="secondary">
                        {cls.name} ·{" "}
                        {periods?.find(
                          (period) => period.id === cls.academicPeriodId,
                        )?.name ?? "-"}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {t("studentsPage.deletedClass")}
                    </span>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <ClipboardCheck
                  className="size-4 text-primary"
                  aria-hidden="true"
                />
                {t("studentDetail.tabStats")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4 md:grid-cols-2">
                <div className="rounded-lg border border-success/20 bg-success/10 p-2.5">
                  <div className="font-mono text-lg font-semibold text-success tabular-nums">
                    {hadir}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t("attendancePage.statusPresent")}
                  </div>
                </div>
                <div className="rounded-lg border border-warning/25 bg-warning/10 p-2.5">
                  <div className="font-mono text-lg font-semibold text-warning-foreground tabular-nums dark:text-warning">
                    {sakit}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t("attendancePage.statusSick")}
                  </div>
                </div>
                <div className="rounded-lg border border-primary/20 bg-primary/10 p-2.5">
                  <div className="font-mono text-lg font-semibold text-primary tabular-nums">
                    {izin}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t("attendancePage.statusExcused")}
                  </div>
                </div>
                <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-2.5">
                  <div className="font-mono text-lg font-semibold text-destructive tabular-nums">
                    {alpa}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t("attendancePage.statusAbsent")}
                  </div>
                </div>
              </div>
              <div className="rounded-lg border border-border bg-muted/50 py-2 text-center font-mono text-xs text-muted-foreground tabular-nums">
                {t("studentDetail.attendanceFormat")}: {hadir}/{sakit}/{izin}/
                {alpa}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Grades & Notes */}
        <div className="space-y-6 md:col-span-2">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <GraduationCap
                  className="size-4 text-primary"
                  aria-hidden="true"
                />
                {t("studentDetail.tabGrades")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {grades && grades.length > 0 ? (
                <div className="overflow-hidden rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("studentDetail.gradeTitle")}</TableHead>
                        <TableHead>{t("studentsPage.classLabel")}</TableHead>
                        <TableHead className="text-right">
                          {t("studentDetail.gradeScore")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {grades.map((grade) => (
                        <TableRow key={grade.id}>
                          <TableCell className="font-medium text-foreground">
                            {grade.evaluationName}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {studentClasses?.find(
                              (cls) => cls.id === grade.classId,
                            )?.name ?? "-"}
                          </TableCell>
                          <TableCell className="text-right">
                            <Badge
                              variant="secondary"
                              className="font-mono tabular-nums"
                            >
                              {grade.score}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-border bg-muted/30 py-8 text-center text-sm text-muted-foreground">
                  {t("studentDetail.gradeEmpty")}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <StickyNote
                  className="size-4 text-primary"
                  aria-hidden="true"
                />
                {t("studentDetail.noteLabel")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea
                maxLength={INPUT_LIMITS.studentNote}
                placeholder={t("studentDetail.notePlaceholder")}
                className="min-h-[84px] resize-none"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
              />
              <div className="flex justify-end">
                <Button
                  onClick={handleAddNote}
                  disabled={!newNote.trim() || isSavingNote}
                  size="sm"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  {t("common.save")}
                </Button>
              </div>

              <div className="space-y-3 pt-2">
                {sortedNotes.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border bg-muted/30 py-8 text-center text-sm text-muted-foreground">
                    {t("studentDetail.notesEmpty")}
                  </div>
                ) : (
                  sortedNotes.map((note) => (
                    <div
                      key={note.id}
                      className="flex items-start gap-4 rounded-lg border border-border bg-muted/40 p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm whitespace-pre-wrap text-foreground">
                          {note.content}
                        </p>
                        <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                          {format(note.createdAt, "d MMM yyyy, HH:mm", {
                            locale: currentLocale,
                          })}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t("studentDetail.deleteNoteAria")}
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={() => setNoteToDeleteId(note.id)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Delete Note AlertDialog */}
      <AlertDialog
        open={Boolean(noteToDeleteId)}
        onOpenChange={(open) => !open && setNoteToDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("studentDetail.confirmDeleteNoteTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("studentDetail.confirmDeleteNoteDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={confirmDeleteNote}
              disabled={isDeletingNote}
            >
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
