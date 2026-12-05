import { useEffect, useState } from "react";
import type React from "react";
import { format } from "date-fns";
import { useLiveQuery } from "dexie-react-hooks";
import { Tag, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { TimePicker } from "@/components/ui/time-picker";
import { db, type Task } from "@/db/database";
import { useTranslation } from "@/hooks/useTranslation";
import { INPUT_LIMITS } from "@/lib/validation";
import { createTask, updateTask } from "./api";

interface TaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDate?: Date;
  onSuccess?: () => void;
  taskToEdit?: Task;
}

export function TaskDialog({
  open,
  onOpenChange,
  defaultDate,
  onSuccess,
  taskToEdit,
}: TaskDialogProps) {
  const { t } = useTranslation();

  const [title, setTitle] = useState("");
  const [date, setDate] = useState<Date | undefined>(defaultDate);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [deadlineDate, setDeadlineDate] = useState<Date | undefined>();
  const [deadlineTime, setDeadlineTime] = useState("");
  const [classId, setClassId] = useState<string>("none");
  const [subjectId, setSubjectId] = useState<string>("none");
  const [description, setDescription] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const classes = useLiveQuery(() => db.classes.toArray()) ?? [];
  const subjects = useLiveQuery(() => db.subjects.toArray()) ?? [];

  const isClassMissing =
    classId !== "none" &&
    classes.length > 0 &&
    !classes.some((c) => c.id === classId);
  const isSubjectMissing =
    subjectId !== "none" &&
    subjects.length > 0 &&
    !subjects.some((s) => s.id === subjectId);

  useEffect(() => {
    if (!open) return;

    if (taskToEdit) {
      setTitle(taskToEdit.title);
      setDate(taskToEdit.date ? new Date(`${taskToEdit.date}T00:00:00`) : defaultDate);
      setStartTime(taskToEdit.startTime || "");
      setEndTime(taskToEdit.endTime || "");

      let dDate: Date | undefined;
      let dTime = "";
      if (taskToEdit.deadline) {
        const parts = taskToEdit.deadline.split("T");
        if (parts[0]) dDate = new Date(`${parts[0]}T00:00:00`);
        if (parts[1]) dTime = parts[1];
      }
      setDeadlineDate(dDate);
      setDeadlineTime(dTime);
      setClassId(taskToEdit.classId || "none");
      setSubjectId(taskToEdit.subjectId || "none");
      setDescription(taskToEdit.description || "");
      setTags(taskToEdit.tags || []);
      setTagInput("");
    } else {
      setTitle("");
      setDate(defaultDate);
      setStartTime("");
      setEndTime("");
      setDeadlineDate(undefined);
      setDeadlineTime("");
      setClassId("none");
      setSubjectId("none");
      setDescription("");
      setTags([]);
      setTagInput("");
    }
  }, [open, defaultDate, taskToEdit]);

  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const val = tagInput.trim().replace(/,$/, "");
      if (
        val &&
        !tags.includes(val) &&
        tags.length < INPUT_LIMITS.tagsPerTask
      ) {
        setTags([...tags, val]);
      }
      setTagInput("");
    }
  };

  const removeTag = (tagToRemove: string) => {
    setTags(tags.filter((tag) => tag !== tagToRemove));
  };

  const handleSave = async () => {
    if (!title.trim()) {
      toast.error(t("calendarPage.errorEmptyTitle"));
      return;
    }
    if (!date) {
      toast.error(t("calendarPage.errorEmptyDate"));
      return;
    }

    let deadlineStr: string | undefined;
    if (deadlineDate) {
      deadlineStr =
        format(deadlineDate, "yyyy-MM-dd") +
        (deadlineTime ? `T${deadlineTime}` : "");
    }

    const payload = {
      title: title.trim(),
      date: format(date, "yyyy-MM-dd"),
      startTime: startTime || undefined,
      endTime: endTime || undefined,
      deadline: deadlineStr,
      description: description.trim() || undefined,
      tags: tags.length > 0 ? tags : undefined,
      classId: classId !== "none" ? classId : undefined,
      subjectId: subjectId !== "none" ? subjectId : undefined,
      status: taskToEdit ? taskToEdit.status : ("pending" as const),
    };

    setIsSaving(true);
    try {
      if (taskToEdit) {
        await updateTask(taskToEdit.id, payload);
        toast.success(t("calendarPage.successSaveEdit"));
      } else {
        await createTask(payload);
        toast.success(t("calendarPage.successSaveNew"));
      }
      onOpenChange(false);
      onSuccess?.();
    } catch {
      toast.error(t("calendarPage.errorSave"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[90vw] overflow-y-auto sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>
            {taskToEdit
              ? t("calendarPage.modalEditTitle")
              : t("calendarPage.modalNewTitle")}
          </DialogTitle>
          <DialogDescription>{t("calendarPage.modalDesc")}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="task-title">{t("calendarPage.labelTitle")}</Label>
            <Input
              id="task-title"
              placeholder={t("calendarPage.placeholderTitle")}
              value={title}
              maxLength={INPUT_LIMITS.title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t("calendarPage.labelDate")}</Label>
              <DatePicker
                value={date ? format(date, "yyyy-MM-dd") : ""}
                onChange={(value) =>
                  setDate(value ? new Date(`${value}T00:00:00`) : undefined)
                }
                placeholder={t("calendarPage.selectBtn")}
                clearable={false}
              />
            </div>

            <div className="space-y-1.5">
              <Label>{t("calendarPage.labelClass")}</Label>
              <Select value={classId} onValueChange={setClassId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={t("calendarPage.placeholderClass")}>
                    {(value) =>
                      value === "none"
                        ? t("calendarPage.noClass")
                        : classes.find((c) => c.id === value)?.name ??
                          t("calendarPage.classNotFound")
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("calendarPage.noClass")}</SelectItem>
                  {isClassMissing && (
                    <SelectItem
                      value={classId}
                      disabled
                      className="text-xs italic text-muted-foreground"
                    >
                      {t("calendarPage.classNotFound")}
                    </SelectItem>
                  )}
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>{t("calendarPage.labelSubject")}</Label>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t("calendarPage.placeholderSubject")}>
                  {(value) =>
                    value === "none"
                      ? t("calendarPage.noSubject")
                      : subjects.find((s) => s.id === value)?.name ??
                        t("calendarPage.subjectNotFound")
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">
                  {t("calendarPage.noSubject")}
                </SelectItem>
                {isSubjectMissing && (
                  <SelectItem
                    value={subjectId}
                    disabled
                    className="text-xs italic text-muted-foreground"
                  >
                    {t("calendarPage.subjectNotFound")}
                  </SelectItem>
                )}
                {subjects.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>{t("calendarPage.labelStartTime")}</Label>
              <TimePicker value={startTime} onChange={setStartTime} />
            </div>
            <div className="space-y-1.5">
              <Label>{t("calendarPage.labelEndTime")}</Label>
              <TimePicker value={endTime} onChange={setEndTime} />
            </div>
          </div>

          <Separator />

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>{t("calendarPage.labelDeadlineDate")}</Label>
              <DatePicker
                value={deadlineDate ? format(deadlineDate, "yyyy-MM-dd") : ""}
                onChange={(value) =>
                  setDeadlineDate(
                    value ? new Date(`${value}T00:00:00`) : undefined,
                  )
                }
                placeholder={t("calendarPage.selectBtn")}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("calendarPage.labelDeadlineTime")}</Label>
              <TimePicker
                value={deadlineTime}
                onChange={setDeadlineTime}
                disabled={!deadlineDate}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-desc">{t("calendarPage.labelDesc")}</Label>
            <Textarea
              id="task-desc"
              placeholder={t("calendarPage.placeholderDesc")}
              value={description}
              maxLength={INPUT_LIMITS.description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-20 resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-tags">{t("calendarPage.labelTags")}</Label>
            <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent px-3 py-1.5 transition-colors focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-input/30">
              <Tag
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              {tags.map((tag) => (
                <Badge key={tag} variant="secondary" className="gap-1 pr-1">
                  {tag}
                  <button
                    type="button"
                    onClick={() => removeTag(tag)}
                    aria-label={t("calendarPage.removeTagLabel", { tag })}
                    className="rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </Badge>
              ))}
              <input
                id="task-tags"
                type="text"
                value={tagInput}
                maxLength={INPUT_LIMITS.tag}
                disabled={tags.length >= INPUT_LIMITS.tagsPerTask}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={handleAddTag}
                placeholder={
                  tags.length === 0 ? t("calendarPage.placeholderTags") : ""
                }
                className="min-w-[100px] flex-1 bg-transparent py-0.5 text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {t("calendarPage.tagHelper")}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {t("calendarPage.btnCancel")}
          </Button>
          <Button type="button" onClick={handleSave} disabled={isSaving}>
            {t("calendarPage.btnSave")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
