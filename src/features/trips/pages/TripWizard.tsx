import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Check, MapPin, Sparkles, Wallet } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateRangePicker, formatTripLength, type DateRange } from '@/components/DateRangePicker';
import { useToast } from '@/components/Toast';
import { cn } from '@/lib/utils';
import { formatAmount, formatVnd, longDate, parseAmount } from '@/lib/format';
import * as places from '@/services/placesService';
import * as trips from '@/services/tripsService';
import * as members from '../services/tripMembersService';
import { getMyProfile } from '@/services/profileService';
import { MemberPicker, type DraftMember } from '../components/MemberPicker';
import { DAY_RHYTHMS, DEFAULT_RHYTHM_ID, rhythmById } from '@/lib/dayRhythms';
import type { LocationAlbum, TripMode } from '@/types';

type Step = 1 | 2 | 3;

const BUDGET_PRESETS = [1_000_000, 3_000_000, 5_000_000, 10_000_000];

/**
 * Create Trip Wizard: destination + dates → mode, budget, people → review.
 * It is a route of its own (not a drawer) because it has more than six fields
 * and people share the link to a half-finished plan.
 */
export function TripWizardPage() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [step, setStep] = useState<Step>(1);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const [range, setRange] = useState<DateRange>({ start: null, end: null });
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [mode, setMode] = useState<TripMode>('planned');
  const [rhythmId, setRhythmId] = useState<string>(DEFAULT_RHYTHM_ID);
  const [budget, setBudget] = useState('');
  const [invited, setInvited] = useState<DraftMember[]>([]);
  const [ownerName, setOwnerName] = useState('Tôi');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      const [list, me] = await Promise.all([places.getLocationAlbums(), getMyProfile()]);
      setDestinations(list);
      if (me) setOwnerName(me.displayName || me.username || 'Tôi');
    })();
  }, []);

  const destination = destinations.find((d) => d.id === destinationId) ?? null;
  const length = formatTripLength(range.start, range.end);

  // Suggest a name from the destination and length until the user types their own.
  const suggestedName = useMemo(() => {
    if (!destination) return '';
    return length ? `${destination.name} ${length}` : destination.name;
  }, [destination, length]);

  useEffect(() => {
    if (!nameTouched) setName(suggestedName);
  }, [suggestedName, nameTouched]);

  const canLeaveStep1 = Boolean(destinationId && range.start && range.end && name.trim());

  const create = async () => {
    if (!range.start || !range.end) return;
    setSaving(true);
    try {
      const tripId = await trips.createTrip(
        {
          name: name.trim(),
          destinationId,
          startDate: range.start,
          endDate: range.end,
          mode,
          // The resolved slot ids, not the rhythm's id: editing a rhythm later
          // must never re-label a plan that already exists.
          slots: rhythmById(rhythmId).slots.map((slot) => slot.id),
          budget: budget ? parseAmount(budget) : null,
        },
        ownerName
      );
      // Members are added one by one: a failure here leaves a usable trip, and
      // the user can retry from the trip's member screen.
      const failed: string[] = [];
      for (const member of invited) {
        try {
          await members.addTripMember(tripId, member);
        } catch {
          failed.push(member.displayName);
        }
      }
      if (failed.length > 0) {
        toast(`Chưa thêm được: ${failed.join(', ')}. Thử lại trong chuyến.`, 'error');
      } else {
        toast('Đã tạo chuyến đi.', 'success');
      }
      navigate(`/trips/${tripId}`, { replace: true });
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không tạo được chuyến.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <ScreenHeader title="Tạo chuyến đi" />

      <ol className="flex items-center gap-2" aria-label={`Bước ${step} trên 3`}>
        {[1, 2, 3].map((n) => (
          <li
            key={n}
            className={cn(
              'h-1 flex-1 rounded-full',
              n <= step ? 'bg-primary' : 'bg-surface-subtle'
            )}
          />
        ))}
      </ol>

      {step === 1 && (
        <div className="space-y-4">
          <section className="space-y-2">
            <h2 className="text-base font-semibold tracking-tight">Đi đâu?</h2>
            <div className="grid grid-cols-2 gap-2">
              {destinations.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDestinationId(d.id)}
                  aria-pressed={destinationId === d.id}
                  className={cn(
                    'relative h-24 overflow-hidden rounded-2xl border text-left',
                    destinationId === d.id
                      ? 'border-primary ring-2 ring-primary'
                      : 'border-border/70'
                  )}
                >
                  {d.imageUrl && (
                    <img
                      src={d.imageUrl}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  )}
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2.5 pb-2 pt-6 text-sm font-semibold text-white">
                    {d.name}
                  </span>
                  {destinationId === d.id && (
                    <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  )}
                </button>
              ))}
            </div>
            {destinations.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Chưa có điểm đến nào. Nhờ quản trị viên thêm trong Cài đặt.
              </p>
            )}
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold tracking-tight">Đi ngày nào?</h2>
            <DateRangePicker value={range} onChange={setRange} />
          </section>

          <section className="space-y-2">
            <label className="text-base font-semibold tracking-tight" htmlFor="trip-name">
              Tên chuyến
            </label>
            <Input
              id="trip-name"
              value={name}
              placeholder="VD: Đà Lạt 3 ngày 2 đêm"
              onChange={(e) => {
                setNameTouched(true);
                setName(e.target.value);
              }}
            />
          </section>

          <Button className="w-full" disabled={!canLeaveStep1} onClick={() => setStep(2)}>
            Tiếp tục
          </Button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <section className="space-y-2">
            <h2 className="text-base font-semibold tracking-tight">Chuyến này kiểu gì?</h2>
            <div className="grid gap-2">
              {(
                [
                  {
                    id: 'planned' as const,
                    title: 'Có plan',
                    desc: 'Gom điểm đến, chốt quán và xếp lịch theo ngày.',
                    icon: CalendarDays,
                  },
                  {
                    id: 'free' as const,
                    title: 'Đi tự do',
                    desc: 'Không xếp lịch — tập trung check-in và chia tiền.',
                    icon: Sparkles,
                  },
                ]
              ).map(({ id, title, desc, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  aria-pressed={mode === id}
                  className={cn(
                    'flex items-start gap-3 rounded-2xl border p-3.5 text-left',
                    mode === id ? 'border-primary bg-primary-soft' : 'border-border/70 bg-surface'
                  )}
                >
                  <Icon
                    className={cn('mt-0.5 h-5 w-5', mode === id ? 'text-primary' : 'text-muted-foreground')}
                    aria-hidden="true"
                  />
                  <span>
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="block text-xs text-muted-foreground">{desc}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          {mode === 'planned' && (
            <section className="space-y-2">
              <h2 className="text-base font-semibold tracking-tight">Một ngày chia làm mấy buổi?</h2>
              <p className="text-xs text-muted-foreground">
                Quyết định các ô trống trong lịch trình. Đổi được sau.
              </p>
              <div className="grid gap-2">
                {DAY_RHYTHMS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRhythmId(r.id)}
                    aria-pressed={rhythmId === r.id}
                    className={cn(
                      'rounded-2xl border p-3.5 text-left',
                      rhythmId === r.id ? 'border-primary bg-primary-soft' : 'border-border/70 bg-surface'
                    )}
                  >
                    <span className="block text-sm font-semibold">{r.label}</span>
                    <span className="block text-xs text-muted-foreground">{r.hint}</span>
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {r.slots.map((slot) => (
                        <span
                          key={slot.id}
                          className="rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-muted-foreground"
                        >
                          {slot.label}
                        </span>
                      ))}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-2">
            <label className="text-base font-semibold tracking-tight" htmlFor="budget">
              Ngân sách dự kiến
            </label>
            <Input
              id="budget"
              inputMode="numeric"
              value={budget}
              placeholder="Bỏ trống nếu chưa tính"
              onChange={(e) => {
                const parsed = parseAmount(e.target.value);
                setBudget(parsed ? formatAmount(parsed) : '');
              }}
            />
            <div className="flex flex-wrap gap-1.5">
              {BUDGET_PRESETS.map((preset) => (
                <Button
                  key={preset}
                  variant="outline"
                  size="sm"
                  onClick={() => setBudget(formatAmount(preset))}
                >
                  {formatAmount(preset)}
                </Button>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold tracking-tight">Đi cùng ai?</h2>
            <MemberPicker members={invited} onChange={setInvited} ownerName={ownerName} />
          </section>

          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1" onClick={() => setStep(1)}>
              Quay lại
            </Button>
            <Button className="flex-1" onClick={() => setStep(3)}>
              Xem lại
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-border/70 bg-surface shadow-card">
            {destination?.imageUrl && (
              <img src={destination.imageUrl} alt="" className="h-36 w-full object-cover" />
            )}
            <div className="space-y-2 p-4">
              <h2 className="text-lg font-bold tracking-tight">{name}</h2>
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                {destination?.name ?? 'Chưa chọn điểm đến'}
              </p>
              <p className="tabular flex items-center gap-1.5 text-sm text-muted-foreground">
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
                {range.start && range.end
                  ? `${longDate(range.start)} – ${longDate(range.end)} · ${length}`
                  : '—'}
              </p>
              <p className="tabular flex items-center gap-1.5 text-sm text-muted-foreground">
                <Wallet className="h-4 w-4" aria-hidden="true" />
                {budget ? formatVnd(parseAmount(budget)) : 'Chưa đặt ngân sách'}
              </p>
              <p className="text-sm text-muted-foreground">
                {mode === 'planned' ? 'Tour có plan' : 'Đi tự do'} ·{' '}
                {invited.length + 1} người
                {mode === 'planned' && ` · nhịp ${rhythmById(rhythmId).label}`}
              </p>
              <ul className="flex flex-wrap gap-1.5 pt-1">
                {[ownerName, ...invited.map((m) => m.displayName)].map((label, i) => (
                  <li
                    key={`${label}-${i}`}
                    className="rounded-full bg-surface-subtle px-2.5 py-1 text-xs"
                  >
                    {label}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1" disabled={saving} onClick={() => setStep(2)}>
              Quay lại
            </Button>
            <Button className="flex-1" disabled={saving} onClick={() => void create()}>
              {saving ? 'Đang tạo…' : 'Tạo chuyến'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
