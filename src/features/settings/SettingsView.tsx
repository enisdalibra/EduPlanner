import { useState, type ChangeEvent } from "react";
import {
  AlertTriangle,
  BellOff,
  CloudOff,
  Download,
  FlaskConical,
  HardDriveDownload,
  Languages,
  Monitor,
  Palette,
  RefreshCw,
  RotateCcw,
  Upload,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/PageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useUiStore } from "@/store/uiStore";
import { useTranslation } from "@/hooks/useTranslation";
import { useTheme } from "@/hooks/useTheme";
import { useSyncStore } from "@/store/syncStore";
import { SyncService } from "@/services/SyncService";
import { BackupService, type BackupInspection } from "@/services/BackupService";
import {
  RestoreRecoveryWorkflow,
  type PreparedRestore,
} from "@/services/RestoreRecoveryWorkflow";
import { RestorePreviewDialog } from "./components/RestorePreviewDialog";

interface PendingRestore {
  payload: string;
  inspection: BackupInspection;
  origin: "file" | "mock";
}

function downloadJson(payload: string, fileName: string): void {
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function SettingsView() {
  const [isImporting, setIsImporting] = useState(false);
  const [isRestoringMock, setIsRestoringMock] = useState(false);
  const [isRestoreWorking, setIsRestoreWorking] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null);
  const [preparedRestore, setPreparedRestore] = useState<PreparedRestore | null>(null);
  const {
    language,
    setLanguage,
    showNotificationDetails,
    setShowNotificationDetails,
  } = useUiStore();
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const {
    autoSyncEnabled,
    isSyncing,
    setAutoSync,
    provider,
    setProvider,
    setIsSyncing,
    setLastSynced,
  } = useSyncStore();
  const providerStatus = SyncService.getProviderStatus(provider);

  const handleManualSync = async () => {
    try {
      setIsSyncing(true);
      const result = await SyncService.uploadBackup(provider);
      setLastSynced(result.uploadedAt);
      toast.success(t("settings.mockBackupSuccess"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("settings.mockBackupError"),
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const openRestorePreview = (
    payload: string,
    origin: PendingRestore["origin"],
  ) => {
    const inspection = BackupService.inspectExportPayload(payload);
    setPreparedRestore(null);
    setPendingRestore({ payload, inspection, origin });
  };

  const closeRestorePreview = () => {
    if (isRestoreWorking) return;
    setPendingRestore(null);
    setPreparedRestore(null);
  };

  const handlePrepareRecovery = async () => {
    if (!pendingRestore) return;
    setIsRestoreWorking(true);
    try {
      const prepared = await RestoreRecoveryWorkflow.prepare(
        pendingRestore.payload,
        (snapshot) => downloadJson(snapshot.payload, snapshot.fileName),
      );
      setPreparedRestore(prepared);
      toast.info(t("settings.recoveryDownloaded"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("settings.errorExport"),
      );
    } finally {
      setIsRestoreWorking(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || !preparedRestore) return;
    setIsRestoreWorking(true);
    try {
      await RestoreRecoveryWorkflow.complete(preparedRestore);
      toast.success(
        pendingRestore.origin === "mock"
          ? t("settings.mockRestoreSuccess")
          : t("settings.successImport"),
      );
      setPendingRestore(null);
      setPreparedRestore(null);
      setTimeout(() => window.location.reload(), 1000);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : pendingRestore.origin === "mock"
            ? t("settings.mockRestoreError")
            : t("settings.errorImport"),
      );
    } finally {
      setIsRestoreWorking(false);
    }
  };

  const handleMockRestore = async () => {
    setIsRestoringMock(true);
    try {
      const result = await SyncService.restoreFromProvider(provider);
      if (result.status === "unavailable") {
        toast.error(result.reason);
        return;
      }
      if (result.status === "empty") {
        toast.info(t("settings.mockRestoreEmpty"));
        return;
      }
      openRestorePreview(result.payload, "mock");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("settings.mockRestoreError"),
      );
    } finally {
      setIsRestoringMock(false);
    }
  };

  const handleExport = async () => {
    try {
      const jsonString = await BackupService.generateExportPayload(2);
      downloadJson(
        jsonString,
        `eduplanner_backup_${format(new Date(), "yyyyMMdd_HHmm")}.json`,
      );
      toast.success(t("settings.successExport"));
    } catch {
      toast.error(t("settings.errorExport"));
    }
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    try {
      const payload = await BackupService.readExportFile(file);
      openRestorePreview(payload, "file");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("settings.errorImport"),
      );
    } finally {
      setIsImporting(false);
      e.target.value = "";
    }
  };

  return (
    <div className="max-w-4xl space-y-6 pb-10">
      <PageHeader title={t("settings.title")} description={t("settings.desc")} />

      {/* Appearance & Privacy */}
      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle className="flex items-center gap-2">
            <Palette className="size-4 text-primary" aria-hidden="true" />
            {t("settings.groupAppearance")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="settings-language" className="flex items-center gap-1.5">
                <Languages className="size-3.5 text-muted-foreground" aria-hidden="true" />
                {t("settings.prefLang")}
              </Label>
              <Select
                value={language}
                onValueChange={(val) => {
                  if (val === "id" || val === "en") setLanguage(val);
                }}
              >
                <SelectTrigger id="settings-language" className="w-full">
                  <SelectValue>
                    {(value: string | null) =>
                      value === "en"
                        ? "English"
                        : value === "id"
                          ? "Bahasa Indonesia"
                          : t("settings.selectLanguagePlaceholder")
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="id">Bahasa Indonesia</SelectItem>
                  <SelectItem value="en">English</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="settings-theme" className="flex items-center gap-1.5">
                <Monitor className="size-3.5 text-muted-foreground" aria-hidden="true" />
                {t("settings.prefTheme")}
              </Label>
              <Select
                value={theme}
                onValueChange={(val) => {
                  if (val === "light" || val === "dark" || val === "system") {
                    setTheme(val);
                  }
                }}
              >
                <SelectTrigger id="settings-theme" className="w-full">
                  <SelectValue>
                    {(value: string | null) =>
                      value === "light"
                        ? t("settings.themeLight")
                        : value === "dark"
                          ? t("settings.themeDark")
                          : value === "system"
                            ? t("settings.themeSystem")
                            : t("settings.selectThemePlaceholder")
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="light">{t("settings.themeLight")}</SelectItem>
                  <SelectItem value="dark">{t("settings.themeDark")}</SelectItem>
                  <SelectItem value="system">{t("settings.themeSystem")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Separator />

          <div className="flex flex-col gap-4 rounded-lg border border-border bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <BellOff className="size-4 text-primary" aria-hidden="true" />
                <Label htmlFor="settings-notification-privacy" className="cursor-pointer">
                  {t("settings.notificationPrivacyLabel")}
                </Label>
              </div>
              <p className="max-w-2xl text-sm text-muted-foreground leading-relaxed">
                {t("settings.notificationPrivacyDescription")}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <Badge variant={showNotificationDetails ? "outline" : "secondary"}>
                {showNotificationDetails
                  ? t("settings.notificationDetailsShown")
                  : t("settings.notificationDetailsHidden")}
              </Badge>
              <Switch
                id="settings-notification-privacy"
                checked={showNotificationDetails}
                onCheckedChange={setShowNotificationDetails}
                aria-label={t("settings.notificationPrivacyLabel")}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Experimental Sync Provider */}
      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle className="flex items-center gap-2">
            <RefreshCw className="size-4 text-primary" aria-hidden="true" />
            {t("settings.syncTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <Alert variant={providerStatus.state === "mock" ? "warning" : "default"}>
            {providerStatus.state === "mock" ? (
              <FlaskConical aria-hidden="true" />
            ) : (
              <CloudOff aria-hidden="true" />
            )}
            <AlertTitle>
              {providerStatus.state === "mock"
                ? t("settings.mockStatusTitle")
                : t("settings.disconnectedStatusTitle")}
            </AlertTitle>
            <AlertDescription>
              {providerStatus.state === "mock"
                ? t("settings.mockStatusDesc")
                : t("settings.disconnectedStatusDesc")}
            </AlertDescription>
          </Alert>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="settings-provider">
                  {t("settings.providerLabel")}
                </Label>
                <Select
                  value={provider}
                  onValueChange={(value) => {
                    if (value === "mock" || value === "disconnected") {
                      setProvider(value);
                    }
                  }}
                >
                  <SelectTrigger id="settings-provider" className="w-full">
                    <SelectValue>
                      {(value: string | null) =>
                        value === "mock"
                          ? t("settings.providerMock")
                          : value === "disconnected"
                            ? t("settings.providerDisconnected")
                            : t("settings.providerLabel")
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="disconnected">
                      {t("settings.providerDisconnected")}
                    </SelectItem>
                    <SelectItem value="mock">
                      {t("settings.providerMock")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {provider === "mock" && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-3.5">
                  <Label
                    htmlFor="settings-mock-autosync"
                    className="cursor-pointer text-sm font-medium text-foreground"
                  >
                    {t("settings.mockAutoBackup")}
                  </Label>
                  <div className="flex items-center gap-2.5">
                    <Badge variant={autoSyncEnabled ? "success" : "secondary"}>
                      {autoSyncEnabled
                        ? t("settings.statusActive")
                        : t("settings.statusDisabled")}
                    </Badge>
                    <Switch
                      id="settings-mock-autosync"
                      checked={autoSyncEnabled}
                      onCheckedChange={setAutoSync}
                      aria-label={t("settings.mockAutoBackup")}
                    />
                  </div>
                </div>
              )}
            </div>

            {provider === "mock" && (
              <div className="flex flex-wrap items-end gap-2">
                <Button
                  className="flex-1"
                  onClick={handleManualSync}
                  disabled={isSyncing || isRestoringMock}
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  {isSyncing
                    ? t("settings.mockBackingUp")
                    : t("settings.mockBackupNow")}
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={handleMockRestore}
                  disabled={isSyncing || isRestoringMock}
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                  {isRestoringMock
                    ? t("settings.mockRestoring")
                    : t("settings.mockRestore")}
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Backup & Restore v3 */}
      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle className="flex items-center gap-2">
            <HardDriveDownload className="size-4 text-primary" aria-hidden="true" />
            {t("settings.groupBackup")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <Alert variant="warning">
            <AlertTriangle aria-hidden="true" />
            <AlertTitle>{t("settings.importantTitle")}</AlertTitle>
            <AlertDescription>{t("settings.importantDesc")}</AlertDescription>
          </Alert>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card size="sm" className="bg-muted/30 shadow-none">
              <CardHeader>
                <CardTitle>{t("settings.exportTitle")}</CardTitle>
                <CardDescription>{t("settings.exportDesc")}</CardDescription>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {t("settings.exportText")}
                </p>
              </CardContent>
              <CardFooter>
                <Button className="w-full" onClick={handleExport}>
                  <Download className="size-4" aria-hidden="true" />
                  {t("settings.btnExport")}
                </Button>
              </CardFooter>
            </Card>

            <Card
              size="sm"
              className="border-destructive/30 bg-destructive/5 shadow-none dark:bg-destructive/10"
            >
              <CardHeader>
                <CardTitle className="text-destructive">
                  {t("settings.importTitle")}
                </CardTitle>
                <CardDescription>{t("settings.importDesc")}</CardDescription>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-sm font-medium text-destructive/90 leading-relaxed">
                  {t("settings.importText")}
                </p>
              </CardContent>
              <CardFooter>
                <div className="relative w-full">
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleImport}
                    disabled={isImporting}
                    className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                    title={t("settings.importFileTitle")}
                    aria-label={t("settings.importFileTitle")}
                  />
                  <Button
                    variant="destructive"
                    className="w-full"
                    disabled={isImporting}
                    tabIndex={-1}
                  >
                    <Upload className="size-4" aria-hidden="true" />
                    {isImporting
                      ? t("settings.btnImporting")
                      : t("settings.btnImport")}
                  </Button>
                </div>
              </CardFooter>
            </Card>
          </div>
        </CardContent>
      </Card>

      <RestorePreviewDialog
        open={pendingRestore !== null}
        inspection={pendingRestore?.inspection ?? null}
        recoverySnapshot={preparedRestore?.recoverySnapshot ?? null}
        isWorking={isRestoreWorking}
        onCancel={closeRestorePreview}
        onPrepareRecovery={handlePrepareRecovery}
        onRestore={handleConfirmRestore}
      />
    </div>
  );
}
