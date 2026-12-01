import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MarkdownImage } from '@/components/ui/MarkdownImage';
import { db } from '@/db/database';
import {
  BACKUP_FORMAT,
  BACKUP_TABLE_NAMES,
  BACKUP_VERSION,
  BackupService,
} from '@/services/BackupService';
import { useUiStore } from '@/store/uiStore';
import { deleteTestDatabase, resetTestDatabase } from './testDatabase';

const PNG_ASSET_ID = '550e8400-e29b-41d4-a716-446655440101';
const JPEG_ASSET_ID = '550e8400-e29b-41d4-a716-446655440102';
const WEBP_ASSET_ID = '550e8400-e29b-41d4-a716-446655440103';
const ORPHAN_ASSET_ID = '550e8400-e29b-41d4-a716-446655440199';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x11, 0x22]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50,
]);

describe('Backup v3 Local Image Assets round-trip integration', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(async () => {
    useUiStore.setState({ language: 'id' });
    await resetTestDatabase();
  });

  afterEach(async () => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
    await deleteTestDatabase();
  });

  it('exports v3 JSON, wipes DB, restores Blobs, and renders asset://<uuid> offline', async () => {
    await db.transaction('rw', [db.notes, db.mediaAssets], async () => {
      await db.notes.add({
        id: 'note-media-1',
        title: 'Materi Gambar',
        content: [
          `![Diagram PNG](asset://${PNG_ASSET_ID})`,
          `![Foto JPEG](asset://${JPEG_ASSET_ID})`,
          `![[asset://${WEBP_ASSET_ID}|Ilustrasi WebP]]`,
        ].join('\n\n'),
        type: 'materi',
        classIds: [],
        taughtClassIds: [],
        createdAt: new Date('2026-07-20T08:00:00.000Z'),
      });
      await db.mediaAssets.bulkAdd([
        {
          id: PNG_ASSET_ID,
          mimeType: 'image/png',
          width: 800,
          height: 600,
          sizeBytes: PNG_BYTES.byteLength,
          blob: new Blob([PNG_BYTES], { type: 'image/png' }),
          createdAt: new Date('2026-07-20T08:01:00.000Z'),
        },
        {
          id: JPEG_ASSET_ID,
          mimeType: 'image/jpeg',
          width: 1024,
          height: 768,
          sizeBytes: JPEG_BYTES.byteLength,
          blob: new Blob([JPEG_BYTES], { type: 'image/jpeg' }),
          createdAt: new Date('2026-07-20T08:02:00.000Z'),
        },
        {
          id: WEBP_ASSET_ID,
          mimeType: 'image/webp',
          width: 1200,
          height: 900,
          sizeBytes: WEBP_BYTES.byteLength,
          blob: new Blob([WEBP_BYTES], { type: 'image/webp' }),
          createdAt: new Date('2026-07-20T08:03:00.000Z'),
        },
        {
          id: ORPHAN_ASSET_ID,
          mimeType: 'image/png',
          width: 100,
          height: 100,
          sizeBytes: PNG_BYTES.byteLength,
          blob: new Blob([PNG_BYTES], { type: 'image/png' }),
          createdAt: new Date('2026-07-01T00:00:00.000Z'),
        },
      ]);
    });

    const payload = await BackupService.generateExportPayload();
    const parsed = JSON.parse(payload);
    expect(parsed.format).toBe(BACKUP_FORMAT);
    expect(parsed.version).toBe(BACKUP_VERSION);
    expect(parsed.data.mediaAssets).toHaveLength(3);
    expect(parsed.data.mediaAssets.map((a: { id: string }) => a.id).sort()).toEqual(
      [PNG_ASSET_ID, JPEG_ASSET_ID, WEBP_ASSET_ID].sort(),
    );

    // Wipe the database completely
    await db.transaction('rw', db.tables, async () => {
      await Promise.all(db.tables.map((table) => table.clear()));
    });
    expect(await db.mediaAssets.count()).toBe(0);
    expect(await db.notes.count()).toBe(0);

    // Restore from the v3 JSON payload
    const result = await BackupService.restoreExportPayload(payload);
    expect(result.sourceVersion).toBe(3);
    expect(result.targetVersion).toBe(3);
    expect(result.counts.mediaAssets).toBe(3);
    expect(result.counts.notes).toBe(1);

    // Verify native Blobs and binary contents in IndexedDB
    const restoredPng = await db.mediaAssets.get(PNG_ASSET_ID);
    const restoredJpeg = await db.mediaAssets.get(JPEG_ASSET_ID);
    const restoredWebp = await db.mediaAssets.get(WEBP_ASSET_ID);
    expect(await db.mediaAssets.get(ORPHAN_ASSET_ID)).toBeUndefined();

    expect(restoredPng?.blob).toBeInstanceOf(Blob);
    expect(restoredPng?.blob.type).toBe('image/png');
    expect(restoredPng?.createdAt).toBeInstanceOf(Date);
    expect(new Uint8Array(await restoredPng!.blob.arrayBuffer())).toEqual(PNG_BYTES);

    expect(restoredJpeg?.blob).toBeInstanceOf(Blob);
    expect(restoredJpeg?.blob.type).toBe('image/jpeg');
    expect(new Uint8Array(await restoredJpeg!.blob.arrayBuffer())).toEqual(JPEG_BYTES);

    expect(restoredWebp?.blob).toBeInstanceOf(Blob);
    expect(restoredWebp?.blob.type).toBe('image/webp');
    expect(new Uint8Array(await restoredWebp!.blob.arrayBuffer())).toEqual(WEBP_BYTES);

    // Verify MarkdownImage renders restored asset://<uuid> offline without external gate
    let urlCounter = 0;
    const createObjectURL = vi.fn(() => `blob:restored-asset-${++urlCounter}`);
    const revokeObjectURL = vi.fn();
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    const { unmount } = render(
      <div>
        <MarkdownImage src={`asset://${PNG_ASSET_ID}`} alt="Diagram PNG" />
        <MarkdownImage src={`asset://${JPEG_ASSET_ID}`} alt="Foto JPEG" />
        <MarkdownImage src={`asset://${WEBP_ASSET_ID}`} alt="Ilustrasi WebP" />
      </div>,
    );

    expect(screen.queryByRole('button', { name: /muat gambar eksternal/i })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Diagram PNG' })).toHaveAttribute(
        'src',
        expect.stringMatching(/^blob:restored-asset-/),
      );
      expect(screen.getByRole('img', { name: 'Foto JPEG' })).toHaveAttribute(
        'src',
        expect.stringMatching(/^blob:restored-asset-/),
      );
      expect(screen.getByRole('img', { name: 'Ilustrasi WebP' })).toHaveAttribute(
        'src',
        expect.stringMatching(/^blob:restored-asset-/),
      );
    });

    unmount();
    expect(revokeObjectURL).toHaveBeenCalledTimes(3);
  });

  it('preserves Local Image Assets in pre-restore recovery snapshots', async () => {
    await db.transaction('rw', [db.notes, db.mediaAssets], async () => {
      await db.notes.add({
        id: 'note-before',
        title: 'Catatan Sebelum Restore',
        content: `![Lama](asset://${PNG_ASSET_ID})`,
        type: 'guru',
        createdAt: new Date('2026-07-20T09:00:00.000Z'),
      });
      await db.mediaAssets.add({
        id: PNG_ASSET_ID,
        mimeType: 'image/png',
        width: 200,
        height: 150,
        sizeBytes: PNG_BYTES.byteLength,
        blob: new Blob([PNG_BYTES], { type: 'image/png' }),
        createdAt: new Date('2026-07-20T09:00:00.000Z'),
      });
    });

    const snapshot = await BackupService.createRecoverySnapshot();
    expect(snapshot.counts.mediaAssets).toBe(1);

    // Overwrite DB with an empty v2 backup (no mediaAssets)
    const emptyV2 = {
      format: BACKUP_FORMAT,
      version: 2,
      exportedAt: '2026-07-21T00:00:00.000Z',
      databaseVersion: 10,
      data: {
        ...Object.fromEntries(
          BACKUP_TABLE_NAMES
            .filter((name) => name !== 'mediaAssets')
            .map((name) => [name, []]),
        ),
        academicPeriods: [
          {
            id: 'period-v2',
            name: '2026/2027',
            startDate: '2026-07-01',
            endDate: '2027-06-30',
            isActive: true,
          },
        ],
      },
    };
    const v2Restore = await BackupService.restoreExportPayload(JSON.stringify(emptyV2));
    expect(v2Restore.sourceVersion).toBe(2);
    expect(v2Restore.counts.mediaAssets).toBe(0);
    expect(await db.mediaAssets.count()).toBe(0);

    // Recover from the snapshot and verify the Local Image Asset is back
    const recovered = await BackupService.restoreExportPayload(snapshot.payload);
    expect(recovered.counts.mediaAssets).toBe(1);
    const asset = await db.mediaAssets.get(PNG_ASSET_ID);
    expect(asset?.blob).toBeInstanceOf(Blob);
    expect(new Uint8Array(await asset!.blob.arrayBuffer())).toEqual(PNG_BYTES);
  });
});
