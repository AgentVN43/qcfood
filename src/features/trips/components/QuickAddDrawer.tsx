import { useEffect, useState } from 'react';
import { Link2, Loader2, MapPin, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { TRAVEL_CATEGORIES, type TravelCategoryId } from '@/lib/travelCategories';
import { cn } from '@/lib/utils';
import {
  extractFirstUrl,
  isGoogleMapsUrl,
  isShortMapsUrl,
  parseGoogleMapsUrl,
} from '@/services/mapsParser';
import { resolveMapsShortUrl } from '@/services/mapsResolve';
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
  usedPlaceIds,
  onAdd,
}: QuickAddDrawerProps) {
  const [category, setCategory] = useState<TravelCategoryId>('food');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [resolving, setResolving] = useState(false);
  const [hint, setHint] = useState('');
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
    setQuery('');
    setHint('');
    setError('');
    setScanned(null);
  }, [open, defaultCategory]);

  const readLink = async (raw: string) => {
    setLink(raw);
    setPlaceId(null);
    const url = extractFirstUrl(raw) ?? raw.trim();
    if (!url) {
      setHint('');
      setCoords(null);
      return;
    }
    if (!isGoogleMapsUrl(url)) {
      setHint('Không nhận ra link Google Maps — bạn vẫn có thể tự nhập tên.');
      return;
    }
    const parsed = parseGoogleMapsUrl(url);
    if (parsed.coordinates) setCoords(parsed.coordinates);
    if (parsed.placeName) {
      setTitle(parsed.placeName);
      setHint('Đã đọc tên từ link.');
      return;
    }
    if (isShortMapsUrl(url)) {
      setResolving(true);
      setHint('Đang mở link rút gọn…');
      try {
        const resolved = await resolveMapsShortUrl(url);
        if (resolved) {
          const full = parseGoogleMapsUrl(resolved);
          if (full.coordinates) setCoords(full.coordinates);
          if (full.placeName) {
            setTitle(full.placeName);
            setHint('Đã đọc tên từ link rút gọn.');
            return;
          }
        }
        setHint('Chưa lấy được tên từ link này — nhập tên giúp mình nhé.');
      } finally {
        setResolving(false);
      }
      return;
    }
    setHint('Link không chứa tên — nhập tên giúp mình nhé.');
  };

  const matches = query.trim()
    ? savedPlaces
        .filter(
          (p) =>
            !usedPlaceIds.includes(p.id) &&
            p.placeName.toLowerCase().includes(query.trim().toLowerCase())
        )
        .slice(0, 6)
    : [];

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
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Nhóm</legend>
            <div className="flex flex-wrap gap-1.5">
              {TRAVEL_CATEGORIES.map(({ id, label, icon: Icon, text, soft }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCategory(id)}
                  aria-pressed={category === id}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium',
                    category === id
                      ? cn(soft, text, 'ring-1 ring-current')
                      : 'bg-surface-subtle text-muted-foreground'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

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

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="quick-link">
              Dán link Google Maps
            </label>
            <div className="relative">
              <Link2
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="quick-link"
                value={link}
                placeholder="https://maps.app.goo.gl/…"
                className="pl-9"
                autoCapitalize="none"
                autoCorrect="off"
                onChange={(e) => void readLink(e.target.value)}
              />
              {resolving && (
                <Loader2
                  className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground motion-reduce:animate-none"
                  aria-hidden="true"
                />
              )}
            </div>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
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
                    </button>
                  </li>
                ))}
              </ul>
            )}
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
