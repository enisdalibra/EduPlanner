export type AttendanceStatus = 'hadir' | 'sakit' | 'izin' | 'alpa';

export interface AttendanceDraft {
  id?: string;
  studentId: string;
  status: AttendanceStatus;
}

export interface AttendanceStatItem {
  key: AttendanceStatus;
  name: string;
  value: number;
  fill: string;
}

export class AttendanceService {
  static calculateStatistics(drafts: Record<string, AttendanceDraft>): AttendanceStatItem[] {
    let hadir = 0, sakit = 0, izin = 0, alpa = 0;
    Object.values(drafts).forEach((d) => {
      if (d.status === 'hadir') hadir++;
      else if (d.status === 'sakit') sakit++;
      else if (d.status === 'izin') izin++;
      else if (d.status === 'alpa') alpa++;
    });

    return [
      { key: 'hadir', name: 'Hadir', value: hadir, fill: 'var(--success)' },
      { key: 'sakit', name: 'Sakit', value: sakit, fill: 'var(--warning)' },
      { key: 'izin', name: 'Izin', value: izin, fill: 'var(--muted-foreground)' },
      { key: 'alpa', name: 'Alpa', value: alpa, fill: 'var(--destructive)' },
    ];
  }
}
