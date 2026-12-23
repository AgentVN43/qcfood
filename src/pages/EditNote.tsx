import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { NoteForm } from '@/components/NoteForm';
import { useAuth } from '@/hooks/useAuth';
import { placeAccess } from '@/lib/placeAccess';
import * as places from '@/services/placesService';
import type { FoodNote } from '@/types';

export function EditNotePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { configured, user, role } = useAuth();
  const [note, setNote] = useState<FoodNote | null | undefined>(undefined);

  useEffect(() => {
    if (!id) {
      setNote(null);
      return;
    }
    places.getNote(id).then((found) => setNote(found ?? null));
  }, [id]);

  useEffect(() => {
    if (note === null) navigate('/');
  }, [note, navigate]);

  if (note === undefined) {
    return <p className="text-sm text-muted-foreground">Đang tải…</p>;
  }
  if (note === null) return null;

  const { isMine, canEdit } = placeAccess(note, { configured, userId: user?.id ?? null, role });
  if (!canEdit) {
    return (
      <p className="text-sm text-muted-foreground">
        {/* The role arrives a moment after the session does. */}
        {role === null ? 'Đang tải…' : 'Chỉ người thêm quán và admin sửa được quán này.'}
      </p>
    );
  }

  return (
    <div>
      <h1 className="mb-4 text-xl font-bold">Sửa quán</h1>
      <NoteForm mode="edit" existingNote={note} sharedOnly={!isMine} />
    </div>
  );
}
