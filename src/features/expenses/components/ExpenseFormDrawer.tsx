import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { TRAVEL_CATEGORIES, type TravelCategoryId } from '@/lib/travelCategories';
import { ScanButton } from '@/features/ai/components/ScanButton';
import { toReceiptDraft } from '@/features/ai/services/aiFields';
import { uploadImage } from '@/services/imageUpload';
import { formatAmount, formatVnd, parseAmount, todayIso } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { TripExpense, TripMember } from '@/types';
import { splitEvenly } from '../utils/splitCalculator';
import type { ExpenseInput } from '../services/expensesService';

export interface ExpenseFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  members: TripMember[];
  /** Pre-selected group when the drawer is opened from the FAB. */
  defaultCategory?: TravelCategoryId;
  /** Set to edit an existing expense. */
  expense?: TripExpense | null;
  onSave: (input: ExpenseInput) => Promise<void>;
  /** Only set when editing: removes the expense after a confirmation. */
  onDelete?: (expenseId: string) => Promise<void>;
}

/**
 * Add or edit one payment. Six fields, so it is a drawer rather than its own
 * route. Shares are always recomputed evenly over the ticked members, which is
 * what keeps the total equal to the amount — the service rejects anything else.
 */
export function ExpenseFormDrawer({
  open,
  onOpenChange,
  tripId,
  members,
  defaultCategory,
  expense,
  onSave,
  onDelete,
}: ExpenseFormDrawerProps) {
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TravelCategoryId>('food');
  const [date, setDate] = useState(todayIso());
  const [paidBy, setPaidBy] = useState('');
  const [sharedWith, setSharedWith] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  /** Receipt photo picked in this session, uploaded only when the form is saved. */
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [scanNote, setScanNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Reset every time the drawer opens so a cancelled edit doesn't leak into the
  // next one.
  useEffect(() => {
    if (!open) return;
    setError('');
    if (expense) {
      setAmount(formatAmount(expense.amount));
      setDescription(expense.description);
      setCategory(expense.category as TravelCategoryId);
      setDate(expense.expenseDate);
      setPaidBy(expense.paidByMemberId);
      setSharedWith(expense.splits.map((s) => s.memberId));
    } else {
      setAmount('');
      setDescription('');
      setCategory(defaultCategory ?? 'food');
      setDate(todayIso());
      setPaidBy(members[0]?.id ?? '');
      setSharedWith(members.map((m) => m.id));
    }
    setReceiptFile(null);
    setScanNote('');
    setReceiptPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
  }, [open, expense, defaultCategory, members]);

  // The preview is an object URL; drop it when the drawer goes away.
  useEffect(
    () => () => {
      if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    },
    [receiptPreview]
  );

  const parsed = parseAmount(amount);
  const perHead = sharedWith.length > 0 ? Math.floor(parsed / sharedWith.length) : 0;

  const toggleShare = (memberId: string) => {
    setSharedWith((current) =>
      current.includes(memberId)
        ? current.filter((id) => id !== memberId)
        : [...current, memberId]
    );
  };

  const remove = async () => {
    if (!expense || !onDelete) return;
    setError('');
    setSaving(true);
    try {
      await onDelete(expense.id);
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không xoá được khoản chi.');
    } finally {
      setSaving(false);
    }
  };

  const submit = async () => {
    setError('');
    if (parsed <= 0) return setError('Nhập số tiền lớn hơn 0.');
    if (!paidBy) return setError('Chọn người đã trả.');
    if (sharedWith.length === 0) return setError('Chọn ít nhất một người để chia.');
    setSaving(true);
    try {
      // Upload the receipt only now: a cancelled form should leave no file.
      let receiptImage = expense?.receiptImage ?? null;
      if (receiptFile) {
        receiptImage = await uploadImage({
          id: crypto.randomUUID(),
          noteId: `trip-${tripId}-receipt`,
          file: receiptFile,
          fileName: receiptFile.name || 'receipt.jpg',
          mimeType: receiptFile.type || 'image/jpeg',
          size: receiptFile.size,
          createdAt: Date.now(),
        });
      }
      await onSave({
        ...(expense ? { id: expense.id } : {}),
        tripId,
        amount: parsed,
        description: description.trim(),
        category,
        expenseDate: date,
        paidByMemberId: paidBy,
        // Keep the member order stable so the leftover dong lands predictably.
        splits: splitEvenly(
          parsed,
          members.filter((m) => sharedWith.includes(m.id)).map((m) => m.id)
        ),
        ...(receiptImage ? { receiptImage } : {}),
      });
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được khoản chi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{expense ? 'Sửa khoản chi' : 'Thêm khoản chi'}</DrawerTitle>
        </DrawerHeader>

        <div className="space-y-4 overflow-y-auto px-4 pb-2">
          <ScanButton
            kind="receipt"
            label="Chụp / chọn ảnh hoá đơn"
            busyLabel="Đang đọc hoá đơn…"
            onResult={(fields, file) => {
              const draft = toReceiptDraft(fields);
              if (draft.amount > 0) setAmount(formatAmount(draft.amount));
              if (draft.description) setDescription(draft.description);
              setCategory(draft.travelCategory);
              if (draft.expenseDate) setDate(draft.expenseDate);
              setReceiptFile(file);
              setReceiptPreview((current) => {
                if (current) URL.revokeObjectURL(current);
                return URL.createObjectURL(file);
              });
              setScanNote(
                draft.amount > 0
                  ? 'Đã điền từ hoá đơn — kiểm lại số tiền giúp mình nhé.'
                  : 'Không đọc được số tiền — nhập tay giúp mình nhé.'
              );
            }}
          />

          {receiptPreview && (
            <div className="flex items-center gap-3 rounded-xl bg-surface-subtle p-2">
              <img
                src={receiptPreview}
                alt="Ảnh hoá đơn đã chọn"
                className="h-16 w-16 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                {scanNote && <p className="text-xs text-foreground-soft">{scanNote}</p>}
                <Button
                  variant="ghost"
                  size="sm"
                  className="px-0"
                  onClick={() => {
                    setReceiptFile(null);
                    setScanNote('');
                    setReceiptPreview((current) => {
                      if (current) URL.revokeObjectURL(current);
                      return null;
                    });
                  }}
                >
                  Bỏ ảnh này
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="expense-amount">
              Số tiền
            </label>
            <Input
              id="expense-amount"
              inputMode="numeric"
              value={amount}
              placeholder="0"
              className="tabular text-lg font-semibold"
              onChange={(e) => {
                const next = parseAmount(e.target.value);
                setAmount(next ? formatAmount(next) : '');
              }}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="expense-desc">
              Chi cho việc gì
            </label>
            <Input
              id="expense-desc"
              value={description}
              placeholder="VD: Bún bò sáng"
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Nhóm</legend>
            <div className="flex flex-wrap gap-1.5">
              {TRAVEL_CATEGORIES.map(({ id, label, icon: Icon, text, soft }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCategory(id)}
                  aria-pressed={category === id}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium',
                    category === id ? cn(soft, text, 'ring-1 ring-current') : 'bg-surface-subtle text-muted-foreground'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="expense-date">
              Ngày chi
            </label>
            <Input
              id="expense-date"
              type="date"
              value={date}
              className="tabular"
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="expense-payer">
              Ai trả
            </label>
            <select
              id="expense-payer"
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
              className="flex h-11 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                </option>
              ))}
            </select>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">
              Chia với{' '}
              {sharedWith.length > 0 && parsed > 0 && (
                <span className="tabular font-normal text-muted-foreground">
                  · mỗi người ~{formatVnd(perHead)}
                </span>
              )}
            </legend>
            <div className="space-y-1">
              {members.map((m) => (
                <label
                  key={m.id}
                  className="flex items-center justify-between rounded-xl bg-surface-subtle px-3 py-2 text-sm"
                >
                  <span>{m.displayName}</span>
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-[color:hsl(var(--primary))]"
                    checked={sharedWith.includes(m.id)}
                    onChange={() => toggleShare(m.id)}
                  />
                </label>
              ))}
            </div>
          </fieldset>

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>

        <DrawerFooter>
          <Button disabled={saving} onClick={() => void submit()}>
            {saving ? 'Đang lưu…' : 'Lưu khoản chi'}
          </Button>
          <Button variant="ghost" disabled={saving} onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          {expense && onDelete && (
            <Button
              variant="ghost"
              disabled={saving}
              onClick={() => setConfirmDelete(true)}
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Xoá khoản chi
            </Button>
          )}
        </DrawerFooter>
      </DrawerContent>

      <ConfirmDialog
        open={confirmDelete}
        title="Xoá khoản chi?"
        description="Khoản này sẽ biến mất khỏi tổng chi và khỏi bảng chia tiền của cả nhóm."
        confirmLabel="Xoá"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void remove();
        }}
      />
    </Drawer>
  );
}
