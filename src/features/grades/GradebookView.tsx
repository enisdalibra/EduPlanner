import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  ListChecks,
  Loader2,
  Plus,
  Table2,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { db } from "@/db/database";
import {
  deleteEvaluation,
  getEvaluationsForClass,
  getGradesByClass,
  renameEvaluation,
  saveGrade,
} from "./api";
import { getStudentsByClass } from "../classes/api";
import { useTranslation } from "@/hooks/useTranslation";
import { GradeService } from "@/services/GradeService";
import { useActionHistoryStore } from "@/store/actionHistoryStore";
import { INPUT_LIMITS } from "@/lib/validation";
import { PageHeader } from "@/components/shared/PageHeader";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
  CardAction,
  CardContent,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { GradebookTable } from "./components/GradebookTable";

const DEFAULT_KKM = 75;

export function GradebookView() {
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("none");
  const [selectedEvaluation, setSelectedEvaluation] = useState<string>("all");
  const [kkm, setKkm] = useState<number>(DEFAULT_KKM);
  const { t } = useTranslation();

  const classes = useLiveQuery(() =>
    db.classes.filter((cls) => !cls.archivedAt).toArray(),
  );
  const subjects = useLiveQuery(() => db.subjects.toArray());

  const [students, setStudents] = useState<{ id: string; name: string }[]>([]);
  const [evaluations, setEvaluations] = useState<string[]>([]);
  const [gradesMap, setGradesMap] = useState<
    Record<string, Record<string, string>>
  >({});
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const [newEvalName, setNewEvalName] = useState("");
  const [isNewEvalOpen, setIsNewEvalOpen] = useState(false);
  const [evalToDelete, setEvalToDelete] = useState<string | null>(null);
  const [isDeletingEval, setIsDeletingEval] = useState(false);

  const activeCellRef = useRef<{
    studentId: string;
    evalName: string;
    val: string;
  } | null>(null);

  const availableSubjects = useMemo(() => {
    if (!selectedClassId || !subjects || !students) return [];
    const classStudentIds = new Set(students.map((s) => s.id));
    return subjects.filter(
      (subject) =>
        (subject.classIds || []).includes(selectedClassId) ||
        (subject.assignedStudents || []).some((id) => classStudentIds.has(id)),
    );
  }, [subjects, selectedClassId, students]);

  const loadData = useCallback(async () => {
    if (!selectedClassId) {
      setStudents([]);
      setEvaluations([]);
      setGradesMap({});
      setLoadError(false);
      return;
    }

    setIsLoading(true);
    setLoadError(false);
    try {
      const classStudents = await getStudentsByClass(selectedClassId);
      const subjectToUse =
        selectedSubjectId !== "none" ? selectedSubjectId : undefined;
      const evals = await getEvaluationsForClass(selectedClassId, subjectToUse);
      const allGrades = await getGradesByClass(selectedClassId, subjectToUse);

      setStudents(classStudents);
      setEvaluations(evals);

      const gMap: Record<string, Record<string, string>> = {};
      classStudents.forEach((s) => {
        gMap[s.id] = {};
      });

      allGrades.forEach((g) => {
        if (!gMap[g.studentId]) gMap[g.studentId] = {};
        gMap[g.studentId][g.evaluationName] = g.score.toString();
      });

      setGradesMap(gMap);
    } catch {
      setStudents([]);
      setEvaluations([]);
      setGradesMap({});
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, [selectedClassId, selectedSubjectId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (
      selectedClassId &&
      selectedSubjectId !== "none" &&
      availableSubjects.length > 0 &&
      !availableSubjects.some((s) => s.id === selectedSubjectId)
    ) {
      setSelectedSubjectId("none");
    }
  }, [availableSubjects, selectedClassId, selectedSubjectId]);

  useEffect(() => {
    if (
      selectedEvaluation !== "all" &&
      !evaluations.includes(selectedEvaluation)
    ) {
      setSelectedEvaluation("all");
    }
  }, [evaluations, selectedEvaluation]);

  const visibleEvaluations = useMemo(() => {
    if (selectedEvaluation === "all") return evaluations;
    return evaluations.filter((ev) => ev === selectedEvaluation);
  }, [evaluations, selectedEvaluation]);

  const summary = useMemo(() => {
    let gradedStudents = 0;
    let passingStudents = 0;
    let totalAverage = 0;

    for (const student of students) {
      const avg = GradeService.calculateAverageForEvaluations(
        gradesMap[student.id],
        visibleEvaluations,
      );
      if (avg !== null) {
        gradedStudents++;
        totalAverage += avg;
        if (avg >= kkm) passingStudents++;
      }
    }

    return {
      totalStudents: students.length,
      evaluationCount: visibleEvaluations.length,
      gradedStudents,
      passingStudents,
      classAverage: gradedStudents > 0 ? totalAverage / gradedStudents : null,
    };
  }, [students, gradesMap, visibleEvaluations, kkm]);

  const handleScoreFocus = (
    studentId: string,
    evalName: string,
    val: string,
  ) => {
    activeCellRef.current = { studentId, evalName, val };
  };

  const handleScoreChange = (
    studentId: string,
    evalName: string,
    val: string,
  ) => {
    setGradesMap((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        [evalName]: val,
      },
    }));
  };

  const handleScoreBlur = async (
    studentId: string,
    evalName: string,
    val: string,
  ) => {
    const oldVal = activeCellRef.current?.val || "";
    if (oldVal === val) return;

    const numScore = parseFloat(val);
    const oldNumScore = parseFloat(oldVal);
    const subjectToUse =
      selectedSubjectId !== "none" ? selectedSubjectId : undefined;

    await saveGrade(selectedClassId, studentId, evalName, numScore, subjectToUse);

    useActionHistoryStore.getState().pushAction({
      description: `Ubah nilai ${evalName}`,
      undo: async () => {
        await saveGrade(
          selectedClassId,
          studentId,
          evalName,
          oldNumScore,
          subjectToUse,
        );
        setGradesMap((prev) => ({
          ...prev,
          [studentId]: { ...prev[studentId], [evalName]: oldVal },
        }));
      },
      redo: async () => {
        await saveGrade(
          selectedClassId,
          studentId,
          evalName,
          numScore,
          subjectToUse,
        );
        setGradesMap((prev) => ({
          ...prev,
          [studentId]: { ...prev[studentId], [evalName]: val },
        }));
      },
    });
  };

  const handleAddEvaluation = () => {
    const name = newEvalName.trim();
    if (!name) return;
    if (!evaluations.includes(name)) {
      setEvaluations((prev) => [...prev, name]);
    }
    setNewEvalName("");
    setIsNewEvalOpen(false);
  };

  const handleRenameEval = async (oldName: string, newName: string) => {
    const subjectToUse =
      selectedSubjectId !== "none" ? selectedSubjectId : undefined;
    try {
      await renameEvaluation(selectedClassId, oldName, newName, subjectToUse);
    } catch (error) {
      console.error("Failed to rename evaluation:", error);
      toast.error(t("gradebookPage.renameError"));
      return false;
    }

    toast.success(t("gradebookPage.renameSuccess"));
    if (selectedEvaluation === oldName) {
      setSelectedEvaluation(newName);
    }
    try {
      await loadData();
    } catch (error) {
      console.error("Failed to refresh gradebook after renaming evaluation:", error);
    }
    return true;
  };

  const handleConfirmDeleteEval = async () => {
    if (!evalToDelete || isDeletingEval) return;
    setIsDeletingEval(true);
    try {
      const subjectToUse =
        selectedSubjectId !== "none" ? selectedSubjectId : undefined;
      await deleteEvaluation(selectedClassId, evalToDelete, subjectToUse);
      toast.success(t("gradebookPage.deleteSuccess"));
      setEvalToDelete(null);
      await loadData();
    } finally {
      setIsDeletingEval(false);
    }
  };

  const handleExportExcel = async () => {
    if (!selectedClassId || students.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      const className =
        classes?.find((cls) => cls.id === selectedClassId)?.name ?? "kelas";
      const subjectName =
        selectedSubjectId === "none"
          ? "umum"
          : availableSubjects.find((s) => s.id === selectedSubjectId)?.name ??
            "mapel";
      await GradeService.exportGradebookToExcel({
        className,
        subjectName,
        students,
        evaluations: visibleEvaluations,
        gradesMap,
        kkm,
        labels: {
          no: t("gradebookPage.thNo"),
          studentName: t("gradebookPage.thName"),
          average: t("gradebookPage.average"),
          status: t("gradebookPage.thStatus"),
          pass: t("gradebookPage.kkmPass"),
          fail: t("gradebookPage.kkmFail"),
          pending: t("gradebookPage.kkmPending"),
        },
      });
      toast.success(t("gradebookPage.exportSuccess"));
    } catch {
      toast.error(t("gradebookPage.exportError"));
    } finally {
      setIsExporting(false);
    }
  };

  const handleKkmChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      setKkm(0);
      return;
    }
    setKkm(Math.min(100, Math.max(0, parsed)));
  };

  return (
    <div className="flex h-full flex-col space-y-6 view-enter">
      <PageHeader
        title={t("gradebookPage.title")}
        description={t("gradebookPage.desc")}
        actions={
          selectedClassId ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={students.length === 0 || isExporting}
                onClick={() => void handleExportExcel()}
              >
                {isExporting ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <FileSpreadsheet className="size-4" aria-hidden="true" />
                )}
                {isExporting
                  ? t("gradebookPage.btnExporting")
                  : t("gradebookPage.btnExportExcel")}
              </Button>

              <Dialog open={isNewEvalOpen} onOpenChange={setIsNewEvalOpen}>
                <DialogTrigger render={<Button type="button" />}>
                  <Plus className="size-4" aria-hidden="true" />
                  {t("gradebookPage.btnNewCol")}
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{t("gradebookPage.modalTitle")}</DialogTitle>
                    <DialogDescription>
                      {t("gradebookPage.modalDesc")}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-2 py-2">
                    <Label htmlFor="new-eval-input">
                      {t("gradebookPage.evalName")}
                    </Label>
                    <Input
                      id="new-eval-input"
                      value={newEvalName}
                      maxLength={INPUT_LIMITS.entityName}
                      onChange={(e) => setNewEvalName(e.target.value)}
                      onKeyDown={(e) =>
                        e.key === "Enter" && handleAddEvaluation()
                      }
                    />
                  </div>
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsNewEvalOpen(false)}
                    >
                      {t("gradebookPage.btnCancel")}
                    </Button>
                    <Button type="button" onClick={handleAddEvaluation}>
                      {t("gradebookPage.btnAdd")}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </>
          ) : undefined
        }
      />

      <Card size="sm">
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <Label htmlFor="gradebook-class">
              {t("gradebookPage.classLabel")}
            </Label>
            <Select
              value={selectedClassId}
              onValueChange={(value) => setSelectedClassId(value ?? "")}
            >
              <SelectTrigger id="gradebook-class" className="w-full">
                <SelectValue placeholder={t("gradebookPage.selectClass")}>
                  {(value) =>
                    classes?.find((cls) => cls.id === value)?.name ??
                    t("gradebookPage.selectClass")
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
          </div>

          <div className="space-y-2">
            <Label htmlFor="gradebook-subject">
              {t("gradebookPage.subjectLabel")}
            </Label>
            <Select
              value={selectedSubjectId}
              onValueChange={(value) => setSelectedSubjectId(value ?? "none")}
            >
              <SelectTrigger id="gradebook-subject" className="w-full">
                <SelectValue placeholder={t("gradebookPage.allSubjects")}>
                  {(value) =>
                    value === "none"
                      ? t("gradebookPage.generalSubject")
                      : availableSubjects.find((subject) => subject.id === value)
                          ?.name ?? t("gradebookPage.allSubjects")
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">
                  {t("gradebookPage.generalSubject")}
                </SelectItem>
                {availableSubjects.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="gradebook-eval-filter">
              {t("gradebookPage.evalFilterLabel")}
            </Label>
            <Select
              value={selectedEvaluation}
              onValueChange={(value) => setSelectedEvaluation(value ?? "all")}
              disabled={!selectedClassId || evaluations.length === 0}
            >
              <SelectTrigger id="gradebook-eval-filter" className="w-full">
                <SelectValue placeholder={t("gradebookPage.allEvaluations")}>
                  {(value) =>
                    value === "all"
                      ? t("gradebookPage.allEvaluations")
                      : value ?? t("gradebookPage.allEvaluations")
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("gradebookPage.allEvaluations")}
                </SelectItem>
                {evaluations.map((ev) => (
                  <SelectItem key={ev} value={ev}>
                    {ev}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="gradebook-kkm">{t("gradebookPage.kkmLabel")}</Label>
            <Input
              id="gradebook-kkm"
              type="number"
              min={0}
              max={100}
              value={kkm}
              onChange={(e) => handleKkmChange(e.target.value)}
              className="font-mono tabular-nums"
            />
          </div>
        </CardContent>
      </Card>

      {!selectedClassId ? (
        <Card className="border-dashed py-14 text-center">
          <CardContent className="flex flex-col items-center gap-3">
            <div className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <ClipboardCheck className="size-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-muted-foreground">
              {t("gradebookPage.emptyState")}
            </p>
          </CardContent>
        </Card>
      ) : isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[1, 2, 3, 4].map((item) => (
              <Skeleton key={item} className="h-24 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-[360px] rounded-xl" />
        </div>
      ) : loadError ? (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertDescription>{t("gradebookPage.errorLoad")}</AlertDescription>
        </Alert>
      ) : (
        <>
          {students.length > 0 && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Card size="sm">
                <CardContent className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t("gradebookPage.summaryStudents")}
                    </p>
                    <p className="font-mono text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                      {summary.totalStudents}
                    </p>
                  </div>
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Users className="size-4" aria-hidden="true" />
                  </div>
                </CardContent>
              </Card>

              <Card size="sm">
                <CardContent className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t("gradebookPage.summaryEvaluations")}
                    </p>
                    <p className="font-mono text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                      {summary.evaluationCount}
                    </p>
                  </div>
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <ListChecks className="size-4" aria-hidden="true" />
                  </div>
                </CardContent>
              </Card>

              <Card size="sm">
                <CardContent className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t("gradebookPage.summaryAverage")}
                    </p>
                    <p className="font-mono text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                      {summary.classAverage !== null
                        ? summary.classAverage.toFixed(1)
                        : "-"}
                    </p>
                  </div>
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Award className="size-4" aria-hidden="true" />
                  </div>
                </CardContent>
              </Card>

              <Card size="sm">
                <CardContent className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t("gradebookPage.summaryPassing")}
                    </p>
                    <p className="font-mono text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                      {summary.gradedStudents > 0
                        ? `${summary.passingStudents}/${summary.gradedStudents}`
                        : "-"}
                    </p>
                  </div>
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-success">
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          <Card className="flex max-h-[70vh] flex-col overflow-hidden py-0">
            <CardHeader className="border-b bg-muted/40 py-4">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Table2
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                {t("gradebookPage.tableTitle")}
              </CardTitle>
              <CardAction>
                <Badge variant="outline" className="font-mono tabular-nums">
                  {t("gradebookPage.kkmLabel")}: {kkm}
                </Badge>
              </CardAction>
            </CardHeader>

            {students.length === 0 ? (
              <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
                <div className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <Users className="size-6" aria-hidden="true" />
                </div>
                <p className="text-sm text-muted-foreground">
                  {t("gradebookPage.emptyStudents")}
                </p>
              </CardContent>
            ) : (
              <>
                {visibleEvaluations.length === 0 && (
                  <div className="border-b border-border bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
                    {t("gradebookPage.emptyEvaluationsHint")}
                  </div>
                )}
                <GradebookTable
                  students={students}
                  evaluations={visibleEvaluations}
                  gradesMap={gradesMap}
                  kkm={kkm}
                  t={t}
                  onScoreChange={handleScoreChange}
                  onScoreBlur={handleScoreBlur}
                  onScoreFocus={handleScoreFocus}
                  onRenameEval={handleRenameEval}
                  onDeleteEval={(name) => setEvalToDelete(name)}
                />
              </>
            )}
          </Card>
        </>
      )}

      <AlertDialog
        open={Boolean(evalToDelete)}
        onOpenChange={(open) => !open && setEvalToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("gradebookPage.deleteColumnTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("gradebookPage.confirmDeleteColumn", {
                name: evalToDelete ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingEval}>
              {t("gradebookPage.btnCancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeletingEval}
              onClick={() => void handleConfirmDeleteEval()}
            >
              {t("gradebookPage.deleteColumnConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
