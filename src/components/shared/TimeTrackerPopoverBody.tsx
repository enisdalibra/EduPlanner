import { Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslation } from "@/hooks/useTranslation";

interface TimeTrackerOption {
  id: string;
  name: string;
}

export interface TimeTrackerPopoverBodyProps {
  classes: TimeTrackerOption[];
  subjects: TimeTrackerOption[];
  selectedClass: string;
  selectedSubject: string;
  onSelectClass: (value: string) => void;
  onSelectSubject: (value: string) => void;
  onStart: () => void;
}

export default function TimeTrackerPopoverBody({
  classes,
  subjects,
  selectedClass,
  selectedSubject,
  onSelectClass,
  onSelectSubject,
  onStart,
}: TimeTrackerPopoverBodyProps) {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h4 className="text-sm font-semibold text-foreground">
          {t("timeTracker.title")}
        </h4>
        <p className="text-xs text-muted-foreground">{t("timeTracker.desc")}</p>
      </div>
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-foreground">
            {t("timeTracker.selectClass")}
          </Label>
          <Select value={selectedClass} onValueChange={onSelectClass}>
            <SelectTrigger size="sm" className="w-full text-sm">
              <SelectValue placeholder={t("timeTracker.selectClassPlaceholder")}>
                {(value) =>
                  classes.find((c) => c.id === value)?.name ??
                  t("timeTracker.selectClassPlaceholder")
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-foreground">
            {t("timeTracker.selectSubject")}
          </Label>
          <Select value={selectedSubject} onValueChange={onSelectSubject}>
            <SelectTrigger size="sm" className="w-full text-sm">
              <SelectValue placeholder={t("timeTracker.selectSubjectPlaceholder")}>
                {(value) =>
                  value === "none"
                    ? t("timeTracker.general")
                    : subjects.find((s) => s.id === value)?.name ??
                      t("timeTracker.selectSubjectPlaceholder")
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t("timeTracker.general")}</SelectItem>
              {subjects.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <Button type="button" size="sm" className="w-full gap-1.5" onClick={onStart}>
        <Play className="size-3.5 fill-current" aria-hidden="true" />
        <span>{t("timeTracker.startTimer")}</span>
      </Button>
    </div>
  );
}
