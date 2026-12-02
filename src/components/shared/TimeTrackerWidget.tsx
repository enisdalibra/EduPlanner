import { Suspense, lazy, useState, useEffect } from 'react';
import { useTimerStore } from '@/store/timerStore';
import { db } from '@/db/database';
import { useLiveQuery } from 'dexie-react-hooks';
import { getClasses } from '@/features/classes/api';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SimpleTooltip } from '@/components/ui/simple-tooltip';
import { toast } from 'sonner';
import { useTranslation } from '@/hooks/useTranslation';
import { Icon } from "@/components/ui/icon";
import { completeTeachingTimer } from '@/features/teaching/timer';

const LazyTimeTrackerPopoverBody = lazy(() => import('./TimeTrackerPopoverBody'));

export function TimeTrackerWidget() {
  const { activeTimer, startTimer, stopTimer, clearTimer } = useTimerStore();
  // Use the class domain API so every class picker shares the same definition
  // of an active class. getClasses() excludes archived records by default.
  const classes = useLiveQuery(() => getClasses(), []) || [];
  const subjects = useLiveQuery(() => db.subjects.toArray()) || [];
  const { t } = useTranslation();

  const [isOpen, setIsOpen] = useState(false);
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [selectedSubject, setSelectedSubject] = useState<string>('none');
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (selectedClass && !classes.some((cls) => cls.id === selectedClass)) {
      setSelectedClass('');
    }
  }, [classes, selectedClass]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (activeTimer) {
      // Update every second
      interval = setInterval(() => {
        setElapsed(Math.floor((Date.now() - activeTimer.startTime) / 1000));
      }, 1000);
      setElapsed(Math.floor((Date.now() - activeTimer.startTime) / 1000));
    } else {
      setElapsed(0);
    }
    return () => clearInterval(interval);
  }, [activeTimer]);

  const handleStart = () => {
    if (!selectedClass || !classes.some((cls) => cls.id === selectedClass)) {
      toast.error(t('timeTracker.errorNoClass'));
      return;
    }
    startTimer(selectedClass, selectedSubject);
    setIsOpen(false);
    toast.success(t('timeTracker.successStart'));
  };

  const handleStop = async () => {
    if (!activeTimer) return;
    
    try {
      const durationMinutes = await completeTeachingTimer(activeTimer);
      clearTimer();
      toast.success(t('timeTracker.successSave', { minutes: durationMinutes }));
    } catch (e) {
      console.error('Failed to record teaching time', e);
      toast.error(t('timeTracker.errorSave'), {
        description: t('timeTracker.errorSaveHint'),
        duration: 10_000,
        action: {
          label: t('timeTracker.cancelTimer'),
          onClick: () => {
            stopTimer();
            toast.info(t('timeTracker.timerCancelled'));
          },
        },
      });
    }
  };

  const formatElapsed = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (activeTimer) {
    return (
      <div className="flex items-center bg-rose-50 border border-rose-200 rounded-md shadow-sm h-9">
        <div className="flex items-center px-3 text-rose-600 font-mono text-sm font-semibold gap-2 border-r border-rose-200">
          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
          {formatElapsed(elapsed)}
        </div>
        <SimpleTooltip content={t('timeTracker.tooltipStop')}>
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={handleStop} 
            className="h-full px-3 text-rose-700 hover:text-rose-800 hover:bg-rose-100 rounded-l-none"
          >
            <Icon name="square" className="w-4 h-4 mr-1.5 fill-current" />
            {t('timeTracker.btnStop')}
          </Button>
        </SimpleTooltip>
      </div>
    );
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger render={<Button variant="outline" size="sm" className="h-9 gap-2 shadow-sm" />}>
        <Icon name="timer" className="w-4 h-4 text-slate-500" />
        <span className="text-sm font-medium">{t('timeTracker.btnStart')}</span>
        <Icon name="expand_more" className="w-3 h-3 text-slate-400" />
      </PopoverTrigger>
      <PopoverContent className="w-80 p-4" align="end">
        {isOpen && (
          <Suspense fallback={<div className="py-6 text-center text-xs text-slate-400">{t('common.loading')}</div>}>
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
