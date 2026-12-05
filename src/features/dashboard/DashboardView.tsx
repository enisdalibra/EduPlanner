import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Calendar,
  Check,
  ClipboardList,
  Clock,
  Download,
  FileText,
  HardDrive,
  History,
  Loader2,
  School,
  Smile,
  Timer,
  Users,
  Zap,
} from "lucide-react";

import { PageHeader } from "@/components/shared/PageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";
import { useDashboardStats } from "./hooks/useDashboardStats";

const TeachingStatsChart = lazy(() =>
  import("./components/TeachingStatsChart").then(({ TeachingStatsChart }) => ({
    default: TeachingStatsChart,
  })),
);

export function DashboardView() {
  const { t, language } = useTranslation();
  const [isExporting, setIsExporting] = useState(false);
  const [chartMonths, setChartMonths] = useState<6 | 12>(6);
  const [chartReady, setChartReady] = useState(false);
  const { stats, teachingStats, storageUsage, loadError } = useDashboardStats(
    chartMonths,
    language,
  );

  useEffect(() => {
    if (!stats) return;

    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(() => setChartReady(true), {
        timeout: 1_200,
      });
      return () => window.cancelIdleCallback(idleId);
    }

    const timeoutId = window.setTimeout(() => setChartReady(true), 250);
    return () => window.clearTimeout(timeoutId);
  }, [stats]);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const { BackupService } = await import("@/services/BackupService");
      const jsonString = await BackupService.generateExportPayload(2);
      const blob = new Blob([jsonString], { type: "application/json" });
      const url = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = url;
      a.download = `eduplanner_backup_${format(new Date(), "yyyyMMdd_HHmm")}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success(t("settings.successExport"));
    } catch {
      toast.error(t("settings.errorExport"));
    } finally {
      setIsExporting(false);
    }
  };

  const recentNotes = useMemo(
    () =>
      stats?.notes
        ? [...stats.notes]
            .sort(
              (a, b) =>
                new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
            )
            .slice(0, 3)
        : [],
    [stats?.notes],
  );

  const isLoading = stats === undefined && !loadError;
  const activeTasks = stats?.activeTasks ?? 0;
  const totalClasses = stats?.classes ?? 0;
  const totalStudents = stats?.students ?? 0;
  const todayClasses = stats?.todayClasses ?? [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 pb-8 view-enter">
      <PageHeader
        title={t("dashboard.title")}
        description={t("dashboard.desc")}
        actions={
          <Button onClick={handleExport} disabled={isExporting} size="sm">
            {isExporting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="size-4" aria-hidden="true" />
            )}
            {isExporting ? t("dashboard.exporting") : t("dashboard.exportBtn")}
          </Button>
        }
      />

      {loadError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>{t("common.error")}</AlertTitle>
          <AlertDescription>{t("dashboard.loadError")}</AlertDescription>
        </Alert>
      )}

      {/* Row 1: Neutral KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx} size="sm" className="min-h-[124px] justify-between">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="size-4 rounded-sm" />
              </CardHeader>
              <CardContent className="space-y-2">
                <Skeleton className="h-8 w-16" />
                <Skeleton className="h-3 w-32" />
              </CardContent>
            </Card>
          ))
        ) : (
          <>
            {/* Metric 1: Active Classes */}
            <Card size="sm" className="min-h-[124px] justify-between">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {t("dashboard.activeClasses")}
                </CardTitle>
                <School className="size-4 text-muted-foreground" aria-hidden="true" />
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                  {totalClasses}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("dashboard.yourTeach")}
                </p>
              </CardContent>
            </Card>

            {/* Metric 2: Total Students */}
            <Card size="sm" className="min-h-[124px] justify-between">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {t("dashboard.studentData")}
                </CardTitle>
                <Users className="size-4 text-muted-foreground" aria-hidden="true" />
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                  {totalStudents}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {totalStudents > 0 && totalClasses > 0
                    ? t("dashboard.studentScattered", { totalClasses })
                    : t("dashboard.noStudentData")}
                </p>
              </CardContent>
            </Card>

            {/* Metric 3: Pending Tasks */}
            <Card size="sm" className="min-h-[124px] justify-between">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {t("dashboard.tasksPending")}
                </CardTitle>
                <ClipboardList
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                  {activeTasks}
                </div>
                <p className="text-xs text-muted-foreground">
                  {activeTasks > 0
                    ? t("dashboard.tasksPendingHint")
                    : t("dashboard.tasksAllDoneHint")}
                </p>
              </CardContent>
            </Card>

            {/* Metric 4: Browser Storage */}
            <Card size="sm" className="min-h-[124px] justify-between">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {t("dashboard.localStorageStr")}
                </CardTitle>
                <HardDrive
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </CardHeader>
              <CardContent className="space-y-2.5">
                <div className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                  {storageUsage.used}
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{t("dashboard.browserIndexedDbStr")}</span>
                    <span className="font-medium text-foreground tabular-nums">
                      {storageUsage.percent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-300"
                      style={{ width: `${Math.min(storageUsage.percent, 100)}%` }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* Row 2: Today's Schedule & Quick Access */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Upcoming Classes Today */}
        <Card className="flex min-h-[360px] flex-col lg:col-span-5">
          <CardHeader className="border-b border-border pb-4">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Calendar className="size-4 text-muted-foreground" aria-hidden="true" />
              {t("dashboard.upcomingClassesToday")}
            </CardTitle>
            {todayClasses.length > 0 && (
              <CardAction>
                <Badge variant="secondary" className="tabular-nums">
                  {t("dashboard.classesCount", { count: todayClasses.length })}
                </Badge>
              </CardAction>
            )}
          </CardHeader>

          <CardContent className="flex flex-1 flex-col overflow-y-auto pt-0">
            {isLoading ? (
              <div className="space-y-3 py-2">
                <Skeleton className="h-20 w-full rounded-lg" />
                <Skeleton className="h-20 w-full rounded-lg" />
              </div>
            ) : todayClasses.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <div className="mb-3 flex size-12 items-center justify-center rounded-xl border border-border bg-muted/50 text-muted-foreground">
                  <Smile className="size-6" aria-hidden="true" />
                </div>
                <p className="max-w-[240px] text-sm font-medium text-muted-foreground text-balance">
                  {t("dashboard.noUpcomingClasses")}
                </p>
              </div>
            ) : (
              <div className="relative ml-2 space-y-4 border-l border-dashed border-border py-1 pl-5">
                {todayClasses.map(({ schedule, class: cls, subject, status }) => {
                  const isOngoing = status === "ongoing";
                  const isFinished = status === "finished";

                  return (
                    <div
                      key={schedule.id}
                      className={cn(
                        "relative transition-opacity",
                        isFinished && "opacity-65",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute top-4 -left-[25px] size-2.5 rounded-full border-2 border-card",
                          isOngoing
                            ? "bg-success"
                            : isFinished
                              ? "bg-muted-foreground/50"
                              : "bg-primary",
                        )}
                      />

                      <div
                        className={cn(
                          "flex flex-col justify-between gap-3 rounded-lg border p-3.5 transition-colors sm:flex-row sm:items-center",
                          isOngoing
                            ? "border-success/35 bg-success/5"
                            : "border-border bg-muted/30 hover:bg-muted/50",
                        )}
                      >
                        <div className="min-w-0 flex-1 space-y-1 text-left">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs font-medium text-muted-foreground tabular-nums">
                              {schedule.startTime} - {schedule.endTime}
                            </span>
                            <Badge
                              variant={
                                isOngoing
                                  ? "success"
                                  : isFinished
                                    ? "secondary"
                                    : "outline"
                              }
                            >
                              {isOngoing
                                ? t("dashboard.ongoing")
                                : isFinished
                                  ? t("dashboard.finished")
                                  : t("dashboard.upcoming")}
                            </Badge>
                          </div>

                          <h4 className="truncate text-sm font-semibold text-foreground">
                            {cls.name}
                          </h4>
                          <p className="truncate text-xs text-muted-foreground">
                            {subject?.name || t("classDetail.noSubject")}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center justify-end">
                          {isFinished ? (
                            <Badge variant="success">
                              <Check className="size-3" aria-hidden="true" />
                              {t("dashboard.finished")}
                            </Badge>
                          ) : (
                            <Link
                              to={`/classes/${cls.id}`}
                              className={buttonVariants({
                                variant: isOngoing ? "default" : "outline",
                                size: "xs",
                              })}
                            >
                              {isOngoing ? (
                                <Timer className="size-3.5" aria-hidden="true" />
                              ) : (
                                <ArrowRight className="size-3.5" aria-hidden="true" />
                              )}
                              {isOngoing
                                ? t("dashboard.openClass")
                                : t("dashboard.viewClass")}
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Entry Access */}
        <Card className="flex min-h-[360px] flex-col lg:col-span-7">
          <CardHeader className="border-b border-border pb-4">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Zap className="size-4 text-muted-foreground" aria-hidden="true" />
              {t("dashboard.quickAccess")}
            </CardTitle>
            <CardAction>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-chart-2" />
                  {t("dashboard.main")}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-muted-foreground/30" />
                  {t("dashboard.others")}
                </span>
              </div>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-1 items-end gap-3 pt-2 sm:gap-6">
            {[
              {
                to: "/attendance",
                main: stats?.bars.attendance.main ?? 0,
                other: stats?.bars.attendance.other ?? 0,
                label: t("dashboard.fillAttendance"),
              },
              {
                to: "/grades",
                main: stats?.bars.grades.main ?? 0,
                other: stats?.bars.grades.other ?? 0,
                label: t("dashboard.inputGrades"),
              },
              {
                to: "/calendar",
                main: stats?.bars.tasks.main ?? 0,
                other: stats?.bars.tasks.other ?? 0,
                label: t("dashboard.viewSchedule"),
              },
              {
                to: "/materials",
                main: stats?.bars.notes.main ?? 0,
                other: stats?.bars.notes.other ?? 0,
                label: t("sidebar.materials"),
              },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="group flex h-full flex-1 flex-col items-center justify-end gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex h-40 w-full items-end gap-1.5">
                  <div
                    className="w-full rounded-t-md bg-chart-2 transition-all duration-300 group-hover:opacity-85"
                    style={{ height: `${Math.max(item.main, 6)}%` }}
                  />
                  <div
                    className="w-full rounded-t-md bg-muted transition-all duration-300 group-hover:bg-muted-foreground/25"
                    style={{ height: `${Math.max(item.other, 4)}%` }}
                  />
                </div>
                <span className="text-center text-xs font-medium text-muted-foreground group-hover:text-foreground">
                  {item.label}
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Teaching Hours Analytics & Recent Notes */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Teaching Hours Analytics */}
        <Card className="flex min-h-[380px] flex-col lg:col-span-7">
          <CardHeader className="border-b border-border pb-4">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <BarChart3
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
              {t("dashboard.teachingHoursTitle")}
            </CardTitle>
            <CardDescription>{t("dashboard.teachingHoursDesc")}</CardDescription>
            <CardAction>
              <Tabs
                value={String(chartMonths)}
                onValueChange={(value) => setChartMonths(value === "12" ? 12 : 6)}
              >
                <TabsList>
                  <TabsTrigger value="6" className="text-xs">
                    {t("dashboard.sixMonths")}
                  </TabsTrigger>
                  <TabsTrigger value="12" className="text-xs">
                    {t("dashboard.twelveMonths")}
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col gap-5 pt-0">
            {/* Aggregated Hours & Sessions Summary */}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3.5 py-3">
                <div className="space-y-0.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t("dashboard.totalHours")}
                  </span>
                  <div className="text-xl font-semibold tracking-tight text-foreground tabular-nums">
                    {teachingStats.totalHours}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      {t("dashboard.hours")}
                    </span>
                  </div>
                </div>
                <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3.5 py-3">
                <div className="space-y-0.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t("dashboard.totalSessions")}
                  </span>
                  <div className="text-xl font-semibold tracking-tight text-foreground tabular-nums">
                    {teachingStats.totalSessions}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      {t("dashboard.sessionsUnit")}
                    </span>
                  </div>
                </div>
                <History
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
            </div>

            <Separator />

            {/* Area Chart Container */}
            <div className="min-h-[220px] flex-1">
              {chartReady ? (
                <Suspense fallback={<Skeleton className="h-[220px] w-full rounded-lg" />}>
                  <TeachingStatsChart
                    data={teachingStats.chartData}
                    emptyLabel={t("common.empty")}
                    hoursLabel={t("dashboard.hours")}
                    titleLabel={t("dashboard.teachingHoursTitle")}
                  />
                </Suspense>
              ) : (
                <Skeleton className="h-[220px] w-full rounded-lg" aria-hidden="true" />
              )}
            </div>
          </CardContent>
        </Card>

        {/* Recent Notes */}
        <Card className="flex min-h-[380px] flex-col overflow-hidden lg:col-span-5">
          <CardHeader className="border-b border-border pb-4">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <FileText
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
              {t("dashboard.recentNotes")}
            </CardTitle>
            <CardAction>
              <Link
                to="/materials"
                aria-label={t("dashboard.seeAllDesc")}
                className={buttonVariants({ variant: "ghost", size: "icon-xs" })}
              >
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col overflow-y-auto pt-0">
            {isLoading ? (
              <div className="space-y-3 py-2">
                <Skeleton className="h-14 w-full rounded-lg" />
                <Skeleton className="h-14 w-full rounded-lg" />
                <Skeleton className="h-14 w-full rounded-lg" />
              </div>
            ) : recentNotes.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <div className="mb-3 flex size-12 items-center justify-center rounded-xl border border-border bg-muted/50 text-muted-foreground">
                  <FileText className="size-6" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-muted-foreground">
                  {t("dashboard.noNotes")}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recentNotes.map((note, idx) => (
                  <Link
                    key={note.id}
                    to={`/materials/${note.id}/view`}
                    className="group block py-3.5 first:pt-0 last:pb-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div
                      className={cn(
                        "border-l-2 pl-3 text-left transition-colors",
                        idx === 0
                          ? "border-primary"
                          : "border-border group-hover:border-muted-foreground",
                      )}
                    >
                      <p className="truncate text-sm font-medium text-foreground group-hover:text-primary">
                        {note.title}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground leading-relaxed">
                        {note.content}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
