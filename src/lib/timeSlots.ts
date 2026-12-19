import type { TimeSlot } from '@/types';

/** The four parts a trip day is split into, in the order they happen. */
export const SLOT_ORDER: readonly TimeSlot[] = ['morning', 'noon', 'afternoon', 'evening'];

export const SLOT_LABEL: Record<TimeSlot, string> = {
  morning: 'Sáng',
  noon: 'Trưa',
  afternoon: 'Chiều',
  evening: 'Tối',
};

/** Where a slot sits in the day; an unset slot sorts last. */
export function slotIndex(slot: TimeSlot | null | undefined): number {
  return slot ? SLOT_ORDER.indexOf(slot) : SLOT_ORDER.length;
}

/** Reads a slot coming from the database, which may hold anything. */
export function slotLabel(slot: string | null | undefined): string {
  return slot && slot in SLOT_LABEL ? SLOT_LABEL[slot as TimeSlot] : '';
}
