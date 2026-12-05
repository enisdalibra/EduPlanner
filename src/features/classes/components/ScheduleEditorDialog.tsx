import { CalendarDays } from 'lucide-react';

import type { Subject } from '@/db/database';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TimePicker } from '@/components/ui/time-picker';
import { DatePicker } from '@/components/ui/date-picker';
import { useTranslation } from '@/hooks/useTranslation';
import type { ScheduleEditor } from '../hooks/useScheduleEditor';

interface ScheduleEditorDialogProps {
  editor: ScheduleEditor;
  subjects?: Subject[];
}

export function ScheduleEditorDialog({ editor, subjects }: ScheduleEditorDialogProps) {
  const { t } = useTranslation();
  const { draft } = editor;

  const reminderLabels: Record<number, string> = {
    0: t('scheduling.reminderOff'),
    5: t('scheduling.reminder5Min'),
    15: t('scheduling.reminder15Min'),
    30: t('scheduling.reminder30Min'),
    60: t('scheduling.reminder1Hour'),
  };

  const recurrenceLabels: Record<string, string> = {
    daily: t('scheduling.recurrenceDaily'),
    weekly: t('scheduling.recurrenceWeekly'),
    monthly: t('scheduling.recurrenceMonthly'),
  };

  const endCriteriaLabels: Record<string, string> = {
    none: t('scheduling.endCriteriaNone'),
    count: t('scheduling.endCriteriaCount'),
    date: t('scheduling.endCriteriaDate'),
  };

  return (
    <Dialog open={editor.isOpen} onOpenChange={editor.setIsOpen}>
      <DialogContent className="sm:max-w-[480px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarDays className="size-4 text-primary" aria-hidden="true" />
            {editor.editingSchedule ? t('scheduling.editDialogTitle') : t('scheduling.addDialogTitle')}
          </DialogTitle>
          <DialogDescription>
            {editor.editingSchedule ? t('scheduling.editDialogDesc') : t('scheduling.addDialogDesc')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="schedSubj">{t('scheduling.subjectLabel')}</Label>
            <Select
              value={draft.subjectId}
              onValueChange={(value) => {
                if (value) editor.setField('subjectId', value);
              }}
            >
              <SelectTrigger id="schedSubj" className="w-full">
                <SelectValue>
                  {(value) =>
                    value === 'none'
                      ? t('classDetail.noSubject')
                      : subjects?.find((subject) => subject.id === value)?.name ?? t('classDetail.noSubject')
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t('classDetail.noSubject')}</SelectItem>
                {subjects?.map((subject) => (
                  <SelectItem key={subject.id} value={subject.id}>
                    {subject.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="schedRec">{t('scheduling.recurrenceLabel')}</Label>
            <Select
              value={draft.recurrenceType}
              onValueChange={(value) => {
                if (value) editor.setField('recurrenceType', value as typeof draft.recurrenceType);
              }}
            >
              <SelectTrigger id="schedRec" className="w-full">
                <SelectValue>{(value) => recurrenceLabels[String(value)] ?? ''}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">{t('scheduling.recurrenceDaily')}</SelectItem>
                <SelectItem value="weekly">{t('scheduling.recurrenceWeekly')}</SelectItem>
                <SelectItem value="monthly">{t('scheduling.recurrenceMonthly')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {draft.recurrenceType === 'weekly' && (
            <div className="space-y-1.5">
              <Label htmlFor="schedDay">{t('scheduling.daysOfWeekLabel')}</Label>
              <Select
                value={String(draft.dayOfWeek)}
                onValueChange={(value) => {
                  if (value !== null) editor.setField('dayOfWeek', Number(value));
                }}
              >
                <SelectTrigger id="schedDay" className="w-full">
                  <SelectValue>{(value) => editor.getDayName(Number(value))}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {[0, 1, 2, 3, 4, 5, 6].map((day) => (
                    <SelectItem key={day} value={String(day)}>
                      {editor.getDayName(day)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {draft.recurrenceType === 'monthly' && (
            <div className="space-y-1.5">
              <Label htmlFor="schedDayOfMonth">{t('scheduling.daysOfWeekLabel')}</Label>
              <Input
                id="schedDayOfMonth"
                type="number"
                min={1}
                max={31}
                className="font-mono tabular-nums"
                value={draft.dayOfMonth}
                onChange={(event) => editor.setField('dayOfMonth', Number(event.target.value))}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>{t('scheduling.startTimeLabel')}</Label>
              <TimePicker value={draft.startTime} onChange={(value) => editor.setField('startTime', value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('scheduling.endTimeLabel')}</Label>
              <TimePicker value={draft.endTime} onChange={(value) => editor.setField('endTime', value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>{t('scheduling.startDateLabel')}</Label>
            <DatePicker
              value={draft.startDate}
              onChange={(value) => editor.setField('startDate', value)}
              clearable={false}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="schedEndCrit">{t('scheduling.endCriteriaLabel')}</Label>
            <Select
              value={draft.endCriteria}
              onValueChange={(value) => {
                if (value) editor.setField('endCriteria', value as typeof draft.endCriteria);
              }}
            >
              <SelectTrigger id="schedEndCrit" className="w-full">
                <SelectValue>{(value) => endCriteriaLabels[String(value)] ?? ''}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t('scheduling.endCriteriaNone')}</SelectItem>
                <SelectItem value="count">{t('scheduling.endCriteriaCount')}</SelectItem>
                <SelectItem value="date">{t('scheduling.endCriteriaDate')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {draft.endCriteria === 'count' && (
            <div className="space-y-1.5">
              <Label htmlFor="schedCount">{t('scheduling.countLabel')}</Label>
              <Input
                type="number"
                id="schedCount"
                min={1}
                className="font-mono tabular-nums"
                value={draft.recurrenceCount}
                onChange={(event) => editor.setField('recurrenceCount', Number(event.target.value))}
              />
            </div>
          )}

          {draft.endCriteria === 'date' && (
            <div className="space-y-1.5">
              <Label>{t('scheduling.endDateLabel')}</Label>
              <DatePicker
                value={draft.endDate}
                onChange={(value) => editor.setField('endDate', value)}
                clearable={false}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="schedReminder">{t('scheduling.reminderLabel')}</Label>
            <Select
              value={String(draft.notificationEarlyMinutes)}
              onValueChange={(value) => {
                if (value !== null) editor.setField('notificationEarlyMinutes', Number(value));
              }}
            >
              <SelectTrigger id="schedReminder" className="w-full">
                <SelectValue>{(value) => reminderLabels[Number(value)] ?? ''}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">{t('scheduling.reminderOff')}</SelectItem>
                <SelectItem value="5">{t('scheduling.reminder5Min')}</SelectItem>
                <SelectItem value="15">{t('scheduling.reminder15Min')}</SelectItem>
                <SelectItem value="30">{t('scheduling.reminder30Min')}</SelectItem>
                <SelectItem value="60">{t('scheduling.reminder1Hour')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => editor.setIsOpen(false)}>
            {t('common.cancel')}
          </Button>
          <Button onClick={editor.save} disabled={editor.isSaving}>
            {t('common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
