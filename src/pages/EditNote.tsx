import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { LoadFailed } from '@/components/LoadFailed';
import { NoteForm } from '@/components/NoteForm';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useAuth } from '@/hooks/useAuth';
import { placeAccess } from '@/lib/placeAccess';
import * as places from '@/services/placesService';
import type { FoodNote } from '@/types';

export function EditNotePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { configured, user, role } = useAuth();
  const [note, setNote] = useState<FoodNote | null | undefined>(undefined);

  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    if (!id) {
      setNote(null);
      return;
    }
    setFailed(false);
    places
      .getNote(id)
      .then((found) => setNote(found ?? null))
      .catch(() => setFailed(true));
  }, [id]);
  useEffect(load, [load]);

  useEffect(() => {
    if (note === null) navigate('/');
  }, [note, navigate]);

  if (note === undefined) {
    if (failed) {
      return (
        <div>
          <ScreenHeader title="Sửa địa điểm" fallback={`/place/${id}`} />
          <LoadFailed what="địa điểm này" onRetry={load} />
        </div>
      );
    }
    return <p className="text-sm text-muted-foreground">Đang tải…</p>;
  }
  if (note === null) return null;

  const { isMine, canEdit } = placeAccess(note, { configured, userId: user?.id ?? null, role });
  if (!canEdit) {
    return (
      <div>
        <ScreenHeader title="Sửa địa điểm" fallback={`/place/${id}`} />
        <p className="text-sm text-muted-foreground">
          {/* The role arrives a moment after the session does. */}
          {role === null ? 'Đang tải…' : 'Chỉ người thêm và admin sửa được địa điểm này.'}
        </p>
      </div>
    );
  }

  return (
    <div>
      <ScreenHeader title="Sửa địa điểm" fallback={`/place/${id}`} />
      <NoteForm mode="edit" existingNote={note} sharedOnly={!isMine} />
    </div>
  );
}
