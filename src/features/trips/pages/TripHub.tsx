import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CalendarDays, Camera, NotebookPen, Wallet } from 'lucide-react';
import { LoadFailed } from '@/components/LoadFailed';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { useOnReconnect } from '@/hooks/useOnReconnect';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { describeCopy } from '@/services/offlineCopy';
import { Tabs } from '@/components/ui/tabs';
import { useToast } from '@/components/Toast';
import { inDirectory } from '@/lib/placeAccess';
import * as places from '@/services/placesService';
import * as trips from '@/services/tripsService';
import * as tripMembers from '../services/tripMembersService';
import * as tripPlaces from '../services/tripPlacesService';
import * as tripVisits from '../services/tripVisitsService';
import { othersAt, reachedByMe, stopsWithoutExpense } from '../utils/tripVisits';
import { getAuthContext } from '@/services/supabase';
import { slotsOf } from '@/lib/dayRhythms';
import * as expensesService from '@/features/expenses/services/expensesService';
import * as settlementsService from '@/features/expenses/services/settlementsService';
import { ExpensesTab } from '@/features/expenses/components/ExpensesTab';
import {
  computeBalances,
  remainingTransfers,
  type Transfer,
} from '@/features/expenses/utils/splitCalculator';
import { ExpenseFormDrawer, type ExpenseStop } from '@/features/expenses/components/ExpenseFormDrawer';
import { TripHero } from '../components/TripHero';
import { TravelFab } from '../components/TravelFab';
import { QuickAddDrawer } from '../components/QuickAddDrawer';
import { InviteLink } from '../components/InviteLink';
import { MembersDrawer } from '../components/MembersDrawer';
import { NotesTab } from '../components/NotesTab';
import { SummaryCard, TripSummary } from '../components/TripSummary';
import { groupTaste, summarizeTrip, type GroupRating } from '../utils/tripSummary';
import { ItineraryTab } from '../components/ItineraryTab';
import type { StopChange } from '../components/ItineraryItemDrawer';
import { MemoriesTab } from '@/features/memories/components/MemoriesTab';
import { AlbumLink } from '@/features/memories/components/AlbumLink';
import { ShareDrawer } from '@/features/memories/components/ShareDrawer';
import * as memories from '@/features/memories/services/memoriesService';
import * as share from '@/features/memories/services/shareService';
import { ReviewDrawer } from '@/components/ReviewDrawer';
import * as reviews from '@/services/reviewsService';
import * as checkins from '@/services/checkinsService';
import * as wishlist from '@/services/wishlistService';
import { setVisited } from '@/services/visitsService';
import { visitsOf } from '@/lib/visited';
import { isSolo } from '../utils/voteOutcome';
import { datesBetween, todayIso } from '@/lib/format';
import { travelCategory } from '@/lib/travelCategories';
import { cacheAgeLabel, cacheTrip, readCachedTrip } from '../services/tripOffline';
import type {
  FoodNote,
  RatingSummary,
  LocationAlbum,
  TimeSlot,
  Review,
  Trip,
  TripExpense,
  TripMember,
  TripPlaceItem,
  VoteValue,
} from '@/types';

/** `summary` has no tab of its own: a finished trip leads to it with a card. */
type TabValue = 'itinerary' | 'expenses' | 'memories' | 'notes' | 'summary';

const TABS = [
  { value: 'itinerary', label: 'Lịch trình', icon: CalendarDays },
  { value: 'expenses', label: 'Chi tiêu', icon: Wallet },
  { value: 'memories', label: 'Kỷ niệm', icon: Camera },
  { value: 'notes', label: 'Ghi chú', icon: NotebookPen },
];

/**
 * Trip Hub: one trip, four tabs, a context FAB. The open tab lives in the URL so
 * a reload or a shared link lands on the same place; everything else (drawers,
 * the FAB dial) is component state and never touches the server.
 */
export function TripHubPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { toast } = useToast();
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [trip, setTrip] = useState<Trip | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [members, setMembers] = useState<TripMember[]>([]);
  const [expenses, setExpenses] = useState<TripExpense[]>([]);
  const [settlements, setSettlements] = useState<settlementsService.Settlement[]>([]);
  const [allPlaces, setAllPlaces] = useState<FoodNote[]>([]);
  const [ratings, setRatings] = useState<Record<string, RatingSummary>>({});
  const [tagNames, setTagNames] = useState<Record<string, string>>({});
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [tripItems, setTripItems] = useState<TripPlaceItem[]>([]);
  const [tripMemories, setTripMemories] = useState<memories.TripMemory[]>([]);
  const [myUserId, setMyUserId] = useState<string | null>(null);

  /** Set when the expense form was opened from a stop someone has reached. */
  const [expenseStop, setExpenseStop] = useState<ExpenseStop | null>(null);
  const [visits, setVisits] = useState<tripVisits.TripVisit[]>([]);
  const [editingExpense, setEditingExpense] = useState<TripExpense | null>(null);
  const [expenseDrawer, setExpenseDrawer] = useState(false);
  const [quickAdd, setQuickAdd] = useState(false);
  /** Where the add sheet puts things; null leaves the day open. */
  const [addDay, setAddDay] = useState<number | null>(null);
  /** The day the itinerary is showing, once someone has chosen one. */
  const [viewedDay, setViewedDay] = useState<number | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  /** Set when the screen is showing a snapshot instead of live data. */
  const [offlineSince, setOfflineSince] = useState<number | null>(null);
  /** "Muốn đi" of the signed-in user — the notebook layer's signal, read by the
   *  picker so a place you already wanted is not buried among the rest. */
  const [wishlistIds, setWishlistIds] = useState<ReadonlySet<string>>(new Set());
  const [myCheckins, setMyCheckins] = useState<checkins.MyCheckin[]>([]);

  const reload = useCallback(async () => {
    setFailed(false);
    // Paint from the snapshot first: on a weak connection the trip is readable
    // immediately, and if the network never answers it stays readable.
    const cached = await readCachedTrip(id);
    if (cached) {
      setTrip(cached.trip);
      setMembers(cached.members);
      setExpenses(cached.expenses);
      setSettlements(cached.settlements);
      setTripItems(cached.items);
      setVisits(cached.visits);
      setAllPlaces(cached.places);
      setDestinations(cached.destinations);
      setOfflineSince(cached.savedAt);
    }

    try {
      const [
        found,
        roster,
        tripExpenses,
        paid,
        items,
        arrivals,
        photos,
        directory,
        shared,
        dests,
        dishTags,
        wanted,
        visits,
        ctx,
      ] = await Promise.all([
        trips.getTrip(id),
        tripMembers.getTripMembers(id),
        expensesService.getTripExpenses(id),
        settlementsService.getTripSettlements(id),
        tripPlaces.getTripPlaces(id),
        tripVisits.getTripVisits(id),
        memories.getTripMemories(id),
        places.getVisiblePlaces(),
        // Until migration 27 has run there are none; never worth losing the trip for.
        places.getPlacesSharedInTrips().catch((): FoodNote[] => []),
        places.getLocationAlbums(),
        places.getTags(),
        wishlist.getMyWishlistIds(),
        checkins.getMyCheckins(),
        getAuthContext(),
      ]);
      const visible = [...directory, ...shared];
      setTrip(found);
      setMembers(roster);
      setExpenses(tripExpenses);
      setSettlements(paid);
      setTripItems(items);
      setVisits(arrivals);
      setTripMemories(photos);
      setAllPlaces(visible);
      setDestinations(dests);
      setTagNames(Object.fromEntries(dishTags.map((t) => [t.id, t.name])));
      setWishlistIds(wanted);
      setMyCheckins(visits);
      // Ratings need the place ids, so this one query waits for the rest. The
      // picker renders without it and fills the scores in when it lands.
      void reviews
        .getRatingSummaries(visible.map((p) => p.id))
        .then(setRatings)
        .catch(() => setRatings({}));
      setMyUserId(ctx?.userId ?? null);
      setOfflineSince(null);
      if (found) {
        void cacheTrip(id, {
          trip: found,
          members: roster,
          items,
          visits: arrivals,
          expenses: tripExpenses,
          settlements: paid,
          places: visible,
          destinations: dests,
        });
      }
    } catch {
      // No network. Keep whatever the snapshot gave us; only a trip we have
      // never opened before is a dead end, and not one that was deleted.
      if (!cached) setFailed(true);
    }
  }, [id]);

  useEffect(() => {
    void reload();
  }, [reload]);
  useOnReconnect(reload);

  // Answered from the reminder on top of the screen, or by a card here.
  useEffect(
    () =>
      tripVisits.onTripVisitsChanged(() => {
        tripVisits.getTripVisits(id).then(setVisits).catch(() => undefined);
      }),
    [id]
  );

  // A free-and-easy trip opens on expenses; a planned one on the itinerary.
  const defaultTab: TabValue = trip?.mode === 'free' ? 'expenses' : 'itinerary';
  /** Showing a snapshot: every write would fail, so none is offered. */
  const offline = offlineSince !== null;

  // Online the copy is only on screen until the answer comes: say nothing unless
  // that takes long enough to wonder why the buttons are off.
  const copyAge = offlineSince === null ? null : cacheAgeLabel(offlineSince);
  useEffect(() => {
    if (copyAge === null) return;
    const timer = setTimeout(
      () => describeCopy(`bản lưu ${copyAge}. Thêm, sửa và bỏ phiếu tạm khoá.`),
      online ? 3000 : 0
    );
    return () => {
      clearTimeout(timer);
      describeCopy(null);
    };
  }, [copyAge, online]);
  const destinationName = destinations.find((d) => d.id === trip?.destinationId)?.name;
  /** The trip's rhythm: how its days are divided. */
  const slots = useMemo(() => slotsOf(trip?.slots), [trip?.slots]);
  const tab = (searchParams.get('tab') as TabValue | null) ?? defaultTab;

  /** ISO date of each day of the trip, so the board can label them. */
  const dayDates = useMemo(
    // 60 days matches the DB's day_number check.
    () => (trip ? datesBetween(trip.startDate, trip.endDate, 60) : []),
    [trip]
  );

  const visitedPlaceIds = useMemo(
    () => new Set(visitsOf(allPlaces, myCheckins, myUserId).map((v) => v.place.id)),
    [allPlaces, myCheckins, myUserId]
  );

  /** What the add sheet may offer: a mate's private place stays in the trip its
   *  owner brought it to. */
  const pickable = useMemo(
    () => allPlaces.filter((p) => myUserId === null || inDirectory(p, myUserId)),
    [allPlaces, myUserId]
  );

  /** «Đã lưu»: wanted, visited, or added by this person. */
  const mineIds = useMemo(
    () =>
      new Set([
        ...wishlistIds,
        ...visitedPlaceIds,
        ...allPlaces.filter((p) => myUserId === null || p.ownerId === myUserId).map((p) => p.id),
      ]),
    [wishlistIds, visitedPlaceIds, allPlaces, myUserId]
  );

  /** Alone and with a day in mind, there is nothing to put to a vote. */
  const addsDirectly = isSolo(members) && addDay !== null;

  const openQuickAdd = (day: number | null) => {
    setAddDay(day);
    setQuickAdd(true);
  };

  /** The place being reviewed. Kept while the sheet closes, so it does not
   *  blank on its way out. */
  const [review, setReview] = useState<{ placeId: string; mine?: Review } | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const reviewAsked = useRef('');

  /**
   * What this person wrote before is fetched first: a review replaces the
   * earlier one, so an empty form over an existing review would erase it.
   */
  const openReview = async (place: FoodNote, onlyIfNew = false) => {
    reviewAsked.current = place.id;
    const mine = await reviews.getMyReview(place.id);
    if (reviewAsked.current !== place.id || (onlyIfNew && mine)) return;
    setReview({ placeId: place.id, ...(mine ? { mine } : {}) });
    setReviewOpen(true);
  };

  const reachedIds = useMemo(
    () =>
      trip ? reachedByMe(tripItems, visits, myCheckins, trip, myUserId) : new Set<string>(),
    [trip, tripItems, visits, myCheckins, myUserId]
  );
  const pendingStops = useMemo(
    () => stopsWithoutExpense(tripItems, visits, reachedIds, myCheckins, expenses, dayDates),
    [tripItems, visits, reachedIds, myCheckins, expenses, dayDates]
  );

  const ended = !!trip && trip.endDate < todayIso();
  const stats = useMemo(
    () =>
      summarizeTrip({
        dayDates,
        memberCount: members.length,
        budget: trip?.budget ?? null,
        items: tripItems,
        expenses,
        reached: new Set([
          ...reachedIds,
          ...visits.filter((v) => !v.skipped).map((v) => v.tripPlaceId),
        ]),
        skipped: new Set(visits.filter((v) => v.skipped).map((v) => v.tripPlaceId)),
        unpricedCount: pendingStops.length,
      }),
    [dayDates, members, trip?.budget, tripItems, expenses, reachedIds, visits, pendingStops]
  );
  const owedCount = useMemo(
    () =>
      remainingTransfers(
        computeBalances(
          expenses,
          members.map((m) => m.id)
        ),
        settlements
      ).length,
    [expenses, members, settlements]
  );

  /** The group's own reviews, only the summary needs them; null until they load. */
  const [groupRatings, setGroupRatings] = useState<GroupRating[] | null>(null);
  const [reviewsSaved, setReviewsSaved] = useState(0);
  const ratedPlaces = tripItems
    .flatMap((i) => (i.status === 'planned' && i.placeId ? [i.placeId] : []))
    .join();
  const reviewers = members.flatMap((m) => (m.userId ? [m.userId] : [])).join();
  const wantsRatings = tab === 'summary' && !offline;
  useEffect(() => {
    if (!wantsRatings || !ratedPlaces || !reviewers) return;
    let cancelled = false;
    reviews
      .getRatingsBy(ratedPlaces.split(','), reviewers.split(','))
      .then((found) => !cancelled && setGroupRatings(found))
      // The rest of the summary stands without it.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [wantsRatings, ratedPlaces, reviewers, reviewsSaved]);

  const placeName = (placeId: string) => {
    const place = allPlaces.find((p) => p.id === placeId);
    return place ? [place.placeName] : [];
  };
  const taste = groupTaste(groupRatings ?? []);
  const reviewedByMe = new Set(
    groupRatings?.filter((r) => r.reviewerId === myUserId).map((r) => r.placeId)
  );
  const myStops = new Set(tripItems.flatMap((i) => (reachedIds.has(i.id) ? [i.placeId] : [])));
  const toReview =
    groupRatings === null
      ? []
      : allPlaces.filter((p) => p.isPublic && myStops.has(p.id) && !reviewedByMe.has(p.id));

  const skipStop = async (item: TripPlaceItem) => {
    try {
      await tripVisits.markSkipped(item.id);
      setVisits(await tripVisits.getTripVisits(id));
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được.', 'error');
    }
  };

  const toggleReached = async (item: TripPlaceItem, askReview = true) => {
    const arriving = !reachedIds.has(item.id);
    const place = item.placeId ? allPlaces.find((p) => p.id === item.placeId) : undefined;
    // Whatever review was on its way belongs to an earlier tap.
    reviewAsked.current = '';
    try {
      if (arriving) {
        await tripVisits.markArrived(item.id);
        if (place) await setVisited(place, myUserId, true);
      } else {
        const visit = visits.find((v) => v.tripPlaceId === item.id && v.userId === myUserId);
        // Fresh: the reminder on top of the screen may have added one.
        const checkin = (await checkins.getMyCheckins()).find((c) => c.placeId === item.placeId);
        const elsewhere = tripItems.some(
          (i) => i.id !== item.id && i.placeId === item.placeId && reachedIds.has(i.id)
        );
        await tripVisits.clearVisit(item.id);
        // Undo what this tap recorded, not a visit from before the trip.
        if (place && checkin && !elsewhere && checkin.createdAt >= (visit?.createdAt ?? 0)) {
          const updated = await setVisited(place, myUserId, false);
          setAllPlaces((current) => current.map((p) => (p.id === updated.id ? updated : p)));
        }
      }
      setVisits(await tripVisits.getTripVisits(id));
      setMyCheckins(await checkins.getMyCheckins());
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được “Đã đến”.', 'error');
      return;
    }
    if (!arriving) return;
    const priced = item.noExpense || expenses.some((e) => e.tripPlaceId === item.id);
    toast(
      priced ? 'Đã lưu vào “Đã đến”.' : 'Đã đến. Điểm này chờ bạn nhập tiền ở «Chi tiêu».',
      'success'
    );
    // Just been there: the moment to ask. Closing the sheet keeps the visit, and
    // failing to open it is not worth an error, the button is on the card.
    if (askReview && place?.isPublic) await openReview(place, true).catch(() => undefined);
  };

  const skipExpense = async (itemId: string) => {
    try {
      await tripPlaces.updateTripPlace(itemId, { noExpense: true });
      setTripItems((current) =>
        current.map((i) => (i.id === itemId ? { ...i, noExpense: true } : i))
      );
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được.', 'error');
    }
  };

  const spent = useMemo(() => expenses.reduce((sum, e) => sum + e.amount, 0), [expenses]);

  // Every itinerary write refetches: several people edit the same trip, so the
  // server's version is the one worth showing.
  const refreshItems = async () => setTripItems(await tripPlaces.getTripPlaces(id));

  const addItem = async (input: Omit<tripPlaces.NewTripPlace, 'status' | 'dayNumber'>) => {
    const waiting =
      addsDirectly && input.placeId
        ? tripItems.find((i) => i.status === 'inbox' && i.placeId === input.placeId)
        : undefined;
    if (waiting) {
      // Already collected: choosing its day is what confirms it.
      const patch = {
        status: 'planned' as const,
        dayNumber: addDay,
        timeSlot: waiting.timeSlot ?? input.timeSlot ?? null,
      };
      await tripPlaces.updateTripPlace(waiting.id, patch);
      setTripItems((current) => current.map((i) => (i.id === waiting.id ? { ...i, ...patch } : i)));
    } else {
      const created = await tripPlaces.addTripPlace({
        ...input,
        status: addsDirectly ? 'planned' : 'inbox',
        dayNumber: addDay,
      });
      if (created) setTripItems((current) => [...current, created]);
    }
    // It is saved by now, so a failed refetch must not read as a failed add:
    // trying again would put the place in twice.
    await refreshItems().catch(() => undefined);
  };

  /** Everything the edit sheet changes, in one write. */
  const editItem = async (item: TripPlaceItem, change: StopChange): Promise<boolean> => {
    const moved = item.dayNumber !== change.dayNumber || item.timeSlot !== change.timeSlot;
    // Its place in the old order means nothing among its new neighbours.
    const patch = { ...change, ...(moved ? { sortOrder: 0 } : {}) };
    try {
      await tripPlaces.updateTripPlace(item.id, patch);
      setTripItems((current) => current.map((i) => (i.id === item.id ? { ...i, ...patch } : i)));
      toast('Đã cập nhật.', 'success');
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được thay đổi.', 'error');
      return false;
    }
  };

  const reorderItems = async (changes: { id: string; sortOrder: number }[]) => {
    const orderOf = new Map(changes.map((c) => [c.id, c.sortOrder]));
    setTripItems((current) =>
      current.map((i) => ({ ...i, sortOrder: orderOf.get(i.id) ?? i.sortOrder }))
    );
    try {
      for (const { id: itemId, sortOrder } of changes) {
        await tripPlaces.updateTripPlace(itemId, { sortOrder });
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không đổi được thứ tự.', 'error');
      await refreshItems().catch(() => undefined);
    }
  };

  const vote = async (item: TripPlaceItem, value: VoteValue | null) => {
    try {
      await tripPlaces.voteTripPlace(item.id, value);
      await refreshItems();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không ghi được lá phiếu.', 'error');
    }
  };

  const confirmItem = async (item: TripPlaceItem) => {
    try {
      await tripPlaces.updateTripPlace(item.id, { status: 'planned' });
      await refreshItems();
      toast('Đã chốt vào lịch trình.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không chốt được.', 'error');
    }
  };

  /** One tap for everything the group already agreed on. */
  const confirmAgreed = async (list: TripPlaceItem[]) => {
    try {
      for (const item of list) {
        await tripPlaces.updateTripPlace(item.id, { status: 'planned' });
      }
      await refreshItems();
      toast(`Đã chốt ${list.length} điểm vào lịch trình.`, 'success');
    } catch (error) {
      // Some may already be through; the refetch shows exactly how far it got.
      await refreshItems();
      toast(error instanceof Error ? error.message : 'Không chốt được hết.', 'error');
    }
  };

  /**
   * Back to the inbox, day and slot cleared, votes untouched.
   *
   * Confirming used to be one-way: a place on the itinerary could only be
   * deleted, so a plan settled by mistake had to be rebuilt from nothing. The
   * votes stay so the group does not have to decide all over again.
   */
  const returnToInbox = async (item: TripPlaceItem) => {
    try {
      await tripPlaces.updateTripPlace(item.id, {
        status: 'inbox',
        dayNumber: null,
        timeSlot: null,
      });
      await refreshItems();
      toast('Đã trả về hộp gom.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không trả về được.', 'error');
    }
  };

  const removeItem = async (item: TripPlaceItem) => {
    try {
      await tripPlaces.removeTripPlace(item.id);
      await refreshItems();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không xoá được.', 'error');
    }
  };

  const moveItem = async (
    item: TripPlaceItem,
    dayNumber: number | null,
    slot: TimeSlot | null
  ) => {
    // Tapping the day it is already on must not undo an order someone chose.
    if (item.dayNumber === dayNumber && item.timeSlot === slot) return;
    // Optimistic: the selects must feel instant, and a failure refetches anyway.
    setTripItems((current) =>
      current.map((i) =>
        i.id === item.id ? { ...i, dayNumber, timeSlot: slot, sortOrder: 0 } : i
      )
    );
    try {
      // Its place in the old order means nothing among its new neighbours.
      await tripPlaces.updateTripPlace(item.id, { dayNumber, timeSlot: slot, sortOrder: 0 });
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được lịch.', 'error');
      await refreshItems();
    }
  };

  const applyAutoRoute = async (assignments: { itemId: string; dayNumber: number }[]) => {
    try {
      for (const { itemId, dayNumber } of assignments) {
        await tripPlaces.updateTripPlace(itemId, { dayNumber });
      }
      await refreshItems();
      toast('Đã xếp các điểm gần nhau vào cùng ngày.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không xếp được.', 'error');
      await refreshItems();
    }
  };

  const saveText = async (text: { notes: string } | { lessons: string }) => {
    await trips.updateTripText(id, text);
    setTrip((current) => (current ? { ...current, ...text } : current));
  };

  const openExpense = (expense: TripExpense | null, stop: ExpenseStop | null = null) => {
    setEditingExpense(expense);
    setExpenseStop(stop);
    setExpenseDrawer(true);
  };

  /** Name for a stop, used by the photo matcher and the memories grid. */
  const stopLabel = useCallback(
    (tripPlaceId: string) => {
      const item = tripItems.find((i) => i.id === tripPlaceId);
      if (!item) return undefined;
      if (item.placeId) {
        const place = allPlaces.find((p) => p.id === item.placeId);
        if (place) return place.placeName;
      }
      return item.title || travelCategory(item.travelCategory).label;
    },
    [tripItems, allPlaces]
  );

  /** The planned stops, in the shape the share link and text copy expect. */
  const sharedStops = useMemo(
    () =>
      tripItems
        .filter((i) => i.status === 'planned')
        .map((item) => ({
          dayNumber: item.dayNumber,
          timeSlot: item.timeSlot,
          category: item.travelCategory,
          name: stopLabel(item.id) ?? '',
          note: item.note,
          lat: item.lat,
          lng: item.lng,
          mapsUrl: item.sourceUrl,
        })),
    [tripItems, stopLabel]
  );

  const removeMemory = async (memory: memories.TripMemory) => {
    try {
      const cleared = await memories.removeMemory(memory.id);
      setTripMemories((current) => current.filter((m) => m.id !== memory.id));
      toast(
        cleared
          ? 'Đã xoá hẳn ảnh.'
          : 'Đã xoá ảnh. Địa chỉ cũ của ảnh có thể còn mở được một thời gian.',
        'success'
      );
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không xoá được ảnh.', 'error');
    }
  };

  /** Records a transfer someone has actually made, so the debt stops showing. */
  const markSettled = async (transfer: Transfer) => {
    try {
      await settlementsService.addSettlement({
        tripId: id,
        fromMemberId: transfer.fromMemberId,
        toMemberId: transfer.toMemberId,
        amount: transfer.amount,
      });
      setSettlements(await settlementsService.getTripSettlements(id));
      toast('Đã ghi nhận khoản trả.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Không ghi được khoản trả.', 'error');
    }
  };

  const undoSettled = async (settlementId: string) => {
    try {
      await settlementsService.removeSettlement(settlementId);
      setSettlements(await settlementsService.getTripSettlements(id));
      toast('Đã hoàn tác.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Không hoàn tác được.', 'error');
    }
  };

  const toggleShare = async (next: boolean) => {
    const code = await share.setTripSharing(id, next);
    // Turning sharing off must clear the code too, not just the flag: the share
    // drawer decides what to show from shareCode, and the old link is dead.
    setTrip((current) =>
      current ? { ...current, isShared: next, shareCode: next ? code : null } : current
    );
    toast(next ? 'Đã bật chia sẻ.' : 'Đã tắt chia sẻ.', 'success');
  };

  if (trip === undefined) {
    return (
      <div className="space-y-3" aria-busy={!failed}>
        <ScreenHeader title="Chuyến đi" fallback="/trips" />
        {failed ? (
          <LoadFailed what="chuyến này" onRetry={() => void reload()} />
        ) : (
          <>
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-24 w-full" />
          </>
        )}
      </div>
    );
  }
  if (trip === null) {
    return (
      <div>
        <ScreenHeader title="Không tìm thấy" fallback="/trips" />
        <p className="text-sm text-muted-foreground">Chuyến này không tồn tại hoặc đã bị xoá.</p>
      </div>
    );
  }

  const destination = destinations.find((d) => d.id === trip.destinationId);
  const me = members.find((m) => m.userId !== null && m.userId === myUserId);

  return (
    <div className="space-y-4">
      {tab === 'summary' ? (
        <ScreenHeader title="Tổng kết" fallback={`/trips/${trip.id}`} />
      ) : (
        <>
          <TripHero
            trip={trip}
            members={members}
            spent={spent}
            {...(destination?.name ? { destinationName: destination.name } : {})}
            {...(destination?.imageUrl ? { imageUrl: destination.imageUrl } : {})}
            onShare={() => setShareOpen(true)}
            onMembers={() => setMembersOpen(true)}
          />

          {/* Flush with the hero, as one block. */}
          <Tabs
            items={TABS.map((t) =>
              t.value === 'expenses' && pendingStops.length > 0
                ? { ...t, alert: `${pendingStops.length} điểm chưa nhập tiền` }
                : t
            )}
            className="!mt-0"
          />
        </>
      )}

      {ended && tab === defaultTab && (
        <SummaryCard
          openCount={
            (pendingStops.length > 0 ? 1 : 0) +
            (stats.undecided.length > 0 ? 1 : 0) +
            (owedCount > 0 ? 1 : 0)
          }
        />
      )}

      {tab === 'summary' && (
        <TripSummary
          stats={stats}
          budget={trip.budget}
          owedCount={owedCount}
          toReview={toReview}
          loved={taste.loved.flatMap(placeName)}
          avoid={taste.avoid.flatMap(placeName)}
          nameOf={(item) => stopLabel(item.id) ?? ''}
          onArrived={(item) => void toggleReached(item, false)}
          onSkipped={(item) => void skipStop(item)}
          onReview={(place) => {
            openReview(place).catch(() =>
              toast('Không mở được đánh giá. Kiểm tra mạng rồi thử lại.', 'error')
            );
          }}
          readOnly={offline}
        >
          <NotesTab
            key={trip.id}
            tripId={trip.id}
            kind="lessons"
            notes={trip.lessons ?? ''}
            readOnly={offline}
            onSave={(lessons) => saveText({ lessons })}
          />
        </TripSummary>
      )}

      {tab === 'itinerary' && (
        <ItineraryTab
          items={tripItems}
          savedPlaces={allPlaces}
          dayDates={dayDates}
          started={trip.startDate <= todayIso()}
          members={members}
          myUserId={myUserId}
          isOwner={myUserId !== null && myUserId === trip.ownerId}
          onAdd={openQuickAdd}
          onViewDay={setViewedDay}
          onEdit={editItem}
          onReorder={(changes) => void reorderItems(changes)}
          slots={slots}
          readOnly={offline}
          onVote={(item, value) => void vote(item, value)}
          onConfirmAgreed={(list) => void confirmAgreed(list)}
          onReturnToInbox={(item) => void returnToInbox(item)}
          onConfirm={(item) => void confirmItem(item)}
          reachedIds={reachedIds}
          onToggleReached={(item) => void toggleReached(item)}
          othersAt={(itemId) => othersAt(itemId, visits, members, myUserId)}
          onReview={(place) => {
            openReview(place).catch(() =>
              toast('Không mở được đánh giá. Kiểm tra mạng rồi thử lại.', 'error')
            );
          }}
          onOpenPlace={(placeId) => navigate(`/place/${placeId}`)}
          onRemove={(item) => void removeItem(item)}
          onMove={(item, day, slot) => void moveItem(item, day, slot)}
          onAutoRoute={(assignments) => void applyAutoRoute(assignments)}
        />
      )}

      {tab === 'expenses' && (
        <ExpensesTab
          expenses={expenses}
          members={members}
          budget={trip.budget}
          dayCount={Math.max(1, dayDates.length)}
          settlements={settlements}
          pending={pendingStops.map(({ item, date }) => ({
            id: item.id,
            name: stopLabel(item.id) ?? '',
            category: item.travelCategory,
            date,
          }))}
          onFill={(stop) => openExpense(null, stop)}
          onNoExpense={(stop) => void skipExpense(stop.id)}
          readOnly={offline}
          onAdd={() => openExpense(null)}
          onEdit={(expense) => openExpense(expense)}
          onSettle={(transfer) => void markSettled(transfer)}
          onUndoSettlement={(settlementId) => void undoSettled(settlementId)}
          onMembers={() => setMembersOpen(true)}
        />
      )}

      {tab === 'memories' && (
        <div className="space-y-6">
          <AlbumLink key={trip.id} tripId={trip.id} readOnly={offline} />
          {tripMemories.length > 0 && (
            <MemoriesTab
              memories={tripMemories}
              dayDates={dayDates}
              stopName={stopLabel}
              onRemove={(memory) => void removeMemory(memory)}
              readOnly={offline}
            />
          )}
        </div>
      )}

      {tab === 'notes' && (
        <NotesTab
          key={trip.id}
          tripId={trip.id}
          notes={trip.notes ?? ''}
          readOnly={offline}
          onSave={(notes) => saveText({ notes })}
        />
      )}

      {/* The button follows the open tab; the others have nothing to add. */}
      {tab === 'expenses' && (
        <TravelFab
          key="expenses"
          label="Thêm khoản chi"
          onPress={() => openExpense(null)}
          disabled={offline}
        />
      )}
      {tab === 'itinerary' && (
        <TravelFab
          key="itinerary"
          label="Thêm địa điểm"
          onPress={() => openQuickAdd(viewedDay)}
          disabled={offline}
        />
      )}

      {review && (
        <ReviewDrawer
          placeId={review.placeId}
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          {...(review.mine ? { existing: review.mine } : {})}
          onSaved={() => setReviewsSaved((n) => n + 1)}
        />
      )}

      <QuickAddDrawer
        open={quickAdd}
        onOpenChange={setQuickAdd}
        tripId={trip.id}
        savedPlaces={pickable}
        ratings={ratings}
        tagNames={tagNames}
        wishlistIds={wishlistIds}
        onPlaceCreated={(place) => 
          setAllPlaces((current) => [place, ...current.filter((p) => p.id !== place.id)])
        }
        destinationId={trip.destinationId}
        slots={slots}
        {...(destinationName ? { destinationName } : {})}
        usedPlaceIds={tripItems
          .filter((i) =>
            // Straight onto a day, only that day counts: the same café on two
            // mornings is a plan, and one still in the inbox just moves over.
            addsDirectly
              ? i.status === 'planned' && i.dayNumber === addDay
              : i.status === 'inbox'
          )
          .flatMap((i) => (i.placeId ? [i.placeId] : []))}
        mineIds={mineIds}
        day={addDay}
        onDayChange={setAddDay}
        dayCount={Math.max(1, dayDates.length)}
        direct={isSolo(members)}
        onAdd={addItem}
      />

      <MembersDrawer
        open={membersOpen}
        onOpenChange={setMembersOpen}
        members={members}
        isOwner={myUserId !== null && myUserId === trip.ownerId}
        inviteLink={
          <InviteLink
            tripId={trip.id}
            tripName={trip.name}
            isOwner={myUserId !== null && myUserId === trip.ownerId}
          />
        }
        {...(me && me.role !== 'owner'
          ? {
              onLeave: async () => {
                const result = await tripMembers.removeTripMember(me.id);
                if (!result.ok) {
                  throw new Error(
                    'Bạn đang có tên trong một khoản chi. Nhờ nhóm bỏ tên bạn khỏi khoản đó trước.'
                  );
                }
                toast('Đã rời chuyến.', 'success');
                navigate('/trips', { replace: true });
              },
            }
          : {})}
        disabled={offline}
        onAdd={async (draft) => {
          await tripMembers.addTripMember(trip.id, draft);
          setMembers(await tripMembers.getTripMembers(trip.id));
        }}
        onRemove={async (member) => {
          const result = await tripMembers.removeTripMember(member.id);
          if (!result.ok) {
            throw new Error(
              result.reason === 'owner'
                ? 'Không xoá được chủ chuyến.'
                : 'Người này đã trả tiền cho một khoản chi — xoá hoặc đổi người trả khoản đó trước.'
            );
          }
          setMembers(await tripMembers.getTripMembers(trip.id));
        }}
      />

      <ShareDrawer
        open={shareOpen}
        onOpenChange={setShareOpen}
        tripName={trip.name}
        startDate={trip.startDate}
        endDate={trip.endDate}
        stops={sharedStops}
        shareCode={trip.shareCode ?? null}
        isOwner={myUserId !== null && myUserId === trip.ownerId && !offline}
        onToggleShare={toggleShare}
      />

      <ExpenseFormDrawer
        open={expenseDrawer}
        onOpenChange={setExpenseDrawer}
        tripId={trip.id}
        members={members}
        myUserId={myUserId}
        expense={editingExpense}
        stop={expenseStop}
        onSave={async (input) => {
          await expensesService.saveExpense(input);
          setExpenses(await expensesService.getTripExpenses(trip.id));
          toast('Đã lưu khoản chi.', 'success');
        }}
        onDelete={async (expenseId) => {
          await expensesService.deleteExpense(expenseId);
          setExpenses(await expensesService.getTripExpenses(trip.id));
          toast('Đã xoá khoản chi.', 'success');
        }}
      />
    </div>
  );
}
