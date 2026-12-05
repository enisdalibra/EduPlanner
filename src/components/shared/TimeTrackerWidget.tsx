import { Suspense, lazy, useEffect, useState } from "react";
import { ChevronDown, Square, Timer } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";

import { useTimerStore } from "@/store/timerStore";
import { db } from "@/db/database";
import { getClasses } from "@/features/classes/api";
import { completeTeachingTimer } from "@/features/teaching/timer";
import { useTranslation } from "@/hooks/useTranslation";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SimpleTooltip } from "@/components/ui/simple-tooltip";

const LazyTimeTrackerPopoverBody = lazy(() => import("./TimeTrackerPopoverBody"));

export function TimeTrackerWidget() {
  const { activeTimer, startTimer, stopTimer, clearTimer } = useTimerStore();
  // Use the class domain API so every class picker shares the same definition
  // of an active class. getClasses() excludes archived records by default.
  const classes = useLiveQuery(() => getClasses(), []) || [];
  const subjects = useLiveQuery(() => db.subjects.toArray()) || [];
  const { t } = useTranslation();

  const [isOpen, setIsOpen] = useState(false);
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [selectedSubject, setSelectedSubject] = useState<string>("none");
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (selectedClass && !classes.some((cls) => cls.id === selectedClass)) {
      setSelectedClass("");
    }
  }, [classes, selectedClass]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (activeTimer) {
      interval = setInterval(() => {
        setElapsed(Math.floor((Date.now() - activeTimer.startTime) / 1000));
      }, 1000);
      setElapsed(Math.floor((Date.now() - activeTimer.startTime) / 1000));
    } else {
      setElapsed(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [activeTimer]);

  const handleStart = () => {
    if (!selectedClass || !classes.some((cls) => cls.id === selectedClass)) {
      toast.error(t("timeTracker.errorNoClass"));
      return;
    }
    startTimer(selectedClass, selectedSubject);
    setIsOpen(false);
    toast.success(t("timeTracker.successStart"));
  };

  const handleStop = async () => {
    if (!activeTimer) return;

    try {
      const durationMinutes = await completeTeachingTimer(activeTimer);
      clearTimer();
      toast.success(t("timeTracker.successSave", { minutes: durationMinutes }));
    } catch (e) {
      console.error("Failed to record teaching time", e);
      toast.error(t("timeTracker.errorSave"), {
        description: t("timeTracker.errorSaveHint"),
        duration: 10_000,
        action: {
          label: t("timeTracker.cancelTimer"),
          onClick: () => {
            stopTimer();
            toast.info(t("timeTracker.timerCancelled"));
          },
        },
      });
    }
  };

  const formatElapsed = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) {
      return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    }
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  if (activeTimer) {
    return (
      <div className="flex h-8 items-center overflow-hidden rounded-lg border border-destructive/30 bg-destructive/10 text-destructive">
        <div className="flex items-center gap-2 border-r border-destructive/20 px-2.5 font-mono text-xs font-semibold tabular-nums">
          <span className="size-2 rounded-full bg-destructive" aria-hidden="true" />
          <span>{formatElapsed(elapsed)}</span>
        </div>
        <SimpleTooltip content={t("timeTracker.tooltipStop")}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleStop}
            className="h-full rounded-none px-2.5 text-destructive hover:bg-destructive/15 hover:text-destructive"
          >
            <Square className="size-3.5 fill-current" aria-hidden="true" />
            <span>{t("timeTracker.btnStop")}</span>
          </Button>
        </SimpleTooltip>
      </div>
    );
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        render={<Button type="button" variant="outline" size="sm" className="gap-1.5" />}
      >
        <Timer className="size-4 text-muted-foreground" aria-hidden="true" />
        <span>{t("timeTracker.btnStart")}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent className="w-80 p-4" align="end">
        {isOpen && (
          <Suspense
            fallback={
              <div className="py-6 text-center text-xs text-muted-foreground">
                {t("common.loading")}
              </div>
            }
          >
            <LazyTimeTrackerPopoverBody
              classes={classes}
              subjects={subjects}
              selectedClass={selectedClass}
              selectedSubject={selectedSubject}
              onSelectClass={setSelectedClass}
              onSelectSubject={setSelectedSubject}
              onStart={handleStart}
            />
          </Suspense>
        )}
      </PopoverContent>
    </Popover>
  );
}
