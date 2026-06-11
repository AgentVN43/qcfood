import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { MapsSmartInput } from '@/components/MapsSmartInput';
import { RevisitScoreSelector } from '@/components/RevisitScoreSelector';
import { ImageUploader, MAX_IMAGES } from '@/components/ImageUploader';
import { useToast } from '@/components/Toast';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import * as db from '@/db/database';
import * as imageSync from '@/services/imageSync';
import { DEFAULT_CATEGORY_ID, DEFAULT_LOCATION_ALBUM_ID } from '@/db/schema';
import type { Category, FoodNote, LocationAlbum, RevisitScore } from '@/types';

export interface SharePrefill {
  placeName?: string;
  mapsUrl?: string;
}

interface NoteFormProps {
  mode: 'add' | 'edit';
  existingNote?: FoodNote;
  prefill?: SharePrefill;
}

export function NoteForm({ mode, existingNote, prefill }: NoteFormProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const online = useOnlineStatus();

  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<LocationAlbum[]>([]);

  const [placeName, setPlaceName] = useState(existingNote?.placeName ?? prefill?.placeName ?? '');
  const [mapsUrl, setMapsUrl] = useState(existingNote?.mapsUrl ?? prefill?.mapsUrl ?? '');
  const [categoryId, setCategoryId] = useState(existingNote?.categoryId ?? DEFAULT_CATEGORY_ID);
  const [locationAlbumId, setLocationAlbumId] = useState(
    existingNote?.locationAlbumId ?? DEFAULT_LOCATION_ALBUM_ID
  );
  const [visited, setVisited] = useState(existingNote?.status === 'visited');
  const [personalNote, setPersonalNote] = useState(existingNote?.personalNote ?? '');
  const [revisitScore, setRevisitScore] = useState<RevisitScore | null>(
    existingNote?.revisitScore ?? null
  );
  const [note, setNote] = useState<FoodNote | undefined>(existingNote);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    db.getAllCategories().then(setCategories);
    db.getAllLocationAlbums().then(setLocations);
  }, []);

  const existingImages = visited ? (note?.images ?? []) : [];

  const handleRemoveExisting = async (imageId: string) => {
    if (!note) return;
    const updated = await imageSync.removeImage(note.id, imageId);
    setNote(updated);
  };

  const handleRetry = async (imageId: string) => {
    if (!note) return;
    if (!online) {
      toast('Bạn đang offline. Hãy thử lại khi có mạng.', 'error');
      return;
    }
    const updated = await imageSync.retryImage(note.id, imageId);
    setNote(updated);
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

    setSaving(true);
    try {
      const now = Date.now();
      const id = note?.id ?? crypto.randomUUID();
      const base: FoodNote = {
        id,
        mapsUrl: mapsUrl.trim() ? mapsUrl.trim() : null,
        placeName: trimmedName,
        categoryId,
        locationAlbumId,
        status: visited ? 'visited' : 'not_visited',
        personalNote: visited ? personalNote : '',
        revisitScore: visited ? revisitScore : null,
        images: visited ? (note?.images ?? []) : [],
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

      // Save the note before any image upload starts.
      await db.saveNote(base);

      if (visited && newFiles.length > 0) {
        await imageSync.addImagesToNote(id, newFiles, online);
        if (!online) {
          toast('Đã lưu. Ảnh sẽ chờ upload khi có mạng.', 'info');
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

  return (
    <div className="space-y-4">
      <MapsSmartInput
        value={mapsUrl}
        onChange={setMapsUrl}
        onPlaceNameParsed={(name) => setPlaceName((current) => (current ? current : name))}
      />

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
            className="flex h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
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
            Khu vực
          </label>
          <select
            id="location"
            className="flex h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
            value={locationAlbumId}
            onChange={(event) => setLocationAlbumId(event.target.value)}
          >
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <label className="flex items-center justify-between rounded-lg border border-border p-3">
        <span className="text-sm font-medium">Đã đến</span>
        <input
          type="checkbox"
          role="switch"
          className="h-5 w-9 accent-primary"
          checked={visited}
          onChange={(event) => setVisited(event.target.checked)}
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

      <Button className="w-full" size="lg" disabled={saving} onClick={handleSave}>
        <Save className="h-4 w-4" />
        {saving ? 'Đang lưu…' : mode === 'add' ? 'Lưu quán' : 'Cập nhật'}
      </Button>
    </div>
  );
}
