import type React from "react";
import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Download, FileUp, Plus, Search } from "lucide-react";
import { toast } from "sonner";

import { db } from "@/db/database";
import { useTranslation } from "@/hooks/useTranslation";
import { StudentService } from "@/services/StudentService";
import {
  createStudent,
  deleteStudent,
  importStudentsBulk,
  updateStudent,
  type DuplicateNisPolicy,
  type StudentBulkInput,
} from "./api";
import { enrollStudent } from "@/features/classes/api";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StudentTable } from "./components/StudentTable";
import { INPUT_LIMITS } from "@/lib/validation";

export function StudentsView() {
  const [selectedClassId, setSelectedClassId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { t } = useTranslation();

  const classes = useLiveQuery(() => db.classes.toArray());
  const enrollments = useLiveQuery(() => db.classEnrollments.toArray());
  const students = useLiveQuery(async () => {
    let arr = await db.students.toArray();
    if (selectedClassId !== "all") {
      const studentIds = new Set(
        (
          await db.classEnrollments
            .where("classId")
            .equals(selectedClassId)
            .toArray()
        )
          .filter((item) => !item.endedAt)
          .map(({ studentId }) => studentId),
      );
      arr = arr.filter((student) => studentIds.has(student.id));
    }
    if (!searchQuery) return arr;
    const lowerQ = searchQuery.toLowerCase();
    return arr.filter(
      (s) =>
        (s.name && s.name.toLowerCase().includes(lowerQ)) ||
        (s.nis && s.nis.toLowerCase().includes(lowerQ)),
    );
  }, [selectedClassId, searchQuery]);

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [newStudent, setNewStudent] = useState({
    name: "",
    nis: "",
    classId: "",
  });
  const [isAdding, setIsAdding] = useState(false);

  const [studentToEdit, setStudentToEdit] = useState<{
    id: string;
    name: string;
    nis: string;
    classId: string;
  } | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const [studentToDelete, setStudentToDelete] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [importClassId, setImportClassId] = useState<string>("");
  const [duplicateNisPolicy, setDuplicateNisPolicy] =
    useState<DuplicateNisPolicy>("reject");
  const [importPreview, setImportPreview] = useState<StudentBulkInput[] | null>(
    null,
  );
  const [isImporting, setIsImporting] = useState(false);

  const confirmDelete = async () => {
    if (!studentToDelete) return;
    setIsDeleting(true);
    try {
      await deleteStudent(studentToDelete.id);
      toast.success(t("studentsPage.successDelete"));
      setStudentToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEditStudent = async () => {
    if (!studentToEdit?.name || !studentToEdit?.classId) {
      toast.error(t("studentsPage.errorEmptyClass"));
      return;
    }

    setIsEditing(true);
    try {
      await updateStudent(studentToEdit.id, {
        name: studentToEdit.name,
        nis: studentToEdit.nis || "-",
      });
      await enrollStudent(studentToEdit.classId, studentToEdit.id);

      setIsEditDialogOpen(false);
      toast.success(
        t("studentsPage.successEdit", { name: studentToEdit.name }),
      );
      setStudentToEdit(null);
    } finally {
      setIsEditing(false);
    }
  };

  const handleAddStudent = async () => {
    if (!newStudent.name || !newStudent.classId) {
      toast.error(t("studentsPage.errorEmptyClass"));
      return;
    }

    setIsAdding(true);
    try {
      await createStudent(
        newStudent.classId,
        newStudent.name,
        newStudent.nis || "-",
      );

      setNewStudent({ name: "", nis: "", classId: "" });
      setIsAddDialogOpen(false);
      toast.success(t("studentsPage.successAdd"));
    } finally {
      setIsAdding(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!importClassId) {
      toast.error(t("studentsPage.errorSelectClass"));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    try {
      const roster = await StudentService.parseExcelImport(file);
      setImportPreview(roster);
    } catch (err) {
      console.error(err);
      toast.error(
        err instanceof Error
          ? err.message
          : t("studentsPage.errorProcessExcel"),
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const confirmImport = async () => {
    if (!importClassId || !importPreview) return;
    setIsImporting(true);
    try {
      const result = await importStudentsBulk(
        importClassId,
        importPreview,
        duplicateNisPolicy,
      );
      toast.success(
        t("studentsPage.successImport", { count: result.students.length }),
      );
      if (result.linked > 0) {
        toast.info(`${result.linked} ${t("studentsPage.importLinked")}`);
      }
      if (result.skipped > 0) {
        toast.warning(
          t("studentsPage.skippedDuplicates", { count: result.skipped }),
        );
      }
      setIsImportDialogOpen(false);
      setImportClassId("");
      setDuplicateNisPolicy("reject");
      setImportPreview(null);
    } catch (err) {
      console.error(err);
      toast.error(
        err instanceof Error
          ? err.message
          : t("studentsPage.errorProcessExcel"),
      );
    } finally {
      setIsImporting(false);
    }
  };

  const downloadTemplate = async () => {
    try {
      await StudentService.generateImportTemplate();
    } catch (err) {
      console.error(err);
      toast.error(
        err instanceof Error
          ? err.message
          : t("studentsPage.errorProcessExcel"),
      );
    }
  };

  const duplicatePolicyLabels: Record<DuplicateNisPolicy, string> = {
    reject: t("studentsPage.duplicatePolicyReject"),
    skip: t("studentsPage.duplicatePolicySkip"),
  };

  return (
    <div className="space-y-6 pb-8 view-enter">
      <PageHeader
        title={t("studentsPage.title")}
        description={t("studentsPage.desc")}
        actions={
          <>
            <Dialog
              open={isImportDialogOpen}
              onOpenChange={setIsImportDialogOpen}
            >
              <DialogTrigger render={<Button variant="outline" />}>
                <FileUp className="size-4" aria-hidden="true" />
                {t("studentsPage.btnImport")}
              </DialogTrigger>
              <DialogContent className="sm:max-w-[460px]">
                <DialogHeader>
                  <DialogTitle>{t("studentsPage.importTitle")}</DialogTitle>
                  <DialogDescription>
                    {t("studentsPage.importDialogDesc")}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="import-class">
                      {t("studentsPage.importStep1")}
                    </Label>
                    <Select
                      value={importClassId}
                      onValueChange={(value) => {
                        if (value) setImportClassId(value);
                      }}
                    >
                      <SelectTrigger id="import-class" className="w-full">
                        <SelectValue
                          placeholder={t("studentsPage.classPlaceholder")}
                        >
                          {(value) =>
                            classes?.find((c) => c.id === value)?.name ??
                            t("studentsPage.classPlaceholder")
                          }
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {classes?.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>{t("studentsPage.importStep2")}</Label>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={downloadTemplate}
                      className="w-full"
                    >
                      <Download className="size-4" aria-hidden="true" />
                      {t("studentsPage.btnDownloadTemplate")}
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      {t("studentsPage.templateDesc")}
                    </p>
                  </div>

                  <div className="space-y-1.5 border-t border-border pt-3">
                    <Label htmlFor="duplicate-policy">
                      {t("studentsPage.duplicatePolicyLabel")}
                    </Label>
                    <Select
                      value={duplicateNisPolicy}
                      onValueChange={(value) => {
                        if (value) {
                          setDuplicateNisPolicy(value as DuplicateNisPolicy);
                        }
                      }}
                    >
                      <SelectTrigger id="duplicate-policy" className="w-full">
                        <SelectValue>
                          {(value) =>
                            duplicatePolicyLabels[
                              value as DuplicateNisPolicy
                            ] ?? ""
                          }
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="reject">
                          {t("studentsPage.duplicatePolicyReject")}
                        </SelectItem>
                        <SelectItem value="skip">
                          {t("studentsPage.duplicatePolicySkip")}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      {t("studentsPage.duplicatePolicyDesc")}
                    </p>
                  </div>

                  <div className="space-y-1.5 border-t border-border pt-3">
                    <Label htmlFor="import-excel-file">
                      {t("studentsPage.importStep3")}
                    </Label>
                    <Input
                      id="import-excel-file"
                      type="file"
                      accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                      disabled={!importClassId}
                      onChange={handleFileUpload}
                      ref={fileInputRef}
                    />
                    {!importClassId && (
                      <p className="text-xs text-destructive">
                        {t("studentsPage.selectClassTarget")}
                      </p>
                    )}
                  </div>

                  {importPreview && (
                    <div className="space-y-1 rounded-lg border border-border bg-muted/50 p-3 text-sm tabular-nums">
                      <div className="font-semibold text-foreground">
                        {t("studentsPage.importPreviewTitle")}
                      </div>
                      <div className="text-muted-foreground">
                        {importPreview.length}{" "}
                        {t("studentsPage.importPreviewRows")}
                      </div>
                      <div className="text-muted-foreground">
                        {
                          importPreview.filter((row) =>
                            students?.some((student) => student.nis === row.nis),
                          ).length
                        }{" "}
                        {t("studentsPage.importPreviewLinked")}
                      </div>
                    </div>
                  )}
                </div>
                {importPreview && (
                  <DialogFooter>
                    <Button
                      variant="outline"
                      onClick={() => setImportPreview(null)}
                    >
                      {t("common.cancel")}
                    </Button>
                    <Button onClick={confirmImport} disabled={isImporting}>
                      {t("studentsPage.importConfirm")}
                    </Button>
                  </DialogFooter>
                )}
              </DialogContent>
            </Dialog>

            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger render={<Button />}>
                <Plus className="size-4" aria-hidden="true" />
                {t("studentsPage.btnAdd")}
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t("studentsPage.addTitle")}</DialogTitle>
                  <DialogDescription>
                    {t("studentsPage.addDialogDesc")}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="add-student-class">
                      {t("studentsPage.classLabel")}
                    </Label>
                    <Select
                      value={newStudent.classId}
                      onValueChange={(val) => {
                        if (val) setNewStudent({ ...newStudent, classId: val });
                      }}
                    >
                      <SelectTrigger id="add-student-class" className="w-full">
                        <SelectValue
                          placeholder={t("studentsPage.classPlaceholder")}
                        >
                          {(value) =>
                            classes?.find((c) => c.id === value)?.name ??
                            t("studentsPage.classPlaceholder")
                          }
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {classes?.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="add-student-name">
                      {t("studentsPage.nameLabel")}
                    </Label>
                    <Input
                      id="add-student-name"
                      placeholder={t("studentsPage.namePlaceholder")}
                      value={newStudent.name}
                      maxLength={INPUT_LIMITS.personName}
                      onChange={(e) =>
                        setNewStudent({ ...newStudent, name: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="add-student-nis">
                      {t("studentsPage.nisLabel")}
                    </Label>
                    <Input
                      id="add-student-nis"
                      placeholder={t("studentsPage.nisPlaceholder")}
                      value={newStudent.nis}
                      maxLength={INPUT_LIMITS.identifier}
                      onChange={(e) =>
                        setNewStudent({ ...newStudent, nis: e.target.value })
                      }
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setIsAddDialogOpen(false)}
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button onClick={handleAddStudent} disabled={isAdding}>
                    {t("studentsPage.btnSave")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        }
      />

      {/* Search & Class Filter Toolbar */}
      <Card>
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              placeholder={t("studentsPage.searchPlaceholder")}
              className="pl-9"
              value={searchQuery}
              maxLength={INPUT_LIMITS.title}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="w-full sm:w-64">
            <Select
              value={selectedClassId}
              onValueChange={(value) => {
                if (value) setSelectedClassId(value);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t("studentsPage.filterAllClasses")}>
                  {(value) =>
                    value === "all"
                      ? t("studentsPage.filterAllClasses")
                      : classes?.find((c) => c.id === value)?.name ??
                        t("studentsPage.classPlaceholder")
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("studentsPage.filterAllClasses")}
                </SelectItem>
                {classes?.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <StudentTable
        students={students}
        classes={classes}
        enrollments={enrollments}
        t={t}
        onEdit={(student) => {
          const classId =
            enrollments?.find(
              (item) => item.studentId === student.id && !item.endedAt,
            )?.classId ?? "";
          setStudentToEdit({
            id: student.id,
            name: student.name,
            nis: student.nis,
            classId,
          });
          setIsEditDialogOpen(true);
        }}
        onDelete={(student) => {
          setStudentToDelete({ id: student.id, name: student.name });
        }}
      />

      {/* Edit Student Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("studentsPage.editTitle")}</DialogTitle>
            <DialogDescription>
              {t("studentsPage.editDialogDesc")}
            </DialogDescription>
          </DialogHeader>
          {studentToEdit && (
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-student-class">
                  {t("studentsPage.classLabel")}
                </Label>
                <Select
                  value={studentToEdit.classId}
                  onValueChange={(val) => {
                    if (val)
                      setStudentToEdit({ ...studentToEdit, classId: val });
                  }}
                >
                  <SelectTrigger id="edit-student-class" className="w-full">
                    <SelectValue
                      placeholder={t("studentsPage.classPlaceholder")}
                    >
                      {(value) =>
                        classes?.find((c) => c.id === value)?.name ??
                        t("studentsPage.classPlaceholder")
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {classes?.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-student-name">
                  {t("studentsPage.nameLabel")}
                </Label>
                <Input
                  id="edit-student-name"
                  placeholder={t("studentsPage.namePlaceholder")}
                  value={studentToEdit.name}
                  maxLength={INPUT_LIMITS.personName}
                  onChange={(e) =>
                    setStudentToEdit({ ...studentToEdit, name: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-student-nis">
                  {t("studentsPage.nisLabel")}
                </Label>
                <Input
                  id="edit-student-nis"
                  placeholder={t("studentsPage.nisPlaceholder")}
                  value={studentToEdit.nis}
                  maxLength={INPUT_LIMITS.identifier}
                  onChange={(e) =>
                    setStudentToEdit({ ...studentToEdit, nis: e.target.value })
                  }
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsEditDialogOpen(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button onClick={handleEditStudent} disabled={isEditing}>
              {t("studentsPage.btnSave")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Student AlertDialog */}
      <AlertDialog
        open={Boolean(studentToDelete)}
        onOpenChange={(open) => !open && setStudentToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("studentsPage.deleteDialogTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {studentToDelete
                ? t("studentsPage.confirmDelete", {
                    name: studentToDelete.name,
                  })
                : ""}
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
    </div>
  );
}
