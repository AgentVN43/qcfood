import { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, MapPin, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { readPhotos, releasePhotos, type ReadPhoto } from '../services/exifReader';
import {
  dayNumberForPhoto,
  matchPhotosToPlaces,
  type MatchTarget,
} from '../utils/photoMatcher';
import type { Feeling, NewMemory } from '../services/memoriesService';

const FEELINGS: { id: Feeling; label: string; className: string }[] = [
  { id: 'revisit', label: 'Đáng quay lại', className: 'bg-success-soft text-success' },
  { id: 'ok', label: 'Bình thường', className: 'bg-surface-subtle text-foreground-soft' },
  { id: 'avoid', label: 'Né', className: 'bg-destructive-soft text-destructive' },
];

export interface PhotoImportDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  startDate: string;
  endDate: string;
  /** Stops the photos can be matched against. */
  targets: MatchTarget[];
  /** Reports how many photos are done so the drawer can show progress. */
  onImport: (items: NewMemory[], onProgress: (done: number) => void) => Promise<void>;
}

/**
 * Photo-to-Trip: pick a batch of photos, EXIF is read in the browser, each one
 * is matched to the nearest stop within 150 m, and the user confirms. Nothing
 * leaves the device until "Nhập" is pressed.
 */
export function PhotoImportDrawer({
  open,
  onOpenChange,
  tripId,
  startDate,
  endDate,
  targets,
  onImport,
}: PhotoImportDrawerProps) {
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [photos, setPhotos] = useState<ReadPhoto[]>([]);
  const [assignments, setAssignments] = useState<Record<string, string | null>>({});
  const [feelings, setFeelings] = useState<Record<string, Feeling | null>>({});
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  // Object URLs are a real leak if we drop them, so release on close/unmount.
  useEffect(() => {
    if (open) return;
    releasePhotos(photos);
    setPhotos([]);
    setAssignments({});
    setFeelings({});
    setProgress(0);
    setError('');
    // photos is intentionally not a dep: this runs when the drawer closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => () => releasePhotos(photos), [photos]);

  const pick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setReading(true);
    setError('');
    try {
      const read = await readPhotos([...files].slice(0, 30));
      releasePhotos(photos);
      setPhotos(read);
      const matches = matchPhotosToPlaces(read, targets);
      setAssignments(Object.fromEntries(matches.map((m) => [m.photoId, m.targetId])));
    } catch {
      setError('Không đọc được ảnh. Thử chọn lại ít ảnh hơn.');
    } finally {
      setReading(false);
    }
  };

  const matched = photos.filter((p) => assignments[p.id]).length;

  const submit = async () => {
    setSaving(true);
    setError('');
    setProgress(0);
    try {
      const items: NewMemory[] = photos.map((photo) => ({
        tripId,
        file: photo.file,
        takenAt: photo.takenAt,
        lat: photo.lat,
        lng: photo.lng,
        tripPlaceId: assignments[photo.id] ?? null,
        feeling: feelings[photo.id] ?? null,
      }));
      await onImport(items, setProgress);
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nhập ảnh thất bại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Nhập ảnh chuyến đi</DrawerTitle>
        </DrawerHeader>

        <div className="space-y-3 overflow-y-auto px-4 pb-2">
          <p className="text-sm text-muted-foreground">
            Ảnh được đọc ngay trên máy bạn: giờ chụp và toạ độ GPS trong ảnh dùng để đoán xem ảnh
            chụp ở điểm nào. Chỉ khi bấm “Nhập” ảnh mới được tải lên.
          </p>

          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(e) => {
              void pick(e.target.files);
              e.target.value = '';
            }}
          />
          <Button
            variant="outline"
            className="w-full"
            disabled={reading || saving}
            onClick={() => fileInput.current?.click()}
          >
            <ImagePlus className="h-4 w-4" />
            {reading ? 'Đang đọc ảnh…' : photos.length > 0 ? 'Chọn lại ảnh' : 'Chọn ảnh'}
          </Button>

          {photos.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {photos.length} ảnh · khớp được {matched} ảnh với điểm trong chuyến
              {photos.length > matched && ` · ${photos.length - matched} ảnh cần bạn chọn`}
            </p>
          )}

          <ul className="space-y-2">
            {photos.map((photo) => {
              const day = dayNumberForPhoto(photo.takenAt, startDate, endDate);
              return (
                <li
                  key={photo.id}
                  className="flex gap-3 rounded-2xl border border-border/70 bg-surface p-2.5"
                >
                  <img
                    src={photo.previewUrl}
                    alt=""
                    className="h-20 w-20 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap gap-1">
                      {day && <Badge variant="outline">Ngày {day}</Badge>}
                      {photo.takenAt && (
                        <Badge variant="outline">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {new Date(photo.takenAt).toLocaleTimeString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </Badge>
                      )}
                      {photo.lat != null ? (
                        <Badge variant="outline">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          có GPS
                        </Badge>
                      ) : (
                        <Badge variant="warning">không có GPS</Badge>
                      )}
                    </div>

                    <label className="sr-only" htmlFor={`target-${photo.id}`}>
                      Điểm cho ảnh này
                    </label>
                    <select
                      id={`target-${photo.id}`}
                      value={assignments[photo.id] ?? ''}
                      onChange={(e) =>
                        setAssignments((a) => ({ ...a, [photo.id]: e.target.value || null }))
                      }
                      className="h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs"
                    >
                      <option value="">Chưa gắn điểm nào</option>
                      {targets.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>

                    <div className="flex flex-wrap gap-1">
                      {FEELINGS.map(({ id, label, className }) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={feelings[photo.id] === id}
                          onClick={() =>
                            setFeelings((f) => ({
                              ...f,
                              [photo.id]: f[photo.id] === id ? null : id,
                            }))
                          }
                          className={cn(
                            'rounded-full px-2.5 py-1 text-[11px] font-medium',
                            feelings[photo.id] === id
                              ? cn(className, 'ring-1 ring-current')
                              : 'bg-surface-subtle text-muted-foreground'
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {saving && photos.length > 0 && (
            <p className="tabular text-xs text-muted-foreground" role="status">
              Đang tải {progress}/{photos.length} ảnh…
            </p>
          )}
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>

        <DrawerFooter>
          <Button disabled={saving || photos.length === 0} onClick={() => void submit()}>
            <Check className="h-4 w-4" />
            {saving ? 'Đang nhập…' : `Nhập ${photos.length || ''} ảnh`}
          </Button>
          <Button variant="ghost" disabled={saving} onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
