import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { MapsSmartInput } from '@/components/MapsSmartInput';
import { CategoryChips } from '@/components/CategoryChips';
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
import { SavedPlacePicker } from './SavedPlacePicker';
import type { Rating } from '../utils/placePicker';
import { ScanButton } from '@/features/ai/components/ScanButton';
import { toPlaceDraft } from '@/features/ai/services/aiFields';
import { mealTimeLabel } from '@/types';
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
  onAdd: (input: NewTripPlace) => Promise<void>;
}

/**
 * Drops something into the trip's Shared Inbox in a few seconds: paste a Google
 * Maps link, pick a place already saved in the app, or just type a name. The
 * link is parsed in the browser; only a short link needs the Worker, and when
 * that is down the name can still be typed by hand.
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
  onAdd,
}: QuickAddDrawerProps) {
  const [category, setCategory] = useState<TravelCategoryId>('food');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [placeId, setPlaceId] = useState<string | null>(null);
  /** Suggested from the chosen place's meal times; the user can clear it. */
  const [timeSlot, setTimeSlot] = useState<string | null>(null);
  const [hint, setHint] = useState('');
  /** Saved places are shown for this trip's destination unless asked otherwise. */
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  /** What the AI read, kept so the user can see what was filled for them. */
  const [scanned, setScanned] = useState<{ address: string; price: string; meals: string[] } | null>(
    null
  );

  useEffect(() => {
    if (!open) return;
    setCategory(defaultCategory ?? 'food');
    setTitle('');
    setNote('');
    setLink('');
    setCoords(null);
    setPlaceId(null);
    setTimeSlot(null);
    setHint('');
    setError('');
    setScanned(null);
  }, [open, defaultCategory]);

  /**
   * One tap on a saved place writes it straight to the inbox. The form below is
   * for a place that is not saved yet; making someone fill it in for a place the
   * app already knows was the long way round.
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

  const submit = async () => {
    setError('');
    if (!placeId && !title.trim()) {
      setError('Nhập tên địa điểm, dán link hoặc chọn một quán đã lưu.');
      return;
    }
    setSaving(true);
    try {
      await onAdd({
        tripId,
        placeId,
        travelCategory: category,
        title: title.trim(),
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        sourceUrl: extractFirstUrl(link) ?? (link.trim() || null),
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

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Thêm vào hộp gom</DrawerTitle>
        </DrawerHeader>

        <div className="space-y-4 overflow-y-auto px-4 pb-2">
          <CategoryChips value={category} onChange={setCategory} />

          <ScanButton
            kind="place"
            label="Quét ảnh chụp màn hình"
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

          {scanned && (scanned.address || scanned.price || scanned.meals.length > 0) && (
            <ul className="space-y-0.5 rounded-xl bg-surface-subtle px-3 py-2 text-xs text-foreground-soft">
              {scanned.address && <li>Địa chỉ: {scanned.address}</li>}
              {scanned.price && <li>Tầm giá: {scanned.price}</li>}
              {scanned.meals.length > 0 && <li>Hợp bữa: {scanned.meals.join(', ')}</li>}
            </ul>
          )}

          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}

          <div className="space-y-1.5">
            <MapsSmartInput
              value={link}
              onChange={(raw) => {
                setLink(raw);
                setPlaceId(null);
              }}
              onPlaceNameParsed={(name) => setTitle(name)}
              onCoordinatesParsed={(parsed) => setCoords(parsed)}
            />
            {coords && (
              <p className="tabular flex items-center gap-1 text-xs text-success">
                <MapPin className="h-3 w-3" aria-hidden="true" />
                {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              </p>
            )}
          </div>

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

          <div className="space-y-1.5">
            <span className="text-sm font-medium">
              Hoặc chọn quán đã lưu
              <span className="font-normal text-muted-foreground">
                {' '}— chạm một cái là thêm luôn
              </span>
            </span>
            <SavedPlacePicker
              places={savedPlaces}
              ratings={ratings}
              tagNames={tagNames}
              usedPlaceIds={usedPlaceIds}
              destinationId={destinationId}
              destinationName={destinationName}
              disabled={saving}
              onPick={pickSaved}
            />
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

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>

        <DrawerFooter>
          <Button disabled={saving} onClick={() => void submit()}>
            {saving ? 'Đang thêm…' : 'Thêm vào hộp gom'}
          </Button>
          <Button variant="ghost" disabled={saving} onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
