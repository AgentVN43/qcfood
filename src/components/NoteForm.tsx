import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Link2, LocateFixed, MapPin, Pencil, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { MapsSmartInput } from '@/components/MapsSmartInput';
import { NearbyMatches } from '@/components/NearbyMatches';
import { useCurrentPosition } from '@/hooks/useCurrentPosition';
import { findNearby } from '@/lib/nearby';
import { RevisitScoreSelector } from '@/components/RevisitScoreSelector';
import { ImageUploader, MAX_IMAGES } from '@/components/ImageUploader';
import { useToast } from '@/components/Toast';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import * as db from '@/db/database';
import * as imageSync from '@/services/imageSync';
import * as places from '@/services/placesService';
import { isSupabaseConfigured } from '@/services/supabase';
import { DEFAULT_CATEGORY_ID } from '@/db/schema';
import { MEAL_TIMES, type Category, type FoodNote, type LocationAlbum, type RevisitScore, type Tag } from '@/types';
import { cn } from '@/lib/utils';

export interface SharePrefill {
  placeName?: string;
  mapsUrl?: string;
}

interface NoteFormProps {
  mode: 'add' | 'edit';
  existingNote?: FoodNote;
  prefill?: SharePrefill;
}

/** Where a new place's identity comes from. */
type Source = 'maps' | 'gps' | 'manual';

type Step = 'source' | 'identify' | 'details';

const SOURCES: { id: Source; label: string; hint: string; icon: typeof Link2 }[] = [
  {
    id: 'maps',
    label: 'Dán link Google Maps',
    hint: 'Có sẵn tên và toạ độ — chính xác nhất',
    icon: Link2,
  },
  {
    id: 'gps',
    label: 'Lấy vị trí hiện tại',
    hint: 'Đang đứng ngay tại quán, chưa có link',
    icon: LocateFixed,
  },
  { id: 'manual', label: 'Nhập tay', hint: 'Chỉ nhớ mỗi cái tên', icon: Pencil },
];

export function NoteForm({ mode, existingNote, prefill }: NoteFormProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const online = useOnlineStatus();

  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<LocationAlbum[]>([]);
  const [allTags, setAllTags] = useState<Tag[]>([]);

  const [placeName, setPlaceName] = useState(existingNote?.placeName ?? prefill?.placeName ?? '');
  const [mapsUrl, setMapsUrl] = useState(existingNote?.mapsUrl ?? prefill?.mapsUrl ?? '');
  const [coordinates, setCoordinates] = useState<{ lat: number; lng: number } | null>(
    existingNote?.lat != null && existingNote?.lng != null
      ? { lat: existingNote.lat, lng: existingNote.lng }
      : null
  );
  const [categoryId, setCategoryId] = useState(existingNote?.categoryId ?? DEFAULT_CATEGORY_ID);
  const [locationAlbumId, setLocationAlbumId] = useState(existingNote?.locationAlbumId ?? '');
  const [provinceQuery, setProvinceQuery] = useState('');
  const [visited, setVisited] = useState(existingNote?.status === 'visited');
  const [mealTimes, setMealTimes] = useState<string[]>(existingNote?.mealTimes ?? []);
  const [tags, setTags] = useState<string[]>(existingNote?.tags ?? []);
  const [isPublic, setIsPublic] = useState(existingNote?.isPublic ?? false);

  const toggleMealTime = (mealId: string) =>
    setMealTimes((current) =>
      current.includes(mealId) ? current.filter((m) => m !== mealId) : [...current, mealId]
    );
  const toggleTag = (tagId: string) =>
    setTags((current) =>
      current.includes(tagId) ? current.filter((t) => t !== tagId) : [...current, tagId]
    );

  const [personalNote, setPersonalNote] = useState(existingNote?.personalNote ?? '');
  const [revisitScore, setRevisitScore] = useState<RevisitScore | null>(
    existingNote?.revisitScore ?? null
  );
  const [note, setNote] = useState<FoodNote | undefined>(existingNote);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  /**
   * Adding is a wizard; editing is not. Someone who came back to fix one field
   * should not be walked through three screens to reach it.
   *
   * A share from Google Maps arrives with the link already in hand, so that
   * answers step one and we drop straight into the details.
   */
  const [step, setStep] = useState<Step>(() =>
    mode === 'edit' ? 'identify' : prefill?.mapsUrl ? 'identify' : 'source'
  );
  const [source, setSource] = useState<Source | null>(() =>
    mode === 'edit' || prefill?.mapsUrl ? 'maps' : null
  );
  /** Everything the user can see, compared against a fresh fix to catch duplicates. */
  const [knownPlaces, setKnownPlaces] = useState<FoodNote[]>([]);
  /** Cleared once the user says the nearby places are not the one they mean. */
  const [dupeDismissed, setDupeDismissed] = useState(false);
  const position = useCurrentPosition();

  useEffect(() => {
    places.getCategories().then(setCategories);
    places.getTags().then(setAllTags);
    places.getLocationAlbums().then((list) => {
      setLocations(list);
      // Resolve the saved province id to its display name for the typeahead.
      const current = list.find((l) => l.id === (existingNote?.locationAlbumId ?? ''));
      if (current) setProvinceQuery(current.name);
    });
  }, [existingNote?.locationAlbumId]);

  // Only the add flow can create a duplicate, so only it pays for the list.
  useEffect(() => {
    if (mode !== 'add') return;
    places.getVisiblePlaces().then(setKnownPlaces).catch(() => setKnownPlaces([]));
  }, [mode]);

  useEffect(() => {
    if (position.coords) setCoordinates(position.coords);
  }, [position.coords]);

  const nearby = useMemo(
    () => (coordinates && !dupeDismissed ? findNearby(knownPlaces, coordinates) : []),
    [coordinates, dupeDismissed, knownPlaces]
  );

  const chooseSource = (next: Source) => {
    setSource(next);
    setStep('identify');
    if (next === 'gps') position.request();
  };

  const handleProvinceInput = (value: string) => {
    setProvinceQuery(value);
    const match = locations.find((l) => l.name.toLowerCase() === value.trim().toLowerCase());
    setLocationAlbumId(match?.id ?? '');
  };

  const existingImages = visited ? (note?.images ?? []) : [];

  const handleRemoveExisting = async (imageId: string) => {
    if (!note) return;
    const updated = await imageSync.removeImage(note.id, imageId);
    setNote(updated);
    await places.pushNote(updated);
  };

  const handleRetry = async (imageId: string) => {
    if (!note) return;
    if (!online) {
      toast('Bạn đang offline. Hãy thử lại khi có mạng.', 'error');
      return;
    }
    const updated = await imageSync.retryImage(note.id, imageId);
    setNote(updated);
    await places.pushNote(updated);
  };

  const handleSave = async () => {
    const trimmedName = placeName.trim();
    if (!trimmedName) {
      toast('Tên quán là bắt buộc.', 'error');
      return;
    }
    if (visited && revisitScore === null) {
      toast('Hãy chọn điểm quay lại cho quán đã đến.', 'error');
      return;
    }
    // In cloud mode, writes require connectivity (online-first).
    if (isSupabaseConfigured() && !online) {
      toast('Cần kết nối mạng để lưu khi đã bật đồng bộ đám mây.', 'error');
      return;
    }

    setSaving(true);
    try {
      const now = Date.now();
      const id = note?.id ?? crypto.randomUUID();
      const base: FoodNote = {
        id,
        ownerId: note?.ownerId,
        mapsUrl: mapsUrl.trim() ? mapsUrl.trim() : null,
        placeName: trimmedName,
        categoryId,
        locationAlbumId,
        status: visited ? 'visited' : 'not_visited',
        personalNote: visited ? personalNote : '',
        revisitScore: visited ? revisitScore : null,
        images: visited ? (note?.images ?? []) : [],
        mealTimes,
        tags,
        isPublic,
        lat: coordinates?.lat ?? null,
        lng: coordinates?.lng ?? null,
        createdAt: note?.createdAt ?? now,
        updatedAt: now,
      };

      // When switching back to not_visited, delete local blobs before the
      // note is overwritten with images=[] (otherwise they would be orphaned).
      if (!visited && note) {
        for (const image of note.images) {
          if (image.localImageId) {
            await db.deleteLocalImage(image.localImageId);
          }
        }
      }

      // Save the note locally before any image upload starts.
      await db.saveNote(base);

      if (visited && newFiles.length > 0) {
        await imageSync.addImagesToNote(id, newFiles, online);
        if (!online) {
          toast('Đã lưu. Ảnh sẽ chờ upload khi có mạng.', 'info');
        }
      }

      // Push the final note (with uploaded images) to the cloud when enabled.
      const finalNote = (await db.getNote(id)) ?? base;
      await places.pushNote(finalNote);

      toast(mode === 'add' ? 'Đã lưu quán mới.' : 'Đã cập nhật quán.', 'success');
      navigate('/');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Có lỗi khi lưu. Thử lại nhé.';
      toast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const identityFields = (
    <>
      {source === 'maps' && (
        <MapsSmartInput
          value={mapsUrl}
          onChange={setMapsUrl}
          onPlaceNameParsed={(name) => setPlaceName((current) => (current ? current : name))}
          onCoordinatesParsed={setCoordinates}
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

      <NearbyMatches
        matches={nearby}
        accuracy={position.accuracy}
        onPick={(place) => navigate(`/place/${place.id}`)}
        onDismiss={() => setDupeDismissed(true)}
      />

      {coordinates && (
        <p className="tabular flex items-center gap-1 text-xs text-success">
          <MapPin className="h-3 w-3" aria-hidden="true" />
          {coordinates.lat.toFixed(5)}, {coordinates.lng.toFixed(5)}
        </p>
      )}

      <div className="space-y-1">
        <label htmlFor="place-name" className="text-sm font-medium">
          Tên quán <span className="text-destructive">*</span>
        </label>
        <Input
          id="place-name"
          placeholder="VD: Bún chả Hàng Mành"
          value={placeName}
          onChange={(event) => setPlaceName(event.target.value)}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label htmlFor="category" className="text-sm font-medium">
            Phân loại
          </label>
          <select
            id="category"
            className="flex h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="location" className="text-sm font-medium">
            Điểm đến
          </label>
          <Input
            id="location"
            list="destination-options"
            placeholder="Gõ để tìm điểm đến…"
            value={provinceQuery}
            onChange={(event) => handleProvinceInput(event.target.value)}
            aria-label="Điểm đến"
            autoComplete="off"
          />
          <datalist id="destination-options">
            {locations.map((location) => (
              <option key={location.id} value={location.name} />
            ))}
          </datalist>
        </div>
      </div>
    </>
  );

  const detailFields = (
    <>
      {allTags.length > 0 && (
        <div className="space-y-1">
          <span className="text-sm font-medium">
            Món <span className="font-normal text-muted-foreground">— chọn nhiều được</span>
          </span>
          <div className="flex flex-wrap gap-2">
            {allTags.map((tag) => {
              const active = tags.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleTag(tag.id)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium',
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-surface text-muted-foreground'
                  )}
                >
                  {tag.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-1">
        <span className="text-sm font-medium">Phù hợp cho bữa</span>
        <div className="flex flex-wrap gap-2">
          {MEAL_TIMES.map((meal) => {
            const active = mealTimes.includes(meal.id);
            return (
              <button
                key={meal.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleMealTime(meal.id)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-surface text-muted-foreground'
                )}
              >
                {meal.label}
              </button>
            );
          })}
        </div>
      </div>

      <label className="flex items-center justify-between rounded-lg border border-border p-3">
        <span className="text-sm font-medium">Đã đến</span>
        <input
          type="checkbox"
          role="switch"
          aria-label="Đã đến"
          className="h-5 w-9 accent-primary"
          checked={visited}
          onChange={(event) => setVisited(event.target.checked)}
        />
      </label>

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
          checked={isPublic}
          onChange={(event) => setIsPublic(event.target.checked)}
        />
      </label>

      {visited && (
        <>
          <div className="space-y-1">
            <label htmlFor="personal-note" className="text-sm font-medium">
              Ghi chú cá nhân
            </label>
            <Textarea
              id="personal-note"
              rows={3}
              placeholder="Món ngon, giá cả, không gian…"
              value={personalNote}
              onChange={(event) => setPersonalNote(event.target.value)}
            />
          </div>

          <RevisitScoreSelector value={revisitScore} onChange={setRevisitScore} />

          <ImageUploader
            existingImages={existingImages}
            newFiles={newFiles}
            onAddFiles={(files) =>
              setNewFiles((current) =>
                [...current, ...files].slice(0, Math.max(0, MAX_IMAGES - existingImages.length))
              )
            }
            onRemoveNewFile={(index) =>
              setNewFiles((current) => current.filter((_, i) => i !== index))
            }
            onRemoveExisting={mode === 'edit' ? handleRemoveExisting : undefined}
            onRetry={mode === 'edit' ? handleRetry : undefined}
          />
        </>
      )}
    </>
  );

  const saveButton = (
    <Button className="w-full" size="lg" disabled={saving} onClick={handleSave}>
      <Save className="h-4 w-4" />
      {saving ? 'Đang lưu…' : mode === 'add' ? 'Lưu quán' : 'Cập nhật'}
    </Button>
  );

  if (mode === 'edit') {
    return (
      <div className="space-y-4">
        {identityFields}
        {detailFields}
        {saveButton}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {step !== 'source' && (
        <ol className="flex items-center gap-2" aria-label={`Bước ${step === 'identify' ? 1 : 2} trên 2`}>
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

      {step === 'source' && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Bạn có gì về quán này?</p>
          <div className="grid gap-2">
            {SOURCES.map(({ id, label, hint, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => chooseSource(id)}
                className="flex items-center gap-3 rounded-2xl border border-border px-3 py-3 text-left"
              >
                <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="block text-xs text-muted-foreground">{hint}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'identify' && (
        <>
          {identityFields}
          <Button
            className="w-full"
            size="lg"
            disabled={!placeName.trim()}
            onClick={() => setStep('details')}
          >
            Tiếp tục
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setStep('source')}>
            <ArrowLeft className="h-4 w-4" />
            Chọn cách khác
          </Button>
        </>
      )}

      {step === 'details' && (
        <>
          {detailFields}
          {saveButton}
          <Button variant="ghost" className="w-full" onClick={() => setStep('identify')}>
            <ArrowLeft className="h-4 w-4" />
            Quay lại
          </Button>
        </>
      )}
    </div>
  );
}
