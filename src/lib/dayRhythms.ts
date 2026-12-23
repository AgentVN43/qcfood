import { MEAL_TIMES, type MealTimeId } from '@/types';

export interface DaySlot {
  id: string;
  label: string;
}

export interface DayRhythm {
  id: string;
  label: string;
  /** One line telling someone whether this is their kind of day. */
  hint: string;
  slots: readonly DaySlot[];
}

/**
 * How a trip day is divided. Different kinds of trip have genuinely different
 * rhythms — a food tour eats five or six times a day and cannot say so in four
 * abstract parts — so the trip carries its own list of slots.
 *
 * These are plain constants, not rows an admin edits: a trip stores the slot
 * list it was created with, so editing this file never re-labels a plan that
 * already exists. If people ever need their own rhythms, that is the point to
 * add a table — not before.
 */
export const DAY_RHYTHMS: readonly DayRhythm[] = [
  {
    id: 'standard',
    label: 'Chuẩn',
    hint: 'Bốn buổi như thường lệ — hợp hầu hết chuyến.',
    slots: [
      { id: 'morning', label: 'Sáng' },
      { id: 'noon', label: 'Trưa' },
      { id: 'afternoon', label: 'Chiều' },
      { id: 'evening', label: 'Tối' },
    ],
  },
  {
    id: 'food_tour',
    label: 'Food tour',
    hint: 'Ăn là chính: nhiều hơn ba bữa mỗi ngày.',
    slots: [
      { id: 'breakfast', label: 'Ăn sáng' },
      { id: 'coffee', label: 'Cà phê' },
      { id: 'lunch', label: 'Ăn trưa' },
      { id: 'snack', label: 'Ăn xế' },
      { id: 'dinner', label: 'Ăn tối' },
      { id: 'late_night', label: 'Ăn khuya' },
    ],
  },
  {
    id: 'relax',
    label: 'Thư giãn',
    hint: 'Dậy muộn, ít điểm, nhiều thời gian nghỉ.',
    slots: [
      { id: 'late_morning', label: 'Sáng muộn' },
      { id: 'noon', label: 'Trưa' },
      { id: 'afternoon', label: 'Chiều' },
      { id: 'evening', label: 'Tối' },
    ],
  },
  {
    id: 'explore',
    label: 'Khám phá',
    hint: 'Đi sớm, nhiều điểm tham quan trong ngày.',
    slots: [
      { id: 'early_morning', label: 'Sáng sớm' },
      { id: 'morning', label: 'Sáng' },
      { id: 'noon', label: 'Trưa' },
      { id: 'afternoon', label: 'Chiều' },
      { id: 'evening', label: 'Tối' },
    ],
  },
];

export const DEFAULT_RHYTHM_ID = 'standard';

function defaultRhythm(): DayRhythm {
  // The list is a constant with 'standard' first; the fallback is for safety.
  return DAY_RHYTHMS.find((r) => r.id === DEFAULT_RHYTHM_ID) ?? (DAY_RHYTHMS[0] as DayRhythm);
}

export function rhythmById(id: string | null | undefined): DayRhythm {
  return DAY_RHYTHMS.find((r) => r.id === id) ?? defaultRhythm();
}

/** Every label this app knows, so a stored slot id always reads as words. */
const SLOT_LABELS: Record<string, string> = Object.fromEntries(
  DAY_RHYTHMS.flatMap((r) => r.slots.map((s) => [s.id, s.label]))
);

/** A slot's name. An id from a rhythm we no longer ship still reads as itself. */
export function slotLabel(slotId: string | null | undefined): string {
  if (!slotId) return '';
  return SLOT_LABELS[slotId] ?? slotId;
}

/**
 * The slots a trip runs on. A trip saved before rhythms existed, or one whose
 * stored list is empty or unreadable, falls back to the standard four.
 */
export function slotsOf(stored: readonly string[] | null | undefined): readonly DaySlot[] {
  if (!Array.isArray(stored) || stored.length === 0) return defaultRhythm().slots;
  return stored
    .filter((id): id is string => typeof id === 'string' && id.length > 0)
    .map((id) => ({ id, label: slotLabel(id) }));
}

/**
 * Where a slot sits in the day. A slot the trip does not use — left over from a
 * rhythm the trip was switched away from — sorts last rather than disappearing.
 */
export function slotIndex(
  slotId: string | null | undefined,
  slots: readonly DaySlot[]
): number {
  if (!slotId) return slots.length + 1;
  const found = slots.findIndex((s) => s.id === slotId);
  return found === -1 ? slots.length : found;
}

/**
 * Which slot a place's meal time belongs in, for the trip's own rhythm. A food
 * tour has a slot named after each meal; the standard four do not, so breakfast
 * lands in the morning and a snack in the afternoon. Returns null when the
 * rhythm has nowhere sensible to put it.
 */
export function slotForMeal(
  mealId: string,
  slots: readonly DaySlot[]
): string | null {
  const has = (id: string) => (slots.some((s) => s.id === id) ? id : null);
  switch (mealId) {
    case 'breakfast':
      return has('breakfast') ?? has('early_morning') ?? has('morning') ?? has('late_morning');
    case 'lunch':
      return has('lunch') ?? has('noon');
    case 'afternoon':
      return has('snack') ?? has('afternoon');
    case 'dinner':
      return has('dinner') ?? has('evening');
    case 'snack':
      return has('snack') ?? has('afternoon');
    default:
      return null;
  }
}

/**
 * The slot to suggest for a place, from the meal times it is marked for. The
 * earliest meal wins: a place good for both breakfast and lunch is a breakfast
 * place first. Returns null when the place carries no usable meal time.
 */
export function suggestSlot(
  mealTimes: readonly string[] | null | undefined,
  slots: readonly DaySlot[]
): string | null {
  if (!Array.isArray(mealTimes) || mealTimes.length === 0) return null;
  for (const meal of MEAL_TIMES) {
    if (mealTimes.includes(meal.id)) {
      const slot = slotForMeal(meal.id as MealTimeId, slots);
      if (slot) return slot;
    }
  }
  return null;
}

/**
 * The slots of a day that still have nothing in them. Shown as an invitation
 * ("còn trống: Ăn sáng · Ăn xế"), never as a rule: a day with empty slots is a
 * normal day, not an incomplete one, so nothing anywhere blocks on this.
 */
export function emptySlots(
  dayItems: readonly { timeSlot?: string | null }[],
  slots: readonly DaySlot[]
): readonly DaySlot[] {
  const taken = new Set(dayItems.map((item) => item.timeSlot).filter(Boolean));
  return slots.filter((slot) => !taken.has(slot.id));
}

/** The days of a trip as choices for a `SelectField`. */
export function dayOptions(dayCount: number): { id: string; label: string }[] {
  return Array.from({ length: dayCount }, (_, i) => ({
    id: String(i + 1),
    label: `Ngày ${i + 1}`,
  }));
}
