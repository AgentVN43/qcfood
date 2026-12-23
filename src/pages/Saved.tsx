import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Bookmark, Footprints, PenLine, Plus } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { PlaceCardList, PlaceCardSkeletons } from '@/components/PlaceCardList';
import { PlaceThumb } from '@/components/PlaceThumb';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Chip, ChipRow } from '@/components/ui/chip';
import { Tabs } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/useAuth';
import { useDirectory } from '@/hooks/useDirectory';
import { localIso, longDate } from '@/lib/format';
import { placeGroup } from '@/lib/placeTypes';
import { travelCategory } from '@/lib/travelCategories';
import { cn } from '@/lib/utils';
import { isMarkedVisitedBy, type Visit } from '@/lib/visited';
import { isNoteFailed, isNotePending, type FoodNote } from '@/types';

/** «Đã đến»: one card per place, with the reader's own note in full. */
function VisitedCard({
  visit: { place, visitedAt },
  destinationName,
  userId,
  onOpen,
}: {
  visit: Visit;
  destinationName: string;
  userId: string | null;
  onOpen: () => void;
}) {
  const group = travelCategory(placeGroup(place.categoryId));
  const when = visitedAt === null ? null : longDate(localIso(new Date(visitedAt)));
  // The note is always the reader's own; the score on the place is its adder's.
  const score = isMarkedVisitedBy(place, userId) ? place.revisitScore : null;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="block w-full rounded-2xl border border-border/70 bg-surface p-3 text-left shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <span className="flex items-center gap-2.5">
        <PlaceThumb
          place={place}
          fallbackIcon={group.icon}
          fallbackClassName={cn(group.soft, group.text)}
          className="h-[52px] w-[52px]"
        />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-bold">{place.placeName}</span>
          <span className="tabular block truncate text-xs text-muted-foreground">
            {[destinationName, when].filter(Boolean).join(' · ')}
          </span>
          {score !== null && (
            <Badge variant="success" className="mt-1">
              Bạn chấm {score} điểm quay lại
            </Badge>
          )}
        </span>
      </span>
      {place.personalNote && (
        <span className="mt-2 block whitespace-pre-line break-words rounded-lg border-l-[3px] border-primary bg-surface-subtle px-2.5 py-1.5 text-xs text-foreground-soft">
          {place.personalNote}
        </span>
      )}
    </button>
  );
}

type Tab = 'wishlist' | 'visited' | 'mine';

const EMPTY = {
  wishlist: {
    icon: Bookmark,
    title: 'Chưa có nơi nào trong “Muốn đi”',
    description: 'Bấm dấu trang trên một địa điểm để lưu lại cho sau này.',
  },
  visited: {
    icon: Footprints,
    title: 'Chưa đánh dấu nơi nào đã đến',
    description: 'Bấm “Đã đến” ở trang địa điểm hoặc ngay trong lịch trình của chuyến.',
  },
  mine: {
    icon: PenLine,
    title: 'Bạn chưa thêm địa điểm nào',
    description: 'Dán link Google Maps hoặc nhập tay để thêm nơi đầu tiên.',
  },
} as const;

/**
 * «Đã lưu»: the personal side of the notebook — where to go next, where you have
 * been, and what you added. No trip is needed for any of it. Laid out as SCR-14
 * of the prototype, whose third slot (offline packs) this app does not have.
 */
export function SavedPage() {
  const navigate = useNavigate();
  const { configured, user } = useAuth();
  const userId = user?.id ?? null;
  const directory = useDirectory();
  const { data, failed, reload, savedIds } = directory;
  const [searchParams] = useSearchParams();
  const param = searchParams.get('tab');
  const tab: Tab = param === 'visited' || param === 'mine' ? param : 'wishlist';
  /** A destination id, or one of the two upload states under «Mình thêm». */
  const [filter, setFilter] = useState<string | null>(null);

  const destinationName = (id: string) =>
    data?.destinations.find((d) => d.id === id)?.name ?? 'Chưa gán điểm đến';

  const wanted = useMemo(
    // As loaded, not as saved now: un-saving leaves the card there to undo.
    () => (data?.places ?? []).filter((p) => data?.wantedIds.has(p.id) || savedIds.has(p.id)),
    [data, savedIds]
  );
  const savedCount = wanted.filter((p) => savedIds.has(p.id)).length;
  const listed: readonly FoodNote[] =
    tab === 'visited'
      ? (data?.visits.map((v) => v.place) ?? [])
      : tab === 'mine'
        ? (data?.mine ?? [])
        : wanted;

  const matches: Record<string, (place: FoodNote) => boolean> = {
    ...(tab === 'mine' ? { failed: isNoteFailed, pending: isNotePending } : {}),
  };
  for (const d of data?.destinations ?? []) matches[d.id] = (p) => p.locationAlbumId === d.id;
  // Only choices with something behind them: a chip that leads to an empty list
  // is a tap spent on nothing.
  const chips = [
    { id: 'failed', name: 'Upload lỗi' },
    { id: 'pending', name: 'Chờ upload' },
    ...(data?.destinations ?? []),
  ].filter(({ id }) => matches[id] && listed.some(matches[id]!));
  // The tabs hold different places, so one's filter may not fit the next.
  const activeFilter = filter !== null && chips.some((c) => c.id === filter) ? filter : null;
  const matching = activeFilter === null ? () => true : matches[activeFilter]!;

  const body = () => {
    if (!configured && tab !== 'mine') {
      return <EmptyState icon={Bookmark} title="Đăng nhập để xem những nơi bạn đã lưu" />;
    }
    if (failed || (data?.personalFailed && tab !== 'mine')) {
      return (
        <EmptyState
          icon={Bookmark}
          title="Không tải được danh sách đã lưu"
          description="Kiểm tra kết nối mạng rồi thử lại."
          action={
            <Button variant="outline" onClick={reload}>
              Thử lại
            </Button>
          }
        />
      );
    }
    if (!data) return <PlaceCardSkeletons />;
    if (listed.length === 0) {
      return (
        <EmptyState
          {...EMPTY[tab]}
          action={
            <Link
              to={tab === 'mine' ? '/add' : '/'}
              className={buttonVariants({ variant: 'outline' })}
            >
              {tab === 'mine' ? 'Thêm địa điểm' : 'Khám phá địa điểm'}
            </Link>
          }
        />
      );
    }
    return (
      <>
        {(chips.length > 1 || (tab === 'mine' && chips.length > 0)) && (
          <ChipRow aria-label="Lọc danh sách">
            {[{ id: null, name: 'Tất cả' }, ...chips].map(({ id, name }) => (
              <Chip key={id ?? 'all'} active={activeFilter === id} onClick={() => setFilter(id)}>
                {name}
              </Chip>
            ))}
          </ChipRow>
        )}
        {tab === 'visited' ? (
          <ul className="space-y-2.5">
            {data.visits
              .filter((v) => matching(v.place))
              .map((visit) => (
                <li key={visit.place.id}>
                  <VisitedCard
                    visit={visit}
                    destinationName={destinationName(visit.place.locationAlbumId)}
                    userId={userId}
                    onOpen={() => navigate(`/place/${visit.place.id}`)}
                  />
                </li>
              ))}
          </ul>
        ) : (
          <PlaceCardList key={tab} directory={directory} places={listed.filter(matching)} />
        )}
      </>
    );
  };

  const personal = data !== null && !data.personalFailed;
  return (
    <div className="space-y-3.5">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold">Đã lưu</h1>
          <p className="truncate text-xs text-muted-foreground">
            Nơi muốn đi, đã đến và bạn đã thêm
          </p>
        </div>
        <Link
          to="/add"
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0')}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Thêm mới
        </Link>
      </header>
      {/* No icons: three labels with counts only just fit a small phone. */}
      <Tabs
        variant="segmented"
        label="Nhóm địa điểm đã lưu"
        items={[
          { value: 'wishlist', label: 'Muốn đi', ...(personal ? { count: savedCount } : {}) },
          { value: 'visited', label: 'Đã đến', ...(personal ? { count: data.visits.length } : {}) },
          { value: 'mine', label: 'Mình thêm', ...(data ? { count: data.mine.length } : {}) },
        ]}
      />
      {body()}
    </div>
  );
}
