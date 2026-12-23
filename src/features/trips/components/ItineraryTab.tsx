import { useMemo, useState } from 'react';
import { Check, ChevronDown, Inbox, Map as MapIcon, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/EmptyState';
import { cn } from '@/lib/utils';
import type { FoodNote, TimeSlot, TripMember, TripPlaceItem, VoteValue } from '@/types';
import { InboxItemCard } from './InboxItemCard';
import { ItineraryBoard } from './ItineraryBoard';
import { ClusterMap, type MapPin } from './ClusterMap';
import { suggestDays } from '../utils/geoCluster';
import { isSolo, tallyMemberVotes, voteOutcome } from '../utils/voteOutcome';
import type { DaySlot } from '@/lib/dayRhythms';

export interface ItineraryTabProps {
  items: TripPlaceItem[];
  savedPlaces: FoodNote[];
  dayDates: string[];
  /** The trip has begun, so today's plan matters more than what is undecided. */
  started: boolean;
  /** The roster, so each card can show who has voted. */
  members: TripMember[];
  /** The trip's own day slots, in order. */
  slots: readonly DaySlot[];
  /** Offline: the plan still reads, but nothing can be changed. */
  readOnly?: boolean;
  myUserId: string | null;
  /** Only the trip's owner breaks a tie; see `voteOutcome`. */
  isOwner: boolean;
  /** `day` is null when it was not asked for from a particular day. */
  onAdd: (day: number | null) => void;
  onSaveNote: (item: TripPlaceItem, note: string) => Promise<void>;
  onReorder: (changes: { id: string; sortOrder: number }[]) => void;
  onViewDay?: (day: number | null) => void;
  onVote: (item: TripPlaceItem, vote: VoteValue | null) => void;
  onConfirm: (item: TripPlaceItem) => void;
  /** Promotes everything the group has already agreed on, in one go. */
  onConfirmAgreed: (items: TripPlaceItem[]) => void;
  /** Sends an agreed item back to the inbox, votes intact, so a plan can be redone. */
  onReturnToInbox: (item: TripPlaceItem) => void;
  /** Ids of saved places this person has been to. */
  visitedPlaceIds: ReadonlySet<string>;
  onToggleVisited: (place: FoodNote) => void;
  onOpenPlace: (placeId: string) => void;
  onRemove: (item: TripPlaceItem) => void;
  onMove: (item: TripPlaceItem, dayNumber: number | null, slot: TimeSlot | null) => void;
  onAutoRoute: (assignments: { itemId: string; dayNumber: number }[]) => void;
}

/** Shared Inbox on top, the agreed board (and its map) below. */
export function ItineraryTab({
  items,
  savedPlaces,
  dayDates,
  started,
  members,
  slots,
  readOnly = false,
  myUserId,
  isOwner,
  onAdd,
  onSaveNote,
  onReorder,
  onViewDay,
  onVote,
  onConfirm,
  onConfirmAgreed,
  onReturnToInbox,
  visitedPlaceIds,
  onToggleVisited,
  onOpenPlace,
  onRemove,
  onMove,
  onAutoRoute,
}: ItineraryTabProps) {
  const [showMap, setShowMap] = useState(false);

  // The whole place, not just its name: a row that only gets a string can never
  // show a photo, which is how half the app lost its pictures.
  const placesById = useMemo(
    () => new Map(savedPlaces.map((p) => [p.id, p])),
    [savedPlaces]
  );
  const placeOf = (item: TripPlaceItem) =>
    item.placeId ? placesById.get(item.placeId) : undefined;
  const nameOf = (item: TripPlaceItem) => placeOf(item)?.placeName || item.title || 'Địa điểm';

  const inbox = items.filter((i) => i.status === 'inbox');
  /** The one button promotes exactly these: a real majority, nothing borderline. */
  const agreed = useMemo(
    () =>
      inbox.filter((item) => {
        const { yes, no, eligible } = tallyMemberVotes(members, item.votes);
        return voteOutcome(yes, no, eligible) === 'agreed';
      }),
    [inbox, members]
  );
  /** Nobody else to ask, so the voting wording would be nonsense. */
  const solo = isSolo(members);
  const planned = items.filter((i) => i.status === 'planned');

  /**
   * Folded once the trip has begun and there is a plan to look at: ten undecided
   * places should not stand between someone on the street and today's stops.
   * Decided once, when the tab opens: confirming the first place must not fold
   * the list someone is still working through.
   */
  const [inboxOpen, setInboxOpen] = useState(() => !(started && planned.length > 0));

  const coords = useMemo(
    () =>
      planned
        .filter((i) => i.lat != null && i.lng != null)
        .map((i) => ({ id: i.id, lat: i.lat as number, lng: i.lng as number })),
    [planned]
  );

  const pins: MapPin[] = useMemo(
    () =>
      coords.map((c, index) => {
        const item = planned.find((i) => i.id === c.id)!;
        return {
          id: c.id,
          lat: c.lat,
          lng: c.lng,
          label: nameOf(item),
          travelCategory: item.travelCategory,
          dayNumber: item.dayNumber,
          badge: item.dayNumber ? `N${item.dayNumber}` : String(index + 1),
        };
      }),
    // nameOf closes over placesById, which is memoised with savedPlaces.
    [coords, planned, placesById] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const autoRoute = () => {
    const suggestion = suggestDays(coords, Math.max(1, dayDates.length));
    onAutoRoute(
      suggestion.flatMap(({ dayNumber, items: dayItems }) =>
        dayItems.map((i) => ({ itemId: i.id, dayNumber }))
      )
    );
  };

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title="Hộp gom còn trống"
        description="Dán link Google Maps hoặc chọn quán đã lưu — cả nhóm cùng bỏ phiếu rồi mới chốt vào lịch trình."
        action={
          <Button onClick={() => onAdd(null)} disabled={readOnly}>
            Thêm địa điểm
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      {inbox.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="min-w-0 flex-1">
              <button
                type="button"
                aria-expanded={inboxOpen}
                onClick={() => setInboxOpen(!inboxOpen)}
                className={cn(
                  'flex min-h-11 w-full items-center gap-1.5 rounded-xl text-left text-base font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  !inboxOpen && 'border border-border/70 bg-surface px-3.5 shadow-card'
                )}
              >
                <Inbox className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">
                  Hộp gom ({inbox.length})
                  {!inboxOpen && agreed.length > 0 && (
                    <span className="text-sm font-normal text-muted-foreground">
                      {' '}
                      · {agreed.length} điểm {solo ? 'chờ chốt' : 'đã đồng ý'}
                    </span>
                  )}
                </span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
                    inboxOpen && 'rotate-180'
                  )}
                  aria-hidden="true"
                />
              </button>
            </h3>
            {inboxOpen && (
              <Button variant="ghost" size="sm" disabled={readOnly} onClick={() => onAdd(null)}>
                Thêm
              </Button>
            )}
          </div>
          {inboxOpen && (
            <>
              <p className="text-xs text-muted-foreground">
                {solo
                  ? 'Những nơi đang cân nhắc. Bỏ nơi không muốn đi, rồi chốt phần còn lại.'
                  : 'Ai cũng thêm và bỏ phiếu được. Quá bán số thành viên muốn đi là chốt được; hoà phiếu thì chủ chuyến quyết.'}
              </p>

              {agreed.length > 0 && (
                <Button
                  variant="accent"
                  className="w-full"
                  disabled={readOnly}
                  onClick={() => onConfirmAgreed(agreed)}
                >
                  <Check className="h-4 w-4" />
                  {solo
                    ? `Chốt ${agreed.length} điểm vào lịch trình`
                    : `Chốt ${agreed.length} điểm cả nhóm đã đồng ý`}
                </Button>
              )}
              <div className="space-y-2">
                {inbox.map((item) => (
                  <InboxItemCard
                    key={item.id}
                    item={item}
                    {...(placeOf(item) ? { place: placeOf(item)! } : {})}
                    myUserId={myUserId}
                    members={members}
                    canBreakTie={isOwner}
                    readOnly={readOnly}
                    onVote={(vote) => onVote(item, vote)}
                    onConfirm={() => onConfirm(item)}
                    onRemove={() => onRemove(item)}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold tracking-tight">Lịch trình ({planned.length})</h3>
          <div className="flex gap-1.5">
            <Button
              variant="outline"
              size="sm"
              aria-pressed={showMap}
              className={cn(showMap && 'border-primary text-primary')}
              onClick={() => setShowMap((v) => !v)}
            >
              <MapIcon className="h-3.5 w-3.5" />
              Bản đồ
            </Button>
            {coords.length > 1 && (
              <Button variant="accent" size="sm" disabled={readOnly} onClick={autoRoute}>
                <Sparkles className="h-3.5 w-3.5" />
                Gợi ý xếp ngày
              </Button>
            )}
          </div>
        </div>

        {showMap && <ClusterMap pins={pins} drawRoute />}

        {planned.length === 0 && !solo && (
          <p className="text-xs text-muted-foreground">
            Chưa chốt điểm nào. Bỏ phiếu ở hộp gom, rồi chốt những điểm cả nhóm đã đồng ý.
          </p>
        )}
        <ItineraryBoard
          items={planned}
          place={(placeId) => placesById.get(placeId)}
          dayDates={dayDates}
          slots={slots}
          onMove={onMove}
          onUnschedule={(item) => onMove(item, null, null)}
          onReturnToInbox={onReturnToInbox}
          onRemove={onRemove}
          onSaveNote={onSaveNote}
          onReorder={onReorder}
          onAdd={onAdd}
          {...(onViewDay ? { onViewDay } : {})}
          visitedPlaceIds={visitedPlaceIds}
          onToggleVisited={onToggleVisited}
          onOpenPlace={onOpenPlace}
          readOnly={readOnly}
        />

        {coords.length > 1 && (
          <p className="text-xs text-muted-foreground">
            “Gợi ý xếp ngày” nhóm các điểm gần nhau (trong ~2 km) vào cùng một ngày — chỉ áp dụng
            cho {coords.length} điểm có toạ độ.
          </p>
        )}
      </section>
    </div>
  );
}
