import type { Category, FoodNote, LocationAlbum, SyncedStoreName } from '@/types';
import * as db from '@/db/database';

export type SyncedRecordData = FoodNote | Category | LocationAlbum;

export interface RemoteRecord {
  store: SyncedStoreName;
  id: string;
  data: SyncedRecordData;
  updatedAt: number;
}

export interface RemoteTombstone {
  store: SyncedStoreName;
  id: string;
  deletedAt: number;
}

/** Minimal remote contract so the merge engine is testable without Supabase. */
export interface RemoteStore {
  fetchAll(): Promise<{ records: RemoteRecord[]; tombstones: RemoteTombstone[] }>;
  upsertRecords(records: RemoteRecord[]): Promise<void>;
  deleteRecords(keys: Array<{ store: SyncedStoreName; id: string }>): Promise<void>;
  upsertTombstones(tombstones: RemoteTombstone[]): Promise<void>;
  deleteTombstones(keys: Array<{ store: SyncedStoreName; id: string }>): Promise<void>;
}

export interface SyncResult {
  pushed: number;
  pulled: number;
  deletedLocal: number;
  deletedRemote: number;
}

const STORES: SyncedStoreName[] = ['notes', 'categories', 'location_albums'];

function isNote(store: SyncedStoreName, _data: SyncedRecordData): _data is FoodNote {
  return store === 'notes';
}

/** Only uploaded images travel to the cloud; pending blobs stay on-device. */
function toRemotePayload(store: SyncedStoreName, data: SyncedRecordData): SyncedRecordData {
  if (isNote(store, data)) {
    return { ...data, images: data.images.filter((img) => img.syncStatus === 'uploaded') };
  }
  return data;
}

/** Keeps this device's non-uploaded images when a remote note wins the merge. */
function applyRemoteNotePayload(remote: FoodNote, local: FoodNote | undefined): FoodNote {
  const remoteUploaded = remote.images.filter((img) => img.syncStatus === 'uploaded');
  const localPending = (local?.images ?? []).filter((img) => img.syncStatus !== 'uploaded');
  return { ...remote, images: [...remoteUploaded, ...localPending] };
}

async function getLocalRecords(store: SyncedStoreName): Promise<SyncedRecordData[]> {
  switch (store) {
    case 'notes':
      return db.getAllNotes();
    case 'categories':
      return db.getAllCategories();
    case 'location_albums':
      return db.getAllLocationAlbums();
  }
}

async function putLocalRecord(store: SyncedStoreName, data: SyncedRecordData): Promise<void> {
  // Writes the record as-is — never bump updatedAt when applying remote state.
  switch (store) {
    case 'notes':
      return db.saveNote(data as FoodNote);
    case 'categories':
      return db.saveCategory(data as Category);
    case 'location_albums':
      return db.saveLocationAlbum(data as LocationAlbum);
  }
}

async function deleteLocalRecordForSync(store: SyncedStoreName, id: string): Promise<boolean> {
  switch (store) {
    case 'notes':
      await db.deleteNote(id);
      await db.deleteTombstone('notes', id); // remote-initiated: no need to push back
      return true;
    case 'categories': {
      const result = await db.deleteCategory(id);
      if (result.ok) await db.deleteTombstone('categories', id);
      return result.ok;
    }
    case 'location_albums': {
      const result = await db.deleteLocationAlbum(id);
      if (result.ok) await db.deleteTombstone('location_albums', id);
      return result.ok;
    }
  }
}

/**
 * Pull → merge per record by `updatedAt` (last-write-wins) → push.
 * See SPEC 12.5 for the full rule set.
 */
export async function syncNow(remote: RemoteStore): Promise<SyncResult> {
  const { records: remoteRecords, tombstones: remoteTombstones } = await remote.fetchAll();
  const localTombstones = await db.getAllTombstones();

  const result: SyncResult = { pushed: 0, pulled: 0, deletedLocal: 0, deletedRemote: 0 };

  const toUpsertRemote: RemoteRecord[] = [];
  const toDeleteRemote: Array<{ store: SyncedStoreName; id: string }> = [];
  const toUpsertRemoteTombstones: RemoteTombstone[] = [];
  const toDeleteRemoteTombstones: Array<{ store: SyncedStoreName; id: string }> = [];

  for (const store of STORES) {
    const locals = new Map(
      (await getLocalRecords(store)).map((record) => [record.id, record])
    );
    const remotes = new Map(
      remoteRecords.filter((r) => r.store === store).map((r) => [r.id, r])
    );
    const remoteTombs = new Map(
      remoteTombstones.filter((t) => t.store === store).map((t) => [t.id, t])
    );
    const localTombs = new Map(
      localTombstones.filter((t) => t.store === store).map((t) => [t.id, t])
    );

    // 1. Remote tombstones → delete locally (unless edited after deletion).
    for (const tomb of remoteTombs.values()) {
      const local = locals.get(tomb.id);
      if (local && local.updatedAt > tomb.deletedAt) {
        // Edited after deletion on the other device: the record wins.
        toUpsertRemote.push({
          store,
          id: local.id,
          data: toRemotePayload(store, local),
          updatedAt: local.updatedAt,
        });
        toDeleteRemoteTombstones.push({ store, id: tomb.id });
        result.pushed++;
        locals.delete(tomb.id); // already handled
        continue;
      }
      if (local) {
        const deleted = await deleteLocalRecordForSync(store, tomb.id);
        if (deleted) {
          result.deletedLocal++;
        } else {
          // Still referenced locally (category/location in use): resurrect.
          toUpsertRemote.push({
            store,
            id: local.id,
            data: toRemotePayload(store, local),
            updatedAt: local.updatedAt,
          });
          toDeleteRemoteTombstones.push({ store, id: tomb.id });
          result.pushed++;
        }
        locals.delete(tomb.id);
      }
      remotes.delete(tomb.id);
    }

    // 2. Local tombstones → delete on remote.
    for (const tomb of localTombs.values()) {
      const remoteRecord = remotes.get(tomb.id);
      if (remoteRecord && remoteRecord.updatedAt > tomb.deletedAt) {
        // Edited on the other device after we deleted: remote record wins.
        await db.deleteTombstone(store, tomb.id);
        continue; // record flows back in step 3
      }
      if (remoteRecord) {
        toDeleteRemote.push({ store, id: tomb.id });
        remotes.delete(tomb.id);
        result.deletedRemote++;
      }
      toUpsertRemoteTombstones.push({ store, id: tomb.id, deletedAt: tomb.deletedAt });
    }

    // 3. Merge records by updatedAt.
    const ids = new Set([...locals.keys(), ...remotes.keys()]);
    for (const id of ids) {
      const local = locals.get(id);
      const remoteRecord = remotes.get(id);

      if (local && localTombs.has(id)) continue; // shouldn't happen; safety
      if (!local && localTombs.has(id) && !remoteRecord) continue;

      if (local && !remoteRecord) {
        toUpsertRemote.push({
          store,
          id,
          data: toRemotePayload(store, local),
          updatedAt: local.updatedAt,
        });
        result.pushed++;
      } else if (!local && remoteRecord) {
        if (localTombs.has(id)) continue; // deletion already pushed in step 2
        const data =
          store === 'notes'
            ? applyRemoteNotePayload(remoteRecord.data as FoodNote, undefined)
            : remoteRecord.data;
        await putLocalRecord(store, data);
        result.pulled++;
      } else if (local && remoteRecord) {
        if (remoteRecord.updatedAt > local.updatedAt) {
          const data =
            store === 'notes'
              ? applyRemoteNotePayload(remoteRecord.data as FoodNote, local as FoodNote)
              : remoteRecord.data;
          await putLocalRecord(store, data);
          result.pulled++;
        } else if (local.updatedAt > remoteRecord.updatedAt) {
          toUpsertRemote.push({
            store,
            id,
            data: toRemotePayload(store, local),
            updatedAt: local.updatedAt,
          });
          result.pushed++;
        }
      }
    }
  }

  if (toUpsertRemoteTombstones.length > 0) await remote.upsertTombstones(toUpsertRemoteTombstones);
  if (toDeleteRemote.length > 0) await remote.deleteRecords(toDeleteRemote);
  if (toUpsertRemote.length > 0) await remote.upsertRecords(toUpsertRemote);
  if (toDeleteRemoteTombstones.length > 0) await remote.deleteTombstones(toDeleteRemoteTombstones);
  for (const tomb of toUpsertRemoteTombstones) {
    await db.deleteTombstone(tomb.store, tomb.id);
  }

  return result;
}
