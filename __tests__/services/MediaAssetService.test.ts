import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EduPlannerDB } from '@/db/database';
import {
  deleteLocalImageAsset,
  deleteLocalImageAssets,
  getLocalImageAsset,
  saveLocalImageAsset,
} from '@/services/MediaAssetService';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);

describe('MediaAssetService', () => {
  const databaseNames: string[] = [];
  const originalCreateImageBitmap = globalThis.createImageBitmap;

  afterEach(async () => {
    globalThis.createImageBitmap = originalCreateImageBitmap;
    vi.restoreAllMocks();
    await Promise.all(databaseNames.splice(0).map((name) => Dexie.delete(name)));
  });

  async function createTestDb(): Promise<EduPlannerDB> {
    const name = `media-asset-test-${crypto.randomUUID()}`;
    databaseNames.push(name);
    const database = new EduPlannerDB(name);
    await database.open();
    return database;
  }

  it('optimizes, stores, retrieves, and deletes Local Image Assets in IndexedDB', async () => {
    const database = await createTestDb();
    const close = vi.fn();
    globalThis.createImageBitmap = vi.fn().mockResolvedValue({
      width: 640,
      height: 480,
      close,
    } as unknown as ImageBitmap);

    const file = new Blob([PNG_BYTES], { type: 'image/png' });
    const saved = await saveLocalImageAsset(file, { database });

    expect(saved.id).toBeTruthy();
    expect(saved.mimeType).toBe('image/png');
    expect(saved.width).toBe(640);
    expect(saved.height).toBe(480);
    expect(saved.sizeBytes).toBe(PNG_BYTES.length);
    expect(saved.createdAt).toBeInstanceOf(Date);
    expect(close).toHaveBeenCalledTimes(1);

    const fetched = await getLocalImageAsset(saved.id, database);
    expect(fetched).toBeDefined();
    expect(fetched?.id).toBe(saved.id);
    expect(fetched?.blob).toBeInstanceOf(Blob);

    await deleteLocalImageAsset(saved.id, database);
    expect(await getLocalImageAsset(saved.id, database)).toBeUndefined();

    database.close();
  });

  it('bulk deletes multiple assets and does not persist invalid files', async () => {
    const database = await createTestDb();
    globalThis.createImageBitmap = vi.fn().mockResolvedValue({
      width: 300,
      height: 200,
      close: vi.fn(),
    } as unknown as ImageBitmap);

    const invalid = new Blob(['not-an-image'], { type: 'image/png' });
    await expect(saveLocalImageAsset(invalid, { database })).rejects.toMatchObject({
      code: 'INVALID_MAGIC_BYTES',
    });
    expect(await database.mediaAssets.count()).toBe(0);

    const first = await saveLocalImageAsset(new Blob([PNG_BYTES], { type: 'image/png' }), { database });
    const second = await saveLocalImageAsset(new Blob([PNG_BYTES], { type: 'image/png' }), { database });
    expect(await database.mediaAssets.count()).toBe(2);

    await deleteLocalImageAssets([first.id, second.id], database);
    expect(await database.mediaAssets.count()).toBe(0);

    database.close();
  });
});
