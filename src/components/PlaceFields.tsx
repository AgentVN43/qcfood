import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { Camera, Link2, LocateFixed, MapPin, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CategoryChips } from '@/components/CategoryChips';
import { MapsSmartInput } from '@/components/MapsSmartInput';
import { NearbyMatches } from '@/components/NearbyMatches';
import { useCurrentPosition } from '@/hooks/useCurrentPosition';
import { findNearby } from '@/lib/nearby';
import { defaultTypeOf, typesOfGroup } from '@/lib/placeTypes';
import type { TravelCategoryId } from '@/lib/travelCategories';
import * as places from '@/services/placesService';
import { MEAL_TIMES, type Category, type FoodNote, type LocationAlbum, type Tag } from '@/types';
import { cn } from '@/lib/utils';

/**
 * The fields that describe a place, shared by `/add` and the trip's add drawer.
 *
 * They used to be written twice, and drifted: the drawer never asked for a
 * phân loại or điểm đến, so the same place came out different depending on the
 * door it was added through. A field belongs here if a `places` row stores it.
 */
export interface PlaceIdentity {
  placeName: string;
  mapsUrl: string;
  coords: { lat: number; lng: number } | null;
  group: TravelCategoryId;
  /** The type within the group; see `lib/placeTypes`. */
  categoryId: string;
  /** Empty when no destination has been chosen. */
  destinationId: string;
}

/** Switches group. A type only makes sense inside its own group, so it resets. */
export function withGroup(identity: PlaceIdentity, group: TravelCategoryId): PlaceIdentity {
  if (identity.group === group) return identity;
  return { ...identity, group, categoryId: defaultTypeOf(group) };
}

type Source = 'maps' | 'gps' | 'scan' | 'manual';

const SOURCES: { id: Source; label: string; icon: typeof Link2 }[] = [
  { id: 'maps', label: 'Dán link', icon: Link2 },
  { id: 'gps', label: 'Lấy vị trí', icon: LocateFixed },
  { id: 'scan', label: 'Quét ảnh', icon: Camera },
  { id: 'manual', label: 'Nhập tay', icon: Pencil },
];

const SELECT_CLASS = 'flex h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm';

interface PlaceIdentityFieldsProps {
  value: PlaceIdentity;
  onChange: Dispatch<SetStateAction<PlaceIdentity>>;
  /** Editing keeps the Maps field only: the place is already identified. */
  isNew: boolean;
  /** Checked against the coordinates, to catch a duplicate before it is saved. */
  knownPlaces?: readonly FoodNote[];
  onPickNearby?: (place: FoodNote) => void;
  /** Shown under "Quét ảnh"; without it that option is not offered. */
  scan?: ReactNode;
  /** Off for something that will not be saved as a place. */
  showDestination?: boolean;
  disabled?: boolean;
}

export function PlaceIdentityFields({
  value,
  onChange,
  isNew,
  knownPlaces = [],
  onPickNearby,
  scan,
  showDestination = true,
  disabled = false,
}: PlaceIdentityFieldsProps) {
  const [source, setSource] = useState<Source>('maps');
  const [categories, setCategories] = useState<Category[]>([]);
  const [destinations, setDestinations] = useState<LocationAlbum[] | null>(null);
  /** Set once the user says the nearby places are not the one they mean. */
  const [dupeDismissed, setDupeDismissed] = useState(false);
  /** The last name a link filled in, so a second link may replace it. */
  const autoName = useRef('');
  const position = useCurrentPosition();
  const isFood = value.group === 'food';
  const types = typesOfGroup(value.group, categories);

  useEffect(() => {
    places.getCategories().then(setCategories).catch(() => undefined);
    places.getLocationAlbums().then(setDestinations).catch(() => undefined);
  }, []);

  useEffect(() => {
    const coords = position.coords;
    if (coords) onChange((current) => ({ ...current, coords }));
  }, [position.coords, onChange]);

  const nearby = useMemo(
    () => (value.coords && !dupeDismissed ? findNearby([...knownPlaces], value.coords) : []),
    [value.coords, dupeDismissed, knownPlaces]
  );

  const chooseSource = (next: Source) => {
    setSource(next);
    if (next === 'gps') position.request();
  };

  /** A name the user typed always wins over one read from a link. */
  const applyParsedName = (name: string) => {
    const previousAuto = autoName.current;
    autoName.current = name;
    onChange((current) =>
      !current.placeName.trim() || current.placeName === previousAuto
        ? { ...current, placeName: name }
        : current
    );
  };

  return (
    <>
      <CategoryChips
        value={value.group}
        onChange={(group) => onChange((current) => withGroup(current, group))}
        disabled={disabled}
      />

      {isNew && (
        <div
          role="group"
          aria-label="Cách nhập thông tin quán"
          className="flex gap-1 rounded-xl bg-surface-subtle p-1"
        >
          {SOURCES.filter(({ id }) => id !== 'scan' || scan).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => chooseSource(id)}
              aria-pressed={source === id}
              className={cn(
                'flex flex-1 items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-xs font-medium transition-colors',
                source === id ? 'bg-surface text-foreground shadow-sm' : 'text-muted-foreground'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      )}

      {source === 'maps' && (
        <MapsSmartInput
          value={value.mapsUrl}
          onChange={(mapsUrl) => onChange((current) => ({ ...current, mapsUrl }))}
          onPlaceNameParsed={applyParsedName}
          onCoordinatesParsed={(coords) => onChange((current) => ({ ...current, coords }))}
          readOnMount={isNew && value.mapsUrl !== '' && value.coords === null}
        />
      )}

      {source === 'gps' && (
        <div className="space-y-1.5">
          {position.loading && <p className="text-sm text-muted-foreground">Đang lấy vị trí…</p>}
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

      {source === 'scan' && scan}

      {onPickNearby && (
        <NearbyMatches
          matches={nearby}
          accuracy={position.accuracy}
          disabled={disabled}
          onPick={onPickNearby}
          onDismiss={() => setDupeDismissed(true)}
        />
      )}

      {value.coords && (
        <p className="tabular flex items-center gap-1 text-xs text-success">
          <MapPin className="h-3 w-3" aria-hidden="true" />
          {value.coords.lat.toFixed(5)}, {value.coords.lng.toFixed(5)}
        </p>
      )}

      <div className="space-y-1">
        <label htmlFor="place-name" className="text-sm font-medium">
          {isFood ? 'Tên quán' : 'Tên địa điểm'} <span className="text-destructive">*</span>
        </label>
        <Input
          id="place-name"
          placeholder={isFood ? 'VD: Bún chả Hàng Mành' : 'VD: Vườn hoa thành phố'}
          value={value.placeName}
          onChange={(event) => {
            const placeName = event.target.value;
            onChange((current) => ({ ...current, placeName }));
          }}
        />
      </div>

      {(types.length > 0 || showDestination) && (
        <div className={cn('grid gap-3', types.length > 0 && showDestination && 'grid-cols-2')}>
          {types.length > 0 && (
            <div className="space-y-1">
              <label htmlFor="category" className="text-sm font-medium">
                Phân loại
              </label>
              <select
                id="category"
                className={SELECT_CLASS}
                value={value.categoryId}
                onChange={(event) => {
                  const categoryId = event.target.value;
                  onChange((current) => ({ ...current, categoryId }));
                }}
              >
                {types.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* A select, not free text: text that matched no destination used to be
              dropped without a word, and the place then vanished from every list
              that filters by destination, the trip's picker included. */}
          {showDestination && (
            <div className="space-y-1">
              <label htmlFor="location" className="text-sm font-medium">
                Điểm đến
              </label>
              <select
                id="location"
                className={SELECT_CLASS}
                value={value.destinationId}
                onChange={(event) => {
                  const destinationId = event.target.value;
                  onChange((current) => ({ ...current, destinationId }));
                }}
              >
                <option value="">Chưa chọn</option>
                {(destinations ?? []).map((destination) => (
                  <option key={destination.id} value={destination.id}>
                    {destination.name}
                  </option>
                ))}
                {value.destinationId !== '' &&
                  !(destinations ?? []).some((d) => d.id === value.destinationId) && (
                    <option value={value.destinationId}>
                      {destinations === null ? 'Đang tải…' : 'Điểm đến đã ẩn'}
                    </option>
                  )}
              </select>
            </div>
          )}
        </div>
      )}

      {showDestination && value.destinationId === '' && (
        <p className="text-xs text-muted-foreground">
          Chọn điểm đến để quán hiện đúng thành phố ở Khám phá và trong chuyến đi.
        </p>
      )}
    </>
  );
}

export function ToggleChips({
  options,
  value,
  onChange,
}: {
  options: readonly { id: string; label: string }[];
  value: readonly string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(({ id, label }) => {
        const active = value.includes(id);
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(active ? value.filter((v) => v !== id) : [...value, id])}
            className={cn(
              'rounded-full border px-3 py-1.5 text-xs font-medium',
              active
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-surface text-muted-foreground'
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

interface PlaceDishFieldsProps {
  tags: readonly string[];
  onTagsChange: (tags: string[]) => void;
  mealTimes: readonly string[];
  onMealTimesChange: (mealTimes: string[]) => void;
}

/** Món and bữa: what only a place to eat has. */
export function PlaceDishFields({
  tags,
  onTagsChange,
  mealTimes,
  onMealTimesChange,
}: PlaceDishFieldsProps) {
  const [allTags, setAllTags] = useState<Tag[]>([]);

  useEffect(() => {
    places.getTags().then(setAllTags).catch(() => undefined);
  }, []);

  return (
    <>
      {allTags.length > 0 && (
        <div className="space-y-1">
          <span className="text-sm font-medium">
            Món <span className="font-normal text-muted-foreground">— chọn nhiều được</span>
          </span>
          <ToggleChips
            options={allTags.map((tag) => ({ id: tag.id, label: tag.name }))}
            value={tags}
            onChange={onTagsChange}
          />
        </div>
      )}

      <div className="space-y-1">
        <span className="text-sm font-medium">Phù hợp cho bữa</span>
        <ToggleChips options={MEAL_TIMES} value={mealTimes} onChange={onMealTimesChange} />
      </div>
    </>
  );
}

/** Whether other people can see the place. Off until someone turns it on. */
export function PublicSwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between rounded-lg border border-border p-3">
      <span>
        <span className="text-sm font-medium">Chia sẻ công khai</span>
        <span className="block text-xs text-muted-foreground">
          Người khác có thể xem và đánh giá quán này.
        </span>
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-label="Chia sẻ công khai"
        className="h-5 w-9 accent-primary"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}
