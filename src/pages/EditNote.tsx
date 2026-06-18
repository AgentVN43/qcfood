import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { NoteForm } from '@/components/NoteForm';
import * as places from '@/services/placesService';
import type { FoodNote } from '@/types';

export function EditNotePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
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

  return (
    <div>
      <h1 className="mb-4 text-xl font-bold">Sửa quán</h1>
      <NoteForm mode="edit" existingNote={note} />
    </div>
  );
}
