import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  PlaceDishFields,
  PlaceIdentityFields,
  PublicSwitch,
  withGroup,
  type PlaceIdentity,
} from '@/components/PlaceFields';
import { defaultTypeOf } from '@/lib/placeTypes';
import { suggestSlot, type DaySlot } from '@/lib/dayRhythms';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { type TravelCategoryId } from '@/lib/travelCategories';
import { extractFirstUrl } from '@/services/mapsParser';
import * as places from '@/services/placesService';
import {
  becomesSavedPlace,
  draftPlaceFromTrip,
  groupForSavedPlace,
  needsDishStep,
} from '../utils/placeFromTrip';
import { SavedPlacePicker } from './SavedPlacePicker';
import { NO_DISH, splitByDestination, type Rating } from '../utils/placePicker';
import { ScanButton } from '@/features/ai/components/ScanButton';
import { toPlaceDraft } from '@/features/ai/services/aiFields';
import { mealTimeLabel } from '@/types';
import { cn } from '@/lib/utils';
import type { FoodNote } from '@/types';
import type { NewTripPlace } from '../services/tripPlacesService';

export interface QuickAddDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  /** Every place this person can see. */
  savedPlaces: FoodNote[];
  /** The ones that are theirs: wanted, visited or added. The «Đã lưu» tab. */
  mineIds: ReadonlySet<string>;
  /** The trip's destination; places are narrowed to it by default. */
  destinationId?: string | null;
  destinationName?: string;
  /** Where additions go; null leaves the day open. */
  day: number | null;
  onDayChange: (day: number | null) => void;
  dayCount: number;
  /** Goes straight onto the itinerary: nobody else has to agree. */
  direct: boolean;
  /** The trip's day slots, so a place's meal times can suggest one. */
  slots: readonly DaySlot[];
  /** Community revisit scores, used to order the list. */
  ratings?: Readonly<Record<string, Rating>>;
  /** Dish names by tag id. */
  tagNames?: Readonly<Record<string, string>>;
  /** Place ids already there, so nothing is offered twice. */
  usedPlaceIds: readonly string[];
  /** Place ids marked "Muốn đi" — the picker puts them first. */
  wishlistIds?: ReadonlySet<string>;
  /** The screen decides status and day; the drawer only says what. */
  onAdd: (input: Omit<NewTripPlace, 'status' | 'dayNumber'>) => Promise<void>;
  /** A new place was saved to the notebook; the hub reloads its list. */
  onPlaceCreated?: (place: FoodNote) => void;
}

type View = 'suggest' | 'saved' | 'new';
type Step = 'identify' | 'details';

const VIEWS: { id: View; label: string }[] = [
  { id: 'suggest', label: 'Gợi ý' },
  { id: 'saved', label: 'Đã lưu' },
  { id: 'new', label: 'Thêm mới' },
];

const emptyIdentity = (destinationId: string | null): PlaceIdentity => ({
  placeName: '',
  mapsUrl: '',
  coords: null,
  group: 'food',
  categoryId: defaultTypeOf('food'),
  destinationId: destinationId ?? '',
});

/**
 * Adds places to a trip, in as few taps as the case allows.
 *
 * Three ways in, all visible from the start: what is good at this destination,
 * what this person already saved, and something the app does not know yet. The
 * two lists stay open after a tap, because planning a day means adding several.
 * The new-place steps use the same fields as `/add` (`PlaceFields`).
 */
export function QuickAddDrawer({
  open,
  onOpenChange,
  tripId,
  savedPlaces,
  mineIds,
  destinationId = null,
  destinationName,
  day,
  onDayChange,
  dayCount,
  direct,
  slots,
  ratings = {},
  tagNames,
  usedPlaceIds,
  wishlistIds,
  onAdd,
  onPlaceCreated,
}: QuickAddDrawerProps) {
  const [view, setView] = useState<View>('suggest');
  const [step, setStep] = useState<Step>('identify');
  const [query, setQuery] = useState('');
  /** Added since the sheet opened, for the button that closes it. */
  const [added, setAdded] = useState(0);
  /** Rows being written; a double tap must not add a place twice. */
  const [adding, setAdding] = useState<ReadonlySet<string>>(new Set());
  const [identity, setIdentity] = useState<PlaceIdentity>(() => emptyIdentity(destinationId));
  const [note, setNote] = useState('');
  /** Only asked for a food place being created here; see `hasDishStep`. */
  const [dishTags, setDishTags] = useState<string[]>([]);
  const [mealTimes, setMealTimes] = useState<string[]>([]);
  const [isPublic, setIsPublic] = useState(false);
  const [timeSlot, setTimeSlot] = useState<string | null>(null);
  const [hint, setHint] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  /** What the AI read, kept so the user can see what was filled for them. */
  const [scanned, setScanned] = useState<{ address: string; price: string; meals: string[] } | null>(
    null
  );
  /** Fixed per opening, so a retry after a failed save updates the same place
   *  instead of leaving a second copy in the notebook. */
  const draftId = useRef('');

  useEffect(() => {
    if (!open) return;
    setView('suggest');
    setStep('identify');
    setQuery('');
    setAdded(0);
    draftId.current = crypto.randomUUID();
    setDishTags([]);
    setMealTimes([]);
    setIsPublic(false);
    setIdentity(emptyIdentity(destinationId));
    setNote('');
    setTimeSlot(null);
    setHint('');
    setError('');
    setScanned(null);
  }, [open, destinationId]);

  const mine = useMemo(
    () => savedPlaces.filter((p) => mineIds.has(p.id)),
    [savedPlaces, mineIds]
  );

  const mineHere = useMemo(
    () => splitByDestination(mine, destinationId).here.length,
    [mine, destinationId]
  );

  /** One tap on a known place adds it, with nothing more to fill in. */
  const pickSaved = async (p: FoodNote, picked?: TravelCategoryId): Promise<boolean> => {
    if (adding.has(p.id)) return false;
    setError('');
    setAdding((current) => new Set(current).add(p.id));
    try {
      await onAdd({
        tripId,
        placeId: p.id,
        travelCategory: groupForSavedPlace(p, picked),
        title: p.placeName,
        lat: p.lat ?? null,
        lng: p.lng ?? null,
        sourceUrl: p.mapsUrl,
        note: '',
        timeSlot: suggestSlot(p.mealTimes, slots),
      });
      setAdded((n) => n + 1);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thêm được.');
      return false;
    } finally {
      setAdding((current) => {
        const next = new Set(current);
        next.delete(p.id);
        return next;
      });
    }
  };

  const { group, categoryId } = identity;
  const savesPlace = becomesSavedPlace(group, categoryId);
  const hasDishStep = needsDishStep(group);
  const addLabel = direct && day !== null ? `Thêm vào Ngày ${day}` : 'Thêm vào hộp gom';

  const submit = async () => {
    setError('');
    const title = identity.placeName.trim();
    if (!title) {
      setError('Nhập tên địa điểm giúp mình nhé.');
      return;
    }
    setSaving(true);
    try {
      const sourceUrl = extractFirstUrl(identity.mapsUrl) ?? (identity.mapsUrl.trim() || null);
      const lat = identity.coords?.lat ?? null;
      const lng = identity.coords?.lng ?? null;
      let placeId: string | null = null;

      // A venue typed here becomes a real place in the notebook, not a record
      // that exists only inside this trip.
      if (savesPlace) {
        const draft = draftPlaceFromTrip({
          id: draftId.current,
          placeName: title,
          mapsUrl: sourceUrl,
          lat,
          lng,
          categoryId,
          destinationId: identity.destinationId,
          isPublic,
          note,
          tags: hasDishStep ? dishTags : [],
          mealTimes: hasDishStep ? mealTimes : [],
        });
        await places.pushNote(draft);
        placeId = draft.id;
        onPlaceCreated?.(draft);
      }

      await onAdd({
        tripId,
        placeId,
        travelCategory: group,
        title,
        lat,
        lng,
        sourceUrl,
        note,
        // Same rule as a saved place: no slot chosen means the meal suggests one.
        timeSlot: timeSlot ?? (hasDishStep ? suggestSlot(mealTimes, slots) : null),
      });
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thêm được.');
    } finally {
      setSaving(false);
    }
  };

  /**
   * The bar is drawn only when there really are two steps. Showing "1 trên 2"
   * above a form that finishes on this screen promises a step that never comes.
   */
  const showSteps = view === 'new' && hasDishStep;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{day === null ? 'Thêm địa điểm' : `Thêm vào Ngày ${day}`}</DrawerTitle>
          <DrawerDescription>
            {direct && day !== null
              ? 'Vào thẳng lịch trình của ngày này.'
              : day !== null
                ? `Vào hộp gom để cả nhóm bỏ phiếu; chốt xong tự vào Ngày ${day}.`
                : 'Vào hộp gom, chốt rồi mới xếp ngày.'}
          </DrawerDescription>
        </DrawerHeader>

        <div className="space-y-3 px-4 pb-3">
          <div
            role="group"
            aria-label="Cách thêm"
            className="grid grid-cols-3 gap-1 rounded-xl bg-surface-subtle p-1"
          >
            {VIEWS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => {
                  setError('');
                  setView(id);
                }}
                className={cn(
                  'h-10 rounded-lg text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  view === id ? 'bg-surface text-primary shadow-card' : 'text-muted-foreground'
                )}
              >
                {label}
                {id === 'saved' && mineHere > 0 && ` (${mineHere})`}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="quick-day" className="shrink-0 text-sm font-medium">
              Xếp vào
            </label>
            <select
              id="quick-day"
              value={day ?? ''}
              onChange={(e) => onDayChange(e.target.value ? Number(e.target.value) : null)}
              className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
            >
              <option value="">Chưa chọn ngày</option>
              {Array.from({ length: dayCount }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  Ngày {n}
                </option>
              ))}
            </select>
          </div>
        </div>

        {showSteps && (
          <ol
            className="flex items-center gap-2 px-4 pb-3"
            aria-label={`Bước ${step === 'identify' ? 1 : 2} trên 2`}
          >
            {['identify', 'details'].map((s, i) => (
              <li
                key={s}
                className={cn(
                  'h-1 flex-1 rounded-full',
                  i === 0 || step === 'details' ? 'bg-primary' : 'bg-surface-subtle'
                )}
              />
            ))}
          </ol>
        )}

        <div className="space-y-4 overflow-y-auto px-4 pb-2">
          {view !== 'new' && (
            <SavedPlacePicker
              // Each tab starts from its own top, with its own filters.
              key={view}
              places={view === 'saved' ? mine : savedPlaces}
              mine={view === 'saved'}
              query={query}
              onQueryChange={setQuery}
              ratings={ratings}
              tagNames={tagNames}
              usedPlaceIds={usedPlaceIds}
              addingIds={adding}
              destinationId={destinationId}
              destinationName={destinationName}
              {...(wishlistIds ? { wishlistIds } : {})}
              onPick={(p) => void pickSaved(p)}
              onCreate={(name, pickedGroup, tagId) => {
                setIdentity((current) => {
                  const next = { ...current, placeName: name };
                  // «Chưa phân loại» says nothing about the new place.
                  if (pickedGroup === null || pickedGroup === 'other') return next;
                  const grouped = withGroup(next, pickedGroup);
                  return tagId !== null && pickedGroup !== 'food'
                    ? { ...grouped, categoryId: tagId }
                    : grouped;
                });
                if (pickedGroup === 'food' && tagId !== null && tagId !== NO_DISH) {
                  setDishTags([tagId]);
                }
                setStep('identify');
                setView('new');
              }}
            />
          )}

          {view === 'new' && (
            // Hidden, not unmounted, so going back finds the step as it was left.
            <div className={cn('space-y-4', step !== 'identify' && 'hidden')}>
              <PlaceIdentityFields
                value={identity}
                onChange={setIdentity}
                isNew
                knownPlaces={savedPlaces}
                onPickNearby={(p) =>
                  void pickSaved(p, group).then((ok) => {
                    if (ok) onOpenChange(false);
                  })
                }
                showDestination={savesPlace}
                disabled={saving}
                scan={
                  <ScanButton
                    kind="place"
                    label="Chọn ảnh để quét"
                    busyLabel="Đang đọc bài review…"
                    onResult={(fields) => {
                      const draft = toPlaceDraft(fields);
                      // Prefill only; the user still edits and confirms before saving.
                      if (draft.placeName) {
                        setIdentity((current) => ({ ...current, placeName: draft.placeName }));
                      }
                      setIdentity((current) => withGroup(current, draft.travelCategory));
                      if (draft.mealTimes.length > 0) setMealTimes(draft.mealTimes);
                      const extras = [draft.address, draft.priceRange, draft.note].filter(Boolean);
                      if (extras.length > 0) setNote(extras.join(' · '));
                      setScanned({
                        address: draft.address,
                        price: draft.priceRange,
                        meals: draft.mealTimes.map(mealTimeLabel),
                      });
                      setHint(
                        draft.placeName
                          ? 'Đã đọc từ ảnh — kiểm lại giúp mình nhé.'
                          : 'Không thấy tên quán trong ảnh — nhập tay giúp mình nhé.'
                      );
                    }}
                  />
                }
              />

              <p className="text-xs text-muted-foreground">
                {savesPlace
                  ? 'Cũng được lưu vào «Đã lưu › Mình thêm».'
                  : group === 'transport'
                    ? 'Chỉ nằm trong chuyến này. Chọn đúng phân loại (sân bay, bến xe…) nếu muốn lưu thành địa điểm.'
                    : 'Chỉ nằm trong chuyến này, không lưu thành địa điểm.'}
              </p>

              {scanned && (scanned.address || scanned.price || scanned.meals.length > 0) && (
                <ul className="space-y-0.5 rounded-xl bg-surface-subtle px-3 py-2 text-xs text-foreground-soft">
                  {scanned.address && <li>Địa chỉ: {scanned.address}</li>}
                  {scanned.price && <li>Tầm giá: {scanned.price}</li>}
                  {scanned.meals.length > 0 && <li>Hợp bữa: {scanned.meals.join(', ')}</li>}
                </ul>
              )}

              {hint && <p className="text-xs text-muted-foreground">{hint}</p>}

              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="quick-slot">
                  Buổi trong ngày
                  <span className="font-normal text-muted-foreground"> — để trống cũng được</span>
                </label>
                <select
                  id="quick-slot"
                  value={timeSlot ?? ''}
                  onChange={(e) => setTimeSlot(e.target.value || null)}
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                >
                  <option value="">Chưa rõ buổi</option>
                  {slots.map((slot) => (
                    <option key={slot.id} value={slot.id}>
                      {slot.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="quick-note">
                  Ghi chú cho cả nhóm
                </label>
                <Textarea
                  id="quick-note"
                  rows={2}
                  value={note}
                  placeholder="VD: mở tới 22h, nên đặt bàn trước"
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>

              {savesPlace && !hasDishStep && (
                <PublicSwitch checked={isPublic} onChange={setIsPublic} />
              )}
            </div>
          )}

          {view === 'new' && step === 'details' && (
            <>
              <PlaceDishFields
                tags={dishTags}
                onTagsChange={setDishTags}
                mealTimes={mealTimes}
                onMealTimesChange={setMealTimes}
              />
              <PublicSwitch checked={isPublic} onChange={setIsPublic} />
            </>
          )}

        </div>

        <DrawerFooter>
          {/* Down here, not after the list: a long one would hide it. */}
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}

          {view !== 'new' && added > 0 && (
            <Button onClick={() => onOpenChange(false)}>Xong · đã thêm {added}</Button>
          )}

          {view === 'new' && step === 'identify' && (
            <>
              {hasDishStep ? (
                <Button disabled={!identity.placeName.trim()} onClick={() => setStep('details')}>
                  Tiếp tục
                </Button>
              ) : (
                <Button disabled={saving || !identity.placeName.trim()} onClick={() => void submit()}>
                  {saving ? 'Đang thêm…' : addLabel}
                </Button>
              )}
            </>
          )}

          {view === 'new' && step === 'details' && (
            <>
              <Button disabled={saving} onClick={() => void submit()}>
                {saving ? 'Đang thêm…' : addLabel}
              </Button>
              <Button variant="ghost" disabled={saving} onClick={() => setStep('identify')}>
                <ArrowLeft className="h-4 w-4" />
                Quay lại
              </Button>
            </>
          )}
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
