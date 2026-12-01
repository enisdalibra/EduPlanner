import { db, type EduPlannerDB, type LocalImageAsset } from '@/db/database';
import { optimizeLocalImage, type OptimizeLocalImageOptions } from '@/lib/imageOptimizer';

export interface SaveLocalImageAssetOptions extends OptimizeLocalImageOptions {
  database?: EduPlannerDB;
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
