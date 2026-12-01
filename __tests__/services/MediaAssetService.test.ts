import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EduPlannerDB } from '@/db/database';
import {
  deleteLocalImageAsset,
  deleteLocalImageAssets,
  deleteUnreferencedAssetsInTransaction,
  getLocalImageAsset,
  ORPHAN_DRAFT_GRACE_PERIOD_MS,
  saveLocalImageAsset,
  scheduleExpiredOrphanAssetsSweep,
  sweepExpiredOrphanAssets,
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

  it('deletes only unreferenced candidates and preserves assets referenced by notes', async () => {
    const database = await createTestDb();
    const now = new Date('2026-12-01T12:00:00.000Z');
    const makeAsset = (id: string) => ({
      id,
      mimeType: 'image/png' as const,
      width: 100,
      height: 100,
      sizeBytes: PNG_BYTES.length,
      blob: new Blob([PNG_BYTES], { type: 'image/png' }),
      createdAt: now,
    });

    await database.mediaAssets.bulkAdd([
      makeAsset('asset-orphan'),
      makeAsset('asset-md-ref'),
      makeAsset('asset-obsidian-ref'),
      makeAsset('asset-untouched-draft'),
    ]);
    await database.notes.bulkAdd([
      {
        id: 'note-1',
        title: 'Materi 1',
        content: 'Lihat ![img](asset://asset-md-ref) dan ![[asset://asset-obsidian-ref|kiri]]',
        type: 'materi',
        createdAt: now,
      },
    ]);

    const deleted = await database.transaction('rw', [database.notes, database.mediaAssets], () =>
      deleteUnreferencedAssetsInTransaction(
        ['asset-orphan', 'asset-md-ref', 'asset-obsidian-ref'],
        database,
      ),
    );

    expect(deleted).toEqual(['asset-orphan']);
    expect(await getLocalImageAsset('asset-orphan', database)).toBeUndefined();
    expect(await getLocalImageAsset('asset-md-ref', database)).toBeDefined();
    expect(await getLocalImageAsset('asset-obsidian-ref', database)).toBeDefined();
    expect(await getLocalImageAsset('asset-untouched-draft', database)).toBeDefined();

    database.close();
  });

  it('sweeps only unreferenced orphan assets older than the 24-hour draft grace period', async () => {
    const database = await createTestDb();
    const nowMs = new Date('2026-12-02T12:00:00.000Z').getTime();
    const makeAsset = (id: string, ageMs: number) => ({
      id,
      mimeType: 'image/png' as const,
      width: 100,
      height: 100,
      sizeBytes: PNG_BYTES.length,
      blob: new Blob([PNG_BYTES], { type: 'image/png' }),
      createdAt: new Date(nowMs - ageMs),
    });

    await database.mediaAssets.bulkAdd([
      makeAsset('draft-fresh', ORPHAN_DRAFT_GRACE_PERIOD_MS - 60_000), // 23h59m old (< 24h)
      makeAsset('draft-exact-boundary', ORPHAN_DRAFT_GRACE_PERIOD_MS), // exactly 24h old
      makeAsset('draft-expired', ORPHAN_DRAFT_GRACE_PERIOD_MS + 1_000), // 24h00m01s old (> 24h)
      makeAsset('used-old-md', ORPHAN_DRAFT_GRACE_PERIOD_MS * 3), // 72h old, referenced via Markdown
      makeAsset('used-old-obsidian', ORPHAN_DRAFT_GRACE_PERIOD_MS * 3), // 72h old, referenced via Obsidian
    ]);

    await database.notes.add({
      id: 'note-1',
      title: 'Materi Lama',
      content: '![a](asset://used-old-md)\n![[asset://used-old-obsidian|40%]]',
      type: 'materi',
      createdAt: new Date(nowMs - ORPHAN_DRAFT_GRACE_PERIOD_MS * 3),
    });

    const swept = await sweepExpiredOrphanAssets({ database, now: nowMs });

    expect(swept).toEqual(['draft-expired']);
    expect(await getLocalImageAsset('draft-expired', database)).toBeUndefined();
    expect(await getLocalImageAsset('draft-fresh', database)).toBeDefined();
    expect(await getLocalImageAsset('draft-exact-boundary', database)).toBeDefined();
    expect(await getLocalImageAsset('used-old-md', database)).toBeDefined();
    expect(await getLocalImageAsset('used-old-obsidian', database)).toBeDefined();

    database.close();
  });

  it('rejects invalid gracePeriodMs or now options in sweepExpiredOrphanAssets', async () => {
    const database = await createTestDb();
    await expect(sweepExpiredOrphanAssets({ database, gracePeriodMs: -1 })).rejects.toThrow(RangeError);
    await expect(sweepExpiredOrphanAssets({ database, now: Number.NaN })).rejects.toThrow(RangeError);
    database.close();
  });

  it('schedules startup background sweep via requestIdleCallback, cancels on cleanup, and catches errors', async () => {
    const originalRequestIdle = window.requestIdleCallback;
    const originalCancelIdle = window.cancelIdleCallback;
    let queuedCallback: IdleRequestCallback | null = null;
    const cancelSpy = vi.fn();

    window.requestIdleCallback = vi.fn((cb: IdleRequestCallback) => {
      queuedCallback = cb;
      return 42;
    });
    window.cancelIdleCallback = cancelSpy;

    try {
      const sweepSpy = vi.fn().mockResolvedValue([]);
      const cancel = scheduleExpiredOrphanAssetsSweep(sweepSpy);
      expect(window.requestIdleCallback).toHaveBeenCalledTimes(1);
      cancel();
      expect(cancelSpy).toHaveBeenCalledWith(42);
      // Even if callback fires after cancellation, it must be ignored
      queuedCallback?.({ didTimeout: false, timeRemaining: () => 50 });
      expect(sweepSpy).not.toHaveBeenCalled();

      // Error handling when sweep rejects
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const failingSweep = vi.fn().mockRejectedValue(new Error('IDB unavailable'));
      scheduleExpiredOrphanAssetsSweep(failingSweep);
      queuedCallback?.({ didTimeout: false, timeRemaining: () => 50 });
      await Promise.resolve();
      expect(failingSweep).toHaveBeenCalledTimes(1);
      expect(warnSpy).toHaveBeenCalledTimes(1);
    } finally {
      window.requestIdleCallback = originalRequestIdle;
      window.cancelIdleCallback = originalCancelIdle;
    }
  });

  it('falls back to setTimeout when requestIdleCallback is unavailable', () => {
    vi.useFakeTimers();
    const originalRequestIdle = window.requestIdleCallback;
    window.requestIdleCallback = undefined as unknown as typeof window.requestIdleCallback;

    try {
      const sweepSpy = vi.fn().mockResolvedValue([]);
      const cancel = scheduleExpiredOrphanAssetsSweep(sweepSpy);
      cancel();
      vi.advanceTimersByTime(2000);
      expect(sweepSpy).not.toHaveBeenCalled();

      scheduleExpiredOrphanAssetsSweep(sweepSpy);
      vi.advanceTimersByTime(1500);
      expect(sweepSpy).toHaveBeenCalledTimes(1);
    } finally {
      window.requestIdleCallback = originalRequestIdle;
      vi.useRealTimers();
    }
  });
});
