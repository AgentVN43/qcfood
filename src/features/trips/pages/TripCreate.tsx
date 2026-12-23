import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useToast } from '@/components/Toast';
import { getMyProfile } from '@/services/profileService';
import * as trips from '@/services/tripsService';
import { MemberPicker, type DraftMember } from '../components/MemberPicker';
import { TripForm } from '../components/TripForm';
import * as members from '../services/tripMembersService';

export function TripCreatePage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [invited, setInvited] = useState<DraftMember[]>([]);
  const [ownerName, setOwnerName] = useState('Tôi');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getMyProfile()
      .then((me) => me && setOwnerName(me.displayName || me.username || 'Tôi'))
      .catch(() => undefined);
  }, []);

  const create = async (input: trips.TripInput) => {
    setSaving(true);
    try {
      const tripId = await trips.createTrip(input, ownerName);
      // One by one: a failure here still leaves a usable trip, and the person
      // can be added again from inside it.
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
      setSaving(false);
    }
  };

  return (
    <div>
      <ScreenHeader title="Tạo chuyến đi" fallback="/trips" />
      <TripForm submitLabel="Tạo chuyến đi" saving={saving} onSubmit={(input) => void create(input)}>
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Đi cùng ai? (không bắt buộc)</h2>
          <MemberPicker members={invited} onChange={setInvited} ownerName={ownerName} />
        </section>
      </TripForm>
    </div>
  );
}
