import { db, type EduPlannerDB, type LocalImageAsset, type Note } from '@/db/database';
import { optimizeLocalImage, type OptimizeLocalImageOptions } from '@/lib/imageOptimizer';
import { extractAssetReferences } from '@/lib/localImageAsset';

export const ORPHAN_DRAFT_GRACE_PERIOD_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface SaveLocalImageAssetOptions extends OptimizeLocalImageOptions {
  database?: EduPlannerDB;
}

export interface SweepExpiredOrphanAssetsOptions {
  database?: EduPlannerDB;
  /** Grace period in ms before an unreferenced draft asset expires. Defaults to 24 hours. */
  gracePeriodMs?: number;
  /** Reference timestamp ("now") for deterministic testing. Defaults to `new Date()`. */
  now?: Date | number;
}

/**
 * Optimizes and stores a Local Image Asset as a binary Blob in IndexedDB (`mediaAssets`).
 */
export async function saveLocalImageAsset(
  file: Blob,
  options: SaveLocalImageAssetOptions = {},
): Promise<LocalImageAsset> {
  const { database = db, ...optimizeOptions } = options;
  const optimized = await optimizeLocalImage(file, optimizeOptions);

  const asset: LocalImageAsset = {
    id: crypto.randomUUID(),
    mimeType: optimized.mimeType,
    width: optimized.width,
    height: optimized.height,
    sizeBytes: optimized.sizeBytes,
    blob: optimized.blob,
    createdAt: new Date(),
  };

  await database.transaction('rw', database.mediaAssets, async () => {
    await database.mediaAssets.add(asset);
  });

  return asset;
}

export async function getLocalImageAsset(
  id: string,
  database: EduPlannerDB = db,
): Promise<LocalImageAsset | undefined> {
  if (!id) return undefined;
  return database.mediaAssets.get(id);
}

export async function deleteLocalImageAsset(
  id: string,
  database: EduPlannerDB = db,
): Promise<void> {
  await database.transaction('rw', database.mediaAssets, async () => {
    await database.mediaAssets.delete(id);
  });
}

export async function deleteLocalImageAssets(
  ids: string[],
  database: EduPlannerDB = db,
): Promise<void> {
  if (ids.length === 0) return;
  await database.transaction('rw', database.mediaAssets, async () => {
    await database.mediaAssets.bulkDelete(ids);
  });
}

function collectReferencedAssetIds(notes: readonly Pick<Note, 'content'>[]): Set<string> {
  const referenced = new Set<string>();
  for (const note of notes) {
    for (const id of extractAssetReferences(note.content)) {
      referenced.add(id);
    }
  }
  return referenced;
}

/**
 * Deletes the subset of `candidateIds` that are no longer referenced by any note
 * in `database.notes`. Must be called inside an active `rw` transaction covering
 * both `notes` and `mediaAssets`.
 */
export async function deleteUnreferencedAssetsInTransaction(
  candidateIds: Iterable<string>,
  database: EduPlannerDB = db,
): Promise<string[]> {
  const uniqueCandidates = [...new Set(candidateIds)].filter(Boolean);
  if (uniqueCandidates.length === 0) return [];

  const notes = await database.notes.toArray();
  const referencedIds = collectReferencedAssetIds(notes);
  const orphanIds = uniqueCandidates.filter((id) => !referencedIds.has(id));
  if (orphanIds.length > 0) {
    await database.mediaAssets.bulkDelete(orphanIds);
  }
  return orphanIds;
}

/**
 * Sweeps Local Image Assets that are unreferenced by any note AND older than the
 * draft grace period (default: 24 hours from `createdAt`).
 *
 * Returns the list of deleted asset IDs.
 */
export async function sweepExpiredOrphanAssets(
  options: SweepExpiredOrphanAssetsOptions = {},
): Promise<string[]> {
  const {
    database = db,
    gracePeriodMs = ORPHAN_DRAFT_GRACE_PERIOD_MS,
    now = Date.now(),
  } = options;

  if (!Number.isFinite(gracePeriodMs) || gracePeriodMs < 0) {
    throw new RangeError('gracePeriodMs must be a non-negative finite number.');
  }

  const nowMs = now instanceof Date ? now.getTime() : now;
  if (!Number.isFinite(nowMs)) {
    throw new RangeError('now must be a valid finite timestamp.');
  }

  const cutoffDate = new Date(nowMs - gracePeriodMs);

  return database.transaction('rw', [database.notes, database.mediaAssets], async () => {
    const expiredIds = await database.mediaAssets
      .where('createdAt')
      .below(cutoffDate)
      .primaryKeys();

    if (expiredIds.length === 0) {
      return [];
    }

    return deleteUnreferencedAssetsInTransaction(expiredIds, database);
  });
}

/**
 * Schedules a non-blocking background sweep of expired orphan Local Image Assets
 * when the app starts. Returns a cleanup function suitable for `useEffect`.
 */
export function scheduleExpiredOrphanAssetsSweep(
  runSweep: () => Promise<unknown> = () => sweepExpiredOrphanAssets(),
): () => void {
  let cancelled = false;
  const execute = () => {
    if (cancelled) return;
    void runSweep().catch((err) => {
      console.warn('[MediaAssetService] Background orphan sweep failed:', err);
    });
  };

  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    const idleId = window.requestIdleCallback(execute, { timeout: 5000 });
    return () => {
      cancelled = true;
      window.cancelIdleCallback(idleId);
    };
  }

  const timerId = globalThis.setTimeout(execute, 1500);
  return () => {
    cancelled = true;
    globalThis.clearTimeout(timerId);
  };
}
