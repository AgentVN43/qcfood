import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Save, Trash2 } from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/Toast';
import * as places from '@/services/placesService';
import * as trips from '@/services/tripsService';
import type { LocationAlbum } from '@/types';

/**
 * Create or edit a trip's metadata: destination, date range, name. Places are
 * added later from the "Muốn đi" tab, not here.
 */
export function TripEditorPage() {
  const { id } = useParams<{ id: string }>();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const { toast } = useToast();

  const today = format(new Date(), 'yyyy-MM-dd');
  const [name, setName] = useState('');
  const [destinationId, setDestinationId] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [destinations, setDestinations] = useState<LocationAlbum[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    const [dests, myTrips] = await Promise.all([
      places.getLocationAlbums(),
      editing ? trips.getMyTrips() : Promise.resolve([]),
    ]);
    setDestinations(dests);
    const trip = editing ? myTrips.find((t) => t.id === id) : undefined;
    if (trip) {
      setName(trip.name);
      setDestinationId(trip.destinationId ?? '');
      setStartDate(trip.startDate);
      setEndDate(trip.endDate);
    }
    setLoading(false);
  }, [editing, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    if (endDate < startDate) {
      toast('Ngày về phải bằng hoặc sau ngày đi.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        destinationId: destinationId || null,
        startDate,
        endDate,
      };
      if (editing && id) await trips.updateTrip(id, payload);
      else await trips.createTrip(payload);
      toast(editing ? 'Đã cập nhật chuyến.' : 'Đã tạo chuyến.', 'success');
      navigate('/trips');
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

  return (
    <div className="space-y-4">
      <ScreenHeader title={editing ? 'Sửa chuyến' : 'Tạo chuyến'} fallback="/trips" />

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
              className="flex h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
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
              <Input id="start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="end" className="text-sm font-medium">
                Ngày về
              </label>
              <Input id="end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Thêm quán cho chuyến từ tab “Muốn đi” sau khi tạo.
          </p>

          <Button className="w-full" size="lg" disabled={saving} onClick={() => void handleSave()}>
            <Save className="h-4 w-4" />
            {saving ? 'Đang lưu…' : editing ? 'Cập nhật chuyến' : 'Tạo chuyến'}
          </Button>

          {editing && (
            <Button variant="destructive" className="w-full" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-4 w-4" /> Xoá chuyến
            </Button>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Xoá chuyến?"
        description="Xoá chuyến này (không xoá quán hay check-in)."
        confirmLabel="Xoá"
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
