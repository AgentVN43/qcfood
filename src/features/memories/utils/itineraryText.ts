import type { TimeSlot } from '@/types';
import type { SharedStop } from '../services/shareService';

const SLOT_LABEL: Record<TimeSlot, string> = {
  morning: 'Sáng',
  noon: 'Trưa',
  afternoon: 'Chiều',
  evening: 'Tối',
};

/** 'YYYY-MM-DD' + n days → 'dd/MM'. Returns '' for a bad date. */
function dayLabel(startDate: string, dayNumber: number): string {
  const base = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(base.getTime())) return '';
  base.setDate(base.getDate() + dayNumber - 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(base.getDate())}/${pad(base.getMonth() + 1)}`;
}

function mapsLink(stop: SharedStop): string | null {
  if (stop.mapsUrl) return stop.mapsUrl;
  if (stop.lat != null && stop.lng != null) {
    return `https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lng}`;
  }
  return null;
}

export interface ItineraryTextInput {
  name: string;
  startDate: string;
  endDate: string;
  stops: readonly SharedStop[];
  /** Appended at the end so whoever reads it can open the live plan. */
  shareLink?: string;
}

/**
 * The itinerary as plain text for Zalo or Messenger: no markdown, because those
 * apps render none of it, and one line per stop so it survives being quoted.
 */
export function itineraryToText({
  name,
  startDate,
  endDate,
  stops,
  shareLink,
}: ItineraryTextInput): string {
  const lines: string[] = [];
  lines.push(name || 'Chuyến đi');
  if (startDate && endDate) lines.push(`${dayLabel(startDate, 1)} – ${endDate.slice(8, 10)}/${endDate.slice(5, 7)}`);
  lines.push('');

  const scheduled = stops.filter((s) => s.dayNumber != null);
  const unscheduled = stops.filter((s) => s.dayNumber == null);
  const days = [...new Set(scheduled.map((s) => s.dayNumber as number))].sort((a, b) => a - b);

  for (const day of days) {
    const label = dayLabel(startDate, day);
    lines.push(`NGÀY ${day}${label ? ` (${label})` : ''}`);
    for (const stop of scheduled.filter((s) => s.dayNumber === day)) {
      const slot = stop.timeSlot ? `${SLOT_LABEL[stop.timeSlot]}: ` : '';
      lines.push(`- ${slot}${stop.name || 'Chưa đặt tên'}`);
      if (stop.note) lines.push(`  (${stop.note})`);
      const link = mapsLink(stop);
      if (link) lines.push(`  ${link}`);
    }
    lines.push('');
  }

  if (unscheduled.length > 0) {
    lines.push('CHƯA XẾP NGÀY');
    for (const stop of unscheduled) {
      lines.push(`- ${stop.name || 'Chưa đặt tên'}`);
      const link = mapsLink(stop);
      if (link) lines.push(`  ${link}`);
    }
    lines.push('');
  }

  if (shareLink) lines.push(`Xem lịch trình: ${shareLink}`);

  // Collapse the blank line a section leaves behind at the very end.
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
