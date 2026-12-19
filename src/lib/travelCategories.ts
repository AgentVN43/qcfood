import { BedDouble, Car, Compass, ShoppingBag, Sparkles, Utensils } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/**
 * The six travel groups, used by the FAB, the itinerary, expense charts and badges.
 * Declared once here so no component carries a hex value (design-rule G-01).
 *
 * Each group has TWO colours, and they are not interchangeable:
 *  - `text`: for labels and icons — contrast-checked AA on white and on `soft`.
 *  - `fill`: for solid swatches, dots and chart bars only — never put text on it.
 */
export const TRAVEL_CATEGORY_IDS = [
  'food',
  'transport',
  'stay',
  'activity',
  'shopping',
  'other',
] as const;

export type TravelCategoryId = (typeof TRAVEL_CATEGORY_IDS)[number];

export interface TravelCategory {
  id: TravelCategoryId;
  label: string;
  icon: LucideIcon;
  /** Tailwind class for label/icon colour. */
  text: string;
  /** Tailwind class for a solid decorative block. */
  fill: string;
  /** Tailwind class for the soft pill background. */
  soft: string;
}

export const TRAVEL_CATEGORIES: readonly TravelCategory[] = [
  {
    id: 'food',
    label: 'Ăn uống',
    icon: Utensils,
    text: 'text-[#9A3412]',
    fill: 'bg-accent-fill',
    soft: 'bg-[#FCECE4]',
  },
  {
    id: 'transport',
    label: 'Di chuyển',
    icon: Car,
    text: 'text-[#1D4ED8]',
    fill: 'bg-[#2563EB]',
    soft: 'bg-[#E8F0FE]',
  },
  {
    id: 'stay',
    label: 'Lưu trú',
    icon: BedDouble,
    text: 'text-[#6D28D9]',
    fill: 'bg-[#7C3AED]',
    soft: 'bg-[#F1EAFF]',
  },
  {
    // Shares the brand colour: always render this one as a soft pill, never as a
    // solid brand button, so it can't be mistaken for the primary action (G-06).
    id: 'activity',
    label: 'Hoạt động',
    icon: Compass,
    text: 'text-primary',
    fill: 'bg-primary',
    soft: 'bg-primary-soft',
  },
  {
    id: 'shopping',
    label: 'Mua sắm',
    icon: ShoppingBag,
    text: 'text-[#BE185D]',
    fill: 'bg-[#DB2777]',
    soft: 'bg-[#FCE7F3]',
  },
  {
    id: 'other',
    label: 'Khác',
    icon: Sparkles,
    text: 'text-foreground-soft',
    fill: 'bg-[#64748B]',
    soft: 'bg-[#F1F5F9]',
  },
];

const byId = new Map(TRAVEL_CATEGORIES.map((c) => [c.id, c]));

/** Falls back to "Khác" so an unknown id from the DB never breaks a screen. */
export function travelCategory(id: string): TravelCategory {
  return byId.get(id as TravelCategoryId) ?? byId.get('other')!;
}
