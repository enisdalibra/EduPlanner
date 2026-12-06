import { useState } from "react";
import { useNavigate } from "react-router";
import {
  addMonths,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  subMonths,
} from "date-fns";
import { enUS as localeEn, id as localeId } from "date-fns/locale";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Calendar,
  CalendarX,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Plus,
  Trash2,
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
} from "@/components/ui/dialog";
import { SimpleTooltip } from "@/components/ui/simple-tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { db, type Task } from "@/db/database";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";
import { deleteTask, toggleTaskStatus } from "./api";
import { useCalendarModel } from "./hooks/useCalendarModel";
import { TaskDialog } from "./TaskDialog";

export function CalendarView() {
  const navigate = useNavigate();
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [completedColor, setCompletedColor] = useState<"primary" | "success">(
    "success",
  );
  const [isDayTasksOpen, setIsDayTasksOpen] = useState(false);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [taskToEdit, setTaskToEdit] = useState<Task | undefined>(undefined);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [isDeletingTask, setIsDeletingTask] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const { t, language } = useTranslation();
  const currentLocale = language === "id" ? localeId : localeEn;

  const calendarData = useLiveQuery(async () => {
    try {
      const [tasks, classes, subjects, schedules] = await Promise.all([
        db.tasks.toArray(),
        db.classes.toArray(),
        db.subjects.toArray(),
        db.schedules.toArray(),
      ]);
      setLoadError(false);
      return { tasks, classes, subjects, schedules };
    } catch {
      setLoadError(true);
      return null;
    }
  });

  const isLoading = calendarData === undefined && !loadError;
  const tasks = calendarData?.tasks;
  const classes = calendarData?.classes;
  const subjects = calendarData?.subjects;
  const schedules = calendarData?.schedules;

  const [permissionStatus, setPermissionStatus] = useState<string>(
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "denied",
  );

  const requestNotificationPermission = async () => {
    if (typeof window !== "undefined" && "Notification" in window) {
      const res = await Notification.requestPermission();
      setPermissionStatus(res);
      window.dispatchEvent(
        new Event("eduplanner:notification-permission-changed"),
      );
      if (res === "granted") {
        toast.success(t("calendarPage.notificationGranted"));
      } else if (res === "denied") {
        toast.warning(t("calendarPage.notificationDenied"));
      }
    }
  };

  const { weekdays, gridDays, schedulesByDateStr, selectedDateTasks } =
    useCalendarModel({
      currentMonth,
      selectedDate: date,
      language,
      tasks,
      classes,
      subjects,
      schedules,
    });

  const openNewTaskDialog = () => {
    setTaskToEdit(undefined);
    setIsDialogOpen(true);
  };

  const openEditTaskDialog = (task: Task) => {
    setTaskToEdit(task);
    setIsDialogOpen(true);
  };

  const handleJumpToday = () => {
    const today = new Date();
    setCurrentMonth(today);
    setDate(today);
  };

  const handleToggleTask = async (taskId: string) => {
    setBusyTaskId(taskId);
    try {
      await toggleTaskStatus(taskId);
    } catch {
      toast.error(t("calendarPage.errorToggle"));
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleConfirmDeleteTask = async () => {
    if (!taskToDelete) return;
    setIsDeletingTask(true);
    try {
      await deleteTask(taskToDelete.id);
      setTaskToDelete(null);
    } catch {
      toast.error(t("calendarPage.errorDelete"));
    } finally {
      setIsDeletingTask(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 pb-8 view-enter">
      {/* Notification Permission Banner */}
      {permissionStatus === "default" && (
        <Alert className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Bell
              className="mt-0.5 size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <AlertTitle>{t("scheduling.notificationBanner")}</AlertTitle>
            </div>
          </div>
          <Button
            size="sm"
            onClick={requestNotificationPermission}
            className="w-full shrink-0 sm:w-auto"
          >
            {t("scheduling.btnEnableNotification")}
          </Button>
        </Alert>
      )}

      <PageHeader
        title={t("calendarPage.title")}
        description={t("calendarPage.desc")}
        actions={
          <Button onClick={openNewTaskDialog} disabled={!date} size="sm">
            <Plus className="size-4" aria-hidden="true" />
            {t("calendarPage.btnAdd")}
          </Button>
        }
      />

      {loadError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>{t("common.error")}</AlertTitle>
          <AlertDescription>{t("calendarPage.loadError")}</AlertDescription>
        </Alert>
      )}

      <Card className="w-full">
        {/* Month Navigation Header */}
        <CardHeader className="border-b border-border pb-4">
          <CardTitle className="text-lg font-semibold capitalize sm:text-xl">
            {format(currentMonth, "MMMM yyyy", { locale: currentLocale })}
          </CardTitle>
          <CardDescription>{t("calendarPage.clickDateHint")}</CardDescription>
          <CardAction>
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="xs" onClick={handleJumpToday}>
                {t("calendarPage.todayBtn")}
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label={t("calendarPage.prevMonth")}
                onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label={t("calendarPage.nextMonth")}
                onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </CardAction>
        </CardHeader>

        <CardContent className="space-y-2 pt-0">
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {weekdays.map((dayLabel, idx) => (
              <div
                key={idx}
                className="py-1 text-center text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
              >
                {dayLabel}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          {isLoading ? (
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {Array.from({ length: 35 }).map((_, idx) => (
                <Skeleton
                  key={idx}
                  className="h-14 rounded-lg sm:h-[76px] md:h-[84px]"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {gridDays.map((day, idx) => {
                const isSelected = Boolean(date && isSameDay(day, date));
                const isCurrentMonth = isSameMonth(day, currentMonth);
                const dateStr = format(day, "yyyy-MM-dd");

                const dayTasks = tasks?.filter((item) => item.date === dateStr) ?? [];
                const totalTasks = dayTasks.length;
                const completedTasks = dayTasks.filter(
                  (item) => item.status === "completed",
                ).length;
                const isAllDone =
                  totalTasks > 0 && completedTasks === totalTasks;
                const isTodayDay = isToday(day);
                const isFutureDay = day > new Date();

                const dayClasses = schedulesByDateStr[dateStr] ?? [];

                const openDayModal = () => {
                  setDate(day);
                  setIsDayTasksOpen(true);
                };

                return (
                  <div
                    key={idx}
                    className={cn(
                      "relative flex h-14 flex-col justify-between rounded-lg border p-1.5 select-none transition-colors sm:h-[76px] sm:p-2 md:h-[84px]",
                      isSelected &&
                        "z-10 ring-2 ring-primary ring-offset-2 ring-offset-background",
                      !isCurrentMonth
                        ? "border-transparent bg-muted/20 text-muted-foreground/45 hover:bg-muted/35"
                        : totalTasks === 0
                          ? "border-border/70 bg-muted/25 text-foreground hover:bg-muted/50"
                          : isAllDone
                            ? completedColor === "success"
                              ? "border-success bg-success text-success-foreground hover:bg-success/90"
                              : "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
                            : cn(
                                "border-border bg-card text-card-foreground hover:border-foreground/25 hover:bg-muted/30",
                                isFutureDay && "border-dashed",
                              ),
                    )}
                  >
                    <button
                      type="button"
                      aria-label={format(day, "EEEE, d MMMM yyyy", {
                        locale: currentLocale,
                      })}
                      onClick={openDayModal}
                      className="absolute inset-0 cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />

                    {/* Date Number and Today indicator */}
                    <div className="pointer-events-none flex w-full items-start justify-between">
                      <span
                        className={cn(
                          "text-xs font-semibold tracking-tight tabular-nums sm:text-sm",
                          isTodayDay &&
                            !isAllDone &&
                            "rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary",
                        )}
                      >
                        {format(day, "d")}
                      </span>

                      {isTodayDay && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "size-1.5 shrink-0 rounded-full",
                            isAllDone
                              ? "bg-current"
                              : "bg-primary",
                          )}
                        />
                      )}
                    </div>

                    {/* Class Schedules Chips */}
                    {dayClasses.length > 0 && (
                      <div className="relative z-10 mt-0.5 flex w-full flex-col gap-0.5 overflow-hidden">
                        {dayClasses.slice(0, 2).map(({ schedule, cls }) => (
                          <button
                            key={schedule.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/classes/${cls.id}`);
                            }}
                            className={cn(
                              "z-10 flex w-full items-center justify-between truncate rounded px-1 py-0.5 text-left text-[9px] font-medium transition-colors sm:text-[10px]",
                              isAllDone
                                ? "border border-current/15 bg-background/15 text-current hover:bg-background/25"
                                : "border border-primary/15 bg-primary/10 text-primary hover:bg-primary/15",
                            )}
                          >
                            <span className="truncate">{cls.name}</span>
                            <span className="ml-1 shrink-0 font-mono text-[8px] opacity-80 tabular-nums">
                              {schedule.startTime}
                            </span>
                          </button>
                        ))}
                        {dayClasses.length > 2 && (
                          <span
                            className={cn(
                              "self-end pr-0.5 text-[8px] font-medium tabular-nums",
                              isAllDone
                                ? "text-current/80"
                                : "text-muted-foreground",
                            )}
                          >
                            {t("calendarPage.moreClasses", {
                              count: dayClasses.length - 2,
                            })}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Task Indicators */}
                    {totalTasks > 0 && (
                      <div className="mt-auto flex w-full flex-col items-center gap-0.5">
                        <span
                          className={cn(
                            "text-[10px] font-medium tabular-nums",
                            isAllDone
                              ? "text-current/90"
                              : "text-muted-foreground",
                          )}
                        >
                          {completedTasks}/{totalTasks}
                        </span>

                        <div className="flex max-w-full flex-wrap justify-center gap-0.5 sm:gap-1">
                          {dayTasks.map((task) => (
                            <span
                              key={task.id}
                              className={cn(
                                "size-1 rounded-full sm:size-1.5",
                                task.status === "completed"
                                  ? isAllDone
                                    ? "bg-current"
                                    : completedColor === "success"
                                      ? "bg-success"
                                      : "bg-primary"
                                  : "bg-destructive",
                              )}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>

        {/* Legend and Completed Color Selector */}
        <CardFooter className="flex flex-col items-center justify-between gap-3 sm:flex-row">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-medium text-muted-foreground">
              {t("calendarPage.completedColorLabel")}
            </span>
            <Tabs
              value={completedColor}
              onValueChange={(value) =>
                setCompletedColor(value === "primary" ? "primary" : "success")
              }
            >
              <TabsList>
                <TabsTrigger value="primary" className="text-xs">
                  <span className="size-2 rounded-full bg-primary" />
                  {t("calendarPage.colorPrimary")}
                </TabsTrigger>
                <TabsTrigger value="success" className="text-xs">
                  <span className="size-2 rounded-full bg-success" />
                  {t("calendarPage.colorSuccess")}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="flex flex-wrap justify-center gap-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  "size-2.5 shrink-0 rounded-full",
                  completedColor === "success" ? "bg-success" : "bg-primary",
                )}
              />
              <span>{t("calendarPage.legendAllDone")}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="size-2.5 shrink-0 rounded-full bg-destructive" />
              <span>{t("calendarPage.legendUncompleted")}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="size-2.5 shrink-0 rounded-full border border-dashed border-muted-foreground" />
              <span>{t("calendarPage.legendFuture")}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="size-2.5 shrink-0 rounded-full border border-border bg-muted" />
              <span>{t("calendarPage.legendNoTasks")}</span>
            </div>
          </div>
        </CardFooter>
      </Card>

      {/* Day Tasks Manager Dialog */}
      <Dialog open={isDayTasksOpen} onOpenChange={setIsDayTasksOpen}>
        <DialogContent className="max-h-[85vh] w-[90vw] overflow-y-auto sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calendar className="size-4 text-primary" aria-hidden="true" />
              {date
                ? format(date, "EEEE, d MMMM yyyy", { locale: currentLocale })
                : t("calendarPage.selectDateText")}
            </DialogTitle>
            <DialogDescription>{t("calendarPage.listDesc")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            {selectedDateTasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center text-sm text-muted-foreground">
                <CalendarX
                  className="mb-3 size-10 text-muted-foreground/50"
                  aria-hidden="true"
                />
                {t("calendarPage.emptyState")}
              </div>
            ) : (
              <ul className="max-h-[50vh] space-y-2.5 overflow-y-auto pr-1">
                {selectedDateTasks.map((task) => {
                  const cls = task.classId
                    ? classes?.find((c) => c.id === task.classId)
                    : null;
                  const subj = task.subjectId
                    ? subjects?.find((s) => s.id === task.subjectId)
                    : null;

                  return (
                    <li
                      key={task.id}
                      className={cn(
                        "flex items-start justify-between gap-2 rounded-lg border p-3.5 transition-colors",
                        task.status === "completed"
                          ? "border-border/60 bg-muted/30 opacity-65"
                          : "border-border bg-card hover:border-foreground/25 hover:bg-muted/30",
                      )}
                    >
                      <div className="flex w-full flex-1 items-start text-left">
                        <SimpleTooltip
                          content={
                            task.status === "completed"
                              ? t("calendarPage.tooltipMarkUndone")
                              : t("calendarPage.tooltipMarkDone")
                          }
                        >
                          <button
                            type="button"
                            disabled={busyTaskId === task.id}
                            aria-label={
                              task.status === "completed"
                                ? t("calendarPage.tooltipMarkUndone")
                                : t("calendarPage.tooltipMarkDone")
                            }
                            className="mt-0.5 mr-3 shrink-0 cursor-pointer text-muted-foreground transition-colors hover:text-primary disabled:opacity-50"
                            onClick={() => void handleToggleTask(task.id)}
                          >
                            {task.status === "completed" ? (
                              <CheckCircle2
                                className="size-5 text-success"
                                aria-hidden="true"
                              />
                            ) : (
                              <Circle className="size-5" aria-hidden="true" />
                            )}
                          </button>
                        </SimpleTooltip>

                        <button
                          type="button"
                          onClick={() => openEditTaskDialog(task)}
                          className="min-w-0 flex-1 cursor-pointer space-y-1.5 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "mr-1 text-sm font-semibold",
                                task.status === "completed"
                                  ? "text-muted-foreground line-through"
                                  : "text-foreground",
                              )}
                            >
                              {task.title}
                            </span>
                            {cls && <Badge variant="outline">{cls.name}</Badge>}
                            {subj && (
                              <Badge variant="secondary">{subj.name}</Badge>
                            )}
                          </div>

                          {(task.startTime || task.endTime) && (
                            <div className="flex items-center gap-1 font-mono text-xs text-muted-foreground tabular-nums">
                              <Clock className="size-3.5" aria-hidden="true" />
                              {task.startTime || "?"}{" "}
                              {task.endTime ? `- ${task.endTime}` : ""}
                            </div>
                          )}

                          {task.description && (
                            <p className="line-clamp-2 text-xs text-muted-foreground leading-relaxed">
                              {task.description}
                            </p>
                          )}

                          {task.deadline && (
                            <Badge variant="destructive" className="tabular-nums">
                              {t("calendarPage.deadlinePrefix")}{" "}
                              {format(
                                new Date(task.deadline),
                                "d MMM yyyy, HH:mm",
                                { locale: currentLocale },
                              ).replace(", 00:00", "")}
                            </Badge>
                          )}

                          {task.tags && task.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {task.tags.map((tag) => (
                                <Badge key={tag} variant="secondary">
                                  {tag}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </button>
                      </div>

                      <SimpleTooltip content={t("calendarPage.tooltipDelete")}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={busyTaskId === task.id}
                          aria-label={t("calendarPage.tooltipDelete")}
                          onClick={() => setTaskToDelete(task)}
                          className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </SimpleTooltip>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <DialogFooter className="flex-row justify-between sm:justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsDayTasksOpen(false)}
            >
              {t("common.close")}
            </Button>
            <Button
              type="button"
              onClick={() => {
                setIsDayTasksOpen(false);
                openNewTaskDialog();
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t("calendarPage.btnAdd")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TaskDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        defaultDate={date}
        taskToEdit={taskToEdit}
      />

      <AlertDialog
        open={taskToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setTaskToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-4" aria-hidden="true" />
              {t("calendarPage.tooltipDelete")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("calendarPage.deleteConfirm")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingTask}>
              {t("calendarPage.btnCancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeletingTask}
              onClick={handleConfirmDeleteTask}
            >
              {t("calendarPage.btnRemove")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
