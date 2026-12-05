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
  if (diffMinutes < 60) return t("syncIndicator.minutesAgo", { count: diffMinutes });
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return t("syncIndicator.hoursAgo", { count: diffHours });
  const diffDays = Math.round(diffHours / 24);
  return t("syncIndicator.daysAgo", { count: diffDays });
}

export function SyncIndicator() {
  const { autoSyncEnabled, isSyncing, lastSynced, provider } = useSyncStore();
  const { t } = useTranslation();

  if (provider === "disconnected") {
    const label = t("syncIndicator.disconnected");
    return (
      <SimpleTooltip content={label}>
        <div
          aria-label={label}
          className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        >
          <CloudOff className="size-4" aria-hidden="true" />
        </div>
      </SimpleTooltip>
    );
  }

  if (!autoSyncEnabled) {
    const label = t("syncIndicator.disabled");
    return (
      <SimpleTooltip content={label}>
        <div
          aria-label={label}
          className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        >
          <FlaskConical className="size-4" aria-hidden="true" />
        </div>
      </SimpleTooltip>
    );
  }

  const label = isSyncing
    ? t("syncIndicator.syncing")
    : lastSynced
      ? t("syncIndicator.lastSynced", {
          time: formatRelativeBackupTime(lastSynced, t),
        })
      : t("syncIndicator.waiting");

  return (
    <SimpleTooltip content={label}>
      <div
        aria-label={label}
        className={cn(
          "inline-flex size-8 items-center justify-center rounded-md transition-colors",
          isSyncing
            ? "bg-primary/10 text-primary"
            : "text-success hover:bg-accent"
        )}
      >
        {isSyncing ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <FlaskConical className="size-4" aria-hidden="true" />
        )}
      </div>
    </SimpleTooltip>
  );
}
