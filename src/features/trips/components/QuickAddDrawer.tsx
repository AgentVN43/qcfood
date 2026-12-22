import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Camera, Link2, LocateFixed, MapPin, Pencil, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { MapsSmartInput } from '@/components/MapsSmartInput';
import { CategoryChips } from '@/components/CategoryChips';
import { NearbyMatches } from '@/components/NearbyMatches';
import { useCurrentPosition } from '@/hooks/useCurrentPosition';
import { findNearby } from '@/lib/nearby';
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
import { MEAL_TIMES, type Tag } from '@/types';
import { becomesSavedPlace, draftPlaceFromTrip, needsDishStep } from '../utils/placeFromTrip';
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

/** Where the new place's identity comes from. */
type Source = 'maps' | 'gps' | 'scan' | 'manual';

type Step = 'saved' | 'identify' | 'details';

const SOURCES: { id: Source; label: string; hint: string; icon: typeof Link2 }[] = [
  { id: 'maps', label: 'Dán link Google Maps', hint: 'Có sẵn tên và toạ độ', icon: Link2 },
  { id: 'gps', label: 'Lấy vị trí hiện tại', hint: 'Đang đứng ngay tại quán', icon: LocateFixed },
  { id: 'scan', label: 'Quét ảnh chụp màn hình', hint: 'Từ bài review, story', icon: Camera },
  { id: 'manual', label: 'Nhập tay', hint: 'Chỉ cần cái tên', icon: Pencil },
];

/**
 * Drops something into the trip's Shared Inbox, in as few taps as the case allows.
 *
 * Laid out as steps rather than one scroll, because the sheet was really two
 * different jobs stacked on top of each other: picking a place the app already
 * knows, and describing one it does not. Mixed together, every user scrolled
 * past the half that was not theirs.
 *
 * Step one is the saved-place picker itself, not a menu of what you could do,
 * so the common case stays exactly one tap: open, tap the place, done.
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
  const [source, setSource] = useState<Source | null>(null);
  const [category, setCategory] = useState<TravelCategoryId>('food');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  /** Only asked for a food place being created here; see `hasDishStep`. */
  const [dishTags, setDishTags] = useState<string[]>([]);
  const [mealTimes, setMealTimes] = useState<string[]>([]);
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [link, setLink] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [placeId, setPlaceId] = useState<string | null>(null);
  /** Suggested from the chosen place's meal times; the user can clear it. */
  const [timeSlot, setTimeSlot] = useState<string | null>(null);
  const [hint, setHint] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  /** Cleared once the user says the nearby places are not the one they mean. */
  const [dupeDismissed, setDupeDismissed] = useState(false);
  /** What the AI read, kept so the user can see what was filled for them. */
  const [scanned, setScanned] = useState<{ address: string; price: string; meals: string[] } | null>(
    null
  );
  const position = useCurrentPosition();

  useEffect(() => {
    if (!open) return;
    setStep('saved');
    setDishTags([]);
    setMealTimes([]);
    setSource(null);
    setCategory(defaultCategory ?? 'food');
    setTitle('');
    setNote('');
    setLink('');
    setCoords(null);
    setPlaceId(null);
    setTimeSlot(null);
    setHint('');
    setError('');
    setDupeDismissed(false);
    setScanned(null);
    position.reset();
    // `position` is a stable set of callbacks; re-running on it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultCategory]);

  // A fix straight from the phone is the one case where we hold coordinates the
  // user never saw, so it is also the one case worth checking for a duplicate.
  useEffect(() => {
    if (open && allTags.length === 0) places.getTags().then(setAllTags).catch(() => undefined);
  }, [open, allTags.length]);

  useEffect(() => {
    if (position.coords) setCoords(position.coords);
  }, [position.coords]);

  const nearby = useMemo(
    () => (coords && !dupeDismissed ? findNearby(savedPlaces, coords) : []),
    [coords, dupeDismissed, savedPlaces]
  );

  /**
   * One tap on a saved place writes it straight to the inbox. The steps after
   * this are for a place that is not saved yet; making someone fill them in for
   * a place the app already knows was the long way round.
   */
  const pickSaved = async (p: FoodNote, mealId: string | null) => {
    setError('');
    setSaving(true);
    try {
      await onAdd({
        tripId,
        placeId: p.id,
        travelCategory: category,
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

  const hasDishStep = needsDishStep(category, placeId);

  const chooseSource = (next: Source) => {
    setSource(next);
    setError('');
    if (next === 'gps') position.request();
  };

  const submit = async () => {
    setError('');
    if (!placeId && !title.trim()) {
      setError('Nhập tên địa điểm giúp mình nhé.');
      return;
    }
    setSaving(true);
    try {
      const sourceUrl = extractFirstUrl(link) ?? (link.trim() || null);
      let linkedPlaceId = placeId;

      // A venue typed here becomes a real place in the notebook, not a record
      // that exists only inside this trip. Before this, a place added from a
      // trip was invisible everywhere else in the app — the trip layer was
      // quietly keeping its own shadow copy of something the notebook owns.
      if (!linkedPlaceId && becomesSavedPlace(category)) {
        const draft = draftPlaceFromTrip({
          placeName: title,
          mapsUrl: sourceUrl,
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
          destinationId,
          note,
          tags: dishTags,
          mealTimes,
        });
        await places.pushNote(draft);
        linkedPlaceId = draft.id;
        onPlaceCreated?.(draft);
      }

      await onAdd({
        tripId,
        placeId: linkedPlaceId,
        travelCategory: category,
        title: title.trim(),
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        sourceUrl,
        note,
        timeSlot,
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
              onPick={pickSaved}
            />
          )}

          {step === 'identify' && (
            <>
              <div className="grid gap-2">
                {SOURCES.map(({ id, label, hint: sourceHint, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={source === id}
                    onClick={() => chooseSource(id)}
                    className={cn(
                      'flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-left',
                      source === id ? 'border-primary ring-2 ring-primary' : 'border-border'
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{label}</span>
                      <span className="block text-xs text-muted-foreground">{sourceHint}</span>
                    </span>
                  </button>
                ))}
              </div>

              {source === 'maps' && (
                <MapsSmartInput
                  value={link}
                  onChange={(raw) => {
                    setLink(raw);
                    setPlaceId(null);
                  }}
                  onPlaceNameParsed={(name) => setTitle(name)}
                  onCoordinatesParsed={(parsed) => setCoords(parsed)}
                />
              )}

              {source === 'gps' && (
                <div className="space-y-1.5">
                  {position.loading && (
                    <p className="text-sm text-muted-foreground">Đang lấy vị trí…</p>
                  )}
                  {position.error && (
                    <p className="text-sm text-destructive" role="alert">
                      {position.error}
                    </p>
                  )}
                  {!position.loading && (
                    <Button variant="outline" size="sm" onClick={() => position.request()}>
                      <LocateFixed className="h-4 w-4" />
                      {position.coords ? 'Lấy lại vị trí' : 'Lấy vị trí'}
                    </Button>
                  )}
                </div>
              )}

              {source === 'scan' && (
                <ScanButton
                  kind="place"
                  label="Chọn ảnh để quét"
                  busyLabel="Đang đọc bài review…"
                  onResult={(fields) => {
                    const draft = toPlaceDraft(fields);
                    // Prefill only; the user still edits and confirms before saving.
                    if (draft.placeName) setTitle(draft.placeName);
                    setCategory(draft.travelCategory);
                    setPlaceId(null);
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
              )}

              {scanned && (scanned.address || scanned.price || scanned.meals.length > 0) && (
                <ul className="space-y-0.5 rounded-xl bg-surface-subtle px-3 py-2 text-xs text-foreground-soft">
                  {scanned.address && <li>Địa chỉ: {scanned.address}</li>}
                  {scanned.price && <li>Tầm giá: {scanned.price}</li>}
                  {scanned.meals.length > 0 && <li>Hợp bữa: {scanned.meals.join(', ')}</li>}
                </ul>
              )}

              {hint && <p className="text-xs text-muted-foreground">{hint}</p>}

              <NearbyMatches
                matches={nearby}
                accuracy={position.accuracy}
                disabled={saving}
                onPick={(p) => void pickSaved(p, null)}
                onDismiss={() => setDupeDismissed(true)}
              />

              {coords && (
                <p className="tabular flex items-center gap-1 text-xs text-success">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                </p>
              )}

              {source && (
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="quick-title">
                    Tên địa điểm
                  </label>
                  <Input
                    id="quick-title"
                    value={title}
                    placeholder="VD: Bánh căn Nhà Chung"
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setPlaceId(null);
                    }}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <span className="text-sm font-medium">Nhóm</span>
                <CategoryChips value={category} onChange={setCategory} />
                {!placeId && (
                  <p className="text-xs text-muted-foreground">
                    {becomesSavedPlace(category)
                      ? 'Sẽ lưu vào sổ tay của bạn, dùng lại được cho chuyến sau.'
                      : 'Chỉ nằm trong chuyến này — nhóm này không lưu thành quán.'}
                  </p>
                )}
              </div>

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
            </>
          )}

          {step === 'details' && (
            <>
              <div className="space-y-1.5">
                <span className="text-sm font-medium">
                  Món <span className="font-normal text-muted-foreground">— chọn nhiều được</span>
                </span>
                {allTags.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Chưa tải được danh sách món. Bỏ qua cũng được, sửa sau trong sổ tay.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {allTags.map((tag) => {
                      const picked = dishTags.includes(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          aria-pressed={picked}
                          onClick={() =>
                            setDishTags((current) =>
                              picked ? current.filter((id) => id !== tag.id) : [...current, tag.id]
                            )
                          }
                          className={cn(
                            'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                            picked
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border text-muted-foreground'
                          )}
                        >
                          {tag.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <span className="text-sm font-medium">
                  Hợp cho bữa{' '}
                  <span className="font-normal text-muted-foreground">— để gợi ý buổi sau này</span>
                </span>
                <div className="flex flex-wrap gap-2">
                  {MEAL_TIMES.map((meal) => {
                    const picked = mealTimes.includes(meal.id);
                    return (
                      <button
                        key={meal.id}
                        type="button"
                        aria-pressed={picked}
                        onClick={() =>
                          setMealTimes((current) =>
                            picked ? current.filter((id) => id !== meal.id) : [...current, meal.id]
                          )
                        }
                        className={cn(
                          'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                          picked
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border text-muted-foreground'
                        )}
                      >
                        {meal.label}
                      </button>
                    );
                  })}
                </div>
              </div>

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
                <Button disabled={!title.trim()} onClick={() => setStep('details')}>
                  Tiếp tục
                </Button>
              ) : (
                <Button disabled={saving || !title.trim()} onClick={() => void submit()}>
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
