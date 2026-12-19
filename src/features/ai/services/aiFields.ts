import { TRAVEL_CATEGORY_IDS, type TravelCategoryId } from '@/lib/travelCategories';
import { MEAL_TIMES } from '@/types';
import type { ExtractedFields } from './aiExtract';

/**
 * Everything here exists because the model's answer is untrusted input: it is
 * generated from an image a stranger made, it can be wrong, and it can carry
 * text that tries to steer the app. Nothing reaches a form before passing
 * through these functions, and the user still confirms every field.
 */

/** Cuts a string to a sane length and strips control characters. */
function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function cleanCategory(value: unknown): TravelCategoryId {
  const text = typeof value === 'string' ? value.toLowerCase().trim() : '';
  return TRAVEL_CATEGORY_IDS.includes(text as TravelCategoryId)
    ? (text as TravelCategoryId)
    : 'other';
}

export interface PlaceDraft {
  placeName: string;
  address: string;
  mealTimes: string[];
  priceRange: string;
  travelCategory: TravelCategoryId;
  note: string;
}

export function toPlaceDraft(fields: ExtractedFields): PlaceDraft {
  const meals = Array.isArray(fields['mealTimes']) ? fields['mealTimes'] : [];
  return {
    placeName: cleanText(fields['placeName'], 120),
    address: cleanText(fields['address'], 200),
    // Only the app's own meal ids survive; anything invented is dropped.
    mealTimes: meals
      .map((m) => cleanText(m, 20))
      .filter((m) => MEAL_TIMES.some((known) => known.label === m || known.id === m))
      .map((m) => MEAL_TIMES.find((known) => known.label === m || known.id === m)!.id)
      .filter((id, index, all) => all.indexOf(id) === index),
    priceRange: cleanText(fields['priceRange'], 60),
    travelCategory: cleanCategory(fields['travelCategory']),
    note: cleanText(fields['note'], 300),
  };
}

export interface ReceiptDraft {
  amount: number;
  description: string;
  travelCategory: TravelCategoryId;
  expenseDate: string | null;
}

/** Largest receipt we will accept from OCR: 2 billion đồng is a misread. */
const MAX_AMOUNT = 2_000_000_000;

export function toReceiptDraft(fields: ExtractedFields): ReceiptDraft {
  const raw = fields['amount'];
  let amount = 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) amount = raw;
  else if (typeof raw === 'string') amount = Number(raw.replace(/[^\d]/g, '')) || 0;
  // A negative or absurd total means the read failed; zero makes the form ask.
  amount = amount > 0 && amount <= MAX_AMOUNT ? Math.round(amount) : 0;

  const date = cleanText(fields['expenseDate'], 10);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date));

  return {
    amount,
    description: cleanText(fields['description'], 120),
    travelCategory: cleanCategory(fields['travelCategory']),
    expenseDate: validDate ? date : null,
  };
}

/** How much of a draft came back filled — drives the "kiểm lại" hint. */
export function draftCompleteness(draft: PlaceDraft | ReceiptDraft): number {
  const values = Object.values(draft as unknown as Record<string, unknown>);
  const filled = values.filter((v) =>
    Array.isArray(v) ? v.length > 0 : typeof v === 'number' ? v > 0 : Boolean(v)
  ).length;
  return values.length === 0 ? 0 : Math.round((filled / values.length) * 100);
}
