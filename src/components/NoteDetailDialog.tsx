import { ExternalLink, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useLocalPreview } from '@/hooks/useLocalPreview';
import { getFullUrl } from '@/services/imageUpload';
import { isNoteFailed, isNotePending, type FoodNote, type NoteImage } from '@/types';

interface NoteDetailDialogProps {
  note: FoodNote | null;
  categoryName: string;
  locationName: string;
  online: boolean;
  onClose: () => void;
  onDelete: (note: FoodNote) => void;
  onRetryImage: (noteId: string, imageId: string) => void;
}

function GalleryImage({
  image,
  online,
  onRetry,
}: {
  image: NoteImage;
  online: boolean;
  onRetry: () => void;
}) {
  const localPreview = useLocalPreview(
    image.syncStatus !== 'uploaded' ? image.localImageId : undefined
  );
  const src = image.uploaded ? getFullUrl(image.uploaded.url) : localPreview;
  const retryable = image.syncStatus === 'local_pending' || image.syncStatus === 'failed';

  return (
    <div className="space-y-1">
      <div className="aspect-square overflow-hidden rounded-lg border border-border bg-muted">
        {src && <img src={src} alt="Ảnh món ăn" className="h-full w-full object-cover" />}
      </div>
      {image.syncStatus === 'uploaded' && <Badge variant="success">Đã upload</Badge>}
      {image.syncStatus === 'uploading' && <Badge variant="warning">Đang upload…</Badge>}
      {image.syncStatus === 'local_pending' && <Badge variant="warning">Chờ upload</Badge>}
      {image.syncStatus === 'failed' && <Badge variant="destructive">Lỗi upload</Badge>}
      {image.syncStatus === 'failed' && image.lastError && (
        <p className="text-xs text-destructive">{image.lastError}</p>
      )}
      {retryable && (
        <Button size="sm" variant="outline" disabled={!online} onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" /> Thử lại
        </Button>
      )}
    </div>
  );
}

export function NoteDetailDialog({
  note,
  categoryName,
  locationName,
  online,
  onClose,
  onDelete,
  onRetryImage,
}: NoteDetailDialogProps) {
  const navigate = useNavigate();
  if (!note) return null;

  const pending = isNotePending(note);
  const failed = isNoteFailed(note);

  return (
    <Dialog open onClose={onClose} title={note.placeName}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1">
          <Badge>{categoryName}</Badge>
          <Badge variant="secondary">{locationName}</Badge>
          {note.status === 'visited' ? (
            <Badge variant="success">Đã đến · {note.revisitScore ?? 0} điểm quay lại</Badge>
          ) : (
            <Badge variant="secondary">Chưa đến</Badge>
          )}
        </div>

        {note.mapsUrl && (
          <a
            href={note.mapsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm text-primary underline"
          >
            <ExternalLink className="h-4 w-4" /> Mở Google Maps
          </a>
        )}

        {note.personalNote && (
          <p className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm">{note.personalNote}</p>
        )}

        {note.images.length > 0 && (
          <div>
            {(pending || failed) && (
              <p className="mb-1 text-xs text-amber-600">
                Có ảnh chưa upload xong. Bạn có thể bấm “Thử lại” khi online.
              </p>
            )}
            <div className="grid grid-cols-3 gap-2">
              {note.images.map((image) => (
                <GalleryImage
                  key={image.id}
                  image={image}
                  online={online}
                  onRetry={() => onRetryImage(note.id, image.id)}
                />
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button variant="outline" onClick={() => navigate(`/note/${note.id}/edit`)}>
            <Pencil className="h-4 w-4" /> Sửa
          </Button>
          <Button variant="destructive" onClick={() => onDelete(note)}>
            <Trash2 className="h-4 w-4" /> Xoá
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
