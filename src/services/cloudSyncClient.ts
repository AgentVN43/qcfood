import { syncNow, type SyncResult } from './cloudSync';
import { getSupabase, isSupabaseConfigured } from './supabase';
import { createSupabaseRemote } from './supabaseRemote';

export interface CloudSyncConfigStatus {
  configured: boolean;
  missing: string[];
}

const SYNC_USER_ID_ENV = 'VITE_CLOUD_SYNC_USER_ID';

export function getCloudSyncConfigStatus(): CloudSyncConfigStatus {
  const missing: string[] = [];
  if (!isSupabaseConfigured()) {
    if (!import.meta.env.VITE_SUPABASE_URL) missing.push('VITE_SUPABASE_URL');
    if (!import.meta.env.VITE_SUPABASE_ANON_KEY) missing.push('VITE_SUPABASE_ANON_KEY');
  }
  if (!getCloudSyncUserId()) missing.push(SYNC_USER_ID_ENV);
  return { configured: missing.length === 0, missing };
}

export function getCloudSyncUserId(): string | null {
  const value = import.meta.env.VITE_CLOUD_SYNC_USER_ID;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export async function syncWithSupabase(): Promise<SyncResult> {
  const status = getCloudSyncConfigStatus();
  if (!status.configured) {
    throw new Error(`Cloud Sync is missing: ${status.missing.join(', ')}`);
  }

  const client = getSupabase();
  const userId = getCloudSyncUserId();
  if (!client || !userId) {
    throw new Error('Cloud Sync is not configured in this bundle.');
  }

  return syncNow(createSupabaseRemote(client, userId));
}
