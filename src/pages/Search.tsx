import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Clock, Plus, Search as SearchIcon, SearchX, X } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { FilterButton } from '@/components/FilterButton';
import { PlaceCardList, PlaceCardSkeletons } from '@/components/PlaceCardList';
import {
  ActiveFilterChips,
  activeFilters,
  GroupChips,
  useFilterOptions,
  type ActiveFilter,
} from '@/components/PlaceFilterBar';
import { Button } from '@/components/ui/button';
import { Chip, ChipRow } from '@/components/ui/chip';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SelectField } from '@/components/ui/select-field';
import { countByDestination, destinationOptions } from '@/lib/destinations';
import { useAuth } from '@/hooks/useAuth';
import { useDirectory } from '@/hooks/useDirectory';
import { useGoBack } from '@/hooks/useGoBack';
import {
  asksAboutFood,
  matchesFilters,
  NO_FILTERS,
  withGroups,
  type PlaceFilters,
} from '@/lib/placeFilter';
import { isWorthRevisiting, matchesQuery } from '@/lib/placeSearch';
import { placeTypeName } from '@/lib/placeTypes';
import { clearRecentSearches, getRecentSearches, rememberSearch } from '@/lib/recentSearches';
import { TRAVEL_CATEGORY_IDS } from '@/lib/travelCategories';

const SCOPES = { all: 'Mọi địa điểm', saved: 'Muốn đi', revisit: 'Đáng quay lại (≥70%)' } as const;
type Scope = keyof typeof SCOPES;
const isScope = (value: string | null): value is Scope => value !== null && value in SCOPES;

/**
 * One search for the whole directory, laid out as SCR-03 of the prototype:
 * results as you type, and every filter that is on shown where it can be taken
 * off. The state is mirrored to the URL, so coming back from a place lands on
 * the same results.
 */
export function SearchPage() {
  const navigate = useNavigate();
  const goBack = useGoBack('/');
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const directory = useDirectory();
  const { data, failed, reload, summaries, savedIds } = directory;
  const input = useRef<HTMLInputElement>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  // Read once: from here on this screen owns them, and typing never waits for the URL.
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '');
  const [destinationId, setDestinationId] = useState(() => searchParams.get('dest') ?? '');
  const [scope, setScope] = useState<Scope>(() => {
    const value = searchParams.get('scope');
    return isScope(value) ? value : 'all';
  });
  const [filters, setFilters] = useState<PlaceFilters>(() => ({
    groups: TRAVEL_CATEGORY_IDS.filter((id) => searchParams.getAll('group').includes(id)),
    types: searchParams.getAll('type'),
    tags: searchParams.getAll('tag'),
    meals: searchParams.getAll('meal'),
  }));
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => setRecent(getRecentSearches(userId)), [userId]);

  const url = useMemo(() => {
    const next = new URLSearchParams();
    if (query.trim()) next.set('q', query.trim());
    if (destinationId) next.set('dest', destinationId);
    if (scope !== 'all') next.set('scope', scope);
    for (const id of filters.groups) next.append('group', id);
    for (const id of filters.types) next.append('type', id);
    for (const id of filters.tags) next.append('tag', id);
    for (const id of filters.meals) next.append('meal', id);
    return next.toString();
  }, [query, destinationId, scope, filters]);
  useEffect(() => {
    setSearchParams(url, { replace: true });
    // Only our own state drives the URL, never the other way round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const inScope = useMemo(
    () =>
      (data?.places ?? []).filter(
        (p) =>
          (!destinationId || p.locationAlbumId === destinationId) &&
          (scope !== 'saved' || savedIds.has(p.id)) &&
          (scope !== 'revisit' || isWorthRevisiting(p, summaries[p.id]))
      ),
    [data, destinationId, scope, savedIds, summaries]
  );
  // Only destinations with something to find in them.
  const destinations = useMemo(
    () =>
      destinationOptions(data?.destinations ?? [], countByDestination(data?.places ?? []), {
        onlyUsed: true,
      }),
    [data]
  );
  // From the whole directory, so narrowing never hides the chip that is on.
  const options = useFilterOptions(data?.places ?? [], data?.categories ?? [], data?.tags ?? []);
  const results = useMemo(() => {
    if (!data) return [];
    const tagNames = new Map(data.tags.map((t) => [t.id, t.name]));
    const destinationNames = new Map(data.destinations.map((d) => [d.id, d.name]));
    return inScope.filter(
      (p) =>
        matchesFilters(p, filters) &&
        matchesQuery(p, query, {
          destinationName: destinationNames.get(p.locationAlbumId) ?? '',
          categoryName: p.categoryId ? placeTypeName(p.categoryId, data.categories) : '',
          tagNames: p.tags.flatMap((id) => tagNames.get(id) ?? []),
        })
    );
  }, [data, inScope, filters, query]);

  const active: ActiveFilter[] = [
    ...(destinationId
      ? [
          {
            key: 'dest',
            label: data?.destinations.find((d) => d.id === destinationId)?.name ?? 'Điểm đến',
            onRemove: () => setDestinationId(''),
          },
        ]
      : []),
    ...(scope !== 'all'
      ? [{ key: 'scope', label: SCOPES[scope], onRemove: () => setScope('all') }]
      : []),
    ...activeFilters(filters, options, setFilters),
  ];
  const clearFilters = () => {
    setDestinationId('');
    setScope('all');
    setFilters(NO_FILTERS);
  };
  const remember = () => {
    if (query.trim()) setRecent(rememberSearch(userId, query));
  };
  const untouched = !query.trim() && active.length === 0;

  return (
    <div className="space-y-3">
      <h1 className="sr-only">Tìm kiếm</h1>
      <form
        role="search"
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          remember();
          // Puts the phone's keyboard away so the results can be seen.
          input.current?.blur();
        }}
      >
        <Button type="button" size="icon" variant="ghost" aria-label="Quay lại" onClick={goBack}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="relative min-w-0 flex-1">
          <SearchIcon
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            ref={input}
            autoFocus={untouched}
            autoComplete="off"
            enterKeyHint="search"
            className="px-9"
            placeholder="Tên, món, ghi chú của bạn…"
            aria-label="Từ khoá tìm kiếm"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Xoá từ khoá"
              onClick={() => {
                setQuery('');
                input.current?.focus();
              }}
              className="absolute right-0 top-0 flex h-full w-10 items-center justify-center text-muted-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </form>

      <ActiveFilterChips items={active} onClear={clearFilters} />

      <div className="grid grid-cols-2 gap-2.5">
        <SelectField
          title="Điểm đến"
          emptyLabel="Tất cả điểm đến"
          options={destinations}
          value={destinationId}
          onChange={setDestinationId}
          unknownLabel={
            data
              ? (data.destinations.find((d) => d.id === destinationId)?.name ?? 'Điểm đến đã ẩn')
              : 'Đang tải…'
          }
        />
        <Select
          aria-label="Phạm vi"
          value={scope}
          onChange={(e) => isScope(e.target.value) && setScope(e.target.value)}
        >
          {Object.entries(SCOPES).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      <GroupChips
        options={options.groups}
        value={filters.groups}
        onChange={(groups) => setFilters((f) => withGroups(f, groups))}
      />
      {asksAboutFood(filters.groups) && options.tags.length > 0 && (
        <ChipRow aria-label="Lọc theo món">
          {options.tags.map(({ id, label }) => {
            const on = filters.tags.includes(id);
            return (
              <Chip
                key={id}
                active={on}
                onClick={() =>
                  setFilters((f) => ({
                    ...f,
                    tags: on ? f.tags.filter((t) => t !== id) : [...f.tags, id],
                  }))
                }
              >
                {label}
              </Chip>
            );
          })}
        </ChipRow>
      )}

      {untouched && recent.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Tìm gần đây</h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                clearRecentSearches(userId);
                setRecent([]);
              }}
            >
              Xoá
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {recent.map((q) => (
              <Chip key={q} active={false} aria-pressed={undefined} onClick={() => setQuery(q)}>
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="max-w-48 truncate">{q}</span>
              </Chip>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold" aria-live="polite">
            {untouched ? 'Tất cả địa điểm' : 'Kết quả'}
            {data && <span className="tabular"> ({results.length})</span>}
          </h2>
          <FilterButton options={options} filters={filters} onApply={setFilters} />
        </div>
        {failed ? (
          <EmptyState
            icon={SearchX}
            title="Không tải được địa điểm"
            description="Kiểm tra kết nối mạng rồi thử lại."
            action={
              <Button variant="outline" onClick={reload}>
                Thử lại
              </Button>
            }
          />
        ) : !data ? (
          <PlaceCardSkeletons />
        ) : results.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Không tìm thấy địa điểm phù hợp"
            description={
              active.length > 0
                ? 'Thử bỏ bớt bộ lọc, hoặc thêm địa điểm mới từ link Google Maps.'
                : 'Bạn có thể thêm địa điểm mới từ link Google Maps.'
            }
            action={
              <Button onClick={() => navigate('/add')}>
                <Plus className="h-4 w-4" /> Thêm địa điểm mới
              </Button>
            }
          />
        ) : (
          <PlaceCardList directory={directory} places={results} onOpen={remember} />
        )}
      </section>
    </div>
  );
}

/** The two old search addresses, kept for links and history people already have. */
export function OldSearchRedirect() {
  const { id = '' } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const q = searchParams.get('q');
  return (
    <Navigate to={`/search?${new URLSearchParams({ dest: id, ...(q ? { q } : {}) })}`} replace />
  );
}
