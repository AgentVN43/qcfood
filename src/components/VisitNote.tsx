import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { localIso, longDate, todayIso } from '@/lib/format';

export interface VisitNoteProps {
  note: string;
  /** When they came. Null when no date is recorded yet. */
  visitedAt: number | null;
  /** Whether there is a visit to put a date on. */
  hasVisit: boolean;
  /** `visitedAt` is absent when the date was left alone. Rejects to keep the form open. */
  onSave: (changes: { note: string; visitedAt?: number }) => Promise<void>;
}

/** Your own visit: the day you came and what you want to remember. Private. */
export function VisitNote({ note, visitedAt, hasVisit, onSave }: VisitNoteProps) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [date, setDate] = useState('');
  const [saving, setSaving] = useState(false);
  const savedDate = visitedAt === null ? '' : localIso(new Date(visitedAt));

  const startEditing = () => {
    setText(note);
    setDate(savedDate);
    setEditing(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      await onSave({
        note: text.trim(),
        // Noon, so no timezone the phone travels to moves it to another day.
        ...(hasVisit && date && date !== savedDate
          ? { visitedAt: new Date(`${date}T12:00:00`).getTime() }
          : {}),
      });
      setEditing(false);
    } catch {
      // The page has said why; what was typed stays here to try again.
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-primary">Ghi chú của bạn</h2>
        {hasVisit && (
          <div className="space-y-1">
            <label htmlFor="visit-date" className="text-sm font-medium">
              Ngày ghé
            </label>
            <Input
              id="visit-date"
              type="date"
              max={todayIso()}
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
        )}
        <div className="space-y-1">
          <label htmlFor="visit-note" className="text-sm font-medium">
            Ghi chú
          </label>
          <Textarea
            id="visit-note"
            rows={3}
            maxLength={2000}
            placeholder="Món nên gọi, giờ nên đi, chỗ ngồi đẹp…"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">Chỉ mình bạn thấy.</p>
        </div>
        <div className="flex gap-2">
          <Button
            className="flex-1"
            disabled={saving || (hasVisit && date > todayIso())}
            onClick={() => void save()}
          >
            {saving ? 'Đang lưu…' : 'Lưu ghi chú'}
          </Button>
          <Button variant="outline" disabled={saving} onClick={() => setEditing(false)}>
            Huỷ
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-primary">Ghi chú của bạn</h2>
        <Button variant="ghost" size="sm" onClick={startEditing}>
          {note ? <Pencil className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {note ? 'Sửa ghi chú' : 'Thêm ghi chú'}
        </Button>
      </div>
      {hasVisit && savedDate && (
        <p className="text-xs text-muted-foreground">Ghé ngày {longDate(savedDate)}</p>
      )}
      {note && <p className="whitespace-pre-wrap break-words text-sm">{note}</p>}
    </div>
  );
}
