import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { BookOpen, Plus, Search, Trash2, UserMinus, Users } from "lucide-react";
import { toast } from "sonner";

import { db, type Subject } from "@/db/database";
import {
  assignClassToSubject,
  createSubject,
  deleteSubject,
  removeStudentFromSubject,
} from "./api";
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
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SimpleTooltip } from "@/components/ui/simple-tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation } from "@/hooks/useTranslation";
import { INPUT_LIMITS } from "@/lib/validation";

export function SubjectsView() {
  const subjects = useLiveQuery(() => db.subjects.toArray());
  const classes = useLiveQuery(() =>
    db.classes.filter((cls) => !cls.archivedAt).toArray(),
  );
  const students = useLiveQuery(() => db.students.toArray());
  const enrollments = useLiveQuery(() => db.classEnrollments.toArray());

  const { t } = useTranslation();

  // Search & filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [filterClassId, setFilterClassId] = useState<string>("all");

  // Create dialog state
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState("");
  const [newSubjectDesc, setNewSubjectDesc] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  // Manage students dialog state
  const [isManageDialogOpen, setIsManageDialogOpen] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [isAssigning, setIsAssigning] = useState(false);
  const [removingStudentId, setRemovingStudentId] = useState<string | null>(
    null,
  );

  // Delete confirmation state
  const [subjectToDelete, setSubjectToDelete] = useState<Subject | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const filteredSubjects = useMemo(() => {
    if (!subjects) return [];
    const query = searchQuery.trim().toLowerCase();
    return subjects.filter((subject) => {
      if (
        filterClassId !== "all" &&
        !(subject.classIds ?? []).includes(filterClassId)
      ) {
        return false;
      }
      if (!query) return true;
      return (
        subject.name.toLowerCase().includes(query) ||
        (subject.description ?? "").toLowerCase().includes(query)
      );
    });
  }, [subjects, searchQuery, filterClassId]);

  const handleCreate = async () => {
    if (!newSubjectName.trim()) {
      toast.error(t("subjectsPage.errorEmpty"));
      return;
    }
    setIsCreating(true);
    try {
      await createSubject(newSubjectName.trim(), newSubjectDesc.trim());
      toast.success(t("subjectsPage.successAdd"));
      setIsDialogOpen(false);
      setNewSubjectName("");
      setNewSubjectDesc("");
    } catch {
      toast.error(t("subjectsPage.errorAdd"));
    } finally {
      setIsCreating(false);
    }
  };

  const confirmDelete = async () => {
    if (!subjectToDelete) return;
    setIsDeleting(true);
    try {
      await deleteSubject(subjectToDelete.id);
      toast.success(t("subjectsPage.successDelete"));
      setSubjectToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAssignClass = async () => {
    if (!selectedSubject || !selectedClassId || !students) return;

    setIsAssigning(true);
    try {
      const updatedAssigned = await assignClassToSubject(
        selectedSubject.id,
        selectedClassId,
      );
      setSelectedSubject({
        ...selectedSubject,
        classIds: [
          ...new Set([...(selectedSubject.classIds ?? []), selectedClassId]),
        ],
        assignedStudents: updatedAssigned,
      });
      setSelectedClassId("");
      toast.success(t("subjectsPage.successAssign"));
    } catch (e) {
      console.error(e);
      toast.error(t("subjectsPage.errorAssign"));
    } finally {
      setIsAssigning(false);
    }
  };

  const handleRemoveStudent = async (studentId: string) => {
    if (!selectedSubject) return;
    setRemovingStudentId(studentId);
    try {
      const updatedAssigned = await removeStudentFromSubject(
        selectedSubject.id,
        studentId,
      );
      setSelectedSubject({
        ...selectedSubject,
        assignedStudents: updatedAssigned,
      });
      toast.success(t("subjectsPage.successRemoveStudent"));
    } catch (e) {
      console.error(e);
      toast.error(t("subjectsPage.errorRemoveStudent"));
    } finally {
      setRemovingStudentId(null);
    }
  };

  const isLoading = subjects === undefined;

  return (
    <div className="space-y-6 pb-8 view-enter">
      <PageHeader
        title={t("subjectsPage.title")}
        description={t("subjectsPage.desc")}
        actions={
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger render={<Button />}>
              <Plus className="size-4" aria-hidden="true" />
              {t("subjectsPage.addSubject")}
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("subjectsPage.addDialogTitle")}</DialogTitle>
                <DialogDescription>
                  {t("subjectsPage.addDialogDesc")}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label htmlFor="subject-name">
                    {t("subjectsPage.nameLabel")}
                  </Label>
                  <Input
                    id="subject-name"
                    value={newSubjectName}
                    maxLength={INPUT_LIMITS.entityName}
                    onChange={(e) => setNewSubjectName(e.target.value)}
                    placeholder={t("subjectsPage.namePlaceholder")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="subject-desc">
                    {t("subjectsPage.descLabel")}
                  </Label>
                  <Input
                    id="subject-desc"
                    value={newSubjectDesc}
                    maxLength={INPUT_LIMITS.description}
                    onChange={(e) => setNewSubjectDesc(e.target.value)}
                    placeholder={t("subjectsPage.descPlaceholder")}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setIsDialogOpen(false)}
                >
                  {t("common.cancel")}
                </Button>
                <Button onClick={handleCreate} disabled={isCreating}>
                  {t("common.save")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      {/* Search & Filter Toolbar */}
      <Card>
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              placeholder={t("subjectsPage.searchPlaceholder")}
              className="pl-9"
              value={searchQuery}
              maxLength={INPUT_LIMITS.title}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="w-full sm:w-64">
            <Select
              value={filterClassId}
              onValueChange={(value) => {
                if (value) setFilterClassId(value);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t("subjectsPage.filterAllClasses")}>
                  {(value) =>
                    value === "all"
                      ? t("subjectsPage.filterAllClasses")
                      : classes?.find((cls) => cls.id === value)?.name ??
                        t("subjectsPage.filterAllClasses")
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("subjectsPage.filterAllClasses")}
                </SelectItem>
                {classes?.map((cls) => (
                  <SelectItem key={cls.id} value={cls.id}>
                    {cls.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Loading State */}
      {isLoading && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <Card key={item}>
              <CardHeader>
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-56" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-9 w-32" />
              </CardContent>
              <CardFooter className="justify-between">
                <Skeleton className="h-8 w-24" />
                <Skeleton className="h-8 w-20" />
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Empty State: No subjects at all */}
      {!isLoading && subjects.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <BookOpen className="size-6" aria-hidden="true" />
            </div>
            <h2 className="font-heading text-lg font-semibold text-foreground">
              {t("subjectsPage.emptyTitle")}
            </h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {t("subjectsPage.emptyDesc")}
            </p>
            <Button className="mt-6" onClick={() => setIsDialogOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              {t("subjectsPage.addFirstBtn")}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Empty State: Filtered empty */}
      {!isLoading && subjects.length > 0 && filteredSubjects.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            {t("subjectsPage.emptyFiltered")}
          </CardContent>
        </Card>
      )}

      {/* Subjects Grid */}
      {!isLoading && filteredSubjects.length > 0 && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredSubjects.map((subject) => {
            const count = (subject.assignedStudents || []).length;
            return (
              <Card key={subject.id} className="flex h-full flex-col">
                <CardHeader className="pb-2">
                  <CardTitle className="truncate text-base">
                    {subject.name}
                  </CardTitle>
                  <CardDescription className="line-clamp-2 min-h-10">
                    {subject.description || t("subjectsPage.noDesc")}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex-1 pb-3">
                  <div className="inline-flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-1.5 text-sm font-medium text-foreground tabular-nums">
                    <Users
                      className="size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span>{t("subjectsPage.studentsCount", { count })}</span>
                  </div>
                </CardContent>
                <CardFooter className="flex justify-between border-t border-border pt-3">
                  <SimpleTooltip
                    content={t("subjectsPage.tooltipManageStudents")}
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedSubject(subject);
                        setIsManageDialogOpen(true);
                      }}
                    >
                      <Users className="size-3.5" aria-hidden="true" />
                      {t("subjectsPage.manageStudents")}
                    </Button>
                  </SimpleTooltip>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => setSubjectToDelete(subject)}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    {t("common.delete")}
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Delete Subject AlertDialog */}
      <AlertDialog
        open={Boolean(subjectToDelete)}
        onOpenChange={(open) => !open && setSubjectToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("subjectsPage.confirmDeleteTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("subjectsPage.confirmDelete")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={confirmDelete}
              disabled={isDeleting}
            >
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Manage Students Dialog */}
      <Dialog open={isManageDialogOpen} onOpenChange={setIsManageDialogOpen}>
        <DialogContent className="flex h-[80vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[500px]">
          <DialogHeader className="shrink-0 border-b border-border p-6 pb-4">
            <DialogTitle>{selectedSubject?.name}</DialogTitle>
            <DialogDescription>
              {t("subjectsPage.manageStudents")}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-6 overflow-y-auto bg-muted/30 p-6">
            {/* Assign Class Section */}
            <div className="space-y-2.5">
              <Label htmlFor="assign-subject-class">
                {t("subjectsPage.assignClass")}
              </Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Select
                  value={selectedClassId}
                  onValueChange={(value) => {
                    if (value) setSelectedClassId(value);
                  }}
                >
                  <SelectTrigger
                    id="assign-subject-class"
                    className="w-full bg-background"
                  >
                    <SelectValue placeholder={t("subjectsPage.selectClass")}>
                      {(value) =>
                        classes?.find((cls) => cls.id === value)?.name ??
                        t("subjectsPage.selectClass")
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {classes?.map((cls) => (
                      <SelectItem key={cls.id} value={cls.id}>
                        {cls.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  onClick={handleAssignClass}
                  disabled={!selectedClassId || isAssigning}
                  className="shrink-0"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  {t("subjectsPage.btnAssign")}
                </Button>
              </div>
            </div>

            {/* Enrolled Students List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Label>{t("subjectsPage.enrolledStudents")}</Label>
                <Badge variant="secondary" className="tabular-nums">
                  {(selectedSubject?.assignedStudents || []).length}{" "}
                  {t("common.total")}
                </Badge>
              </div>

              <div className="overflow-hidden rounded-lg border border-border bg-card">
                {!selectedSubject?.assignedStudents ||
                selectedSubject.assignedStudents.length === 0 ? (
                  <div className="flex flex-col items-center justify-center space-y-2 p-8 text-center text-muted-foreground">
                    <Users
                      className="size-8 text-muted-foreground/40"
                      aria-hidden="true"
                    />
                    <span className="block max-w-[220px] text-sm">
                      {t("subjectsPage.emptyEnrolled")}
                    </span>
                  </div>
                ) : (
                  <ScrollArea className="h-[300px]">
                    <div className="divide-y divide-border">
                      {selectedSubject.assignedStudents.map((studentId) => {
                        const student = students?.find(
                          (s) => s.id === studentId,
                        );
                        const className = enrollments
                          ?.filter(
                            (item) =>
                              item.studentId === studentId && !item.endedAt,
                          )
                          .map(
                            (item) =>
                              classes?.find((cls) => cls.id === item.classId)
                                ?.name,
                          )
                          .filter(Boolean)
                          .join(", ");

                        if (!student) return null;

                        return (
                          <div
                            key={studentId}
                            className="flex items-center justify-between gap-3 p-3 transition-colors hover:bg-muted/40"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium text-foreground">
                                {student.name}
                              </div>
                              <div className="mt-0.5 flex items-center gap-1.5">
                                {student.nis && (
                                  <Badge
                                    variant="outline"
                                    className="font-mono text-[11px] tabular-nums"
                                  >
                                    {student.nis}
                                  </Badge>
                                )}
                                {className && (
                                  <span className="truncate text-xs text-muted-foreground">
                                    {className}
                                  </span>
                                )}
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              disabled={removingStudentId === studentId}
                              aria-label={t("subjectsPage.removeStudentAria", {
                                name: student.name,
                              })}
                              className="shrink-0 text-muted-foreground hover:text-destructive"
                              onClick={() => handleRemoveStudent(studentId)}
                            >
                              <UserMinus
                                className="size-4"
                                aria-hidden="true"
                              />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </ScrollArea>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="m-0 shrink-0 rounded-none border-t border-border bg-muted/50 px-6 py-4">
            <Button
              variant="outline"
              onClick={() => setIsManageDialogOpen(false)}
            >
              {t("subjectsPage.btnSaveEnrolled")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
