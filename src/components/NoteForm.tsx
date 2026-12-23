import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  PlaceDishFields,
  PlaceIdentityFields,
  PublicSwitch,
  type PlaceIdentity,
} from '@/components/PlaceFields';
import { RevisitScoreSelector } from '@/components/RevisitScoreSelector';
import { ImageUploader, MAX_IMAGES } from '@/components/ImageUploader';
import { useToast } from '@/components/Toast';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import * as db from '@/db/database';
import * as imageSync from '@/services/imageSync';
import * as checkins from '@/services/checkinsService';
import * as places from '@/services/placesService';
import { isSupabaseConfigured } from '@/services/supabase';
import { defaultTypeOf, placeGroup } from '@/lib/placeTypes';
import type { FoodNote, RevisitScore } from '@/types';
import { cn } from '@/lib/utils';

export interface SharePrefill {
  placeName?: string;
  mapsUrl?: string;
}

interface NoteFormProps {
  mode: 'add' | 'edit';
  existingNote?: FoodNote;
  prefill?: SharePrefill;
  /** An admin fixing someone else's place: what everyone sees, nothing personal. */
  sharedOnly?: boolean;
}

type Step = 'identify' | 'details';

export function NoteForm({ mode, existingNote, prefill, sharedOnly = false }: NoteFormProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const online = useOnlineStatus();

  const [identity, setIdentity] = useState<PlaceIdentity>(() => ({
    placeName: existingNote?.placeName ?? prefill?.placeName ?? '',
    mapsUrl: existingNote?.mapsUrl ?? prefill?.mapsUrl ?? '',
    coords:
      existingNote?.lat != null && existingNote?.lng != null
        ? { lat: existingNote.lat, lng: existingNote.lng }
        : null,
    group: existingNote ? placeGroup(existingNote.categoryId) : 'food',
    categoryId: existingNote ? (existingNote.categoryId ?? '') : defaultTypeOf('food'),
    destinationId: existingNote?.locationAlbumId ?? '',
  }));
  const isFood = identity.group === 'food';
  const [visited, setVisited] = useState(existingNote?.status === 'visited');
  const [mealTimes, setMealTimes] = useState<string[]>(existingNote?.mealTimes ?? []);
  const [tags, setTags] = useState<string[]>(existingNote?.tags ?? []);
  const [isPublic, setIsPublic] = useState(existingNote?.isPublic ?? false);

  const [personalNote, setPersonalNote] = useState(existingNote?.personalNote ?? '');
  const [revisitScore, setRevisitScore] = useState<RevisitScore | null>(
    existingNote?.revisitScore ?? null
  );
  const [note, setNote] = useState<FoodNote | undefined>(existingNote);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  /**
   * Adding is a wizard; editing is not. Someone who came back to fix one field
   * should not be walked through screens to reach it.
   *
   * Step 1 is everything that identifies the place — link, name, phân loại,
   * điểm đến — and step 2 is what only a food place has. How you fill the link
   * (paste, GPS, by hand) used to be a screen of its own; it is a switch now.
   * A screen that only routes to another screen is a tap spent on nothing.
   */
  const [step, setStep] = useState<Step>('identify');
  /** Everything the user can see, compared against a fresh fix to catch duplicates. */
  const [knownPlaces, setKnownPlaces] = useState<FoodNote[]>([]);

  // Only the add flow can create a duplicate, so only it pays for the list.
  useEffect(() => {
    if (mode !== 'add') return;
    places.getVisiblePlaces().then(setKnownPlaces).catch(() => setKnownPlaces([]));
  }, [mode]);

  /** Photos hang off a visit, except for an admin, who has to be able to remove a bad one. */
  const showImages = visited || sharedOnly;
  const existingImages = showImages ? (note?.images ?? []) : [];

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
    const trimmedName = identity.placeName.trim();
    if (!trimmedName) {
      toast('Tên quán là bắt buộc.', 'error');
      return;
    }
    if (!sharedOnly && visited && revisitScore === null) {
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
      // Only switching «Đã đến» off here clears what the visit recorded. A place
      // that was already off can still hold a note from a trip, or photos kept
      // when the visit was undone elsewhere; editing it must not erase them.
      const keepsVisitDetails = showImages || existingNote?.status === 'not_visited';
      // Món and bữa go when a place stops being somewhere to eat. A place that
      // was never sorted keeps what it has: nothing here said otherwise.
      const keepsDishes =
        isFood || (existingNote !== undefined && placeGroup(existingNote.categoryId) !== 'food');
      const base: FoodNote = {
        id,
        ownerId: note?.ownerId,
        mapsUrl: identity.mapsUrl.trim() || null,
        placeName: trimmedName,
        categoryId: identity.categoryId,
        locationAlbumId: identity.destinationId,
        status: visited ? 'visited' : 'not_visited',
        personalNote: keepsVisitDetails ? personalNote : '',
        revisitScore: keepsVisitDetails ? revisitScore : null,
        images: keepsVisitDetails ? (note?.images ?? []) : [],
        mealTimes: keepsDishes ? mealTimes : [],
        tags: keepsDishes ? tags : [],
        isPublic,
        lat: identity.coords?.lat ?? null,
        lng: identity.coords?.lng ?? null,
        createdAt: note?.createdAt ?? now,
        updatedAt: now,
      };

      // When switching back to not_visited, delete local blobs before the
      // note is overwritten with images=[] (otherwise they would be orphaned).
      if (!keepsVisitDetails && note) {
        for (const image of note.images) {
          if (image.localImageId) {
            await db.deleteLocalImage(image.localImageId);
          }
        }
      }

      // Save the note locally before any image upload starts.
      await db.saveNote(base);

      if (showImages && newFiles.length > 0) {
        await imageSync.addImagesToNote(id, newFiles, online);
        if (!online) {
          toast('Đã lưu. Ảnh sẽ chờ upload khi có mạng.', 'info');
        }
      }

      // Push the final note (with uploaded images) to the cloud when enabled.
      const finalNote = (await db.getNote(id)) ?? base;
      await places.pushNote(finalNote);

      // The switch and a check-in mean the same thing, so keep them together.
      // Best-effort: the place itself is already saved.
      if (isSupabaseConfigured() && !sharedOnly) {
        const wasVisited = existingNote?.status === 'visited';
        try {
          // Only on the switch being turned on: editing an old place must not
          // date the visit to today.
          if (visited && !wasVisited) await checkins.checkIn(id);
          else if (!visited && wasVisited) await checkins.unCheckIn(id);
        } catch {
          // The place still says «Đã đến»; only the date is missing.
        }
      }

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
    <PlaceIdentityFields
      value={identity}
      onChange={setIdentity}
      isNew={mode === 'add'}
      knownPlaces={knownPlaces}
      onPickNearby={(place) => navigate(`/place/${place.id}`)}
    />
  );

  const detailFields = (
    <>
      {isFood && (
        <PlaceDishFields
          tags={tags}
          onTagsChange={setTags}
          mealTimes={mealTimes}
          onMealTimesChange={setMealTimes}
        />
      )}

      {!sharedOnly && (
        <>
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

          <PublicSwitch checked={isPublic} onChange={setIsPublic} />
        </>
      )}

      {visited && !sharedOnly && (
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
        </>
      )}

      {showImages && (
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

      {/* Hidden, not unmounted, so going back finds the step as it was left. */}
      <div className={cn('space-y-4', step !== 'identify' && 'hidden')}>
        {identityFields}
        <Button
          className="w-full"
          size="lg"
          disabled={!identity.placeName.trim()}
          onClick={() => setStep('details')}
        >
          Tiếp tục
        </Button>
      </div>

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
