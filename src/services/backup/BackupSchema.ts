export const BACKUP_FORMAT = "eduplanner-backup";
export const BACKUP_VERSION = 3;
export const MAX_BACKUP_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_BACKUP_RECORDS_PER_TABLE = 100_000;

export const BACKUP_TABLE_NAMES = [
  "profile",
  "subjects",
  "classes",
  "students",
  "attendances",
  "grades",
  "notes",
  "tasks",
  "teachingSessions",
  "studentNotes",
  "schedules",
  "academicPeriods",
  "classEnrollments",
  "mediaAssets",
] as const;

export type BackupTableName = (typeof BACKUP_TABLE_NAMES)[number];
export type BackupRecord = Record<string, unknown>;
export type BackupData = Record<BackupTableName, BackupRecord[]>;

export interface BackupEnvelope {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  databaseVersion: number;
  data: BackupData;
}

export class BackupValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupValidationError";
  }
}

export function isBackupRecord(value: unknown): value is BackupRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function hasOwn(record: BackupRecord, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

export function parseBackupCreatedAt(
  record: BackupRecord,
  tableName: BackupTableName,
  index: number,
): Date {
  if (!hasOwn(record, "createdAt")) {
    throw new BackupValidationError(
      `Backup table "${tableName}" record ${index + 1} is missing "createdAt".`,
    );
  }
  const createdAt = record.createdAt;
  if (
    !(createdAt instanceof Date) &&
    typeof createdAt !== "string" &&
    typeof createdAt !== "number"
  ) {
    throw new BackupValidationError(
      `Backup table "${tableName}" contains an invalid createdAt value at index ${index}.`,
    );
  }
  const date = createdAt instanceof Date ? createdAt : new Date(createdAt);
  if (Number.isNaN(date.getTime())) {
    throw new BackupValidationError(
      `Backup table "${tableName}" contains an invalid createdAt value at index ${index}.`,
    );
  }
  return date;
}
