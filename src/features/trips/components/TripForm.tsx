import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { CalendarDays, Check, MapPin } from 'lucide-react';
import { DateRangePicker, formatTripLength, type DateRange } from '@/components/DateRangePicker';
import { Button } from '@/components/ui/button';
import { SingleChips } from '@/components/ui/chip';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { SelectField } from '@/components/ui/select-field';
import { DAY_RHYTHMS, slotsOf } from '@/lib/dayRhythms';
import { byPlaceCount, countByDestination, destinationOptions } from '@/lib/destinations';
import { formatAmount, formatVndShort, longDate, parseAmount } from '@/lib/format';
import { cn } from '@/lib/utils';
import * as places from '@/services/placesService';
import type { TripInput } from '@/services/tripsService';
import type { FoodNote, LocationAlbum, Trip, TripMode } from '@/types';

const LABEL = 'block text-sm font-semibold';
const BUDGETS = [1_000_000, 3_000_000, 5_000_000, 10_000_000].map((amount) => ({
  id: formatAmount(amount),
  label: formatVndShort(amount),
}));
const MODES: { id: TripMode; label: string; hint: string }[] = [
  { id: 'planned', label: 'Có plan', hint: 'Gom điểm đến, chốt địa điểm và xếp lịch theo ngày.' },
  { id: 'free', label: 'Đi tự do', hint: 'Không xếp lịch, tập trung check-in và chia tiền.' },
];
/** Photos to choose from; every other destination is in the searchable list. */
const TILES = 4;

const slotIds = (rhythm: (typeof DAY_RHYTHMS)[number]) => rhythm.slots.map((s) => s.id);

export interface TripFormProps {
  /** The trip being edited; absent when creating one. */
  trip?: Trip;
  submitLabel: string;
  saving: boolean;
  onSubmit: (input: TripInput) => void;
  /** Fields only one of the two screens has, after the shared ones. */
  children?: ReactNode;
  /** The delete button, left of the main one. */
  secondary?: ReactNode;
}

/** One page for creating and editing a trip, laid out as SCR-08 of the prototype. */
export function TripForm({
  trip,
  submitLabel,
  saving,
  onSubmit,
  children,
  secondary,
}: TripFormProps) {
  const [destinations, setDestinations] = useState<LocationAlbum[] | null>(null);
  const [known, setKnown] = useState<FoodNote[]>([]);
  const [destinationId, setDestinationId] = useState(trip?.destinationId ?? '');
  const [range, setRange] = useState<DateRange>({
    start: trip?.startDate ?? null,
    end: trip?.endDate ?? null,
  });
  const [pickingDates, setPickingDates] = useState(false);
  /** Null until typed: a new trip is named after where and how long. */
  const [typedName, setTypedName] = useState<string | null>(trip?.name ?? null);
  const [mode, setMode] = useState<TripMode>(trip?.mode ?? 'planned');
  /** Ids, not a rhythm's name: an untouched list is saved back as it was. */
  const [slots, setSlots] = useState<string[]>(
    () => trip?.slots ?? slotIds(DAY_RHYTHMS[0]!)
  );
  const [budget, setBudget] = useState(trip?.budget ? formatAmount(trip.budget) : '');

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      places.getLocationAlbums().catch((): LocationAlbum[] => []),
      // Only orders the list, so failing to read it must not empty the form.
      places.getVisiblePlaces().catch((): FoodNote[] => []),
    ]).then(([list, visible]) => {
      if (cancelled) return;
      setDestinations(list);
      setKnown(visible);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(() => countByDestination(known), [known]);
  const tiles = useMemo(() => {
    const ranked = byPlaceCount(destinations ?? [], counts);
    const top = ranked.slice(0, TILES);
    const picked = ranked.find((d) => d.id === destinationId);
    // Picked from the list: it takes the last tile, so the choice is on screen.
    return picked && !top.includes(picked) ? [...top.slice(0, TILES - 1), picked] : top;
  }, [destinations, counts, destinationId]);

  const destination = destinations?.find((d) => d.id === destinationId);
  const length = formatTripLength(range.start, range.end);
  const name =
    typedName ?? (destination ? [destination.name, length].filter(Boolean).join(' ') : '');

  // A stored list that is empty means the standard four.
  const slotKey = slotsOf(slots)
    .map((s) => s.id)
    .join();
  const rhythmId = DAY_RHYTHMS.find((r) => slotIds(r).join() === slotKey)?.id ?? '';

  const missing = [
    // Older trips may have none, and must stay editable.
    !destinationId && !trip && 'điểm đến',
    !name.trim() && 'tên chuyến',
    !(range.start && range.end) && 'ngày đi và ngày về',
  ].filter(Boolean);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (missing.length > 0 || saving || !range.start || !range.end) return;
    onSubmit({
      name: name.trim(),
      destinationId: destinationId || null,
      startDate: range.start,
      endDate: range.end,
      mode,
      slots,
      budget: parseAmount(budget) || null,
    });
  };

  return (
    <form className="space-y-5" onSubmit={submit}>
      <section className="space-y-2">
        <h2 className={LABEL}>Bạn muốn đi đâu?</h2>
        <div className="grid grid-cols-2 gap-2.5">
          {tiles.map((d) => {
            const on = d.id === destinationId;
            return (
              <button
                key={d.id}
                type="button"
                aria-pressed={on}
                onClick={() => setDestinationId(d.id)}
                className={cn(
                  'relative h-20 overflow-hidden rounded-2xl border bg-primary text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                  on ? 'border-primary ring-2 ring-primary' : 'border-border/70'
                )}
              >
                {d.imageUrl && (
                  <img
                    src={d.imageUrl}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}
                <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/75 to-transparent px-2.5 pb-1.5 pt-6 text-sm font-semibold text-white">
                  {d.name}
                </span>
                {on && (
                  <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {destinations && destinations.length > TILES && (
          <SelectField
            title="Điểm đến"
            emptyLabel="Chọn nơi khác…"
            options={destinationOptions(destinations, counts)}
            value={destinationId}
            onChange={setDestinationId}
            unknownLabel="Điểm đến đã ẩn"
          />
        )}
        {destinations?.length === 0 && (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
            Chưa tải được điểm đến nào. Kiểm tra mạng rồi mở lại màn hình này.
          </p>
        )}
      </section>

      <div className="space-y-1.5">
        <label className={LABEL} htmlFor="trip-name">
          Tên chuyến đi
        </label>
        <Input
          id="trip-name"
          value={name}
          placeholder="VD: Đà Lạt 3 ngày 2 đêm"
          onChange={(e) => setTypedName(e.target.value)}
        />
      </div>

      <section className="space-y-2" aria-label="Ngày đi và ngày về">
        <div className="grid grid-cols-2 gap-2.5">
          {([
            ['Ngày đi', range.start],
            ['Ngày về', range.end],
          ] as const).map(([label, date]) => (
            <div key={label} className="space-y-1.5">
              <span className={LABEL}>{label}</span>
              <button
                type="button"
                aria-label={`${label}: ${date ? longDate(date) : 'chưa chọn'}`}
                aria-expanded={pickingDates}
                onClick={() => setPickingDates((open) => !open)}
                className={cn(
                  'tabular flex h-11 w-full items-center gap-2 rounded-xl border border-border-strong bg-surface px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  !date && 'text-muted-foreground'
                )}
              >
                <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                {date ? longDate(date) : 'Chọn ngày'}
              </button>
            </div>
          ))}
        </div>
        {pickingDates ? (
          <DateRangePicker
            value={range}
            onChange={(next) => {
              setRange(next);
              if (next.end) setPickingDates(false);
            }}
          />
        ) : (
          length && <p className="tabular text-xs font-medium text-primary">{length}</p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className={LABEL}>Kiểu chuyến đi</h2>
        <Segmented label="Kiểu chuyến đi" options={MODES} value={mode} onChange={setMode} />
        <p className="text-xs text-muted-foreground">{MODES.find((m) => m.id === mode)?.hint}</p>
      </section>

      {mode === 'planned' && (
        <section className="space-y-2">
          <h2 className={LABEL}>Nhịp lịch trình</h2>
          <SingleChips
            options={DAY_RHYTHMS}
            value={rhythmId}
            onChange={(id) => {
              const next = DAY_RHYTHMS.find((r) => r.id === id);
              if (next && id !== rhythmId) setSlots(slotIds(next));
            }}
          />
          <p className="text-xs text-muted-foreground">
            Mỗi ngày: {slotsOf(slots).map((s) => s.label).join(' · ')}
            {trip && '. Đổi nhịp không xoá điểm đã xếp.'}
          </p>
        </section>
      )}

      <div className="space-y-2">
        <label className={LABEL} htmlFor="trip-budget">
          Ngân sách dự kiến (₫)
        </label>
        <Input
          id="trip-budget"
          inputMode="numeric"
          className="tabular"
          value={budget}
          placeholder="Bỏ trống nếu chưa tính"
          onChange={(e) => {
            const amount = parseAmount(e.target.value);
            setBudget(amount ? formatAmount(amount) : '');
          }}
        />
        <SingleChips options={BUDGETS} value={budget} onChange={setBudget} />
      </div>

      {children}

      <div className="space-y-2">
        {missing.length > 0 && (
          <p className="text-xs text-muted-foreground">Còn thiếu: {missing.join(', ')}.</p>
        )}
        <div className="flex gap-2.5">
          {secondary}
          <Button type="submit" className="flex-1" disabled={saving || missing.length > 0}>
            {saving ? 'Đang lưu…' : submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
