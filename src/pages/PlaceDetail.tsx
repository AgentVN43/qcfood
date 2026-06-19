import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ExternalLink,
  Footprints,
  Heart,
  MessageSquarePlus,
  Pencil,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { ReviewDrawer } from '@/components/ReviewDrawer';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/hooks/useAuth';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { useLocalPreview } from '@/hooks/useLocalPreview';
import * as places from '@/services/placesService';
import * as imageSync from '@/services/imageSync';
import * as reviews from '@/services/reviewsService';
import * as checkins from '@/services/checkinsService';
import * as favorites from '@/services/favoritesService';
import { getFullUrl } from '@/services/imageUpload';
import { mealTimeLabel, type FoodNote, type LocationAlbum, type NoteImage, type Review } from '@/types';

function GalleryImage({
  image,
  online,
  canRetry,
  onRetry,
}: {
  image: NoteImage;
  online: boolean;
  canRetry: boolean;
  onRetry: () => void;
}) {
  const localPreview = useLocalPreview(
    image.syncStatus !== 'uploaded' ? image.localImageId : undefined
  );
  const src = image.uploaded ? getFullUrl(image.uploaded.url) : localPreview;
  const retryable = canRetry && (image.syncStatus === 'local_pending' || image.syncStatus === 'failed');
  return (
    <div className="space-y-1">
      <div className="aspect-square overflow-hidden rounded-lg border border-border bg-muted">
        {src && <img src={src} alt="Ảnh món ăn" className="h-full w-full object-cover" />}
      </div>
      {image.syncStatus === 'uploaded' && <Badge variant="success">Đã upload</Badge>}
      {image.syncStatus === 'uploading' && <Badge variant="warning">Đang upload…</Badge>}
      {image.syncStatus === 'local_pending' && <Badge variant="warning">Chờ upload</Badge>}
      {image.syncStatus === 'failed' && <Badge variant="destructive">Lỗi upload</Badge>}
      {retryable && (
        <Button size="sm" variant="outline" disabled={!online} onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" /> Thử lại
        </Button>
      )}
    </div>
  );
}

export function PlaceDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, configured } = useAuth();
  const online = useOnlineStatus();

  const [note, setNote] = useState<FoodNote | null | undefined>(undefined);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reviewCount, setReviewCount] = useState(0);
  const [myReview, setMyReview] = useState<Review | undefined>(undefined);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [checkinCount, setCheckinCount] = useState(0);
  const [checkedIn, setCheckedIn] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [favorited, setFavorited] = useState(false);

  const reloadReviews = useCallback(async () => {
    if (!configured) return;
    const [all, mine, count, mineCheckin, fav] = await Promise.all([
      reviews.getReviewsByPlace(id),
      reviews.getMyReview(id),
      checkins.getCheckinCount(id),
      checkins.isCheckedIn(id),
      favorites.isFavorite(id),
    ]);
    setReviewCount(all.length);
    setMyReview(mine);
    setCheckinCount(count);
    setCheckedIn(mineCheckin);
    setFavorited(fav);
  }, [id, configured]);

  const reload = useCallback(async () => {
    const [found, dests] = await Promise.all([places.getNote(id), places.getLocationAlbums()]);
    setNote(found ?? null);
    setDestinations(dests);
    await reloadReviews();
  }, [id, reloadReviews]);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (note === undefined) return <p className="text-sm text-muted-foreground">Đang tải…</p>;
  if (note === null) {
    return (
      <div>
        <ScreenHeader title="Không tìm thấy" />
        <p className="text-sm text-muted-foreground">Quán này không tồn tại hoặc đã bị xoá.</p>
      </div>
    );
  }

  // Local mode (no Supabase) treats every place as the user's own.
  const isOwner = !configured || (note.ownerId ? note.ownerId === user?.id : true);
  const destinationName = destinations.find((d) => d.id === note.locationAlbumId)?.name;

  const handleRetry = async (imageId: string) => {
    if (!online) {
      toast('Bạn đang offline. Hãy thử lại khi có mạng.', 'error');
      return;
    }
    const updated = await imageSync.retryImage(note.id, imageId);
    await places.pushNote(updated);
    setNote(updated);
  };

  const handleDelete = async () => {
    await places.deleteNote(note.id);
    setConfirmDelete(false);
    toast('Đã xoá quán.', 'success');
    navigate('/');
  };

  const toggleFavorite = async () => {
    const next = !favorited;
    setFavorited(next); // optimistic
    try {
      if (next) await favorites.favorite(note.id);
      else await favorites.unfavorite(note.id);
    } catch (error) {
      setFavorited(!next); // revert
      toast(error instanceof Error ? error.message : 'Không lưu được yêu thích.', 'error');
    }
  };

  const toggleCheckin = async () => {
    if (!online) {
      toast('Cần kết nối mạng để check-in.', 'error');
      return;
    }
    setCheckingIn(true);
    try {
      if (checkedIn) {
        await checkins.unCheckIn(note.id);
        setCheckedIn(false);
        setCheckinCount((c) => Math.max(0, c - 1));
      } else {
        await checkins.checkIn(note.id);
        setCheckedIn(true);
        setCheckinCount((c) => c + 1);
        toast('Đã check-in!', 'success');
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không check-in được.', 'error');
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <div>
      <ScreenHeader title={note.placeName}>
        {configured && (
          <Button
            size="icon"
            variant="ghost"
            aria-label={favorited ? 'Bỏ yêu thích' : 'Yêu thích'}
            aria-pressed={favorited}
            onClick={() => void toggleFavorite()}
          >
            <Heart className={favorited ? 'h-5 w-5 fill-red-500 text-red-500' : 'h-5 w-5'} />
          </Button>
        )}
      </ScreenHeader>

      <div className="space-y-3">
        <div className="flex flex-wrap gap-1">
          {destinationName && <Badge>{destinationName}</Badge>}
          {note.status === 'visited' ? (
            <Badge variant="success">Đã đến · {note.revisitScore ?? 0} điểm quay lại</Badge>
          ) : (
            <Badge variant="secondary">Chưa đến</Badge>
          )}
          {note.isPublic && <Badge variant="secondary">Công khai</Badge>}
        </div>

        {note.mealTimes.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {note.mealTimes.map((meal) => (
              <Badge key={meal} variant="default">
                {mealTimeLabel(meal)}
              </Badge>
            ))}
          </div>
        )}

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
          <div className="grid grid-cols-3 gap-2">
            {note.images.map((image) => (
              <GalleryImage
                key={image.id}
                image={image}
                online={online}
                canRetry={isOwner}
                onRetry={() => handleRetry(image.id)}
              />
            ))}
          </div>
        )}

        {isOwner && (
          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <Button variant="outline" onClick={() => navigate(`/note/${note.id}/edit`)}>
              <Pencil className="h-4 w-4" /> Sửa
            </Button>
            <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-4 w-4" /> Xoá
            </Button>
          </div>
        )}

        {/* Check-in + reviews — only meaningful in cloud mode. */}
        {configured && (
          <div className="space-y-3 border-t border-border pt-3">
            <div className="flex items-center gap-4 text-sm">
              <span className="flex items-center gap-1.5">
                <Footprints className="h-4 w-4 text-primary" />
                <strong>{checkinCount}</strong> đã đến
              </span>
              <span className="flex items-center gap-1.5">
                <Star className="h-4 w-4 text-primary" />
                <strong>{reviewCount}</strong> đánh giá
              </span>
            </div>

            {note.isPublic && (
              <Button
                variant={checkedIn ? 'secondary' : 'default'}
                disabled={checkingIn}
                onClick={() => void toggleCheckin()}
              >
                <Footprints className="h-4 w-4" />
                {checkedIn ? 'Đã đến ✓ (bỏ check-in)' : 'Check-in (tôi đã đến)'}
              </Button>
            )}

            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 font-semibold">
                <Star className="h-4 w-4 text-primary" /> Đánh giá ({reviewCount})
              </h2>
              {reviewCount > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => navigate(`/place/${note.id}/reviews`)}
                >
                  Tất cả
                </Button>
              )}
            </div>

            {myReview && (
              <p className="text-xs text-muted-foreground">
                Đánh giá của bạn:{' '}
                {myReview.rating === 0 ? 'Không quay lại' : `Quay lại · ${myReview.rating} điểm`}
              </p>
            )}

            {/* Anyone signed in (incl. the creator) can review a public place. */}
            {note.isPublic ? (
              <Button variant="outline" onClick={() => setReviewOpen(true)}>
                <MessageSquarePlus className="h-4 w-4" />
                {myReview ? 'Sửa đánh giá' : 'Đánh giá'}
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">Quán riêng tư — chưa nhận đánh giá.</p>
            )}
          </div>
        )}
      </div>

      {configured && note.isPublic && (
        <ReviewDrawer
          placeId={note.id}
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          existing={myReview}
          onSaved={() => void reloadReviews()}
        />
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Xoá quán?"
        description={`Xoá "${note.placeName}" và ảnh chờ upload trên máy. Ảnh đã upload lên ImageKit sẽ không bị xoá.`}
        confirmLabel="Xoá"
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
