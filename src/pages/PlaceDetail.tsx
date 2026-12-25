import { ReviewDrawer } from '@/components/ReviewDrawer';
import { HERO_BUTTON, PlaceHero } from '@/components/PlaceHero';
import { ReportButton } from '@/components/ReportButton';
import { VisitNote, type VisitNoteProps } from '@/components/VisitNote';
import { LoadFailed } from '@/components/LoadFailed';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useToast } from '@/components/Toast';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { useAuth } from '@/hooks/useAuth';
import { useGoBack } from '@/hooks/useGoBack';
import { useOnReconnect } from '@/hooks/useOnReconnect';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { cn } from '@/lib/utils';
import { placeAccess } from '@/lib/placeAccess';
import { isMarkedVisitedBy } from '@/lib/visited';
import * as checkins from '@/services/checkinsService';
import * as wishlist from '@/services/wishlistService';
import { directionsUrl, openMapsUrl } from '@/features/trips/utils/directions';
import { PlaceTripDrawer } from '@/features/trips/components/PlaceTripDrawer';
import { placeGroup, placeTypeName } from '@/lib/placeTypes';
import * as places from '@/services/placesService';
import { setVisited } from '@/services/visitsService';
import * as reviews from '@/services/reviewsService';
import {
  mealTimeLabel,
  type Category,
  type FoodNote,
  type LocationAlbum,
  type Review,
  type Tag,
} from '@/types';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  ExternalLink,
  Footprints,
  Luggage,
  MapPinHouse,
  MoreHorizontal,
  Navigation,
  Pencil,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

const TILE =
  'flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border border-border bg-surface px-1.5 py-2.5 text-xs font-semibold text-foreground-soft shadow-card transition-transform active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 motion-reduce:active:scale-100';

export function PlaceDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const goBack = useGoBack('/');
  const { toast } = useToast();
  const { user, configured, role } = useAuth();
  const online = useOnlineStatus();

  const [note, setNote] = useState<FoodNote | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [allTags, setAllTags] = useState<Tag[]>([]);
  /** The menu sheet asks in place: a second modal over a closing one is hidden
   *  from screen readers. */
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  /** Until the counts arrive, «chưa có đánh giá» would be a guess. */
  const [communityReady, setCommunityReady] = useState(false);
  const [reviewCount, setReviewCount] = useState(0);
  const [avgRating, setAvgRating] = useState<number | null>(null);
  const [myReview, setMyReview] = useState<Review | undefined>(undefined);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [checkinCount, setCheckinCount] = useState(0);
  const [visitedAt, setVisitedAt] = useState<number | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const [wanted, setWanted] = useState(false);
  const [tripDrawer, setTripDrawer] = useState(false);

  const reloadReviews = useCallback(async () => {
    if (!configured) return;
    // Yours first and on its own: it has a copy to read offline, the rest does not.
    const [myVisit, want] = await Promise.all([
      checkins.getMyVisitDate(id),
      wishlist.isWanted(id),
    ]);
    setVisitedAt(myVisit);
    setWanted(want);
    const [all, mine, count] = await Promise.all([
      reviews.getReviewsByPlace(id),
      reviews.getMyReview(id),
      checkins.getCheckinCount(id),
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
    setCommunityReady(true);
  }, [id, configured]);

  const reload = useCallback(async () => {
    setFailed(false);
    try {
      const [found, dests, tags, cats] = await Promise.all([
        places.getNote(id),
        places.getLocationAlbums(),
        places.getTags(),
        places.getCategories(),
      ]);
      setNote(found ?? null);
      setDestinations(dests);
      setAllTags(tags);
      setCategories(cats);
    } catch {
      setFailed(true);
      return;
    }
    // The place is on screen; without these its cards simply stay away.
    await reloadReviews().catch(() => undefined);
  }, [id, reloadReviews]);

  useEffect(() => {
    void reload();
  }, [reload]);
  useOnReconnect(reload);

  if (note === undefined) {
    return failed ? (
      <div>
        <ScreenHeader title="Địa điểm" />
        <LoadFailed what="địa điểm này" onRetry={() => void reload()} />
      </div>
    ) : (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="-mx-4 -mt-4 h-52 rounded-none" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }
  if (note === null) {
    return (
      <div>
        <ScreenHeader title="Không tìm thấy" />
        <p className="text-sm text-muted-foreground">Địa điểm này không tồn tại hoặc đã bị xoá.</p>
      </div>
    );
  }

  const { isMine: isOwner, canEdit } = placeAccess(note, {
    configured,
    userId: user?.id ?? null,
    role,
  });
  /** Only a public place has anyone to report it to an admin for. */
  const canReport = configured && note.isPublic;
  /** Been here, whichever way it was recorded. */
  const visited = visitedAt !== null || isMarkedVisitedBy(note, user?.id ?? null);
  const destinationName = destinations.find((d) => d.id === note.locationAlbumId)?.name;
  const categoryName = note.categoryId ? placeTypeName(note.categoryId, categories) : null;
  const point = note.lat != null && note.lng != null ? { lat: note.lat, lng: note.lng } : null;
  const mapsHref = openMapsUrl(note.mapsUrl, null, point);
  /** The saved listing has its own directions button, for a place with no coordinates. */
  const directionsHref = (point && directionsUrl(point)) ?? mapsHref;
  const edit = () => navigate(`/note/${note.id}/edit`);
  /** Public or your own; otherwise a trip-mate's, readable because it is in a
   *  trip together, and it goes no further than that trip. */
  const listed = note.isPublic || isOwner;
  const canVisit = configured;
  const canReview = configured && note.isPublic;
  const myScore = isOwner ? note.revisitScore : null;

  const handleDelete = async () => {
    setMenuOpen(false);
    try {
      await places.deleteNote(note.id);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không xoá được địa điểm.', 'error');
      return;
    }
    toast('Đã xoá địa điểm.', 'success');
    navigate('/');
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

  const saveVisit: VisitNoteProps['onSave'] = async (changes) => {
    if (configured && !online) {
      toast('Cần kết nối mạng để lưu ghi chú.', 'error');
      throw new Error('offline');
    }
    try {
      if (changes.note !== note.personalNote) setNote(await places.saveMyNote(note, changes.note));
      if (changes.visitedAt !== undefined) {
        await checkins.setMyVisitDate(note.id, changes.visitedAt);
        setVisitedAt(changes.visitedAt);
        setCheckinCount(await checkins.getCheckinCount(note.id));
      }
      toast('Đã lưu ghi chú.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được ghi chú.', 'error');
      throw error;
    }
  };

  const toggleCheckin = async () => {
    if (!online) {
      toast('Cần kết nối mạng để lưu “Đã đến”.', 'error');
      return;
    }
    setCheckingIn(true);
    try {
      setNote(await setVisited(note, user?.id ?? null, !visited));
      setVisitedAt(await checkins.getMyVisitDate(note.id));
      setCheckinCount(await checkins.getCheckinCount(note.id));
      if (!visited) toast('Đã lưu vào “Đã đến”.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được “Đã đến”.', 'error');
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    // As tall as the space above the nav, so the bar at the end sits on the nav
    // even when there is little to say about the place.
    <div className="-mb-[calc(2.5rem-env(safe-area-inset-bottom))] flex min-h-[calc(100dvh-5.5rem-env(safe-area-inset-bottom))] flex-col">
      <PlaceHero
        images={note.images}
        title={note.placeName}
        isFood={placeGroup(note.categoryId) === 'food'}
        onBack={goBack}
        {...(canEdit ? { onAddPhoto: edit } : {})}
      >
        {canReport && <ReportButton placeId={note.id} className={HERO_BUTTON} />}
        {(mapsHref || canEdit) && (
          <button
            type="button"
            aria-label="Tuỳ chọn khác"
            onClick={() => {
              setConfirmDelete(false);
              setMenuOpen(true);
            }}
            className={HERO_BUTTON}
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>
        )}
      </PlaceHero>

      <div className="relative -mx-4 -mt-6 space-y-3.5 rounded-t-3xl bg-background px-4 pb-4 pt-5">
        <header className="space-y-2">
          <div className="flex flex-wrap gap-1">
            {categoryName && <Badge>{categoryName}</Badge>}
            {destinationName && (
              <Badge variant="secondary">
                <MapPinHouse className="h-4 w-4" />
                {destinationName}
              </Badge>
            )}
            <Badge variant="secondary">{note.isPublic ? 'Công khai' : 'Riêng tư'}</Badge>
          </div>
          <h1 className="break-words text-2xl font-bold leading-tight tracking-tight">
            {note.placeName}
          </h1>
          {(note.mealTimes.length > 0 || note.tags.length > 0) && (
            <p className="text-sm text-muted-foreground">
              {[
                ...note.tags.map((tagId) => allTags.find((t) => t.id === tagId)?.name),
                ...note.mealTimes.map(mealTimeLabel),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </header>

        {(directionsHref || canVisit) && (
          <div className="grid auto-cols-fr grid-flow-col gap-2">
            {directionsHref && (
              <a href={directionsHref} target="_blank" rel="noopener noreferrer" className={TILE}>
                <Navigation className="h-5 w-5 text-primary" aria-hidden="true" />
                Chỉ đường
              </a>
            )}
            {canVisit && (
              <button
                type="button"
                aria-pressed={visited}
                disabled={checkingIn}
                onClick={() => void toggleCheckin()}
                className={cn(TILE, visited && 'border-primary bg-primary-soft text-primary')}
              >
                {visited ? (
                  <Check className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Footprints className="h-5 w-5 text-primary" aria-hidden="true" />
                )}
                Đã đến
              </button>
            )}
            {canReview && (
              <button type="button" onClick={() => setReviewOpen(true)} className={TILE}>
                <Star
                  className={cn('h-5 w-5 text-primary', myReview && 'fill-current')}
                  aria-hidden="true"
                />
                {myReview ? 'Sửa đánh giá' : 'Đánh giá'}
              </button>
            )}
          </div>
        )}

        {/* Yours first: someone coming back to a place is looking for what they
            wrote last time, not for what strangers think of it. */}
        {(visited || note.personalNote || myScore !== null || myReview) && (
          <section className="space-y-2 rounded-2xl border border-primary/30 bg-primary-soft p-3.5">
            <VisitNote
              note={note.personalNote}
              visitedAt={visitedAt}
              hasVisit={configured && visited}
              onSave={saveVisit}
            />
            {(myScore !== null || myReview) && (
              <div className="flex flex-wrap gap-1">
                {myScore !== null && (
                  <Badge variant="success">Bạn chấm {myScore} điểm quay lại</Badge>
                )}
                {myReview && (
                  <Badge variant="secondary">
                    Bạn đã đánh giá
                    {myReview.rating === null
                      ? ''
                      : myReview.rating === 0
                        ? ': không quay lại'
                        : `: ${myReview.rating} điểm`}
                  </Badge>
                )}
              </div>
            )}
          </section>
        )}

        {/* The community's side: one card, one number, one way in. */}
        {canReview && communityReady && (
          <section className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-surface p-3.5 shadow-card">
            {reviewCount === 0 ? (
              <>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold">Chưa có đánh giá cộng đồng</h2>
                  <p className="text-xs text-muted-foreground">
                    {checkinCount > 0 ? `${checkinCount} lượt đến. ` : ''}
                    Chia sẻ cảm nhận đầu tiên nhé!
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="shrink-0"
                  onClick={() => setReviewOpen(true)}
                >
                  Viết ngay
                </Button>
              </>
            ) : (
              <>
                <div className="min-w-0">
                  <h2 className="text-xs font-semibold text-muted-foreground">
                    Đánh giá cộng đồng
                  </h2>
                  {avgRating !== null && (
                    <p className="flex items-center gap-1.5 text-lg font-bold tabular-nums text-primary">
                      <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {avgRating}% muốn quay lại
                    </p>
                  )}
                  <p className="text-xs tabular-nums text-muted-foreground">
                    Từ {reviewCount} đánh giá · {checkinCount} lượt đến
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => navigate(`/place/${note.id}/reviews`)}
                >
                  Xem tất cả
                </Button>
              </>
            )}
          </section>
        )}
        {configured && !note.isPublic && (
          <p className="text-xs text-muted-foreground">
            {isOwner
              ? 'Riêng tư: chỉ bạn xem được, và thành viên của chuyến bạn thêm nó vào.'
              : 'Riêng tư: bạn xem được vì đang đi cùng chuyến với người thêm.'}
          </p>
        )}
      </div>

      {/* The two things people come here to do, in reach of a thumb and above
          the nav however long the page gets. */}
      {configured && listed && (
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 -mx-4 mt-auto flex gap-2 border-t border-border/70 bg-surface/95 px-4 py-3 backdrop-blur-lg">
          <Button variant="outline" aria-pressed={wanted} onClick={() => void toggleWant()}>
            {wanted ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
            {/* One list, named for where you are with the place. */}
            {wanted ? 'Đã lưu' : visited ? 'Muốn quay lại' : 'Muốn đi'}
          </Button>
          <Button className="flex-1" disabled={!online} onClick={() => setTripDrawer(true)}>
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
          onSaved={() => void reloadReviews().catch(() => undefined)}
        />
      )}

      <PlaceTripDrawer place={tripDrawer ? note : null} onClose={() => setTripDrawer(false)} />

      <Drawer open={menuOpen} onOpenChange={setMenuOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{confirmDelete ? 'Xoá địa điểm?' : 'Tuỳ chọn'}</DrawerTitle>
            <DrawerDescription>
              {confirmDelete
                ? `Xoá "${note.placeName}" và ảnh chờ upload trên máy. Ảnh đã upload lên ImageKit sẽ không bị xoá.${
                    note.isPublic
                      ? ' Đánh giá, lượt đến và chỗ của nó trong các chuyến của mọi người cũng mất theo.'
                      : ''
                  }`
                : note.placeName}
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex flex-col gap-2 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            {confirmDelete ? (
              <>
                <Button variant="destructive" onClick={() => void handleDelete()}>
                  Xoá
                </Button>
                <Button variant="outline" onClick={() => setMenuOpen(false)}>
                  Huỷ
                </Button>
              </>
            ) : (
              <>
                {mapsHref && (
                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(buttonVariants({ variant: 'outline' }), 'justify-start')}
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" /> Xem trên Google Maps
                  </a>
                )}
                {canEdit && (
                  <>
                    <Button variant="outline" className="justify-start" onClick={edit}>
                      <Pencil className="h-4 w-4" /> Sửa thông tin
                    </Button>
                    <Button
                      variant="ghost"
                      className="justify-start text-destructive"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 className="h-4 w-4" /> Xoá địa điểm
                    </Button>
                  </>
                )}
              </>
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
