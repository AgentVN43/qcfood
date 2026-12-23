import { ReviewDrawer } from '@/components/ReviewDrawer';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useToast } from '@/components/Toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import { useImageSrc } from '@/hooks/useImageSrc';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { cn } from '@/lib/utils';
import { isMarkedVisitedByOwner } from '@/lib/visited';
import * as checkins from '@/services/checkinsService';
import * as favorites from '@/services/favoritesService';
import * as wishlist from '@/services/wishlistService';
import * as trips from '@/services/tripsService';
import * as tripPlaces from '@/features/trips/services/tripPlacesService';
import { groupForSavedPlace } from '@/features/trips/utils/placeFromTrip';
import { AddToTripDrawer } from '@/features/trips/components/AddToTripDrawer';
import { slotsOf, suggestSlot } from '@/lib/dayRhythms';
import * as places from '@/services/placesService';
import * as reviews from '@/services/reviewsService';
import {
  mealTimeLabel,
  type FoodNote,
  type LocationAlbum,
  type NoteImage,
  type Review,
  type Tag,
  type Trip,
} from '@/types';
import {
  Activity,
  ArrowLeft,
  BookImage,
  Bookmark,
  BookmarkCheck,
  Check,
  Footprints,
  Heart,
  MapPinHouse,
  MapPinned,
  MessageSquarePlus,
  Luggage,
  Pencil,
  Star,
  Trash2
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

function HeroSlide({ image, title }: { image: NoteImage; title: string }) {
  const src = useImageSrc(image, 'full');
  return (
    <div className="h-full w-full shrink-0 snap-center">
      {src && <img src={src} alt={title} className="h-full w-full object-cover" />}
    </div>
  );
}

/**
 * Full-bleed hero slider over the place's images (~30% of viewport height).
 * Swipe horizontally (CSS scroll-snap); back / favorite controls, the title
 * and a dots indicator float over the photos.
 */
function PlaceHero({
  images,
  title,
  configured,
  favorited,
  onBack,
  onToggleFavorite,
}: {
  images: NoteImage[];
  title: string;
  configured: boolean;
  favorited: boolean;
  onBack: () => void;
  onToggleFavorite: () => void;
}) {
  const [index, setIndex] = useState(0);
  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };
  return (
    <div className="relative -mx-4 -mt-4 mb-3 h-[30vh] overflow-hidden bg-muted">
      <div
        onScroll={onScroll}
        className="flex h-full snap-x snap-mandatory overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {images.map((img) => (
          <HeroSlide key={img.id} image={img} title={title} />
        ))}
      </div>

      {/* Gradients keep the floating controls and title legible over any photo. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/50 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-12">
        <h1 className="text-2xl font-bold leading-tight text-white drop-shadow-md">{title}</h1>
      </div>
      <button
        type="button"
        aria-label="Quay lại"
        onClick={onBack}
        className="absolute left-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/60"
      >
        <ArrowLeft className="h-5 w-5" />
      </button>
      {configured && (
        <button
          type="button"
          aria-label={favorited ? 'Bỏ yêu thích' : 'Yêu thích'}
          aria-pressed={favorited}
          onClick={onToggleFavorite}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/60"
        >
          <Heart className={favorited ? 'h-5 w-5 fill-accent text-accent' : 'h-5 w-5'} />
        </button>
      )}
      {images.length > 1 && (
        <div className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 gap-1.5">
          {images.map((img, i) => (
            <span
              key={img.id}
              className={cn(
                'h-1.5 w-1.5 rounded-full transition',
                i === index ? 'bg-white' : 'bg-white/40'
              )}
            />
          ))}
        </div>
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
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reviewCount, setReviewCount] = useState(0);
  const [avgRating, setAvgRating] = useState<number | null>(null);
  const [myReview, setMyReview] = useState<Review | undefined>(undefined);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [checkinCount, setCheckinCount] = useState(0);
  const [checkedIn, setCheckedIn] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [favorited, setFavorited] = useState(false);
  const [wanted, setWanted] = useState(false);
  const [tripDrawer, setTripDrawer] = useState(false);
  const [myTrips, setMyTrips] = useState<Trip[]>([]);
  const [tripIdsWithPlace, setTripIdsWithPlace] = useState<Set<string>>(new Set());
  const [loadingTrips, setLoadingTrips] = useState(false);

  const reloadReviews = useCallback(async () => {
    if (!configured) return;
    const [all, mine, count, mineCheckin, fav, want] = await Promise.all([
      reviews.getReviewsByPlace(id),
      reviews.getMyReview(id),
      checkins.getCheckinCount(id),
      checkins.isCheckedIn(id),
      favorites.isFavorite(id),
      wishlist.isWanted(id),
    ]);
    setReviewCount(all.length);
    // Community average of the revisit-score ratings (null ratings excluded).
    const rated = all.filter((r) => r.rating !== null);
    setAvgRating(
      rated.length
        ? Math.round(rated.reduce((sum, r) => sum + (r.rating ?? 0), 0) / rated.length)
        : null
    );
    setMyReview(mine);
    setCheckinCount(count);
    setCheckedIn(mineCheckin);
    setFavorited(fav);
    setWanted(want);
  }, [id, configured]);

  const reload = useCallback(async () => {
    const [found, dests, tags] = await Promise.all([
      places.getNote(id),
      places.getLocationAlbums(),
      places.getTags(),
    ]);
    setNote(found ?? null);
    setDestinations(dests);
    setAllTags(tags);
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
  /** Been here, whichever way it was recorded. */
  const markedByOwner = isMarkedVisitedByOwner(note, user?.id ?? null);
  const visited = checkedIn || markedByOwner;
  const destinationName = destinations.find((d) => d.id === note.locationAlbumId)?.name;
  const hasImages = note.images.length > 0;

  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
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

  const toggleWant = async () => {
    const next = !wanted;
    setWanted(next); // optimistic
    try {
      if (next) await wishlist.addToWishlist(note.id);
      else await wishlist.removeFromWishlist(note.id);
    } catch (error) {
      setWanted(!next); // revert
      toast(error instanceof Error ? error.message : 'Không lưu được "Muốn đi".', 'error');
    }
  };

  /**
   * Trips are fetched when the drawer opens, not with the place: most visits to
   * this screen never add anything to a trip.
   */
  const openTripDrawer = async () => {
    setTripDrawer(true);
    setLoadingTrips(true);
    try {
      const [mine, used] = await Promise.all([
        trips.getMyTrips(),
        tripPlaces.getTripIdsWithPlace(note.id),
      ]);
      setMyTrips(mine);
      setTripIdsWithPlace(used);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không tải được danh sách chuyến.', 'error');
    } finally {
      setLoadingTrips(false);
    }
  };

  const addToTrip = async (tripId: string) => {
    // The trip's own rhythm decides which slot a meal time maps to, so read it
    // from the trip we are adding to rather than assuming the standard four.
    const target = myTrips.find((t) => t.id === tripId);
    const slot = suggestSlot(note.mealTimes, slotsOf(target?.slots));
    await tripPlaces.addTripPlace({
      tripId,
      placeId: note.id,
      status: 'inbox',
      travelCategory: groupForSavedPlace(note),
      title: note.placeName,
      ...(slot ? { timeSlot: slot } : {}),
      ...(note.lat != null && note.lng != null ? { lat: note.lat, lng: note.lng } : {}),
    });
    setTripIdsWithPlace((current) => new Set(current).add(tripId));
    toast('Đã thêm vào hộp gom của chuyến.', 'success');
  };

  const toggleCheckin = async () => {
    if (!online) {
      toast('Cần kết nối mạng để lưu “Đã đến”.', 'error');
      return;
    }
    if (markedByOwner) {
      toast('Bạn đã bật “Đã đến” khi lưu quán này. Muốn bỏ thì bấm Sửa.', 'info');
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
        toast('Đã lưu vào “Đã đến”.', 'success');
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được “Đã đến”.', 'error');
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <div>
      {hasImages ? (
        <PlaceHero
          images={note.images}
          title={note.placeName}
          configured={configured}
          favorited={favorited}
          onBack={goBack}
          onToggleFavorite={() => void toggleFavorite()}
        />
      ) : (
        <ScreenHeader title={note.placeName}>
          {configured && (
            <Button
              size="icon"
              variant="ghost"
              aria-label={favorited ? 'Bỏ yêu thích' : 'Yêu thích'}
              aria-pressed={favorited}
              onClick={() => void toggleFavorite()}
            >
              <Heart className={favorited ? 'h-5 w-5 fill-accent text-accent' : 'h-5 w-5'} />
            </Button>
          )}
        </ScreenHeader>
      )}

      <div className="space-y-3">
        {/* Primary metadata: nơi chốn + điểm quay lại trung bình (cộng đồng) + công khai. */}
        <div className="flex flex-wrap gap-1">
          {destinationName && <Badge><MapPinHouse className="h-4 w-4" />{destinationName}</Badge>}
          {/* Cloud only: aggregate of all reviews. Hidden in local mode. */}
          {configured &&
            (avgRating !== null ? (
              <Badge variant="success"><Activity className="h-4 w-4" />Tỷ lệ quay lại: {avgRating}%</Badge>
            ) : (
              <Badge variant="secondary">Chưa có đánh giá</Badge>
            ))}
          {note.isPublic && <Badge variant="secondary">Công khai</Badge>}
        </div>

        {/* Bữa ăn + thẻ phân loại gộp chung một hàng. */}
        {(note.mealTimes.length > 0 || note.tags.length > 0) && (
          <div className="flex flex-wrap gap-1">
            {note.mealTimes.map((meal) => (
              <Badge key={meal} variant="default">
                {mealTimeLabel(meal)}
              </Badge>
            ))}
            {note.tags.map((tagId) => {
              const tag = allTags.find((t) => t.id === tagId);
              return (
                <Badge key={tagId} variant="secondary">
                  {tag?.name ?? tagId}
                </Badge>
              );
            })}
          </div>
        )}

        {note.mapsUrl && (
          <a
            href={note.mapsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm text-primary underline"
          >
            <MapPinned className="h-4 w-4" /> Mở Google Maps
          </a>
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

            {/* A private place is still somewhere its owner has been. */}
            {(note.isPublic || isOwner) && (
              <Button
                className="w-full"
                variant={visited ? 'secondary' : 'outline'}
                aria-pressed={visited}
                disabled={checkingIn}
                onClick={() => void toggleCheckin()}
              >
                {visited ? <Check className="h-4 w-4" /> : <Footprints className="h-4 w-4" />}
                {visited ? 'Đã đến' : 'Đánh dấu đã đến'}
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
                  <BookImage className="h-4 w-4" />Tất cả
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
              <Button className="w-full" variant="outline" onClick={() => setReviewOpen(true)}>
                <MessageSquarePlus className="h-4 w-4" />
                {myReview ? 'Sửa đánh giá' : 'Đánh giá'}
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">Quán riêng tư — chưa nhận đánh giá.</p>
            )}
          </div>
        )}

        {note.personalNote && (
          <p className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm">{note.personalNote}</p>
        )}

        {isOwner && (
          /* Left-aligned for one-handed (left-thumb) reach; destructive Xoá kept
             furthest from the thumb to avoid accidental taps. */
          <div className="flex justify-start gap-2 border-t border-border pt-3">
            <Button variant="outline" onClick={() => navigate(`/note/${note.id}/edit`)}>
              <Pencil className="h-4 w-4" /> Sửa
            </Button>
            <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-4 w-4" /> Xoá
            </Button>
          </div>
        )}
      </div>

      {/* The two things people come here to do, in reach of a thumb and above
          the nav however long the page gets. */}
      {configured && (
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 -mx-4 mt-4 flex gap-2 border-t border-border/70 bg-surface/95 px-4 py-3 backdrop-blur-lg">
          <Button variant="outline" aria-pressed={wanted} onClick={() => void toggleWant()}>
            {wanted ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
            {wanted ? 'Đã lưu' : 'Muốn đi'}
          </Button>
          <Button className="flex-1" disabled={!online} onClick={() => void openTripDrawer()}>
            <Luggage className="h-4 w-4" />
            Thêm vào chuyến
          </Button>
        </div>
      )}

      {configured && note.isPublic && (
        <ReviewDrawer
          placeId={note.id}
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          existing={myReview}
          onSaved={() => void reloadReviews()}
        />
      )}

      <AddToTripDrawer
        open={tripDrawer}
        onOpenChange={setTripDrawer}
        placeName={note.placeName}
        trips={myTrips}
        tripIdsWithPlace={tripIdsWithPlace}
        loading={loadingTrips}
        onAdd={addToTrip}
        onCreateTrip={() => navigate('/trips/new')}
      />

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
