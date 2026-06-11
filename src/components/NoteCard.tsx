import { AlertTriangle, Clock, MapPin, Utensils } from 'lucide-react';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { useLocalPreview } from '@/hooks/useLocalPreview';
import { isNoteFailed, isNotePending, type FoodNote } from '@/types';

interface NoteCardProps {
  note: FoodNote;
  categoryName: string;
  locationName: string;
  onOpen: (note: FoodNote) => void;
}

export function NoteCard({ note, categoryName, locationName, onOpen }: NoteCardProps) {
  const firstUploaded = note.images.find((img) => img.syncStatus === 'uploaded');
  const firstLocal = note.images.find((img) => img.syncStatus !== 'uploaded' && img.localImageId);
  const localPreview = useLocalPreview(firstUploaded ? undefined : firstLocal?.localImageId);
  const thumbnail = firstUploaded?.uploaded?.thumbnailUrl ?? localPreview;

  const pending = isNotePending(note);
  const failed = isNoteFailed(note);

  return (
    <button
      type="button"
      onClick={() => onOpen(note)}
      className="flex w-full gap-3 rounded-xl border border-border bg-background p-3 text-left shadow-sm transition-colors hover:bg-muted/50"
      data-testid="note-card"
    >
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
        {thumbnail ? (
          <img src={thumbnail} alt={note.placeName} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <Utensils className="h-7 w-7" />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate font-semibold">{note.placeName}</h3>
          {(pending || failed) && (
            <span
              className={failed ? 'text-destructive' : 'text-amber-500'}
              title={failed ? 'Có ảnh upload lỗi' : 'Có ảnh chờ upload'}
              data-testid={failed ? 'note-failed-indicator' : 'note-pending-indicator'}
            >
              {failed ? <AlertTriangle className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          <Badge variant="default">{categoryName}</Badge>
          <Badge variant="secondary">
            <MapPin className="h-3 w-3" />
            {locationName}
          </Badge>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {note.status === 'visited' ? (
            <Badge variant="success">Đã đến · {note.revisitScore ?? 0} điểm</Badge>
          ) : (
            <Badge variant="secondary">Chưa đến</Badge>
          )}
          <span>{format(note.createdAt, 'dd/MM/yyyy')}</span>
        </div>
      </div>
    </button>
  );
}
