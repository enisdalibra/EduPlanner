import { lazy, Suspense, useMemo, useState } from "react";
import type React from "react";
import { Link } from "react-router";
import { format, parseISO } from "date-fns";
import { enUS as localeEn, id as localeId } from "date-fns/locale";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarDays,
  Clock,
  Clock3,
  FileText,
  Gauge,
  History,
  Plus,
  Search,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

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
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TimePicker } from "@/components/ui/time-picker";
import { db, type TeachingSession } from "@/db/database";
import { getClasses } from "@/features/classes/api";
import {
  calculateTeachingStats,
  useDeferredChartReady,
} from "@/features/dashboard/hooks/useDashboardStats";
import { useTranslation } from "@/hooks/useTranslation";
import { getSubjectsForClass } from "@/lib/subjectRelations";
import { deleteTeachingSession, recordTeachingSession } from "./api";

const TeachingStatsChart = lazy(() =>
  import("@/features/dashboard/components/TeachingStatsChart").then(
    ({ TeachingStatsChart }) => ({ default: TeachingStatsChart }),
  ),
);

export function TeachingLogsView() {
  const { t, language } = useTranslation();
  const currentLocale = language === "id" ? localeId : localeEn;

  const [loadError, setLoadError] = useState(false);

  // Live queries
  const logsData = useLiveQuery(async () => {
    try {
      const [teachingSessions, classes, subjects, notes, enrollments] =
        await Promise.all([
          db.teachingSessions.reverse().sortBy("startTime"),
          getClasses(),
          db.subjects.toArray(),
          db.notes.toArray(),
          db.classEnrollments.toArray(),
        ]);
      setLoadError(false);
      return { teachingSessions, classes, subjects, notes, enrollments };
    } catch {
      setLoadError(true);
      return null;
    }
  }, []);

  const isLoading = logsData === undefined && !loadError;
  const teachingSessions = logsData?.teachingSessions;
  const classes = useMemo(() => logsData?.classes ?? [], [logsData?.classes]);
  const subjects = useMemo(() => logsData?.subjects ?? [], [logsData?.subjects]);
  const notes = useMemo(() => logsData?.notes ?? [], [logsData?.notes]);
  const enrollments = useMemo(
    () => logsData?.enrollments ?? [],
    [logsData?.enrollments],
  );

  // Chart state
  const [chartMonths, setChartMonths] = useState<6 | 12>(6);
  const chartReady = useDeferredChartReady(Boolean(teachingSessions));

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedClassFilter, setSelectedClassFilter] = useState("all");
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState("all");

  // Manual Session Dialog
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formClassId, setFormClassId] = useState("");
  const [formSubjectId, setFormSubjectId] = useState("none");
  const [formNoteId, setFormNoteId] = useState("none");
  const [formDate, setFormDate] = useState(() =>
    format(new Date(), "yyyy-MM-dd"),
  );
  const [formStartTime, setFormStartTime] = useState("08:00");
  const [formEndTime, setFormEndTime] = useState("09:30");

  // Delete Confirmation AlertDialog
  const [sessionToDelete, setSessionToDelete] =
    useState<TeachingSession | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Teaching Statistics
  const teachingStats = useMemo(() => {
    if (!teachingSessions) {
      return { chartData: [], totalHours: 0, totalSessions: 0 };
    }
    return calculateTeachingStats(teachingSessions, chartMonths, language);
  }, [teachingSessions, chartMonths, language]);

  // Additional calculated metrics
  const { avgDurationMinutes, thisMonthCount } = useMemo(() => {
    if (!teachingSessions || teachingSessions.length === 0) {
      return { avgDurationMinutes: 0, thisMonthCount: 0 };
    }

    const currentMonthKey = format(new Date(), "yyyy-MM");
    let sumMinutes = 0;
    let thisMonth = 0;

    for (const session of teachingSessions) {
      sumMinutes += session.durationMinutes;
      if (session.date.startsWith(currentMonthKey)) {
        thisMonth += 1;
      }
    }

    const avg = Math.round(sumMinutes / teachingSessions.length);
    return {
      avgDurationMinutes: avg,
      thisMonthCount: thisMonth,
    };
  }, [teachingSessions]);

  // Lookup Maps
  const classesById = useMemo(
    () => new Map(classes.map((cls) => [cls.id, cls])),
    [classes],
  );
  const subjectsById = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );
  const notesById = useMemo(
    () => new Map(notes.map((n) => [n.id, n])),
    [notes],
  );

  // Available subjects for the selected class in manual dialog
  const availableSubjectsForForm = useMemo(() => {
    if (!formClassId || formClassId === "none") return subjects;
    return getSubjectsForClass(subjects, formClassId, enrollments);
  }, [subjects, formClassId, enrollments]);

  // Available materials for the selected class and subject in manual dialog
  const availableMaterialsForForm = useMemo(() => {
    return notes.filter((note) => {
      if (note.type !== "materi") return false;
      if (formClassId && formClassId !== "none") {
        const matchesClass =
          note.classId === formClassId ||
          (note.classIds && note.classIds.includes(formClassId)) ||
          (!note.classId && (!note.classIds || note.classIds.length === 0));
        if (!matchesClass) return false;
      }
      if (formSubjectId && formSubjectId !== "none") {
        if (note.subjectId && note.subjectId !== formSubjectId) return false;
      }
      return true;
    });
  }, [notes, formClassId, formSubjectId]);

  // Calculated manual duration in minutes
  const manualDurationMinutes = useMemo(() => {
    if (!formStartTime || !formEndTime) return 0;
    const [startH, startM] = formStartTime.split(":").map(Number);
    const [endH, endM] = formEndTime.split(":").map(Number);
    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;
    const diff = endMinutes - startMinutes;
    return diff > 0 ? diff : 0;
  }, [formStartTime, formEndTime]);

  const handleFormClassChange = (classId: string) => {
    setFormClassId(classId);
    setFormSubjectId("none");
    setFormNoteId("none");
  };

  const openAddDialog = () => {
    setFormClassId(classes[0]?.id || "");
    setFormSubjectId("none");
    setFormNoteId("none");
    setFormDate(format(new Date(), "yyyy-MM-dd"));
    setFormStartTime("08:00");
    setFormEndTime("09:30");
    setIsAddOpen(true);
  };

  const handleSaveManualSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formClassId) {
      toast.error(t("teachingLogs.errorNoClass"));
      return;
    }

    if (manualDurationMinutes <= 0) {
      toast.error(t("teachingLogs.errorInvalidTime"));
      return;
    }

    setIsSubmitting(true);
    try {
      const [startH, startM] = formStartTime.split(":").map(Number);
      const [endH, endM] = formEndTime.split(":").map(Number);
      const sessionDateObj = parseISO(formDate);

      const startTimestamp = new Date(sessionDateObj).setHours(
        startH,
        startM,
        0,
        0,
      );
      const endTimestamp = new Date(sessionDateObj).setHours(
        endH,
        endM,
        0,
        0,
      );

      await recordTeachingSession({
        classId: formClassId,
        subjectId: formSubjectId === "none" ? undefined : formSubjectId,
        noteId: formNoteId === "none" ? undefined : formNoteId,
        date: formDate,
        startTime: startTimestamp,
        endTime: endTimestamp,
        durationMinutes: manualDurationMinutes,
      });

      toast.success(t("teachingLogs.successCreate"));
      setIsAddOpen(false);
    } catch {
      toast.error(t("teachingLogs.errorCreate"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteSession = async () => {
    if (!sessionToDelete) return;
    setIsDeleting(true);
    try {
      await deleteTeachingSession(sessionToDelete.id);
      toast.success(t("teachingLogs.successDelete"));
      setSessionToDelete(null);
    } catch {
      toast.error(t("teachingLogs.errorDelete"));
    } finally {
      setIsDeleting(false);
    }
  };

  // Filtered detailed logs
  const filteredSessions = useMemo(() => {
    if (!teachingSessions) return [];

    return teachingSessions.filter((session) => {
      if (
        selectedClassFilter !== "all" &&
        session.classId !== selectedClassFilter
      ) {
        return false;
      }

      if (selectedSubjectFilter !== "all") {
        if (
          selectedSubjectFilter === "general" &&
          session.subjectId !== undefined
        ) {
          return false;
        }
        if (
          selectedSubjectFilter !== "general" &&
          session.subjectId !== selectedSubjectFilter
        ) {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const clsName =
          classesById.get(session.classId)?.name?.toLowerCase() || "";
        const subjName = session.subjectId
          ? subjectsById.get(session.subjectId)?.name?.toLowerCase() || ""
          : "";
        const noteTitle = session.noteId
          ? notesById.get(session.noteId)?.title?.toLowerCase() || ""
          : "";
        const dateStr = session.date.toLowerCase();

        const matches =
          clsName.includes(query) ||
          subjName.includes(query) ||
          noteTitle.includes(query) ||
          dateStr.includes(query);

        if (!matches) return false;
      }

      return true;
    });
  }, [
    teachingSessions,
    selectedClassFilter,
    selectedSubjectFilter,
    searchQuery,
    classesById,
    subjectsById,
    notesById,
  ]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    selectedClassFilter !== "all" ||
    selectedSubjectFilter !== "all";

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedClassFilter("all");
    setSelectedSubjectFilter("all");
  };

  const formatSessionDate = (session: TeachingSession) => {
    try {
      if (session.startTime && Number.isFinite(session.startTime)) {
        return format(new Date(session.startTime), "EEEE, d MMM yyyy", {
          locale: currentLocale,
        });
      }
      return format(parseISO(session.date), "EEEE, d MMM yyyy", {
        locale: currentLocale,
      });
    } catch {
      return session.date;
    }
  };

  const formatSessionTimeRange = (session: TeachingSession) => {
    try {
      if (
        session.startTime &&
        session.endTime &&
        Number.isFinite(session.startTime) &&
        Number.isFinite(session.endTime)
      ) {
        return `${format(new Date(session.startTime), "HH:mm")} - ${format(
          new Date(session.endTime),
          "HH:mm",
        )}`;
      }
      return "-";
    } catch {
      return "-";
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 pb-12 view-enter">
      <PageHeader
        title={t("teachingLogs.title")}
        description={t("teachingLogs.desc")}
        actions={
          <Button onClick={openAddDialog} size="sm">
            <Plus className="size-4" aria-hidden="true" />
            {t("teachingLogs.addManualBtn")}
          </Button>
        }
      />

      {loadError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>{t("common.error")}</AlertTitle>
          <AlertDescription>{t("teachingLogs.loadError")}</AlertDescription>
        </Alert>
      )}

      {/* Row 1: Neutral KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx} size="sm" className="min-h-[120px] justify-between">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="size-4 rounded-sm" />
              </CardHeader>
              <CardContent className="space-y-2">
                <Skeleton className="h-8 w-20" />
                <Skeleton className="h-3 w-32" />
              </CardContent>
            </Card>
          ))
        ) : (
          <>
            {/* Metric 1: Total Teaching Hours */}
            <Card size="sm" className="min-h-[120px] justify-between">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {t("teachingLogs.totalHours")}
                </CardTitle>
                <Clock
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                  {teachingStats.totalHours}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    {t("teachingLogs.hoursUnit")}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("teachingLogs.totalHoursDesc")}
                </p>
              </CardContent>
            </Card>

            {/* Metric 2: Total Recorded Sessions */}
            <Card size="sm" className="min-h-[120px] justify-between">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {t("teachingLogs.totalSessions")}
                </CardTitle>
                <BookOpen
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                  {teachingStats.totalSessions}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("teachingLogs.totalSessionsDesc")}
                </p>
              </CardContent>
            </Card>

            {/* Metric 3: Average Session Duration */}
            <Card size="sm" className="min-h-[120px] justify-between">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {t("teachingLogs.avgDuration")}
                </CardTitle>
                <Timer
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                  {avgDurationMinutes}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    {t("teachingLogs.minutesUnit")}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("teachingLogs.avgDurationDesc")}
                </p>
              </CardContent>
            </Card>

            {/* Metric 4: Sessions This Month */}
            <Card size="sm" className="min-h-[120px] justify-between">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {t("teachingLogs.thisMonthSessions")}
                </CardTitle>
                <CalendarDays
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                  {thisMonthCount}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("teachingLogs.thisMonthSessionsDesc")}
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* Row 2: Teaching Hours Analytics Chart */}
      <Card className="flex flex-col">
        <CardHeader className="border-b border-border pb-4">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <BarChart3
              className="size-4 text-muted-foreground"
              aria-hidden="true"
            />
            {t("teachingLogs.hoursChartTitle")}
          </CardTitle>
          <CardDescription>{t("teachingLogs.hoursChartDesc")}</CardDescription>
          <CardAction>
            <Tabs
              value={String(chartMonths)}
              onValueChange={(value) => setChartMonths(value === "12" ? 12 : 6)}
            >
              <TabsList>
                <TabsTrigger value="6" className="text-xs">
                  {t("teachingLogs.sixMonths")}
                </TabsTrigger>
                <TabsTrigger value="12" className="text-xs">
                  {t("teachingLogs.twelveMonths")}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </CardAction>
        </CardHeader>

        <CardContent className="min-h-[220px] pt-0">
          {loadError ? (
            <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">
              {t("common.empty")}
            </div>
          ) : chartReady ? (
            <Suspense
              fallback={<Skeleton className="h-[220px] w-full rounded-lg" />}
            >
              <TeachingStatsChart
                data={teachingStats.chartData}
                emptyLabel={t("common.empty")}
                hoursLabel={t("teachingLogs.hoursUnit")}
                titleLabel={t("teachingLogs.hoursChartTitle")}
              />
            </Suspense>
          ) : (
            <Skeleton
              className="h-[220px] w-full rounded-lg"
              aria-hidden="true"
            />
          )}
        </CardContent>
      </Card>

      {/* Row 3: Detailed Teaching Logs Table & Filters */}
      <Card className="flex flex-col">
        <CardHeader className="border-b border-border pb-4">
          <div className="flex flex-col items-stretch justify-between gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label={t("teachingLogs.filterSearchPlaceholder")}
                placeholder={t("teachingLogs.filterSearchPlaceholder")}
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Class Filter */}
              <Select
                value={selectedClassFilter}
                onValueChange={setSelectedClassFilter}
              >
                <SelectTrigger
                  className="min-w-[150px]"
                  aria-label={t("teachingLogs.filterAllClasses")}
                >
                  <SelectValue placeholder={t("teachingLogs.filterAllClasses")}>
                    {(value) =>
                      value === "all"
                        ? t("teachingLogs.filterAllClasses")
                        : classesById.get(value)?.name ??
                          t("teachingLogs.filterAllClasses")
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("teachingLogs.filterAllClasses")}
                  </SelectItem>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Subject Filter */}
              <Select
                value={selectedSubjectFilter}
                onValueChange={setSelectedSubjectFilter}
              >
                <SelectTrigger
                  className="min-w-[160px]"
                  aria-label={t("teachingLogs.filterAllSubjects")}
                >
                  <SelectValue
                    placeholder={t("teachingLogs.filterAllSubjects")}
                  >
                    {(value) =>
                      value === "all"
                        ? t("teachingLogs.filterAllSubjects")
                        : value === "general"
                          ? t("teachingLogs.generalSubject")
                          : subjectsById.get(value)?.name ??
                            t("teachingLogs.filterAllSubjects")
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("teachingLogs.filterAllSubjects")}
                  </SelectItem>
                  <SelectItem value="general">
                    {t("teachingLogs.generalSubject")}
                  </SelectItem>
                  {subjects.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetFilters}
                >
                  <X className="size-3.5" aria-hidden="true" />
                  {t("teachingLogs.resetFilter")}
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-0">
          {isLoading ? (
            <div className="space-y-3 py-2">
              <Skeleton className="h-10 w-full rounded-md" />
              <Skeleton className="h-12 w-full rounded-md" />
              <Skeleton className="h-12 w-full rounded-md" />
              <Skeleton className="h-12 w-full rounded-md" />
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="mb-3 flex size-12 items-center justify-center rounded-xl border border-border bg-muted/50 text-muted-foreground">
                <History className="size-6" aria-hidden="true" />
              </div>
              <h2 className="mb-1 text-base font-semibold text-foreground">
                {hasActiveFilters
                  ? t("teachingLogs.noLogsFiltered")
                  : t("teachingLogs.noLogsTitle")}
              </h2>
              {!hasActiveFilters && (
                <p className="mb-4 max-w-md text-xs text-muted-foreground leading-relaxed">
                  {t("teachingLogs.noLogsDesc")}
                </p>
              )}
              {hasActiveFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetFilters}
                >
                  {t("teachingLogs.resetFilter")}
                </Button>
              ) : (
                <Button type="button" onClick={openAddDialog} size="sm">
                  <Plus className="size-4" aria-hidden="true" />
                  {t("teachingLogs.addManualBtn")}
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop Table View */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("teachingLogs.tableHeaderDate")}</TableHead>
                      <TableHead>{t("teachingLogs.tableHeaderTime")}</TableHead>
                      <TableHead>
                        {t("teachingLogs.tableHeaderClass")}
                      </TableHead>
                      <TableHead>
                        {t("teachingLogs.tableHeaderSubject")}
                      </TableHead>
                      <TableHead>
                        {t("teachingLogs.tableHeaderMaterial")}
                      </TableHead>
                      <TableHead>
                        {t("teachingLogs.tableHeaderDuration")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("teachingLogs.tableHeaderActions")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSessions.map((session) => {
                      const cls = classesById.get(session.classId);
                      const subj = session.subjectId
                        ? subjectsById.get(session.subjectId)
                        : undefined;
                      const note = session.noteId
                        ? notesById.get(session.noteId)
                        : undefined;

                      return (
                        <TableRow key={session.id}>
                          {/* Date */}
                          <TableCell className="font-medium tabular-nums">
                            <div className="flex items-center gap-2">
                              <Calendar
                                className="size-3.5 text-muted-foreground"
                                aria-hidden="true"
                              />
                              <span>{formatSessionDate(session)}</span>
                            </div>
                          </TableCell>

                          {/* Time Range */}
                          <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                            <div className="flex items-center gap-1.5">
                              <Clock3
                                className="size-3.5 text-muted-foreground"
                                aria-hidden="true"
                              />
                              <span>{formatSessionTimeRange(session)}</span>
                            </div>
                          </TableCell>

                          {/* Class */}
                          <TableCell>
                            <Badge variant="outline">
                              {cls?.name || t("teachingLogs.unassigned")}
                            </Badge>
                          </TableCell>

                          {/* Subject */}
                          <TableCell>
                            {subj ? (
                              <Badge variant="secondary">{subj.name}</Badge>
                            ) : (
                              <span className="text-xs italic text-muted-foreground">
                                {t("teachingLogs.generalSubject")}
                              </span>
                            )}
                          </TableCell>

                          {/* Material */}
                          <TableCell className="max-w-[200px] truncate">
                            {note ? (
                              <Link
                                to={`/materials/${note.id}/view`}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                              >
                                <FileText
                                  className="size-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span className="truncate">{note.title}</span>
                              </Link>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                {t("teachingLogs.unassigned")}
                              </span>
                            )}
                          </TableCell>

                          {/* Duration */}
                          <TableCell>
                            <Badge variant="success" className="tabular-nums">
                              <Gauge className="size-3" aria-hidden="true" />
                              {t("teachingLogs.taughtForMinutes", {
                                minutes: session.durationMinutes,
                              })}
                            </Badge>
                          </TableCell>

                          {/* Actions */}
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={t("teachingLogs.deleteBtn")}
                              onClick={() => setSessionToDelete(session)}
                              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Card List View */}
              <div className="space-y-3 md:hidden">
                {filteredSessions.map((session) => {
                  const cls = classesById.get(session.classId);
                  const subj = session.subjectId
                    ? subjectsById.get(session.subjectId)
                    : undefined;
                  const note = session.noteId
                    ? notesById.get(session.noteId)
                    : undefined;

                  return (
                    <div
                      key={session.id}
                      className="space-y-3 rounded-lg border border-border bg-muted/30 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground tabular-nums">
                            <Calendar
                              className="size-3.5 text-muted-foreground"
                              aria-hidden="true"
                            />
                            <span>{formatSessionDate(session)}</span>
                          </div>
                          <div className="flex items-center gap-1 font-mono text-xs text-muted-foreground tabular-nums">
                            <Clock3 className="size-3.5" aria-hidden="true" />
                            <span>{formatSessionTimeRange(session)}</span>
                          </div>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t("teachingLogs.deleteBtn")}
                          onClick={() => setSessionToDelete(session)}
                          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline">
                          {cls?.name || t("teachingLogs.unassigned")}
                        </Badge>
                        {subj ? (
                          <Badge variant="secondary">{subj.name}</Badge>
                        ) : (
                          <span className="text-xs italic text-muted-foreground">
                            {t("teachingLogs.generalSubject")}
                          </span>
                        )}
                      </div>

                      {note && (
                        <Link
                          to={`/materials/${note.id}/view`}
                          className="flex items-center gap-1.5 rounded-md border border-border bg-card p-2 text-xs font-medium text-primary hover:underline"
                        >
                          <FileText
                            className="size-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">{note.title}</span>
                        </Link>
                      )}

                      <Separator />

                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">
                          {t("teachingLogs.calculatedDuration")}
                        </span>
                        <Badge variant="success" className="tabular-nums">
                          {t("teachingLogs.taughtForMinutes", {
                            minutes: session.durationMinutes,
                          })}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Dialog: Record Manual Teaching Session */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleSaveManualSession}>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Clock className="size-4 text-primary" aria-hidden="true" />
                {t("teachingLogs.addManualTitle")}
              </DialogTitle>
              <DialogDescription>
                {t("teachingLogs.addManualDesc")}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              {/* Class (Required) */}
              <div className="space-y-1.5">
                <Label>
                  {t("teachingLogs.selectClass")}{" "}
                  <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={formClassId}
                  onValueChange={handleFormClassChange}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue
                      placeholder={t("teachingLogs.selectClassPlaceholder")}
                    >
                      {(value) =>
                        classesById.get(value)?.name ??
                        t("teachingLogs.selectClassPlaceholder")
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Subject (Optional) */}
              <div className="space-y-1.5">
                <Label>{t("teachingLogs.selectSubject")}</Label>
                <Select value={formSubjectId} onValueChange={setFormSubjectId}>
                  <SelectTrigger className="w-full">
                    <SelectValue
                      placeholder={t("teachingLogs.selectSubjectPlaceholder")}
                    >
                      {(value) =>
                        value === "none"
                          ? t("teachingLogs.generalSubject")
                          : subjectsById.get(value)?.name ??
                            t("teachingLogs.selectSubjectPlaceholder")
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">
                      {t("teachingLogs.generalSubject")}
                    </SelectItem>
                    {availableSubjectsForForm.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Material (Optional) */}
              <div className="space-y-1.5">
                <Label>{t("teachingLogs.selectMaterial")}</Label>
                <Select value={formNoteId} onValueChange={setFormNoteId}>
                  <SelectTrigger className="w-full">
                    <SelectValue
                      placeholder={t("teachingLogs.selectMaterialPlaceholder")}
                    >
                      {(value) =>
                        value === "none"
                          ? t("teachingLogs.noMaterial")
                          : notesById.get(value)?.title ??
                            t("teachingLogs.selectMaterialPlaceholder")
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">
                      {t("teachingLogs.noMaterial")}
                    </SelectItem>
                    {availableMaterialsForForm.map((n) => (
                      <SelectItem key={n.id} value={n.id}>
                        {n.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Session Date */}
              <div className="space-y-1.5">
                <Label>{t("teachingLogs.sessionDate")}</Label>
                <DatePicker
                  value={formDate}
                  onChange={setFormDate}
                  clearable={false}
                />
              </div>

              {/* Start & End Time */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{t("teachingLogs.startTime")}</Label>
                  <TimePicker
                    value={formStartTime}
                    onChange={setFormStartTime}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("teachingLogs.endTime")}</Label>
                  <TimePicker value={formEndTime} onChange={setFormEndTime} />
                </div>
              </div>

              {/* Calculated Duration Banner */}
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 p-3">
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <Gauge className="size-4 text-primary" aria-hidden="true" />
                  <span>{t("teachingLogs.calculatedDuration")}:</span>
                </div>
                <Badge
                  variant={
                    manualDurationMinutes > 0 ? "success" : "destructive"
                  }
                  className="tabular-nums"
                >
                  {manualDurationMinutes > 0
                    ? t("teachingLogs.taughtForMinutes", {
                        minutes: manualDurationMinutes,
                      })
                    : t("teachingLogs.errorInvalidTime")}
                </Badge>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddOpen(false)}
              >
                {t("teachingLogs.cancelBtn")}
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || manualDurationMinutes <= 0}
              >
                {isSubmitting
                  ? t("teachingLogs.savingSession")
                  : t("teachingLogs.saveSession")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* AlertDialog: Delete Confirmation */}
      <AlertDialog
        open={sessionToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setSessionToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-4" aria-hidden="true" />
              {t("teachingLogs.deleteTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("teachingLogs.deleteConfirm")}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {sessionToDelete && (
            <div className="space-y-1 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
              <div>
                {t("teachingLogs.tableHeaderDate")}:{" "}
                <span className="font-mono text-foreground tabular-nums">
                  {sessionToDelete.date}
                </span>
              </div>
              <div>
                {t("teachingLogs.tableHeaderClass")}:{" "}
                <span className="font-medium text-foreground">
                  {classesById.get(sessionToDelete.classId)?.name ||
                    t("teachingLogs.unassigned")}
                </span>
              </div>
              <div>
                {t("teachingLogs.tableHeaderDuration")}:{" "}
                <span className="font-mono text-foreground tabular-nums">
                  {sessionToDelete.durationMinutes}{" "}
                  {t("teachingLogs.minutesUnit")}
                </span>
              </div>
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>
              {t("teachingLogs.cancelBtn")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={handleDeleteSession}
            >
              {t("teachingLogs.deleteBtn")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default TeachingLogsView;
