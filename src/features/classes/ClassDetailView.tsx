import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { format } from "date-fns";
import { enUS as localeEn, id as localeId } from "date-fns/locale";
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  Clock,
  Eye,
  History,
  NotebookPen,
  Pencil,
  Play,
  Plus,
  Repeat,
  Square,
  Trash2,
  Upload,
  UserPlus,
  Users,
  UserX,
} from "lucide-react";
import { toast } from "sonner";

import { db } from "@/db/database";
import { addStudentsBulk, createStudent } from "@/features/students/api";
import { endEnrollment, getStudentsByClass } from "./api";
import { completeTeachingTimer } from "@/features/teaching/timer";
import { updateNote } from "@/features/notes/api";
import { JournalsSection } from "@/features/notes/components/JournalsSection";
import { EvaluationsSection } from "@/features/notes/components/EvaluationsSection";
import { AttendanceSection } from "@/features/attendance/components/AttendanceSection";
import { ScheduleEditorDialog } from "./components/ScheduleEditorDialog";
import { useScheduleEditor } from "./hooks/useScheduleEditor";
import { PageHeader } from "@/components/shared/PageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { SimpleTooltip } from "@/components/ui/simple-tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";
import { INPUT_LIMITS } from "@/lib/validation";
import { useTimerStore } from "@/store/timerStore";

const VALID_CLASS_DETAIL_TABS = new Set([
  "materials",
  "schedules",
  "students",
  "attendance",
  "timelog",
  "journals",
  "evaluations",
]);

export function ClassDetailView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const initialTab =
    requestedTab && VALID_CLASS_DETAIL_TABS.has(requestedTab)
      ? requestedTab
      : "materials";
  const { t, language } = useTranslation();
  const currentLocale = language === "id" ? localeId : localeEn;

  const cls = useLiveQuery(() => db.classes.get(id!), [id]);
  const students = useLiveQuery(
    () => getStudentsByClass(id!, Boolean(cls?.archivedAt)),
    [id, cls?.archivedAt],
  );
  const subjects = useLiveQuery(() => db.subjects.toArray());
  const teachingSessions = useLiveQuery(
    () =>
      db.teachingSessions
        .where("classId")
        .equals(id!)
        .reverse()
        .sortBy("startTime"),
    [id],
  );
  const materials = useLiveQuery(
    () => db.notes.where("classIds").equals(id!).reverse().sortBy("createdAt"),
    [id],
  );
  const schedules = useLiveQuery(
    () => db.schedules.where("classId").equals(id!).toArray(),
    [id],
  );

  const { activeTimer, startTimer, stopTimer, clearTimer } = useTimerStore();
  const [elapsed, setElapsed] = useState(0);

  const scheduleEditor = useScheduleEditor(id!, language);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (activeTimer && activeTimer.classId === id && activeTimer.noteId) {
      interval = setInterval(() => {
        setElapsed(Math.floor((Date.now() - activeTimer.startTime) / 1000));
      }, 1000);
      setElapsed(Math.floor((Date.now() - activeTimer.startTime) / 1000));
    } else {
      setElapsed(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [activeTimer, id]);

  const handleStopMaterial = async () => {
    if (!activeTimer) return;
    try {
      const durationMinutes = await completeTeachingTimer(activeTimer);
      clearTimer();
      toast.success(t("timeTracker.successSave", { minutes: durationMinutes }));
    } catch (e) {
      console.error("Failed to record teaching time", e);
      toast.error(t("timeTracker.errorSave"), {
        description: t("timeTracker.errorSaveHint"),
        duration: 10_000,
        action: {
          label: t("timeTracker.cancelTimer"),
          onClick: () => {
            stopTimer();
            toast.info(t("timeTracker.timerCancelled"));
          },
        },
      });
    }
  };

  const handleToggleTaught = async (
    noteId: string,
    taughtClassIds: string[] = [],
  ) => {
    try {
      const nextClassIds = taughtClassIds.includes(id!)
        ? taughtClassIds.filter((classId) => classId !== id)
        : [...taughtClassIds, id!];
      await updateNote(noteId, { taughtClassIds: nextClassIds });
      toast.success(t("notesPage.successUpdate"));
    } catch {
      toast.error(t("timeTracker.errorSave"));
    }
  };

  const formatElapsed = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) {
      return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    }
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newStudentName, setNewStudentName] = useState("");
  const [newStudentNis, setNewStudentNis] = useState("");
  const [isAddingStudent, setIsAddingStudent] = useState(false);

  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [isBulkAdding, setIsBulkAdding] = useState(false);

  const [studentToRemove, setStudentToRemove] = useState<{
    id: string;
    name: string;
  } | null>(null);

  if (cls === undefined) {
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-10 w-full max-w-2xl" />
        <Card>
          <CardContent className="space-y-3 py-6">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-24 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (cls === null) {
    return (
      <div className="py-12">
        <Card className="mx-auto max-w-md text-center">
          <CardContent className="space-y-4 py-10">
            <p className="text-sm text-muted-foreground">
              {t("classDetail.notFound")}
            </p>
            <Button variant="outline" onClick={() => navigate("/classes")}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              {t("classDetail.backToClasses")}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleAdd = async () => {
    if (!newStudentName.trim()) {
      toast.error(t("classDetail.errorEmptyName"));
      return;
    }
    setIsAddingStudent(true);
    try {
      await createStudent(id!, newStudentName.trim(), newStudentNis.trim() || "-");
      toast.success(t("classDetail.successAdd"));
      setNewStudentName("");
      setNewStudentNis("");
      setIsAddOpen(false);
    } finally {
      setIsAddingStudent(false);
    }
  };

  const handleBulkAdd = async () => {
    if (!bulkText.trim()) return;
    const lines = bulkText
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l);
    const studentsList = lines.map((line) => {
      const parts = line.split(/[,\t]/);
      if (parts.length >= 2) {
        return { name: parts[0].trim(), nis: parts[1].trim() };
      }
      return { name: line, nis: "-" };
    });

    if (studentsList.length > 0) {
      setIsBulkAdding(true);
      try {
        await addStudentsBulk(id!, studentsList);
        toast.success(t("classDetail.successBulk", { count: studentsList.length }));
        setBulkText("");
        setIsBulkOpen(false);
      } finally {
        setIsBulkAdding(false);
      }
    }
  };

  const confirmRemoveStudent = async () => {
    if (!studentToRemove) return;
    await endEnrollment(id!, studentToRemove.id);
    toast.success(t("classDetail.removedAlert"));
    setStudentToRemove(null);
  };

  const totalMinutes =
    teachingSessions?.reduce((sum, s) => sum + s.durationMinutes, 0) || 0;
  const minutesPerSubject =
    teachingSessions?.reduce(
      (acc, s) => {
        const key = s.subjectId || "umum";
        acc[key] = (acc[key] || 0) + s.durationMinutes;
        return acc;
      },
      {} as Record<string, number>,
    ) || {};

  const isMaterialTaught = (material: { taughtClassIds?: string[] }) =>
    material.taughtClassIds?.includes(id!) ?? false;
  const sortedMaterials = materials
    ? [...materials].sort((a, b) => {
        const aVal = isMaterialTaught(a) ? 1 : 0;
        const bVal = isMaterialTaught(b) ? 1 : 0;
        return aVal - bVal;
      })
    : [];

  const formatHours = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  return (
    <div className="space-y-6 pb-8 view-enter">
      {cls.archivedAt && (
        <Alert variant="warning">
          <AlertTriangle aria-hidden="true" />
          <AlertTitle>{t("classDetail.archivedBannerTitle")}</AlertTitle>
          <AlertDescription>{t("classDetail.archivedBannerDesc")}</AlertDescription>
        </Alert>
      )}

      <PageHeader
        title={cls.name}
        description={t("classDetail.management")}
        actions={
          <Button variant="outline" size="sm" onClick={() => navigate("/classes")}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t("classDetail.backToClasses")}
          </Button>
        }
      />

      <Tabs defaultValue={initialTab} className="w-full">
        <TabsList className="mb-4 max-w-full overflow-x-auto">
          <TabsTrigger value="materials">
            <BookOpen className="size-4" aria-hidden="true" />
            {t("classDetail.tabMaterials")}
          </TabsTrigger>
          <TabsTrigger value="schedules">
            <CalendarDays className="size-4" aria-hidden="true" />
            {t("scheduling.tabSchedules")}
          </TabsTrigger>
          <TabsTrigger value="students">
            <Users className="size-4" aria-hidden="true" />
            {t("classDetail.tabStudents")}
          </TabsTrigger>
          <TabsTrigger value="attendance">
            <CheckSquare className="size-4" aria-hidden="true" />
            {t("classDetail.tabAttendance")}
          </TabsTrigger>
          <TabsTrigger value="timelog">
            <Clock className="size-4" aria-hidden="true" />
            {t("classDetail.tabLog")}
          </TabsTrigger>
          <TabsTrigger value="journals">
            <NotebookPen className="size-4" aria-hidden="true" />
            {t("classDetail.tabJournals")}
          </TabsTrigger>
          <TabsTrigger value="evaluations">
            <ClipboardList className="size-4" aria-hidden="true" />
            {t("classDetail.tabEvaluations")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="students" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Badge variant="secondary" className="h-7 px-3 text-xs tabular-nums">
              {t("classDetail.totalStudents", { count: students?.length || 0 })}
            </Badge>
            <div className="flex flex-wrap gap-2">
              <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
                <DialogTrigger render={<Button disabled={Boolean(cls.archivedAt)} />}>
                  <UserPlus className="size-4" aria-hidden="true" />
                  {t("classDetail.newStudent")}
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{t("classDetail.addStudentTitle")}</DialogTitle>
                    <DialogDescription>{t("classDetail.addStudentDesc")}</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="sname">{t("classDetail.nameLabel")}</Label>
                      <Input
                        id="sname"
                        value={newStudentName}
                        maxLength={INPUT_LIMITS.personName}
                        onChange={(e) => setNewStudentName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="snis">{t("classDetail.nisLabel")}</Label>
                      <Input
                        id="snis"
                        value={newStudentNis}
                        maxLength={INPUT_LIMITS.identifier}
                        onChange={(e) => setNewStudentNis(e.target.value)}
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsAddOpen(false)}>
                      {t("common.cancel")}
                    </Button>
                    <Button onClick={handleAdd} disabled={isAddingStudent}>
                      {t("common.save")}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              <Dialog open={isBulkOpen} onOpenChange={setIsBulkOpen}>
                <DialogTrigger
                  render={<Button variant="outline" disabled={Boolean(cls.archivedAt)} />}
                >
                  <Upload className="size-4" aria-hidden="true" />
                  {t("classDetail.pasteBulk")}
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle>{t("classDetail.bulkTitle")}</DialogTitle>
                    <DialogDescription>{t("classDetail.bulkDesc")}</DialogDescription>
                  </DialogHeader>
                  <div className="py-2">
                    <Textarea
                      rows={10}
                      className="font-mono text-sm leading-relaxed whitespace-pre"
                      placeholder={t("classDetail.bulkPlaceholder")}
                      value={bulkText}
                      maxLength={INPUT_LIMITS.noteContent}
                      onChange={(e) => setBulkText(e.target.value)}
                    />
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsBulkOpen(false)}>
                      {t("common.cancel")}
                    </Button>
                    <Button
                      onClick={handleBulkAdd}
                      disabled={!bulkText.trim() || isBulkAdding}
                    >
                      {t("classDetail.btnProcess")}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          <Card className="overflow-hidden py-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16 text-center">{t("classDetail.thNo")}</TableHead>
                  <TableHead className="w-36">{t("classDetail.thNis")}</TableHead>
                  <TableHead>{t("classDetail.thName")}</TableHead>
                  <TableHead className="w-24 text-right">{t("classDetail.thAction")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(!students || students.length === 0) && (
                  <TableRow>
                    <TableCell colSpan={4} className="h-40 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <UserX className="size-8 text-muted-foreground/50" aria-hidden="true" />
                        <span>{t("classDetail.emptyStudents")}</span>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
                {students?.map((student, index) => (
                  <TableRow key={student.id}>
                    <TableCell className="text-center font-mono text-xs text-muted-foreground tabular-nums">
                      {index + 1}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                      {student.nis}
                    </TableCell>
                    <TableCell className="font-medium text-foreground">
                      {student.name}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <SimpleTooltip content={t("classDetail.tooltipProfile")}>
                          <Link to={`/students/${student.id}`}>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              aria-label={t("classDetail.tooltipProfile")}
                            >
                              <Eye className="size-3.5 text-muted-foreground" aria-hidden="true" />
                            </Button>
                          </Link>
                        </SimpleTooltip>
                        {!cls.archivedAt && (
                          <SimpleTooltip content={t("classDetail.tooltipRemove")}>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              aria-label={t("classDetail.tooltipRemove")}
                              className="text-muted-foreground hover:text-destructive"
                              onClick={() =>
                                setStudentToRemove({ id: student.id, name: student.name })
                              }
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </Button>
                          </SimpleTooltip>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="timelog" className="space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-medium uppercase tracking-wider">
                  {t("classDetail.totalHours")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="font-heading text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                  {formatHours(totalMinutes)}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("classDetail.overallIn", { className: cls.name })}
                </p>
              </CardContent>
            </Card>

            <Card className="md:col-span-2">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-medium uppercase tracking-wider">
                  {t("classDetail.bySubject")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-3">
                  {Object.entries(minutesPerSubject).map(([key, mins]) => {
                    const subjName =
                      key === "umum"
                        ? t("classDetail.noSubject")
                        : subjects?.find((s) => s.id === key)?.name ||
                          t("classDetail.deletedSubject");
                    return (
                      <div
                        key={key}
                        className="flex min-w-[140px] flex-col rounded-lg border border-border bg-muted/40 p-3 text-center"
                      >
                        <span className="text-xs font-medium text-muted-foreground">
                          {subjName}
                        </span>
                        <span className="mt-1 text-lg font-semibold text-foreground tabular-nums">
                          {formatHours(mins)}
                        </span>
                      </div>
                    );
                  })}
                  {Object.keys(minutesPerSubject).length === 0 && (
                    <p className="py-2 text-sm text-muted-foreground">
                      {t("classDetail.emptyLogText")}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="overflow-hidden py-0">
            <CardHeader className="border-b border-border bg-muted/40 py-4">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <History className="size-4 text-primary" aria-hidden="true" />
                {t("classDetail.teachingHistory")}
              </CardTitle>
            </CardHeader>
            {!teachingSessions || teachingSessions.length === 0 ? (
              <CardContent className="flex flex-col items-center justify-center py-14 text-center text-muted-foreground">
                <Clock className="mb-3 size-10 text-muted-foreground/40" aria-hidden="true" />
                <p className="text-sm">{t("classDetail.useTrackerHint")}</p>
              </CardContent>
            ) : (
              <ul className="divide-y divide-border">
                {teachingSessions.map((session) => {
                  const subjName = session.subjectId
                    ? subjects?.find((s) => s.id === session.subjectId)?.name
                    : null;
                  return (
                    <li
                      key={session.id}
                      className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-muted/40"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">
                            {format(session.startTime, "EEEE, d MMM yyyy", {
                              locale: currentLocale,
                            })}
                          </span>
                          {subjName && <Badge variant="secondary">{subjName}</Badge>}
                        </div>
                        <div className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground tabular-nums">
                          <Clock className="size-3.5" aria-hidden="true" />
                          {format(session.startTime, "HH:mm")} -{" "}
                          {format(session.endTime, "HH:mm")}
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="text-lg font-semibold text-foreground">
                          {session.durationMinutes}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {t("classDetail.minutes")}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="materials" className="space-y-6">
          {sortedMaterials.length > 0 &&
            (() => {
              const total = sortedMaterials.length;
              const taught = sortedMaterials.filter(isMaterialTaught).length;
              const percent = Math.round((taught / total) * 100);
              return (
                <Card>
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardDescription className="text-xs font-medium uppercase tracking-wider">
                        {t("classDetail.taughtProgress")}
                      </CardDescription>
                      <span className="text-sm font-semibold text-foreground tabular-nums">
                        {percent}% ({taught} / {total} {t("sidebar.materials").toLowerCase()})
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-300"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </CardContent>
                </Card>
              );
            })()}

          <Card className="overflow-hidden py-0">
            <CardHeader className="border-b border-border bg-muted/40 py-4">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <BookOpen className="size-4 text-primary" aria-hidden="true" />
                {t("classDetail.tabMaterials")}
              </CardTitle>
            </CardHeader>

            {sortedMaterials.length === 0 ? (
              <CardContent className="flex flex-col items-center justify-center py-14 text-center">
                <BookOpen className="mb-3 size-10 text-muted-foreground/40" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">
                  {t("classDetail.emptyMaterials")}
                </p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  {t("classDetail.createMaterialPrompt")}
                </p>
              </CardContent>
            ) : (
              <ul className="divide-y divide-border">
                {sortedMaterials.map((material) => {
                  const materialIsTaught = isMaterialTaught(material);
                  const subjName = material.subjectId
                    ? subjects?.find((s) => s.id === material.subjectId)?.name
                    : null;
                  const materialSessions =
                    teachingSessions?.filter((s) => s.noteId === material.id) || [];
                  const materialMins = materialSessions.reduce(
                    (sum, s) => sum + s.durationMinutes,
                    0,
                  );
                  const isCurrentTimer =
                    activeTimer?.classId === id && activeTimer?.noteId === material.id;

                  return (
                    <li
                      key={material.id}
                      className="flex flex-col justify-between gap-4 px-5 py-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <Checkbox
                          checked={materialIsTaught}
                          disabled={Boolean(cls.archivedAt)}
                          aria-label={t("classDetail.toggleTaughtAria", {
                            title: material.title,
                          })}
                          onCheckedChange={() =>
                            handleToggleTaught(material.id, material.taughtClassIds)
                          }
                          className="mt-0.5"
                        />

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                "font-medium break-words text-foreground",
                                materialIsTaught && "text-muted-foreground line-through",
                              )}
                            >
                              {material.title}
                            </span>
                            {subjName && <Badge variant="secondary">{subjName}</Badge>}
                            {materialIsTaught ? (
                              <Badge variant="success">{t("classDetail.materialTaught")}</Badge>
                            ) : (
                              <Badge variant="outline">{t("classDetail.materialNotTaught")}</Badge>
                            )}
                          </div>
                          {material.content && (
                            <p className="line-clamp-1 break-words text-xs text-muted-foreground">
                              {material.content}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-between gap-5 border-t border-border pt-3 sm:justify-end sm:border-t-0 sm:pt-0">
                        <div className="text-left sm:text-right">
                          <div className="text-xs text-muted-foreground">
                            {t("classDetail.durationTaught")}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1 text-sm font-medium text-foreground tabular-nums sm:justify-end">
                            <Clock className="size-3.5 text-muted-foreground" aria-hidden="true" />
                            {formatHours(materialMins)}
                          </div>
                        </div>

                        <div>
                          {isCurrentTimer ? (
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={handleStopMaterial}
                            >
                              <Square className="size-3.5 fill-current" aria-hidden="true" />
                              <span className="font-mono tabular-nums">
                                {formatElapsed(elapsed)}
                              </span>
                              <span>{t("classDetail.btnStopTeaching")}</span>
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={materialIsTaught || Boolean(cls.archivedAt)}
                              onClick={() => {
                                if (activeTimer) {
                                  toast.error(t("classDetail.toastAnotherTimerActive"));
                                  return;
                                }
                                startTimer(id!, material.subjectId || "none", material.id);
                                toast.success(t("timeTracker.successStart"));
                              }}
                            >
                              <Play className="size-3.5 text-success" aria-hidden="true" />
                              {t("classDetail.btnStartTeaching")}
                            </Button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="schedules" className="space-y-6">
          <Card>
            {!schedules || schedules.length === 0 ? (
              <CardContent className="flex flex-col items-center justify-center py-14 text-center">
                <CalendarDays
                  className="mb-3 size-10 text-muted-foreground/40"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-foreground">
                  {t("scheduling.noSchedules")}
                </p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  {t("scheduling.createSchedulePrompt")}
                </p>
                <Button
                  className="mt-5"
                  onClick={scheduleEditor.openAdd}
                  disabled={Boolean(cls.archivedAt)}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  {t("scheduling.addSchedule")}
                </Button>
              </CardContent>
            ) : (
              <>
                <CardHeader className="flex-row items-center justify-between border-b border-border pb-4">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                    <CalendarDays className="size-4 text-primary" aria-hidden="true" />
                    {t("scheduling.tabSchedules")}
                  </CardTitle>
                  <Button
                    size="sm"
                    onClick={scheduleEditor.openAdd}
                    disabled={Boolean(cls.archivedAt)}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    {t("scheduling.addSchedule")}
                  </Button>
                </CardHeader>
                <CardContent className="pt-5">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {schedules.map((schedule) => {
                      const subj = subjects?.find((s) => s.id === schedule.subjectId);
                      return (
                        <Card key={schedule.id}>
                          <CardHeader className="pb-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1.5">
                                <CardTitle className="text-sm font-semibold">
                                  {subj ? subj.name : t("classDetail.noSubject")}
                                </CardTitle>
                                <Badge variant="secondary">
                                  {schedule.recurrenceType === "daily" &&
                                    t("scheduling.recurrenceDaily")}
                                  {schedule.recurrenceType === "weekly" &&
                                    `${t("scheduling.recurrenceWeekly")} (${scheduleEditor.getDayName(schedule.dayOfWeek ?? 1)})`}
                                  {schedule.recurrenceType === "monthly" &&
                                    `${t("scheduling.recurrenceMonthly")} (${t("common.date")} ${schedule.dayOfMonth ?? 1})`}
                                </Badge>
                              </div>
                              {!cls.archivedAt && (
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon-xs"
                                    aria-label={t("scheduling.editScheduleAria")}
                                    onClick={() => scheduleEditor.openEdit(schedule)}
                                  >
                                    <Pencil
                                      className="size-3.5 text-muted-foreground"
                                      aria-hidden="true"
                                    />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon-xs"
                                    aria-label={t("scheduling.deleteScheduleAria")}
                                    className="text-muted-foreground hover:text-destructive"
                                    onClick={() => scheduleEditor.requestDelete(schedule.id)}
                                  >
                                    <Trash2 className="size-3.5" aria-hidden="true" />
                                  </Button>
                                </div>
                              )}
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-2 text-xs text-muted-foreground">
                            <div className="flex items-center gap-2 font-mono font-medium text-foreground tabular-nums">
                              <Clock className="size-3.5 text-primary" aria-hidden="true" />
                              {schedule.startTime} - {schedule.endTime}
                            </div>
                            <div className="flex items-center gap-2">
                              <Calendar className="size-3.5" aria-hidden="true" />
                              <span>
                                {t("scheduling.startDateLabel")}:{" "}
                                {format(new Date(schedule.startDate), "d MMM yyyy", {
                                  locale: currentLocale,
                                })}
                              </span>
                            </div>
                            {(schedule.recurrenceCount || schedule.endDate) && (
                              <div className="flex items-center gap-2">
                                <Repeat className="size-3.5" aria-hidden="true" />
                                <span className="tabular-nums">
                                  {schedule.recurrenceCount
                                    ? `${t("scheduling.countLabel")}: ${schedule.recurrenceCount}x`
                                    : `${t("scheduling.endDateLabel")}: ${format(new Date(schedule.endDate!), "d MMM yyyy", { locale: currentLocale })}`}
                                </span>
                              </div>
                            )}
                            <div className="flex items-center gap-2">
                              <Bell className="size-3.5" aria-hidden="true" />
                              <span>
                                {t("scheduling.reminderLabel")}:{" "}
                                {schedule.notificationEarlyMinutes === 0
                                  ? t("scheduling.reminderOff")
                                  : schedule.notificationEarlyMinutes === 5
                                    ? t("scheduling.reminder5Min")
                                    : schedule.notificationEarlyMinutes === 15
                                      ? t("scheduling.reminder15Min")
                                      : schedule.notificationEarlyMinutes === 30
                                        ? t("scheduling.reminder30Min")
                                        : t("scheduling.reminder1Hour")}
                              </span>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </CardContent>
              </>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="attendance" className="space-y-6">
          <AttendanceSection
            key={id}
            classId={id!}
            readOnly={Boolean(cls.archivedAt)}
            embedded
          />
        </TabsContent>
        <TabsContent value="journals" className="space-y-6">
          <JournalsSection
            key={id}
            classId={id!}
            scopedClassName={cls.name}
            readOnly={Boolean(cls.archivedAt)}
            embedded
          />
        </TabsContent>
        <TabsContent value="evaluations" className="space-y-6">
          <EvaluationsSection
            key={id}
            classId={id!}
            scopedClassName={cls.name}
            readOnly={Boolean(cls.archivedAt)}
            embedded
          />
        </TabsContent>
      </Tabs>

      <ScheduleEditorDialog editor={scheduleEditor} subjects={subjects} />

      {/* Remove Student AlertDialog */}
      <AlertDialog
        open={Boolean(studentToRemove)}
        onOpenChange={(open) => !open && setStudentToRemove(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("classDetail.confirmRemoveTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {studentToRemove
                ? t("classDetail.confirmRemove", { name: studentToRemove.name })
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmRemoveStudent}>
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Schedule AlertDialog */}
      <AlertDialog
        open={Boolean(scheduleEditor.deleteTargetId)}
        onOpenChange={(open) => !open && scheduleEditor.cancelDelete()}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("scheduling.confirmDeleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("scheduling.confirmDelete")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={scheduleEditor.confirmDelete}>
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
