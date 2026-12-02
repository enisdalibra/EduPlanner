import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTranslation } from '@/hooks/useTranslation';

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
      <div>
        <h4 className="font-semibold text-sm mb-1">{t('timeTracker.title')}</h4>
        <p className="text-xs text-slate-500">{t('timeTracker.desc')}</p>
      </div>
      <div className="space-y-3">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700">{t('timeTracker.selectClass')}</label>
          <Select value={selectedClass} onValueChange={onSelectClass}>
            <SelectTrigger className="h-8 text-sm">
              <SelectValue placeholder={t('timeTracker.selectClassPlaceholder')}>
                {(value) => classes.find((c) => c.id === value)?.name ?? t('timeTracker.selectClassPlaceholder')}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700">{t('timeTracker.selectSubject')}</label>
          <Select value={selectedSubject} onValueChange={onSelectSubject}>
            <SelectTrigger className="h-8 text-sm">
              <SelectValue placeholder={t('timeTracker.selectSubjectPlaceholder')}>
                {(value) =>
                  value === 'none'
                    ? t('timeTracker.general')
                    : subjects.find((s) => s.id === value)?.name ?? t('timeTracker.selectSubjectPlaceholder')
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t('timeTracker.general')}</SelectItem>
              {subjects.map((s) => (
                <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <Button className="w-full h-8 flex items-center justify-center gap-2" onClick={onStart}>
        <Icon name="play_arrow" className="w-3 h-3 fill-current" />
        {t('timeTracker.startTimer')}
      </Button>
    </div>
  );
}
