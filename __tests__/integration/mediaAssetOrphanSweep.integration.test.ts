import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db, type LocalImageAsset } from '@/db/database';
import { deleteClass } from '@/features/classes/api';
import { createNote, deleteNote, updateNote } from '@/features/notes/api';
import {
  getLocalImageAsset,
  ORPHAN_DRAFT_GRACE_PERIOD_MS,
  sweepExpiredOrphanAssets,
} from '@/services/MediaAssetService';
import { deleteTestDatabase, resetTestDatabase } from './testDatabase';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);

async function seedAsset(id: string, createdAt: Date = new Date()): Promise<LocalImageAsset> {
  const asset: LocalImageAsset = {
    id,
    mimeType: 'image/png',
    width: 320,
    height: 240,
    sizeBytes: PNG_BYTES.length,
    blob: new Blob([PNG_BYTES], { type: 'image/png' }),
    createdAt,
  };
  await db.mediaAssets.add(asset);
  return asset;
}

describe('Local Image Asset automatic orphan sweep integration', () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterEach(async () => {
    await deleteTestDatabase();
  });

  it('deletes removed Local Image Assets on updateNote when unused by other notes', async () => {
    await seedAsset('asset-removed');
    await seedAsset('asset-kept');
    await seedAsset('asset-active-draft');

    const note = await createNote(
      'Materi Sel',
      '![Diagram 1](asset://asset-removed)\n\n![[asset://asset-kept|kiri|40%]]',
      'materi',
    );

    await updateNote(note.id, {
      content: '![[asset://asset-kept|kiri|40%]]',
    });

    expect(await getLocalImageAsset('asset-removed')).toBeUndefined();
    expect(await getLocalImageAsset('asset-kept')).toBeDefined();
    expect(await getLocalImageAsset('asset-active-draft')).toBeDefined();
  });

  it('deletes exclusive Local Image Assets when a note is permanently deleted', async () => {
    await seedAsset('asset-md');
    await seedAsset('asset-obsidian');
    await seedAsset('asset-other-note');

    const noteToDelete = await createNote(
      'Materi Hapus',
      '![A](asset://asset-md)\n![[asset://asset-obsidian|kanan]]',
      'materi',
    );
    await createNote('Materi Lain', '![B](asset://asset-other-note)', 'materi');

    await deleteNote(noteToDelete.id);

    expect(await getLocalImageAsset('asset-md')).toBeUndefined();
    expect(await getLocalImageAsset('asset-obsidian')).toBeUndefined();
    expect(await getLocalImageAsset('asset-other-note')).toBeDefined();
  });

  it('preserves shared Local Image Assets referenced by another note on updateNote and deleteNote', async () => {
    await seedAsset('asset-shared');
    await seedAsset('asset-only-1');
    await seedAsset('asset-only-2');

    const note1 = await createNote(
      'Materi 1',
      '![Shared](asset://asset-shared)\n![Only1](asset://asset-only-1)',
      'materi',
    );
    const note2 = await createNote(
      'Materi 2',
      '![[asset://asset-shared|kiri]]\n![Only2](asset://asset-only-2)',
      'materi',
    );

    // Removing the shared asset from note1 must NOT delete it because note2 still references it
    await updateNote(note1.id, { content: '![Only1](asset://asset-only-1)' });
    expect(await getLocalImageAsset('asset-shared')).toBeDefined();
    expect(await getLocalImageAsset('asset-only-1')).toBeDefined();

    // Deleting note1 cleans up asset-only-1, still preserves asset-shared
    await deleteNote(note1.id);
    expect(await getLocalImageAsset('asset-only-1')).toBeUndefined();
    expect(await getLocalImageAsset('asset-shared')).toBeDefined();

    // Once note2 is also deleted, both asset-shared and asset-only-2 become orphans and are removed
    await deleteNote(note2.id);
    expect(await getLocalImageAsset('asset-shared')).toBeUndefined();
    expect(await getLocalImageAsset('asset-only-2')).toBeUndefined();
  });

  it('respects the 24-hour grace period for unsaved draft assets during background sweep', async () => {
    const nowMs = new Date('2026-12-02T12:00:00.000Z').getTime();

    await seedAsset('draft-under-24h', new Date(nowMs - (ORPHAN_DRAFT_GRACE_PERIOD_MS - 10_000)));
    await seedAsset('draft-over-24h', new Date(nowMs - (ORPHAN_DRAFT_GRACE_PERIOD_MS + 10_000)));
    await seedAsset('saved-over-24h', new Date(nowMs - ORPHAN_DRAFT_GRACE_PERIOD_MS * 2));

    await createNote('Materi Tersimpan', '![Saved](asset://saved-over-24h)', 'materi');

    const sweptIds = await sweepExpiredOrphanAssets({ now: nowMs });

    expect(sweptIds).toEqual(['draft-over-24h']);
    expect(await getLocalImageAsset('draft-over-24h')).toBeUndefined();
    expect(await getLocalImageAsset('draft-under-24h')).toBeDefined();
    expect(await getLocalImageAsset('saved-over-24h')).toBeDefined();
  });

  it('cleans up exclusive Local Image Assets when deleteClass cascades class-owned notes', async () => {
    await db.classes.add({ id: 'class-1', name: 'X-A', academicPeriodId: 'period-test' });
    await seedAsset('asset-class-only');
    await seedAsset('asset-shared-with-material');

    await createNote(
      'Jurnal Kelas',
      '![Exclusive](asset://asset-class-only)\n![Shared](asset://asset-shared-with-material)',
      'guru',
      'class-1',
    );
    await createNote(
      'Materi Umum',
      '![Shared](asset://asset-shared-with-material)',
      'materi',
    );

    await deleteClass('class-1');

    expect(await getLocalImageAsset('asset-class-only')).toBeUndefined();
    expect(await getLocalImageAsset('asset-shared-with-material')).toBeDefined();
  });
});
