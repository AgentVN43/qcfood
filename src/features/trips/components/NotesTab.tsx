import { useState } from 'react';
import { NotebookPen } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { keepNoteDraft, readNoteDraft, type NoteDraft } from '@/lib/noteDraft';

export interface NotesTabProps {
  tripId: string;
  /** What the text is; both are one box shared by the group. */
  kind?: 'notes' | 'lessons';
  /** The notes as last saved by anyone on the trip. */
  notes: string;
  readOnly: boolean;
  onSave: (notes: string) => Promise<void>;
}

const COPY = {
  notes: {
    label: 'Ghi chú chung',
    placeholder: 'Cần mang gì, đặt bàn lúc mấy giờ, ai lo vé…',
    rows: 10,
  },
  lessons: {
    label: 'Rút kinh nghiệm',
    placeholder: 'Khách sạn ồn, nên đặt xe sớm, đi mùa này hay mưa…',
    rows: 4,
  },
};

/**
 * The trip's shared notes. What is typed stays on the device until it is saved,
 * so leaving the trip loses nothing. It is not saved by itself: the notes belong
 * to the whole group, and two people typing would keep overwriting each other.
 */
export function NotesTab({ tripId, kind = 'notes', notes, readOnly, onSave }: NotesTabProps) {
  const { toast } = useToast();
  const copy = COPY[kind];
  const draftKey = kind === 'notes' ? tripId : `${tripId}:${kind}`;
  const [draft, setDraft] = useState<NoteDraft | null>(() => readNoteDraft(draftKey));
  const [saving, setSaving] = useState(false);

  const text = draft?.text ?? notes;
  const dirty = text !== notes;
  // Offline `notes` is an old copy, which proves nothing about anyone else.
  const changedByOthers = !readOnly && dirty && draft !== null && draft.base !== notes;

  const update = (next: NoteDraft | null) => {
    setDraft(next);
    keepNoteDraft(draftKey, next);
  };

  const save = async () => {
    setSaving(true);
    try {
      await onSave(text);
      update(null);
      toast('Đã lưu ghi chú.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được ghi chú.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-2">
      <label className="text-base font-semibold tracking-tight" htmlFor="trip-notes">
        {copy.label}
      </label>
      <Textarea
        id="trip-notes"
        value={text}
        rows={copy.rows}
        placeholder={copy.placeholder}
        readOnly={readOnly || saving}
        onChange={(e) => {
          const next = e.target.value;
          update(next === notes ? null : { text: next, base: dirty && draft ? draft.base : notes });
        }}
      />
      {changedByOthers && (
        <div className="space-y-1 rounded-xl bg-warning-soft px-3 py-2 text-xs text-warning" role="status">
          <p>Người khác vừa sửa ghi chú này. Bấm lưu sẽ thay bản của họ:</p>
          <p className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words">
            {notes || '(đã xoá hết)'}
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={readOnly || saving || !dirty} onClick={() => void save()}>
          <NotebookPen className="h-4 w-4" />
          {saving ? 'Đang lưu…' : 'Lưu ghi chú'}
        </Button>
        {dirty && (
          <>
            <Button variant="ghost" disabled={saving} onClick={() => update(null)}>
              Bỏ thay đổi
            </Button>
            <span className="text-xs text-muted-foreground">Chưa lưu, đang giữ trên máy này</span>
          </>
        )}
      </div>
    </section>
  );
}
