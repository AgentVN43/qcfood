import { AlertTriangle, Clock, MapPin, UndoDot } from 'lucide-react';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { useLocalPreview } from '@/hooks/useLocalPreview';
import { pickThumbImage } from '@/components/PlaceThumb';
import { placeGroup } from '@/lib/placeTypes';
import { travelCategory } from '@/lib/travelCategories';
import { isNoteFailed, isNotePending, type FoodNote, type RatingSummary } from '@/types';

interface NoteCardProps {
  note: FoodNote;
  categoryName: string;
  locationName: string;
  onOpen: (note: FoodNote) => void;
  layout?: 'row' | 'grid';
  /** Community rating (avg + count). Absent → no rating badge (local mode). */
  ratingSummary?: RatingSummary;
}

export function NoteCard({
  note,
  categoryName,
  locationName,
  onOpen,
  layout = 'row',
  ratingSummary,
}: NoteCardProps) {
  // Same rule as every other list in the app, so one place never shows a photo
  // here and a blank tile there.
  const picked = pickThumbImage(note.images);
  const localPreview = useLocalPreview(picked.localId);
  const thumbnail = picked.uploadedUrl ?? localPreview;

  const GroupIcon = travelCategory(placeGroup(note.categoryId)).icon;
  const pending = isNotePending(note);
  const failed = isNoteFailed(note);

  if (layout === 'grid') {
    return (
      <button
        type="button"
        onClick={() => onOpen(note)}
        className="flex flex-col w-full overflow-hidden rounded-2xl border border-border/70 bg-surface text-left shadow-card transition-transform active:scale-[0.99] motion-reduce:active:scale-100"
        data-testid="note-card"
      >
        <div className="relative aspect-video w-full overflow-hidden bg-muted shrink-0">
          {thumbnail ? (
            <img
              src={thumbnail}
              alt={note.placeName}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              <GroupIcon className="h-8 w-8" />
            </div>
          )}
          {(pending || failed) && (
            <span
              className={`absolute top-2 right-2 rounded-full bg-surface/90 p-1 shadow-sm ${failed ? 'text-destructive' : 'text-warning'
                }`}
              title={failed ? 'Có ảnh upload lỗi' : 'Có ảnh chờ upload'}
              data-testid={failed ? 'note-failed-indicator' : 'note-pending-indicator'}
            >
              {failed ? <AlertTriangle className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
            </span>
          )}
        </div>

        <div className="p-3 flex-1 flex flex-col justify-between space-y-2">
          <div className="space-y-1">
            <h3 className="font-bold line-clamp-1 text-sm text-foreground">{note.placeName}</h3>
            <div className="flex flex-wrap gap-1">
              {note.categoryId && (
                <Badge variant="default" className="text-[10px] px-1.5 py-0">
                  {categoryName}
                </Badge>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground pt-2 border-t border-border/50">
            {ratingSummary && ratingSummary.count > 0 ? (
              <Badge variant="success" className="text-[10px] px-1.5 py-0">
                <UndoDot className="h-4 w-4" /> {ratingSummary.avg}% · {ratingSummary.count}
              </Badge>
            ) : (
              <span />
            )}
            <span className="shrink-0">{format(note.createdAt, 'dd/MM/yyyy')}</span>
          </div>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpen(note)}
      className="flex w-full gap-3 rounded-2xl border border-border/70 bg-surface p-3.5 text-left shadow-card transition-transform active:scale-[0.99] motion-reduce:active:scale-100"
      data-testid="note-card"
    >
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
        {thumbnail ? (
          <img src={thumbnail} alt={note.placeName} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <GroupIcon className="h-7 w-7" />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate font-semibold">{note.placeName}</h3>
          {(pending || failed) && (
            <span
              className={failed ? 'text-destructive' : 'text-warning'}
              title={failed ? 'Có ảnh upload lỗi' : 'Có ảnh chờ upload'}
              data-testid={failed ? 'note-failed-indicator' : 'note-pending-indicator'}
            >
              {failed ? <AlertTriangle className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          {note.categoryId && <Badge variant="default">{categoryName}</Badge>}
          <Badge variant="secondary">
            <MapPin className="h-3 w-3" />
            {locationName}
          </Badge>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {ratingSummary && ratingSummary.count > 0 && (
            <Badge variant="success">
              Điểm quay lại TB: {ratingSummary.avg} · {ratingSummary.count} đánh giá
            </Badge>
          )}
          <span>{format(note.createdAt, 'dd/MM/yyyy')}</span>
        </div>
      </div>
    </button>
  );
}
