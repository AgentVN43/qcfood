import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { CategoryChips } from '@/components/CategoryChips';
import {
  PlaceDishFields,
  PlaceIdentityFields,
  PublicSwitch,
  type PlaceIdentity,
} from '@/components/PlaceFields';
import { DEFAULT_CATEGORY_ID } from '@/db/schema';
import { slotForMeal, suggestSlot, type DaySlot } from '@/lib/dayRhythms';
import {
  Drawer,
  DrawerContent,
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
import type { Rating } from '../utils/placePicker';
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
  defaultCategory?: TravelCategoryId;
  /** Places already saved in the app, offered as one-tap picks. */
  savedPlaces: FoodNote[];
  /** The trip's destination; saved places are narrowed to it by default. */
  destinationId?: string | null;
  destinationName?: string;
  /** The trip's day slots, so a place's meal times can suggest one. */
  slots: readonly DaySlot[];
  /** Community revisit scores, used to order the saved-place list. */
  ratings?: Readonly<Record<string, Rating>>;
  /** Dish names by tag id. */
  tagNames?: Readonly<Record<string, string>>;
  /** Place ids already in this trip, so nothing is offered twice. */
  usedPlaceIds: readonly string[];
  /** Place ids marked "Muốn đi" — the picker puts them first. */
  wishlistIds?: ReadonlySet<string>;
  onAdd: (input: NewTripPlace) => Promise<void>;
  /** A new place was saved to the notebook; the hub reloads its list. */
  onPlaceCreated?: (place: FoodNote) => void;
}

type Step = 'saved' | 'identify' | 'details';

const emptyIdentity = (destinationId: string | null): PlaceIdentity => ({
  placeName: '',
  mapsUrl: '',
  coords: null,
  categoryId: DEFAULT_CATEGORY_ID,
  destinationId: destinationId ?? '',
});

/**
 * Drops something into the trip's Shared Inbox, in as few taps as the case allows.
 *
 * Laid out as steps rather than one scroll, because the sheet was really two
 * different jobs stacked on top of each other: picking a place the app already
 * knows, and describing one it does not. Mixed together, every user scrolled
 * past the half that was not theirs.
 *
 * Step one is the saved-place picker itself, not a menu of what you could do,
 * so the common case stays exactly one tap: open, tap the place, done. The new-
 * place steps use the same fields as `/add` (`PlaceFields`).
 */
export function QuickAddDrawer({
  open,
  onOpenChange,
  tripId,
  defaultCategory,
  savedPlaces,
  destinationId = null,
  destinationName,
  slots,
  ratings = {},
  tagNames,
  usedPlaceIds,
  wishlistIds,
  onAdd,
  onPlaceCreated,
}: QuickAddDrawerProps) {
  const [step, setStep] = useState<Step>('saved');
  const [category, setCategory] = useState<TravelCategoryId>('food');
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
    // A journey leg is never a saved place, so there is nothing to pick from.
    setStep(defaultCategory && !becomesSavedPlace(defaultCategory) ? 'identify' : 'saved');
    draftId.current = crypto.randomUUID();
    setDishTags([]);
    setMealTimes([]);
    setIsPublic(false);
    setCategory(defaultCategory ?? 'food');
    setIdentity(emptyIdentity(destinationId));
    setNote('');
    setTimeSlot(null);
    setHint('');
    setError('');
    setScanned(null);
  }, [open, defaultCategory, destinationId]);

  /**
   * One tap on a saved place writes it straight to the inbox. The steps after
   * this are for a place that is not saved yet; making someone fill them in for
   * a place the app already knows was the long way round.
   */
  const pickSaved = async (
    p: FoodNote,
    mealId: string | null,
    group: TravelCategoryId = groupForSavedPlace(p, defaultCategory)
  ) => {
    setError('');
    setSaving(true);
    try {
      await onAdd({
        tripId,
        placeId: p.id,
        travelCategory: group,
        title: p.placeName,
        lat: p.lat ?? null,
        lng: p.lng ?? null,
        sourceUrl: p.mapsUrl,
        note: '',
        // The group it was tapped in is the clearest statement of intent; fall
        // back to whatever the place's own meal times suggest.
        timeSlot: (mealId ? slotForMeal(mealId, slots) : null) ?? suggestSlot(p.mealTimes, slots),
      });
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thêm được.');
    } finally {
      setSaving(false);
    }
  };

  const isFood = category === 'food';
  const savesPlace = becomesSavedPlace(category);
  const hasDishStep = needsDishStep(category, identity.categoryId);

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
          categoryId: isFood ? identity.categoryId : '',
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
        travelCategory: category,
        title,
        lat,
        lng,
        sourceUrl,
        note,
        // Same rule as a saved place: no slot chosen means the meal suggests one.
        timeSlot: timeSlot ?? (hasDishStep ? suggestSlot(mealTimes, slots) : null),
        status: 'inbox',
      });
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thêm được.');
    } finally {
      setSaving(false);
    }
  };

  const stepTitle =
    step === 'saved' ? 'Thêm vào hộp gom' : step === 'identify' ? 'Địa điểm nào?' : 'Quán này có món gì?';

  /**
   * The bar is drawn only when there really are two steps. Showing "1 trên 2"
   * above a form that finishes on this screen promises a step that never comes.
   */
  const showSteps = step === 'details' || (step === 'identify' && hasDishStep);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{stepTitle}</DrawerTitle>
        </DrawerHeader>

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
          {step === 'saved' && (
            <SavedPlacePicker
              places={savedPlaces}
              ratings={ratings}
              tagNames={tagNames}
              usedPlaceIds={usedPlaceIds}
              destinationId={destinationId}
              destinationName={destinationName}
              {...(wishlistIds ? { wishlistIds } : {})}
              disabled={saving}
              onPick={(p, mealId) => void pickSaved(p, mealId)}
            />
          )}

          {step !== 'saved' && (
            // Hidden, not unmounted, so going back finds the step as it was left.
            <div className={cn('space-y-4', step !== 'identify' && 'hidden')}>
              <div className="space-y-1.5">
                <span className="text-sm font-medium">Nhóm</span>
                <CategoryChips value={category} onChange={setCategory} />
                <p className="text-xs text-muted-foreground">
                  {savesPlace
                    ? 'Cũng được lưu vào «Quán của tôi» ở Khám phá.'
                    : 'Chỉ nằm trong chuyến này — nhóm này không lưu thành quán.'}
                </p>
              </div>

              <PlaceIdentityFields
                value={identity}
                onChange={setIdentity}
                isNew
                knownPlaces={savedPlaces}
                onPickNearby={(p) => void pickSaved(p, null, category)}
                showCategory={isFood}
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
                      setCategory(draft.travelCategory);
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

          {step === 'details' && (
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

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>

        <DrawerFooter>
          {step === 'saved' && (
            <>
              <Button variant="outline" onClick={() => setStep('identify')}>
                <Plus className="h-4 w-4" />
                Thêm địa điểm mới
              </Button>
              <Button variant="ghost" disabled={saving} onClick={() => onOpenChange(false)}>
                Đóng
              </Button>
            </>
          )}

          {step === 'identify' && (
            <>
              {hasDishStep ? (
                <Button disabled={!identity.placeName.trim()} onClick={() => setStep('details')}>
                  Tiếp tục
                </Button>
              ) : (
                <Button disabled={saving || !identity.placeName.trim()} onClick={() => void submit()}>
                  {saving ? 'Đang thêm…' : 'Thêm vào hộp gom'}
                </Button>
              )}
              <Button variant="ghost" disabled={saving} onClick={() => setStep('saved')}>
                <ArrowLeft className="h-4 w-4" />
                Quay lại
              </Button>
            </>
          )}

          {step === 'details' && (
            <>
              <Button disabled={saving} onClick={() => void submit()}>
                {saving ? 'Đang thêm…' : 'Thêm vào hộp gom'}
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
