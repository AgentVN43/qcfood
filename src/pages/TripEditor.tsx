import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Save, Trash2, UserMinus } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/Toast';
import { cn } from '@/lib/utils';
import { DAY_RHYTHMS } from '@/lib/dayRhythms';
import { formatAmount, parseAmount } from '@/lib/format';
import * as places from '@/services/placesService';
import * as trips from '@/services/tripsService';
import * as tripMembers from '@/features/trips/services/tripMembersService';
import { MemberPicker, type DraftMember } from '@/features/trips/components/MemberPicker';
import type { LocationAlbum, TripMember, TripMode } from '@/types';

/**
 * Edit a trip: name, destination, dates, mode, budget and who is on it.
 * Creating happens in the wizard at /trips/new, which collects the same fields
 * step by step — this screen is for changing them afterwards.
 */
export function TripEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [name, setName] = useState('');
  const [destinationId, setDestinationId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [mode, setMode] = useState<TripMode>('planned');
  /** The trip's stored slot ids; '' means it still uses the standard four. */
  const [slotKey, setSlotKey] = useState<string>('');
  const [budget, setBudget] = useState('');
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [members, setMembers] = useState<TripMember[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [removing, setRemoving] = useState<TripMember | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const [dests, trip, roster] = await Promise.all([
      places.getLocationAlbums(),
      trips.getTrip(id),
      tripMembers.getTripMembers(id),
    ]);
    setDestinations(dests);
    setMembers(roster);
    if (trip) {
      setName(trip.name);
      setDestinationId(trip.destinationId ?? '');
      setStartDate(trip.startDate);
      setEndDate(trip.endDate);
      setMode(trip.mode);
      setSlotKey(trip.slots.join(','));
      setBudget(trip.budget ? formatAmount(trip.budget) : '');
      // Only the owner may delete the trip or remove people; RLS enforces it too.
      setIsOwner(roster.some((m) => m.role === 'owner' && m.userId === trip.ownerId));
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    if (!id) return;
    setSaving(true);
    try {
      await trips.updateTrip(id, {
        name: name.trim(),
        destinationId: destinationId || null,
        startDate,
        endDate,
        mode,
        slots: slotKey ? slotKey.split(',') : [],
        budget: budget ? parseAmount(budget) : null,
      });
      toast('Đã cập nhật chuyến.', 'success');
      navigate(`/trips/${id}`);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được chuyến.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!id) return;
    await trips.deleteTrip(id);
    setConfirmDelete(false);
    toast('Đã xoá chuyến.', 'success');
    navigate('/trips');
  };

  const addMembers = async (drafts: DraftMember[]) => {
    if (!id) return;
    const latest = drafts[drafts.length - 1];
    if (!latest) return;
    try {
      await tripMembers.addTripMember(id, latest);
      setMembers(await tripMembers.getTripMembers(id));
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không thêm được.', 'error');
    }
  };

  const confirmRemove = async () => {
    if (!removing) return;
    const result = await tripMembers.removeTripMember(removing.id);
    setRemoving(null);
    if (!result.ok) {
      toast(
        result.reason === 'owner'
          ? 'Không thể bỏ chủ chuyến.'
          : 'Người này đang có trong khoản chi — đổi người trả hoặc xoá khoản chi trước.',
        'error'
      );
      return;
    }
    if (id) setMembers(await tripMembers.getTripMembers(id));
    toast('Đã bỏ khỏi chuyến.', 'success');
  };

  return (
    <div className="space-y-4">
      <ScreenHeader title="Sửa chuyến" fallback="/trips" />

      {loading ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : (
        <>
          <div className="space-y-1">
            <label htmlFor="trip-name" className="text-sm font-medium">
              Tên chuyến
            </label>
            <Input
              id="trip-name"
              placeholder="VD: Vũng Tàu cuối tuần"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="trip-dest" className="text-sm font-medium">
              Điểm đến
            </label>
            <select
              id="trip-dest"
              className="flex h-11 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm"
              value={destinationId}
              onChange={(e) => setDestinationId(e.target.value)}
            >
              <option value="">— Chọn điểm đến —</option>
              {destinations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="start" className="text-sm font-medium">
                Ngày đi
              </label>
              <Input
                id="start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="end" className="text-sm font-medium">
                Ngày về
              </label>
              <Input
                id="end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">Chế độ</legend>
            <div className="flex gap-2">
              {(['planned', 'free'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setMode(value)}
                  aria-pressed={mode === value}
                  className={cn(
                    'flex-1 rounded-xl border px-3 py-2 text-sm font-medium',
                    mode === value
                      ? 'border-primary bg-primary-soft text-primary'
                      : 'border-border bg-surface text-muted-foreground'
                  )}
                >
                  {value === 'planned' ? 'Có plan' : 'Đi tự do'}
                </button>
              ))}
            </div>
          </fieldset>

          {mode === 'planned' && (
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">Một ngày chia làm mấy buổi?</legend>
              <p className="text-xs text-muted-foreground">
                Đổi nhịp không xoá điểm đã xếp; điểm thuộc buổi cũ sẽ nằm cuối ngày cho tới khi
                bạn xếp lại.
              </p>
              <div className="grid gap-2 pt-1">
                {DAY_RHYTHMS.map((r) => {
                  const key = r.slots.map((slot) => slot.id).join(',');
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSlotKey(key)}
                      aria-pressed={slotKey === key}
                      className={cn(
                        'rounded-xl border px-3 py-2 text-left',
                        slotKey === key
                          ? 'border-primary bg-primary-soft'
                          : 'border-border bg-surface'
                      )}
                    >
                      <span className="block text-sm font-medium">{r.label}</span>
                      <span className="block text-xs text-muted-foreground">
                        {r.slots.map((slot) => slot.label).join(' · ')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          <div className="space-y-1">
            <label htmlFor="trip-budget" className="text-sm font-medium">
              Ngân sách dự kiến
            </label>
            <Input
              id="trip-budget"
              inputMode="numeric"
              value={budget}
              placeholder="Bỏ trống nếu chưa tính"
              onChange={(e) => {
                const parsed = parseAmount(e.target.value);
                setBudget(parsed ? formatAmount(parsed) : '');
              }}
            />
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-semibold tracking-tight">Thành viên</h2>
            <ul className="space-y-1.5">
              {members.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between rounded-xl bg-surface-subtle px-3 py-2 text-sm"
                >
                  <span>
                    {m.displayName}
                    {m.role === 'owner' && (
                      <span className="ml-1 text-muted-foreground">(chủ chuyến)</span>
                    )}
                    {!m.userId && m.role !== 'owner' && (
                      <span className="ml-1 text-muted-foreground">(khách)</span>
                    )}
                  </span>
                  {isOwner && m.role !== 'owner' && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Bỏ ${m.displayName} khỏi chuyến`}
                      onClick={() => setRemoving(m)}
                    >
                      <UserMinus className="h-4 w-4" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <MemberPicker members={[]} onChange={(drafts) => void addMembers(drafts)} ownerName="" />
          </section>

          <Button className="w-full" size="lg" disabled={saving} onClick={() => void handleSave()}>
            <Save className="h-4 w-4" />
            {saving ? 'Đang lưu…' : 'Cập nhật chuyến'}
          </Button>

          {isOwner && (
            <Button variant="destructive" className="w-full" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-4 w-4" /> Xoá chuyến
            </Button>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Xoá chuyến?"
        description="Xoá chuyến này cùng mọi khoản chi của nó (không xoá quán hay check-in)."
        confirmLabel="Xoá"
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDelete(false)}
      />

      <ConfirmDialog
        open={removing !== null}
        title="Bỏ khỏi chuyến?"
        description={`${removing?.displayName ?? ''} sẽ không còn xem được chuyến này.`}
        confirmLabel="Bỏ"
        onConfirm={() => void confirmRemove()}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
}
