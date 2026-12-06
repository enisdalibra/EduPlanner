import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ClipboardCheck,
  Download,
  FileCheck2,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { useTranslation } from "@/hooks/useTranslation";
import {
  BACKUP_TABLE_NAMES,
  type BackupInspection,
  type BackupTableName,
  type RecoverySnapshot,
} from "@/services/BackupService";

interface RestorePreviewDialogProps {
  open: boolean;
  inspection: BackupInspection | null;
  recoverySnapshot: RecoverySnapshot | null;
  isWorking: boolean;
  onCancel: () => void;
  onPrepareRecovery: () => void | Promise<void>;
  onRestore: () => void | Promise<void>;
}

const TABLE_TRANSLATION_KEYS: Record<BackupTableName, string> = {
  profile: "settings.previewTableProfile",
  subjects: "settings.previewTableSubjects",
  classes: "settings.previewTableClasses",
  students: "settings.previewTableStudents",
  attendances: "settings.previewTableAttendances",
  grades: "settings.previewTableGrades",
  notes: "settings.previewTableNotes",
  tasks: "settings.previewTableTasks",
  teachingSessions: "settings.previewTableTeachingSessions",
  studentNotes: "settings.previewTableStudentNotes",
  schedules: "settings.previewTableSchedules",
  academicPeriods: "settings.previewTableAcademicPeriods",
  classEnrollments: "settings.previewTableClassEnrollments",
  mediaAssets: "settings.previewTableMediaAssets",
};

export function RestorePreviewDialog({
  open,
  inspection,
  recoverySnapshot,
  isWorking,
  onCancel,
  onPrepareRecovery,
  onRestore,
}: RestorePreviewDialogProps) {
  const { t, language } = useTranslation();
  const [confirmed, setConfirmed] = useState(false);
  const recoveryReady = recoverySnapshot !== null;

  useEffect(() => {
    setConfirmed(false);
  }, [open, recoveryReady]);

  const totalRecords = useMemo(
    () =>
      inspection
        ? Object.values(inspection.counts).reduce((total, count) => total + count, 0)
        : 0,
    [inspection],
  );

  if (!inspection) return null;

  const exportedAt = inspection.exportedAt
    ? new Intl.DateTimeFormat(language === "id" ? "id-ID" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(inspection.exportedAt))
    : t("settings.previewUnavailable");

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isWorking) onCancel();
      }}
    >
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardCheck className="size-4 text-primary" aria-hidden="true" />
            {t("settings.previewTitle")}
          </DialogTitle>
          <DialogDescription>{t("settings.previewDescription")}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <PreviewMetric
            label={t("settings.previewSource")}
            value={
              inspection.source === "legacy"
                ? t("settings.previewSourceLegacy")
                : t("settings.previewSourceCurrent")
            }
          />
          <PreviewMetric
            label={t("settings.previewVersion")}
            value={`${inspection.sourceVersion} → ${inspection.targetVersion}`}
          />
          <PreviewMetric
            label={t("settings.previewDatabaseVersion")}
            value={
              inspection.databaseVersion?.toString() ??
              t("settings.previewUnavailable")
            }
          />
          <PreviewMetric
            label={t("settings.previewTotalRecords")}
            value={totalRecords.toLocaleString(language === "id" ? "id-ID" : "en-US")}
          />
        </div>

        <div className="space-y-3 rounded-lg border border-border bg-card p-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium text-foreground">
              {t("settings.previewExportedAt")}
            </span>
            <span className="text-right text-muted-foreground tabular-nums">
              {exportedAt}
            </span>
          </div>
          <Separator />
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium text-foreground">
              {t("settings.previewIntegrity")}
            </span>
            <Badge variant="success">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {t("settings.previewIntegrityValid")}
            </Badge>
          </div>
        </div>

        <div>
          <h3 className="mb-3 text-sm font-semibold text-foreground">
            {t("settings.previewTableCounts")}
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {BACKUP_TABLE_NAMES.map((tableName) => (
              <div
                key={tableName}
                className="flex items-center justify-between rounded-md border border-border/60 bg-muted/40 px-3 py-2 text-sm"
              >
                <span className="text-foreground">
                  {t(TABLE_TRANSLATION_KEYS[tableName])}
                </span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {inspection.counts[tableName]}
                </span>
              </div>
            ))}
          </div>
        </div>

        {inspection.warnings.length > 0 && (
          <Alert variant="warning">
            <AlertTriangle aria-hidden="true" />
            <AlertTitle>{t("settings.previewMigrationWarnings")}</AlertTitle>
            <AlertDescription>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-sm">
                {inspection.initializedEmptyTables.map((tableName) => (
                  <li key={tableName}>
                    {t("settings.previewLegacyWarning", {
                      table: t(TABLE_TRANSLATION_KEYS[tableName]),
                    })}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {recoveryReady && (
          <Alert className="border-primary/25 bg-primary/5">
            <FileCheck2 className="text-primary" aria-hidden="true" />
            <AlertTitle>{t("settings.previewRecoveryCreated")}</AlertTitle>
            <AlertDescription>
              <span className="break-all font-mono text-xs text-muted-foreground">
                {recoverySnapshot.fileName}
              </span>
            </AlertDescription>
          </Alert>
        )}

        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-muted/30 p-4 text-sm">
          <Checkbox
            checked={confirmed}
            onCheckedChange={(checked) => setConfirmed(Boolean(checked))}
            disabled={isWorking}
            className="mt-0.5"
          />
          <span className="font-medium leading-relaxed text-foreground">
            {recoveryReady
              ? t("settings.previewConfirmRecoverySaved")
              : t("settings.previewConfirmReplace")}
          </span>
        </label>

        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={isWorking}>
            {t("settings.previewCancel")}
          </Button>
          {recoveryReady ? (
            <Button
              variant="destructive"
              onClick={onRestore}
              disabled={!confirmed || isWorking}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              {isWorking
                ? t("settings.mockRestoring")
                : t("settings.previewRestoreNow")}
            </Button>
          ) : (
            <Button
              onClick={onPrepareRecovery}
              disabled={!confirmed || isWorking}
            >
              <Download className="size-4" aria-hidden="true" />
              {isWorking
                ? t("settings.previewPreparingRecovery")
                : t("settings.previewDownloadRecovery")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PreviewMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-muted/40 p-3">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-1 font-heading text-sm font-semibold text-foreground tabular-nums">
        {value}
      </div>
    </div>
  );
}
