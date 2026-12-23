import { REPORT_NOTE_MAX, reportProblem } from '@/lib/reportReasons';
import { getAuthContext } from './supabase';

/** Reports about a place. The `place_reports` table ships in 21-admin-edit-reports.sql. */

export interface ReportDraft {
  reasons: string[];
  note: string;
}

/** Every open report on one place, together: admin fixes a place, not a report. */
export interface ReportedPlace {
  placeId: string;
  placeName: string;
  count: number;
  /** Each reason once, the most reported first. */
  reasons: { id: string; count: number }[];
  notes: string[];
  latestAt: number;
}

export interface ReportRow {
  place_id: string;
  reasons: string[];
  note: string;
  created_at: number;
  places: { place_name: string } | null;
}

function fail(error: { code?: string; message: string }): never {
  if (error.code === 'PGRST205' || error.code === '42P01') {
    throw new Error('Báo lỗi chưa được bật trên máy chủ.');
  }
  throw new Error(error.message);
}

/** What this person has already reported and nobody has handled yet. */
export async function getMyOpenReport(placeId: string): Promise<ReportDraft | null> {
  const ctx = await getAuthContext();
  if (!ctx) return null;
  const { data, error } = await ctx.client
    .from('place_reports')
    .select('reasons,note')
    .eq('place_id', placeId)
    .eq('user_id', ctx.userId)
    .is('resolved_at', null)
    .maybeSingle();
  if (error) fail(error);
  return data as ReportDraft | null;
}

/** One report per person per place: sending again replaces it and reopens it. */
export async function sendReport(placeId: string, { reasons, note }: ReportDraft): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) throw new Error('Cần đăng nhập để báo lỗi.');
  const problem = reportProblem(reasons, note);
  if (problem) throw new Error(problem);
  const { error } = await ctx.client.from('place_reports').upsert(
    {
      place_id: placeId,
      user_id: ctx.userId,
      reasons,
      note: note.trim().slice(0, REPORT_NOTE_MAX),
      created_at: Date.now(),
      resolved_at: null,
    },
    { onConflict: 'place_id,user_id' }
  );
  if (error) fail(error);
}

/** Most reported first, then the most recent. */
export function groupReports(rows: ReportRow[]): ReportedPlace[] {
  const byPlace = new Map<string, ReportRow[]>();
  for (const row of rows) byPlace.set(row.place_id, [...(byPlace.get(row.place_id) ?? []), row]);
  return [...byPlace.entries()]
    .map(([placeId, reports]) => {
      const counts = new Map<string, number>();
      for (const id of reports.flatMap((r) => r.reasons)) counts.set(id, (counts.get(id) ?? 0) + 1);
      return {
        placeId,
        placeName: reports[0]?.places?.place_name ?? 'Địa điểm',
        count: reports.length,
        reasons: [...counts].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count),
        notes: reports.map((r) => r.note).filter(Boolean),
        latestAt: Math.max(...reports.map((r) => r.created_at)),
      };
    })
    .sort((a, b) => b.count - a.count || b.latestAt - a.latestAt);
}

/** Admin only; RLS returns just the caller's own reports to anyone else. */
export async function getReportedPlaces(): Promise<ReportedPlace[]> {
  const ctx = await getAuthContext();
  if (!ctx) return [];
  const { data, error } = await ctx.client
    .from('place_reports')
    .select('place_id,reasons,note,created_at,places(place_name)')
    .is('resolved_at', null);
  if (error) fail(error);
  return groupReports((data ?? []) as unknown as ReportRow[]);
}

/** Closes the reports that were on screen, not one that arrived since. */
export async function resolveReports({ placeId, latestAt }: ReportedPlace): Promise<void> {
  const ctx = await getAuthContext();
  if (!ctx) return;
  const { error } = await ctx.client
    .from('place_reports')
    .update({ resolved_at: Date.now() })
    .eq('place_id', placeId)
    .is('resolved_at', null)
    .lte('created_at', latestAt);
  if (error) fail(error);
}
