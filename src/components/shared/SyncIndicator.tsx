import { useSyncStore } from "@/store/syncStore";
import { SimpleTooltip } from "@/components/ui/simple-tooltip";
import { Icon } from "@/components/ui/icon";

function formatRelativeBackupTime(timestamp: number | Date): string {
  const ms = timestamp instanceof Date ? timestamp.getTime() : timestamp;
  const diffSeconds = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (diffSeconds < 45) return "less than a minute ago";
  const diffMinutes = Math.round(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} minute${diffMinutes === 1 ? "" : "s"} ago`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `about ${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;
}

export function SyncIndicator() {
  const { autoSyncEnabled, isSyncing, lastSynced, provider } = useSyncStore();

  if (provider === 'disconnected') {
    return (
      <SimpleTooltip content="Backup provider disconnected">
        <div className="flex items-center justify-center w-8 h-8 rounded-full text-slate-400 hover:bg-slate-100 transition-colors">
          <Icon name="cloud_off" className="w-4 h-4" />
        </div>
      </SimpleTooltip>
    );
  }

  if (!autoSyncEnabled) {
    return (
      <SimpleTooltip content="Local mock auto-backup is disabled">
        <div className="flex items-center justify-center w-8 h-8 rounded-full text-slate-400 hover:bg-slate-100 transition-colors">
          <Icon name="science" className="w-4 h-4" />
        </div>
      </SimpleTooltip>
    );
  }

  return (
    <SimpleTooltip 
      content={
        isSyncing 
          ? "Creating local mock backup..."
          : lastSynced
            ? `Last local mock backup: ${formatRelativeBackupTime(lastSynced)}`
            : "Waiting for local mock backup..."
      }
    >
      <div className={`flex items-center justify-center w-8 h-8 rounded-full transition-colors ${isSyncing ? 'text-blue-500 bg-blue-50' : 'text-emerald-500 hover:bg-slate-100'}`}>
        {isSyncing ? (
          <Icon name="progress_activity" className="w-4 h-4 animate-spin" />
        ) : (
          <Icon name="science" className="w-4 h-4" />
        )}
      </div>
    </SimpleTooltip>
  );
}
