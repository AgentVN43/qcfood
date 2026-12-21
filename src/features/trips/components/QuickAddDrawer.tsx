import { useEffect, useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { MapsSmartInput } from '@/components/MapsSmartInput';
import { CategoryChips } from '@/components/CategoryChips';
import { suggestSlot, type DaySlot } from '@/lib/dayRhythms';
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { type TravelCategoryId } from '@/lib/travelCategories';
import { cn } from '@/lib/utils';
import { extractFirstUrl } from '@/services/mapsParser';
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
  const [query, setQuery] = useState('');
  const [hint, setHint] = useState('');
  /** Saved places are shown for this trip's destination unless asked otherwise. */
  const [allDestinations, setAllDestinations] = useState(false);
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
    setQuery('');
    setAllDestinations(false);
    setHint('');
    setError('');
    setScanned(null);
  }, [open, defaultCategory]);

  /**
   * Saved places on offer. Adding to a trip means adding somewhere you are
   * going, so the trip's own destination comes first and the rest is behind a
   * toggle — a stopover on the way is a real case, just not the common one.
   */
  const inDestination =
    destinationId === null
      ? savedPlaces
      : savedPlaces.filter((p) => p.locationAlbumId === destinationId);
  const pool = allDestinations || inDestination.length === 0 ? savedPlaces : inDestination;
  const needle = query.trim().toLowerCase();
  const matches = pool
    .filter(
      (p) => !usedPlaceIds.includes(p.id) && (!needle || p.placeName.toLowerCase().includes(needle))
    )
    .slice(0, 6);
  /** Nothing saved here yet is worth saying plainly, rather than an empty list. */
  const noneInDestination = destinationId !== null && inDestination.length === 0;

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
            <label className="text-sm font-medium" htmlFor="quick-search">
              Hoặc chọn quán đã lưu
              {!allDestinations && destinationName && !noneInDestination && (
                <span className="font-normal text-muted-foreground"> ở {destinationName}</span>
              )}
            </label>
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="quick-search"
                value={query}
                placeholder="Tìm trong quán đã lưu"
                className="pl-9"
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            {noneInDestination && (
              <p className="text-xs text-muted-foreground">
                Chưa có quán nào đã lưu ở {destinationName ?? 'điểm đến này'} — đang hiện tất cả.
              </p>
            )}
            {matches.length > 0 && (
              <ul className="space-y-1">
                {matches.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setPlaceId(p.id);
                        setTitle(p.placeName);
                        setQuery(p.placeName);
                        if (p.lat != null && p.lng != null) setCoords({ lat: p.lat, lng: p.lng });
                        // The place already says which meals it suits — do not
                        // make the user tell the trip the same thing again.
                        setTimeSlot(suggestSlot(p.mealTimes, slots));
                      }}
                      aria-pressed={placeId === p.id}
                      className={cn(
                        'w-full rounded-xl border px-3 py-2 text-left text-sm',
                        placeId === p.id
                          ? 'border-primary bg-primary-soft'
                          : 'border-border/70 bg-surface'
                      )}
                    >
                      {p.placeName}
                      {p.mealTimes.length > 0 && (
                        <span className="block text-xs text-muted-foreground">
                          hợp {p.mealTimes.map(mealTimeLabel).join(', ')}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {matches.length === 0 && needle !== '' && (
              <p className="text-xs text-muted-foreground">Không tìm thấy quán nào khớp.</p>
            )}
            {destinationId !== null && !noneInDestination && (
              <button
                type="button"
                onClick={() => setAllDestinations((v) => !v)}
                className="text-xs text-primary underline underline-offset-2"
              >
                {allDestinations
                  ? `Chỉ hiện quán ở ${destinationName ?? 'điểm đến này'}`
                  : 'Tìm ở tất cả điểm đến'}
              </button>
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
