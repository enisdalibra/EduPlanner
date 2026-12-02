import type { ActiveTimer } from '@/store/timerStore';
import { recordTeachingSession } from './api';

function formatLocalIsoDate(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function completeTeachingTimer(activeTimer: ActiveTimer, now = Date.now()) {
  const durationMinutes = Math.round((now - activeTimer.startTime) / 60000);

  await recordTeachingSession({
    classId: activeTimer.classId,
    subjectId: activeTimer.subjectId === 'none' ? undefined : activeTimer.subjectId,
    noteId: activeTimer.noteId,
    date: formatLocalIsoDate(now),
    startTime: activeTimer.startTime,
    endTime: now,
    durationMinutes,
  });

  return durationMinutes;
}
