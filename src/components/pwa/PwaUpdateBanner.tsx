import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/hooks/useTranslation";

interface PwaUpdateBannerProps {
  isUpdating: boolean;
  updateFailed: boolean;
  onDismiss: () => void;
  onUpdate: () => void;
}

export function PwaUpdateBanner({
  isUpdating,
  updateFailed,
  onDismiss,
  onUpdate,
}: PwaUpdateBannerProps) {
  const { t } = useTranslation();

  return (
    <aside
      aria-labelledby="pwa-update-title"
      aria-live="polite"
      className="fixed inset-x-4 bottom-4 z-[100] ml-auto max-w-md rounded-xl border border-border bg-card p-4 text-card-foreground shadow-lg sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
        >
          <Download className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="pwa-update-title" className="text-sm font-semibold text-foreground">
            {t("pwaUpdate.title")}
          </h2>
          <p className="mt-1 text-sm leading-5 text-muted-foreground">
            {t("pwaUpdate.description")}
          </p>
          {updateFailed && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {t("pwaUpdate.error")}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isUpdating}
          onClick={onDismiss}
        >
          {t("pwaUpdate.later")}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={isUpdating}
          onClick={onUpdate}
        >
          {isUpdating ? t("pwaUpdate.updating") : t("pwaUpdate.updateNow")}
        </Button>
      </div>
    </aside>
  );
}
