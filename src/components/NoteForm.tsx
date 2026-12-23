import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StepBar } from '@/components/ui/step-bar';
import { SwitchRow } from '@/components/ui/switch-row';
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
import { useGoBack } from '@/hooks/useGoBack';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import * as db from '@/db/database';
import * as imageSync from '@/services/imageSync';
import { uploadImageFromLink } from '@/services/imageUpload';
import * as checkins from '@/services/checkinsService';
import * as places from '@/services/placesService';
import { isSupabaseConfigured } from '@/services/supabase';
import { defaultTypeOf, placeGroup } from '@/lib/placeTypes';
import type { FoodNote, NoteImage, RevisitScore } from '@/types';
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
  const backToPlace = useGoBack(existingNote ? `/place/${existingNote.id}` : '/');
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
  /** Known before the first save: a picture from a link is filed under it. */
  const [placeId] = useState(() => existingNote?.id ?? crypto.randomUUID());
  /** Already copied from a link, but only on the place once it is saved. */
  const [linkedImages, setLinkedImages] = useState<NoteImage[]>([]);
  const [addingLink, setAddingLink] = useState(false);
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

  /** Photos belong to the place, not to a visit: one can come from the web
   *  before anybody has been there. */
  const existingImages = [...(note?.images ?? []), ...linkedImages];

  const handleAddLink = async (link: string) => {
    if (!online) throw new Error('Cần kết nối mạng để lấy ảnh từ link.');
    setAddingLink(true);
    try {
      const uploaded = await uploadImageFromLink(link, placeId);
      const now = Date.now();
      setLinkedImages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          noteId: placeId,
          syncStatus: 'uploaded',
          uploaded,
          createdAt: now,
          updatedAt: now,
        },
      ]);
    } finally {
      setAddingLink(false);
    }
  };

  const handleRemoveExisting = async (imageId: string) => {
    if (linkedImages.some((image) => image.id === imageId)) {
      setLinkedImages((current) => current.filter((image) => image.id !== imageId));
      return;
    }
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
      toast('Hãy nhập tên địa điểm.', 'error');
      return;
    }
    if (!sharedOnly && visited && revisitScore === null) {
      toast('Hãy chọn điểm quay lại cho nơi đã đến.', 'error');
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
      const id = placeId;
      // Only switching «Đã đến» off here clears what the visit recorded. A place
      // that was already off can still hold a note from a trip; editing it must
      // not erase that.
      const keepsVisitDetails =
        visited || sharedOnly || existingNote?.status === 'not_visited';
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
        images: existingImages,
        mealTimes: keepsDishes ? mealTimes : [],
        tags: keepsDishes ? tags : [],
        isPublic,
        lat: identity.coords?.lat ?? null,
        lng: identity.coords?.lng ?? null,
        createdAt: note?.createdAt ?? now,
        updatedAt: now,
      };

      // Save the note locally before any image upload starts.
      await db.saveNote(base);

      if (newFiles.length > 0) {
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

      toast(mode === 'add' ? 'Đã lưu địa điểm mới.' : 'Đã cập nhật địa điểm.', 'success');
      // Editing started from the place's own page.
      if (mode === 'edit') backToPlace();
      else navigate('/');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Có lỗi khi lưu. Thử lại nhé.';
      toast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const dishFields = isFood && (
    <PlaceDishFields
      tags={tags}
      onTagsChange={setTags}
      mealTimes={mealTimes}
      onMealTimesChange={setMealTimes}
    />
  );

  const identityFields = (
    <PlaceIdentityFields
      value={identity}
      onChange={setIdentity}
      isNew={mode === 'add'}
      // Adding asks for these on step two.
      dishFields={mode === 'edit' && dishFields}
      knownPlaces={knownPlaces}
      onPickNearby={(place) => navigate(`/place/${place.id}`)}
    />
  );

  const detailFields = (
    <>
      {mode === 'add' && dishFields}

      {!sharedOnly && (
        <>
          <SwitchRow label="Đã đến" checked={visited} onChange={setVisited} />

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
        onRemoveExisting={handleRemoveExisting}
        onRetry={mode === 'edit' ? handleRetry : undefined}
        onAddLink={handleAddLink}
        addingLink={addingLink}
      />
    </>
  );

  const saveButton = (
    <Button className="w-full" size="lg" disabled={saving || addingLink} onClick={handleSave}>
      <Save className="h-4 w-4" />
      {saving ? 'Đang lưu…' : mode === 'add' ? 'Lưu địa điểm' : 'Cập nhật'}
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
      <StepBar step={step === 'identify' ? 1 : 2} total={2} />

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
