import { useCallback, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { format } from "date-fns";
import type { Locale } from "date-fns";
import { id as localeId, enUS as localeEn } from "date-fns/locale";
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";
import {
  AlertCircle,
  BarChart3,
  CalendarCheck2,
  CalendarX2,
  CheckCircle2,
  ClipboardList,
  FileText,
  Loader2,
  Save,
  Stethoscope,
  Users,
  XCircle,
} from "lucide-react";

import { db } from "@/db/database";
import { getSubjectsForClass } from "@/lib/subjectRelations";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";
import type { AttendanceStatus } from "@/services/AttendanceService";
import { PageHeader } from "@/components/shared/PageHeader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { useAttendanceEditor } from "../hooks/useAttendanceEditor";

interface AttendanceSectionProps {
  /** When set, scopes attendance and recap strictly to this class and hides the class selector. */
  classId?: string;
  /** When true, disables editing and saving attendance (e.g. archived class). */
  readOnly?: boolean;
  /** When true, renders a compact tab-friendly layout instead of a full page header. */
  embedded?: boolean;
}

const STATUS_META: Record<
  AttendanceStatus,
  {
    labelKey: string;
    short: string;
    icon: typeof CheckCircle2;
    colorVar: string;
    badgeVariant: "success" | "warning" | "secondary" | "destructive";
    iconClass: string;
  }
> = {
  hadir: {
    labelKey: "attendancePage.statusPresent",
    short: "H",
    icon: CheckCircle2,
    colorVar: "var(--success)",
    badgeVariant: "success",
    iconClass: "text-success",
  },
  sakit: {
    labelKey: "attendancePage.statusSick",
    short: "S",
    icon: Stethoscope,
    colorVar: "var(--warning)",
    badgeVariant: "warning",
    iconClass: "text-warning",
  },
  izin: {
    labelKey: "attendancePage.statusExcused",
    short: "I",
    icon: FileText,
    colorVar: "var(--muted-foreground)",
    badgeVariant: "secondary",
    iconClass: "text-muted-foreground",
  },
  alpa: {
    labelKey: "attendancePage.statusAbsent",
    short: "A",
    icon: XCircle,
    colorVar: "var(--destructive)",
    badgeVariant: "destructive",
    iconClass: "text-destructive",
  },
};

const STATUS_ORDER: AttendanceStatus[] = ["hadir", "sakit", "izin", "alpa"];

export function AttendanceSection({
  classId,
  readOnly = false,
  embedded = false,
}: AttendanceSectionProps) {
  const [date, setDate] = useState<Date>(new Date());
  const [selectedClassId, setSelectedClassId] = useState<string>(classId ?? "");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("none");
  const { t, language } = useTranslation();
  const currentLocale = language === "id" ? localeId : localeEn;
  const [activeTab, setActiveTab] = useState<"presensi" | "rekap">("presensi");

  const activeClassId = classId ?? selectedClassId;

  const classes = useLiveQuery(
    () => (classId ? [] : db.classes.filter((cls) => !cls.archivedAt).toArray()),
    [classId],
  );
  const subjects = useLiveQuery(() => db.subjects.toArray());
  const enrollments = useLiveQuery(() => db.classEnrollments.toArray());
  const formattedDate = format(date, "yyyy-MM-dd");

  const allClassAttendances = useLiveQuery(async () => {
    if (!activeClassId) return [];
    if (selectedSubjectId !== "none") {
      return await db.attendances
        .where("classId")
        .equals(activeClassId)
        .filter((a) => a.subjectId === selectedSubjectId)
        .toArray();
    }
    const records = await db.attendances
      .where("classId")
      .equals(activeClassId)
      .toArray();
    return records.filter((a) => !a.subjectId);
  }, [activeClassId, selectedSubjectId]);

  const uniqueDates = useMemo(() => {
    if (!allClassAttendances) return [];
    const dates = Array.from(new Set(allClassAttendances.map((a) => a.date)));
    return dates.sort();
  }, [allClassAttendances]);

  const availableSubjects = useMemo(() => {
    if (!activeClassId || !subjects || !enrollments) return [];
    return getSubjectsForClass(subjects, activeClassId, enrollments, readOnly);
  }, [subjects, activeClassId, enrollments, readOnly]);

  const onSubjectUnavailable = useCallback(() => setSelectedSubjectId("none"), []);
  const {
    drafts,
    students,
    isLoading,
    loadError,
    setStatus: handleStatusChange,
    setAllStatus,
    save: handleSave,
    chartData,
  } = useAttendanceEditor({
    classId: activeClassId,
    subjectId: selectedSubjectId,
    date: formattedDate,
    availableSubjects,
    onSubjectUnavailable,
    includeHistorical: readOnly,
    readOnly,
  });

  const localizedChartData = useMemo(
    () =>
      chartData.map((entry) => ({
        ...entry,
        label: t(STATUS_META[entry.key].labelKey),
      })),
    [chartData, t],
  );

  const chartConfig = useMemo<ChartConfig>(
    () => ({
      value: {
        label: t("attendancePage.chartCountLabel"),
        color: "var(--primary)",
      },
      hadir: {
        label: t("attendancePage.statusPresent"),
        color: "var(--success)",
      },
      sakit: {
        label: t("attendancePage.statusSick"),
        color: "var(--warning)",
      },
      izin: {
        label: t("attendancePage.statusExcused"),
        color: "var(--muted-foreground)",
      },
      alpa: {
        label: t("attendancePage.statusAbsent"),
        color: "var(--destructive)",
      },
    }),
    [t],
  );

  const summaryCounts = useMemo(() => {
    const map: Record<AttendanceStatus, number> = {
      hadir: 0,
      sakit: 0,
      izin: 0,
      alpa: 0,
    };
    for (const item of chartData) {
      map[item.key] = item.value;
    }
    return map;
  }, [chartData]);

  return (
    <div className={cn("space-y-6", !embedded && "view-enter")}>
      {!embedded && (
        <PageHeader
          title={t("attendancePage.title")}
          description={
            activeTab === "presensi"
              ? t("attendancePage.desc")
              : t("attendancePage.recapDesc")
          }
        />
      )}

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "presensi" | "rekap")}
        className="w-full space-y-6"
      >
        <TabsList>
          <TabsTrigger value="presensi">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            {t("attendancePage.tabAttendance")}
          </TabsTrigger>
          <TabsTrigger value="rekap">
            <CalendarCheck2 className="size-4" aria-hidden="true" />
            {t("attendancePage.tabRecap")}
          </TabsTrigger>
        </TabsList>

        <Card size="sm">
          <CardContent
            className={cn(
              "grid grid-cols-1 gap-4",
              classId ? "md:grid-cols-2" : "md:grid-cols-3",
            )}
          >
            {!classId && (
              <div className="space-y-2">
                <Label htmlFor="attendance-class">
                  {t("attendancePage.selectClass")}
                </Label>
                <Select
                  value={selectedClassId}
                  onValueChange={(value) => setSelectedClassId(value ?? "")}
                >
                  <SelectTrigger id="attendance-class" className="w-full">
                    <SelectValue placeholder={t("attendancePage.classPlaceholder")}>
                      {(value) =>
                        classes?.find((cls) => cls.id === value)?.name ??
                        t("attendancePage.classPlaceholder")
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {classes?.map((cls) => (
                      <SelectItem key={cls.id} value={cls.id}>
                        {cls.name}
                      </SelectItem>
                    ))}
                    {classes?.length === 0 && (
                      <SelectItem value="none" disabled>
                        {t("attendancePage.noClass")}
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="attendance-subject">
                {t("attendancePage.subjectLabel")}
              </Label>
              <Select
                value={selectedSubjectId}
                onValueChange={(value) => setSelectedSubjectId(value ?? "none")}
              >
                <SelectTrigger id="attendance-subject" className="w-full">
                  <SelectValue placeholder={t("attendancePage.subjectPlaceholder")}>
                    {(value) =>
                      value === "none"
                        ? t("attendancePage.generalSubject")
                        : availableSubjects.find((subject) => subject.id === value)
                            ?.name ?? t("attendancePage.subjectPlaceholder")
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">
                    {t("attendancePage.generalSubject")}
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
              <Label>{t("attendancePage.dateLabel")}</Label>
              <DatePicker
                value={format(date, "yyyy-MM-dd")}
                onChange={(value) => value && setDate(new Date(`${value}T00:00:00`))}
                placeholder={t("attendancePage.datePlaceholder")}
                clearable={false}
              />
            </div>
          </CardContent>
        </Card>

        {!activeClassId && (
          <Card className="border-dashed py-14 text-center">
            <CardContent className="flex flex-col items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <ClipboardList className="size-6" aria-hidden="true" />
              </div>
              <p className="max-w-sm text-sm text-muted-foreground">
                {t("attendancePage.emptyClass")}
              </p>
            </CardContent>
          </Card>
        )}

        {isLoading && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[1, 2, 3, 4].map((item) => (
                <Skeleton key={item} className="h-24 rounded-xl" />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <Skeleton className="h-[320px] rounded-xl lg:col-span-1" />
              <Skeleton className="h-[400px] rounded-xl lg:col-span-2" />
            </div>
          </div>
        )}

        {activeClassId && !isLoading && loadError && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertDescription>{t("attendancePage.errorLoad")}</AlertDescription>
          </Alert>
        )}

        {activeClassId && !isLoading && !loadError && students.length === 0 && (
          <Card className="border-dashed py-14 text-center">
            <CardContent className="flex flex-col items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <Users className="size-6" aria-hidden="true" />
              </div>
              <p className="text-sm text-muted-foreground">
                {t("attendancePage.emptyStudents")}
              </p>
            </CardContent>
          </Card>
        )}

        {activeClassId && !isLoading && !loadError && students.length > 0 && (
          <div className="space-y-6">
            {activeTab === "presensi" ? (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {STATUS_ORDER.map((statusKey) => {
                    const meta = STATUS_META[statusKey];
                    const StatusIcon = meta.icon;
                    return (
                      <Card key={statusKey} size="sm">
                        <CardContent className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <p className="text-xs font-medium text-muted-foreground">
                              {t(meta.labelKey)}
                            </p>
                            <p className="font-mono text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                              {summaryCounts[statusKey]}
                            </p>
                          </div>
                          <div
                            className={cn(
                              "flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted",
                              meta.iconClass,
                            )}
                          >
                            <StatusIcon className="size-4" aria-hidden="true" />
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                  <Card className="flex flex-col lg:col-span-1">
                    <CardHeader className="border-b">
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <BarChart3
                          className="size-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                        {t("attendancePage.chartTitle")}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="flex-1 pt-2">
                      <ChartContainer
                        config={chartConfig}
                        className="h-[220px] w-full aspect-auto"
                      >
                        <BarChart
                          data={localizedChartData}
                          margin={{ top: 10, right: 8, left: -20, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis
                            dataKey="label"
                            axisLine={false}
                            tickLine={false}
                            tickMargin={8}
                          />
                          <YAxis
                            allowDecimals={false}
                            axisLine={false}
                            tickLine={false}
                          />
                          <ChartTooltip
                            cursor={{ fill: "var(--muted)", opacity: 0.45 }}
                            content={
                              <ChartTooltipContent
                                hideLabel
                                formatter={(value, _name, item) => {
                                  const payload = item.payload as
                                    | { fill?: string; label?: string; name?: string }
                                    | undefined;
                                  return (
                                    <div className="flex flex-1 items-center justify-between gap-4 leading-none">
                                      <div className="flex items-center gap-1.5">
                                        <span
                                          className="size-2 shrink-0 rounded-[2px]"
                                          style={{
                                            backgroundColor:
                                              payload?.fill || "var(--primary)",
                                          }}
                                        />
                                        <span className="text-muted-foreground">
                                          {payload?.label ?? payload?.name}
                                        </span>
                                      </div>
                                      <span className="font-mono font-medium text-foreground tabular-nums">
                                        {value} {t("attendancePage.totalStudents")}
                                      </span>
                                    </div>
                                  );
                                }}
                              />
                            }
                          />
                          <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={38}>
                            {localizedChartData.map((entry) => (
                              <Cell key={entry.key} fill={entry.fill} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ChartContainer>
                    </CardContent>
                    <CardFooter className="justify-between text-xs text-muted-foreground">
                      <span>
                        {t("attendancePage.totalStudents")}:{" "}
                        <strong className="font-mono font-semibold text-foreground tabular-nums">
                          {students.length}
                        </strong>
                      </span>
                      <span>
                        {t("attendancePage.scheduled")}:{" "}
                        <strong className="font-medium text-foreground tabular-nums">
                          {format(date, "d MMM yyyy", { locale: currentLocale })}
                        </strong>
                      </span>
                    </CardFooter>
                  </Card>

                  <Card className="flex flex-col overflow-hidden py-0 lg:col-span-2">
                    <CardHeader className="border-b bg-muted/40 py-4">
                      <CardTitle className="text-sm font-medium text-muted-foreground">
                        {t("attendancePage.setAll")}
                      </CardTitle>
                      <CardAction>
                        <Button
                          type="button"
                          variant="success"
                          size="xs"
                          disabled={readOnly}
                          onClick={() => setAllStatus("hadir")}
                        >
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          {t("attendancePage.setAllPresent")}
                        </Button>
                      </CardAction>
                    </CardHeader>

                    <div className="flex-1">
                      <Table
                        containerClassName="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        containerProps={{ tabIndex: 0 }}
                        className="min-w-[540px]"
                      >
                        <TableHeader className="bg-muted/30">
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="w-14 text-center">
                              {t("attendancePage.thNo")}
                            </TableHead>
                            <TableHead>{t("attendancePage.thName")}</TableHead>
                            <TableHead className="min-w-[300px]">
                              {t("attendancePage.thStatus")}
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {students.map((student, idx) => {
                            const status = drafts[student.id]?.status || "hadir";
                            return (
                              <TableRow key={student.id}>
                                <TableCell className="text-center font-mono text-xs text-muted-foreground tabular-nums">
                                  {idx + 1}
                                </TableCell>
                                <TableCell className="font-medium text-foreground">
                                  {student.name}
                                </TableCell>
                                <TableCell>
                                  <div
                                    role="group"
                                    aria-label={t("attendancePage.statusGroupLabel", {
                                      name: student.name,
                                    })}
                                    className="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-muted/60 p-1"
                                  >
                                    {STATUS_ORDER.map((statusOption) => (
                                      <StatusButton
                                        key={statusOption}
                                        status={statusOption}
                                        active={status === statusOption}
                                        label={t(STATUS_META[statusOption].labelKey)}
                                        disabled={readOnly}
                                        onClick={() =>
                                          handleStatusChange(student.id, statusOption)
                                        }
                                      />
                                    ))}
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>

                    <CardFooter className="justify-end">
                      <Button
                        type="button"
                        onClick={handleSave}
                        disabled={isLoading || readOnly}
                        size="default"
                        className="w-full sm:w-auto"
                      >
                        {isLoading ? (
                          <Loader2
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Save className="size-4" aria-hidden="true" />
                        )}
                        {isLoading
                          ? t("attendancePage.btnSaving")
                          : t("attendancePage.btnSave")}
                      </Button>
                    </CardFooter>
                  </Card>
                </div>
              </>
            ) : (
              <Card className="overflow-hidden py-0">
                <CardHeader className="border-b bg-muted/40 py-4">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <CalendarCheck2
                      className="size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                    {t("attendancePage.recapTitle")}
                  </CardTitle>
                  <CardAction>
                    <span className="text-xs text-muted-foreground">
                      {t("attendancePage.totalTeaching")}:{" "}
                      <strong className="font-mono font-semibold text-foreground tabular-nums">
                        {uniqueDates.length} {t("attendancePage.days")}
                      </strong>
                    </span>
                  </CardAction>
                </CardHeader>

                <Table
                  containerClassName="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  containerProps={{ tabIndex: 0 }}
                >
                  <TableHeader className="bg-muted/30">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="sticky left-0 z-10 w-14 bg-muted/95 text-center">
                        {t("attendancePage.thNo")}
                      </TableHead>
                      <TableHead className="sticky left-14 z-10 min-w-[180px] border-r border-border bg-muted/95">
                        {t("attendancePage.thName")}
                      </TableHead>
                      {uniqueDates.map((dStr) => (
                        <TableHead
                          key={dStr}
                          className="min-w-[84px] text-center font-mono text-xs tabular-nums"
                        >
                          {formatHeaderDate(dStr, currentLocale)}
                        </TableHead>
                      ))}
                      <TableHead className="min-w-[230px] text-center">
                        {t("attendancePage.recapTotal")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {uniqueDates.length === 0 ? (
                      <TableRow className="hover:bg-transparent">
                        <TableCell
                          colSpan={3}
                          className="h-40 text-center text-muted-foreground"
                        >
                          <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-xl bg-muted">
                            <CalendarX2
                              className="size-5 text-muted-foreground"
                              aria-hidden="true"
                            />
                          </div>
                          {t("attendancePage.emptyRecap")}
                        </TableCell>
                      </TableRow>
                    ) : (
                      students.map((student, idx) => {
                        const studentAttendances =
                          allClassAttendances?.filter(
                            (a) => a.studentId === student.id,
                          ) || [];
                        let hadir = 0;
                        let sakit = 0;
                        let izin = 0;
                        let alpa = 0;

                        studentAttendances.forEach((a) => {
                          if (a.status === "hadir") hadir++;
                          else if (a.status === "sakit") sakit++;
                          else if (a.status === "izin") izin++;
                          else if (a.status === "alpa") alpa++;
                        });

                        return (
                          <TableRow key={student.id}>
                            <TableCell className="sticky left-0 z-10 bg-card text-center font-mono text-xs text-muted-foreground tabular-nums">
                              {idx + 1}
                            </TableCell>
                            <TableCell className="sticky left-14 z-10 border-r border-border bg-card font-medium text-foreground">
                              {student.name}
                            </TableCell>

                            {uniqueDates.map((dStr) => {
                              const att = studentAttendances.find(
                                (a) => a.date === dStr,
                              );
                              return (
                                <TableCell key={dStr} className="text-center">
                                  <MiniStatusBadge
                                    status={att?.status}
                                    t={t}
                                  />
                                </TableCell>
                              );
                            })}

                            <TableCell>
                              <div className="flex justify-center gap-1.5">
                                <Badge
                                  variant={hadir > 0 ? "success" : "outline"}
                                  className={cn(
                                    "font-mono tabular-nums",
                                    hadir === 0 && "text-muted-foreground opacity-55",
                                  )}
                                >
                                  H: {hadir}
                                </Badge>
                                <Badge
                                  variant={sakit > 0 ? "warning" : "outline"}
                                  className={cn(
                                    "font-mono tabular-nums",
                                    sakit === 0 && "text-muted-foreground opacity-55",
                                  )}
                                >
                                  S: {sakit}
                                </Badge>
                                <Badge
                                  variant={izin > 0 ? "secondary" : "outline"}
                                  className={cn(
                                    "font-mono tabular-nums",
                                    izin === 0 && "text-muted-foreground opacity-55",
                                  )}
                                >
                                  I: {izin}
                                </Badge>
                                <Badge
                                  variant={alpa > 0 ? "destructive" : "outline"}
                                  className={cn(
                                    "font-mono tabular-nums",
                                    alpa === 0 && "text-muted-foreground opacity-55",
                                  )}
                                >
                                  A: {alpa}
                                </Badge>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </Card>
            )}
          </div>
        )}
      </Tabs>
    </div>
  );
}

function StatusButton({
  status,
  active,
  label,
  disabled = false,
  onClick,
}: {
  status: AttendanceStatus;
  active: boolean;
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  const StatusIcon = STATUS_META[status].icon;

  const activeStyles: Record<AttendanceStatus, string> = {
    hadir: "bg-success text-success-foreground border-success/40 shadow-xs hover:bg-success/90 hover:text-success-foreground",
    sakit: "bg-warning text-warning-foreground border-warning/40 shadow-xs hover:bg-warning/90 hover:text-warning-foreground",
    izin: "bg-background text-foreground border-border shadow-xs hover:bg-background/90 hover:text-foreground",
    alpa: "bg-destructive text-destructive-foreground border-destructive/40 shadow-xs hover:bg-destructive/90 hover:text-destructive-foreground",
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      disabled={disabled}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-7 rounded-md border px-2.5 text-xs font-medium transition-colors",
        active
          ? activeStyles[status]
          : "border-transparent bg-transparent text-muted-foreground hover:bg-background/70 hover:text-foreground",
      )}
    >
      <StatusIcon className="size-3.5" aria-hidden="true" />
      {label}
    </Button>
  );
}

const formatHeaderDate = (dateStr: string, locale: Locale) => {
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    return format(
      new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])),
      "d MMM",
      { locale },
    );
  }
  return dateStr;
};

function MiniStatusBadge({
  status,
  t,
}: {
  status?: AttendanceStatus;
  t: (key: string) => string;
}) {
  if (!status) {
    return (
      <span
        className="font-mono text-xs text-muted-foreground/50"
        aria-label={t("attendancePage.statusUnknown")}
      >
        -
      </span>
    );
  }

  const meta = STATUS_META[status];
  const fullLabel = t(meta.labelKey);

  return (
    <Badge
      variant={meta.badgeVariant}
      title={fullLabel}
      aria-label={fullLabel}
      className="h-6 min-w-6 justify-center px-1.5 font-mono text-[11px] font-semibold"
    >
      {meta.short}
    </Badge>
  );
}
