import { CloudOff, FlaskConical, Loader2 } from "lucide-react";

import { useSyncStore } from "@/store/syncStore";
import { useTranslation } from "@/hooks/useTranslation";
import { SimpleTooltip } from "@/components/ui/simple-tooltip";
import { cn } from "@/lib/utils";

function formatRelativeBackupTime(
  timestamp: number | Date,
  t: (key: string, variables?: Record<string, string | number>) => string
): string {
  const ms = timestamp instanceof Date ? timestamp.getTime() : timestamp;
  const diffSeconds = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (diffSeconds < 45) return t("syncIndicator.justNow");
  const diffMinutes = Math.round(diffSeconds / 60);
  if (diffMinutes < 60) {
    return diffMinutes === 1
      ? t("syncIndicator.minuteAgo")
      : t("syncIndicator.minutesAgo", { count: diffMinutes });
  }
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) {
    return diffHours === 1
      ? t("syncIndicator.hourAgo")
      : t("syncIndicator.hoursAgo", { count: diffHours });
  }
  const diffDays = Math.round(diffHours / 24);
  return diffDays === 1
    ? t("syncIndicator.dayAgo")
    : t("syncIndicator.daysAgo", { count: diffDays });
}

export function SyncIndicator() {
  const { autoSyncEnabled, isSyncing, lastSynced, provider } = useSyncStore();
  const { t } = useTranslation();

  const status = (() => {
    if (provider === "disconnected") {
      return {
        label: t("syncIndicator.disconnected"),
        className:
          "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        icon: <CloudOff className="size-4" aria-hidden="true" />,
      };
    }

    if (!autoSyncEnabled) {
      return {
        label: t("syncIndicator.disabled"),
        className:
          "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        icon: <FlaskConical className="size-4" aria-hidden="true" />,
      };
    }

    if (isSyncing) {
      return {
        label: t("syncIndicator.syncing"),
        className: "bg-primary/10 text-primary",
        icon: <Loader2 className="size-4 animate-spin" aria-hidden="true" />,
      };
    }

    return {
      label: lastSynced
        ? t("syncIndicator.lastSynced", {
            time: formatRelativeBackupTime(lastSynced, t),
          })
        : t("syncIndicator.waiting"),
      className: "text-success hover:bg-accent",
      icon: <FlaskConical className="size-4" aria-hidden="true" />,
    };
  })();

  return (
    <SimpleTooltip content={status.label}>
      <div
        aria-label={status.label}
        className={cn(
          "inline-flex size-8 items-center justify-center rounded-md transition-colors",
          status.className
        )}
      >
        {status.icon}
      </div>
    </SimpleTooltip>
  );
}
