import type { SupabaseClient } from '@supabase/supabase-js';
import type { SyncedStoreName } from '@/types';
import type { RemoteRecord, RemoteStore, RemoteTombstone, SyncedRecordData } from './cloudSync';

interface RecordRow {
  store: SyncedStoreName;
  id: string;
  data: SyncedRecordData;
  updated_at: number;
}

interface TombstoneRow {
  store: SyncedStoreName;
  id: string;
  deleted_at: number;
}

/** RemoteStore backed by the two Supabase tables from SPEC 12.5. */
export function createSupabaseRemote(client: SupabaseClient, userId: string): RemoteStore {
  return {
    async fetchAll() {
      const [recordsRes, tombstonesRes] = await Promise.all([
        client
          .from('synced_records')
          .select('store,id,data,updated_at')
          .eq('user_id', userId),
        client
          .from('deleted_records')
          .select('store,id,deleted_at')
          .eq('user_id', userId),
      ]);
      if (recordsRes.error) throw new Error(recordsRes.error.message);
      if (tombstonesRes.error) throw new Error(tombstonesRes.error.message);
      const records: RemoteRecord[] = ((recordsRes.data ?? []) as RecordRow[]).map((row) => ({
        store: row.store,
        id: row.id,
        data: row.data,
        updatedAt: row.updated_at,
      }));
      const tombstones: RemoteTombstone[] = ((tombstonesRes.data ?? []) as TombstoneRow[]).map(
        (row) => ({ store: row.store, id: row.id, deletedAt: row.deleted_at })
      );
      return { records, tombstones };
    },

    async upsertRecords(records) {
      const rows = records.map((record) => ({
        user_id: userId,
        store: record.store,
        id: record.id,
        data: record.data,
        updated_at: record.updatedAt,
      }));
      const { error } = await client
        .from('synced_records')
        .upsert(rows, { onConflict: 'user_id,store,id' });
      if (error) throw new Error(error.message);
    },

    async deleteRecords(keys) {
      for (const key of keys) {
        const { error } = await client
          .from('synced_records')
          .delete()
          .match({ user_id: userId, store: key.store, id: key.id });
        if (error) throw new Error(error.message);
      }
    },

    async upsertTombstones(tombstones) {
      const rows = tombstones.map((tomb) => ({
        user_id: userId,
        store: tomb.store,
        id: tomb.id,
        deleted_at: tomb.deletedAt,
      }));
      const { error } = await client
        .from('deleted_records')
        .upsert(rows, { onConflict: 'user_id,store,id' });
      if (error) throw new Error(error.message);
    },

    async deleteTombstones(keys) {
      for (const key of keys) {
        const { error } = await client
          .from('deleted_records')
          .delete()
          .match({ user_id: userId, store: key.store, id: key.id });
        if (error) throw new Error(error.message);
      }
    },
  };
}
