import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { Camera, Link2, LocateFixed, MapPin, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SingleChips, ToggleChips } from '@/components/ui/chip';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Segmented } from '@/components/ui/segmented';
import { SwitchRow } from '@/components/ui/switch-row';
import { CategoryChips } from '@/components/CategoryChips';
import { MapsSmartInput } from '@/components/MapsSmartInput';
import { NearbyMatches } from '@/components/NearbyMatches';
import { useCurrentPosition } from '@/hooks/useCurrentPosition';
import { countByDestination, destinationOptions } from '@/lib/destinations';
import { findNearby } from '@/lib/nearby';
import { defaultTypeOf, typesOfGroup } from '@/lib/placeTypes';
import type { TravelCategoryId } from '@/lib/travelCategories';
import * as places from '@/services/placesService';
import { MEAL_TIMES, type Category, type FoodNote, type LocationAlbum, type Tag } from '@/types';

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
  /** Món and bữa right under the type, where the form is one page. */
  dishFields?: ReactNode;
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
  dishFields,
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

  // The built-in default is a type staff may have deleted. Start on one that is
  // in the list, so the chip shows what will be saved. An existing place is left
  // alone: opening it to fix a name must not re-sort it.
  const firstFoodType = categories[0]?.id;
  const typeIsGone = isFood && !categories.some((c) => c.id === value.categoryId);
  useEffect(() => {
    if (!isNew || !firstFoodType || !typeIsGone) return;
    onChange((current) =>
      current.group === 'food' ? { ...current, categoryId: firstFoodType } : current
    );
  }, [isNew, firstFoodType, typeIsGone, onChange]);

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

      {types.length > 0 && (
        <div role="group" aria-label="Phân loại" className="space-y-1.5">
          <p className="text-sm font-medium">Phân loại</p>
          <SingleChips
            options={types.map(({ id, name }) => ({ id, label: name }))}
            value={value.categoryId}
            onChange={(categoryId) => onChange((current) => ({ ...current, categoryId }))}
            disabled={disabled}
          />
        </div>
      )}

      {dishFields}

      {isNew && (
        <Segmented
          label="Cách nhập thông tin"
          options={scan ? SOURCES : SOURCES.filter(({ id }) => id !== 'scan')}
          value={source}
          onChange={chooseSource}
        />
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

      {/* A select, not free text: text that matched no destination used to be
          dropped without a word, and the place then vanished from every list
          that filters by destination, the trip's picker included. */}
      {showDestination && (
        <div className="space-y-1">
          <label htmlFor="location" className="text-sm font-medium">
            Điểm đến
          </label>
          <SelectField
            id="location"
            title="Điểm đến"
            emptyLabel="Chưa chọn"
            unknownLabel={destinations === null ? 'Đang tải…' : 'Điểm đến đã ẩn'}
            options={destinationOptions(destinations ?? [], countByDestination(knownPlaces))}
            value={value.destinationId}
            onChange={(destinationId) => onChange((current) => ({ ...current, destinationId }))}
          />
        </div>
      )}

      {showDestination && value.destinationId === '' && (
        <p className="text-xs text-muted-foreground">
          Chọn điểm đến để địa điểm hiện đúng thành phố ở Khám phá và trong chuyến đi.
        </p>
      )}
    </>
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
  inTrip = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Being added to a trip, whose members see it either way. */
  inTrip?: boolean;
}) {
  return (
    <SwitchRow
      label="Chia sẻ công khai"
      description={
        inTrip
          ? 'Thành viên chuyến luôn xem được. Bật thì mọi người thấy ở Khám phá và đánh giá được.'
          : 'Người khác có thể xem và đánh giá địa điểm này.'
      }
      checked={checked}
      onChange={onChange}
    />
  );
}
