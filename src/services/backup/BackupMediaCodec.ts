import type { LocalImageAsset, LocalImageMime } from "@/db/database";
import {
  ALLOWED_LOCAL_IMAGE_MIMES,
  detectImageMimeFromBytes,
  extractAssetReferences,
  MAX_LOCAL_IMAGE_BYTES,
} from "@/lib/localImageAsset";
import {
  BackupValidationError,
  hasOwn,
  type BackupRecord,
} from "@/services/backup/BackupSchema";

export interface SerializedMediaAsset extends BackupRecord {
  id: string;
  mimeType: LocalImageMime;
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: string;
  dataBase64: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STRICT_BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const ALLOWED_MIME_SET = new Set<string>(ALLOWED_LOCAL_IMAGE_MIMES);
const BASE64_CHUNK_SIZE = 0x8000; // 32 KiB chunks to avoid call-stack limits

export function bytesToBase64(bytes: Uint8Array): string {
  if (bytes.length === 0) return "";
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK_SIZE) {
    const chunk = bytes.subarray(offset, Math.min(offset + BASE64_CHUNK_SIZE, bytes.length));
    chunks.push(String.fromCharCode(...chunk));
  }
  return btoa(chunks.join(""));
}

export function decodeBase64ToBytes(base64: string, maxBytes: number): Uint8Array {
  if (
    base64.length === 0 ||
    base64.length % 4 !== 0 ||
    !STRICT_BASE64_RE.test(base64)
  ) {
    throw new BackupValidationError("Media asset contains invalid Base64 data.");
  }

  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const expectedByteLength = (base64.length / 4) * 3 - padding;
  if (expectedByteLength <= 0) {
    throw new BackupValidationError("Media asset contains empty binary data.");
  }
  if (expectedByteLength > maxBytes) {
    throw new BackupValidationError(
      `Media asset exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB size limit.`,
    );
  }

  let binary: string;
  try {
    binary = atob(base64);
  } catch {
    throw new BackupValidationError("Media asset contains invalid Base64 data.");
  }

  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function collectReferencedAssetIds(notes: readonly BackupRecord[]): Set<string> {
  const referenced = new Set<string>();
  for (const note of notes) {
    if (typeof note.content !== "string") continue;
    for (const id of extractAssetReferences(note.content)) {
      referenced.add(id);
    }
  }
  return referenced;
}

function isBlobLike(value: unknown): value is Blob {
  return (
    value instanceof Blob ||
    (typeof value === "object" &&
      value !== null &&
      typeof (value as Blob).arrayBuffer === "function" &&
      typeof (value as Blob).size === "number")
  );
}

/**
 * Serializes valid Local Image Assets that are referenced by at least one note
 * into JSON-safe Backup v3 records with Base64-encoded binary payloads.
 * Unreferenced orphan/draft assets are excluded so backups stay clean.
 */
export async function serializeMediaAssetsForBackup(
  mediaAssets: readonly BackupRecord[],
  notes: readonly BackupRecord[],
): Promise<SerializedMediaAsset[]> {
  if (mediaAssets.length === 0) return [];

  const referencedIds = collectReferencedAssetIds(notes);
  if (referencedIds.size === 0) return [];

  const serialized: SerializedMediaAsset[] = [];

  for (const rawAsset of mediaAssets) {
    const asset = rawAsset as unknown as LocalImageAsset;
    if (
      typeof asset.id !== "string" ||
      !UUID_RE.test(asset.id) ||
      !referencedIds.has(asset.id) ||
      !ALLOWED_MIME_SET.has(asset.mimeType) ||
      typeof asset.width !== "number" ||
      !Number.isInteger(asset.width) ||
      asset.width <= 0 ||
      typeof asset.height !== "number" ||
      !Number.isInteger(asset.height) ||
      asset.height <= 0 ||
      !isBlobLike(asset.blob) ||
      asset.blob.size <= 0 ||
      asset.blob.size > MAX_LOCAL_IMAGE_BYTES
    ) {
      continue;
    }

    const buffer = await asset.blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_LOCAL_IMAGE_BYTES) {
      continue;
    }

    const detectedMime = detectImageMimeFromBytes(bytes);
    if (!detectedMime || detectedMime !== asset.mimeType) {
      continue;
    }

    const createdAtDate =
      asset.createdAt instanceof Date
        ? asset.createdAt
        : new Date(asset.createdAt as unknown as string | number);
    if (Number.isNaN(createdAtDate.getTime())) {
      continue;
    }

    serialized.push({
      id: asset.id,
      mimeType: asset.mimeType,
      width: asset.width,
      height: asset.height,
      sizeBytes: bytes.byteLength,
      createdAt: createdAtDate.toISOString(),
      dataBase64: bytesToBase64(bytes),
    });
  }

  return serialized;
}

/**
 * Validates a Backup v3 `mediaAssets` record and decodes its Base64 payload
 * back into a native `LocalImageAsset` with a binary `Blob` ready for IndexedDB.
 */
export function normalizeBackupMediaAsset(
  record: BackupRecord,
  index: number,
): BackupRecord {
  const prefix = `Backup table "mediaAssets" record ${index + 1}`;

  if (typeof record.id !== "string" || !UUID_RE.test(record.id)) {
    throw new BackupValidationError(`${prefix} must have a valid UUID "id".`);
  }

  if (typeof record.mimeType !== "string" || !ALLOWED_MIME_SET.has(record.mimeType)) {
    throw new BackupValidationError(
      `${prefix} has an unsupported "mimeType" value "${String(record.mimeType)}".`,
    );
  }
  const mimeType = record.mimeType as LocalImageMime;

  for (const dimensionKey of ["width", "height"] as const) {
    const value = record[dimensionKey];
    if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
      throw new BackupValidationError(
        `${prefix} has an invalid "${dimensionKey}" field; expected a positive integer.`,
      );
    }
  }

  const sizeBytes = record.sizeBytes;
  if (
    typeof sizeBytes !== "number" ||
    !Number.isInteger(sizeBytes) ||
    sizeBytes <= 0
  ) {
    throw new BackupValidationError(
      `${prefix} has an invalid "sizeBytes" field; expected a positive integer.`,
    );
  }
  if (sizeBytes > MAX_LOCAL_IMAGE_BYTES) {
    throw new BackupValidationError(
      `${prefix} exceeds the ${Math.round(MAX_LOCAL_IMAGE_BYTES / (1024 * 1024))} MB per-asset size limit.`,
    );
  }

  if (!hasOwn(record, "createdAt")) {
    throw new BackupValidationError(`${prefix} is missing "createdAt".`);
  }
  const rawCreatedAt = record.createdAt;
  if (
    !(rawCreatedAt instanceof Date) &&
    typeof rawCreatedAt !== "string" &&
    typeof rawCreatedAt !== "number"
  ) {
    throw new BackupValidationError(
      `Backup table "mediaAssets" contains an invalid createdAt value at index ${index}.`,
    );
  }
  const createdAt = rawCreatedAt instanceof Date ? rawCreatedAt : new Date(rawCreatedAt);
  if (Number.isNaN(createdAt.getTime())) {
    throw new BackupValidationError(
      `Backup table "mediaAssets" contains an invalid createdAt value at index ${index}.`,
    );
  }

  if (typeof record.dataBase64 !== "string" || record.dataBase64.length === 0) {
    throw new BackupValidationError(`${prefix} has a missing or invalid "dataBase64" field.`);
  }

  let bytes: Uint8Array;
  try {
    bytes = decodeBase64ToBytes(record.dataBase64, MAX_LOCAL_IMAGE_BYTES);
  } catch (error) {
    if (error instanceof BackupValidationError) {
      throw new BackupValidationError(`${prefix}: ${error.message}`);
    }
    throw error;
  }

  if (bytes.byteLength !== sizeBytes) {
    throw new BackupValidationError(
      `${prefix} "sizeBytes" (${sizeBytes}) does not match decoded binary size (${bytes.byteLength}).`,
    );
  }

  const detectedMime = detectImageMimeFromBytes(bytes);
  if (!detectedMime) {
    throw new BackupValidationError(
      `${prefix} has corrupt or unrecognized image magic bytes.`,
    );
  }
  if (detectedMime !== mimeType) {
    throw new BackupValidationError(
      `${prefix} magic bytes ("${detectedMime}") do not match declared mimeType ("${mimeType}").`,
    );
  }

  const blobBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;

  const normalized: LocalImageAsset = {
    id: record.id,
    mimeType,
    width: record.width as number,
    height: record.height as number,
    sizeBytes: bytes.byteLength,
    blob: new Blob([blobBuffer], { type: mimeType }),
    createdAt,
  };

  return normalized as unknown as BackupRecord;
}
