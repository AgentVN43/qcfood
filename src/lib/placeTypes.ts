import { DEFAULT_CATEGORY_ID } from '@/db/schema';
import { TRAVEL_CATEGORY_IDS, travelCategory, type TravelCategoryId } from '@/lib/travelCategories';
import { normalize } from '@/lib/placeSearch';
import type { Category } from '@/types';

/**
 * What kind of place something is, in two levels: group (`TravelCategoryId`)
 * and type.
 *
 * Only the type is stored, in `places.category_id`, and the group follows from
 * it. Types of eating place are the admin-managed `categories`; the other
 * groups' types live here, so they need no table and no migration. Ids are
 * stored on places: rename a label freely, never an id.
 */
export interface PlaceType {
  id: string;
  name: string;
}

type TypedGroup = Exclude<TravelCategoryId, 'food' | 'other'>;

/** The first of each group is its catch-all, so a place never loses its group
 *  just because nobody knew the exact type. */
const TYPES: Record<TypedGroup, readonly PlaceType[]> = {
  stay: [
    { id: 'type-stay', name: 'Lưu trú khác' },
    { id: 'type-stay-hotel', name: 'Khách sạn' },
    { id: 'type-stay-resort', name: 'Resort' },
    { id: 'type-stay-homestay', name: 'Homestay' },
    { id: 'type-stay-hostel', name: 'Hostel' },
    { id: 'type-stay-camping', name: 'Camping - Glamping' },
    { id: 'type-stay-villa', name: 'Villa - Nguyên căn' },
  ],
  transport: [
    { id: 'type-transport', name: 'Di chuyển khác' },
    { id: 'type-transport-airport', name: 'Sân bay' },
    { id: 'type-transport-station', name: 'Bến xe - Nhà ga' },
    { id: 'type-transport-port', name: 'Cảng tàu' },
    { id: 'type-transport-rental', name: 'Thuê xe máy' },
    { id: 'type-transport-reststop', name: 'Trạm dừng chân' },
  ],
  activity: [
    { id: 'type-activity', name: 'Hoạt động khác' },
    { id: 'type-activity-heritage', name: 'Di tích - Lịch sử' },
    { id: 'type-activity-nature', name: 'Thiên nhiên' },
    { id: 'type-activity-fun', name: 'Vui chơi giải trí' },
    { id: 'type-activity-museum', name: 'Bảo tàng - Triển lãm' },
    { id: 'type-activity-tour', name: 'Tour trải nghiệm' },
    { id: 'type-activity-event', name: 'Sự kiện - Lễ hội' },
  ],
  shopping: [
    { id: 'type-shopping', name: 'Mua sắm khác' },
    { id: 'type-shopping-market', name: 'Chợ địa phương' },
    { id: 'type-shopping-mall', name: 'Siêu thị - TTTM' },
    { id: 'type-shopping-craft', name: 'Làng nghề' },
    { id: 'type-shopping-gift', name: 'Đặc sản - Quà tặng' },
  ],
};

const isTypedGroup = (group: TravelCategoryId): group is TypedGroup => group in TYPES;

const known = new Map<string, { name: string; group: TypedGroup }>(
  TRAVEL_CATEGORY_IDS.filter(isTypedGroup).flatMap((group) =>
    TYPES[group].map((type) => [type.id, { name: type.name, group }] as const)
  )
);

/** The types to choose from in a group, catch-all last; `categories` are the
 *  eating-place ones. */
export function typesOfGroup(
  group: TravelCategoryId,
  categories: readonly Category[]
): readonly PlaceType[] {
  if (group === 'food') return categories;
  if (!isTypedGroup(group)) return [];
  const [catchAll, ...types] = TYPES[group];
  return catchAll ? [...types, catchAll] : types;
}

/** What a place gets when its group is picked and no type has been chosen yet. */
export function defaultTypeOf(group: TravelCategoryId): string {
  if (group === 'food') return DEFAULT_CATEGORY_ID;
  return isTypedGroup(group) ? TYPES[group][0]!.id : '';
}

/** Empty is "not sorted yet", which is not the same as food. */
export function placeGroup(categoryId: string | null | undefined): TravelCategoryId {
  if (!categoryId) return 'other';
  const type = known.get(categoryId);
  if (type) return type.group;
  // A type this version does not know: certainly not somewhere to eat.
  return categoryId.startsWith('type-') ? 'other' : 'food';
}

/** A place's group as a list shows it: "Khác" there means nobody sorted it yet. */
export const placeGroupLabel = (group: TravelCategoryId): string =>
  group === 'other' ? 'Chưa phân loại' : travelCategory(group).label;

export function placeTypeName(
  categoryId: string | null | undefined,
  categories: readonly Category[]
): string {
  if (!categoryId) return 'Chưa phân loại';
  const name = known.get(categoryId)?.name ?? categories.find((c) => c.id === categoryId)?.name;
  if (name) return name;
  // A type that was deleted since: the group is still known.
  return placeGroup(categoryId) === 'food' ? travelCategory('food').label : 'Không rõ';
}

/** The label of the non-food group a name spells out, however it is typed. */
export function groupNamed(name: string): string | null {
  const wanted = normalize(name).trim();
  const group = TRAVEL_CATEGORY_IDS.filter(isTypedGroup).find(
    (id) => normalize(travelCategory(id).label) === wanted
  );
  return group ? travelCategory(group).label : null;
}
