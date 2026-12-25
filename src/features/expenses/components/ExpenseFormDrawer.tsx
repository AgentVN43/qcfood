import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmInline } from '@/components/ui/confirm-inline';
import { ToggleChips } from '@/components/ui/chip';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SelectField } from '@/components/ui/select-field';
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
import type { TripExpense, TripMember } from '@/types';
import { splitEvenly } from '../utils/splitCalculator';
import type { ExpenseInput } from '../services/expensesService';

export interface ExpenseStop {
  /** The trip_places row. */
  id: string;
  name: string;
  category: string;
  /** The day it was reached, 'YYYY-MM-DD'. */
  date: string;
}

export interface ExpenseFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  members: TripMember[];
  /** Whoever is typing usually paid, so they are the default payer. */
  myUserId: string | null;
  /** Set to edit an existing expense. */
  expense?: TripExpense | null;
  /** A stop someone has reached: everything but the amount is filled in. */
  stop?: ExpenseStop | null;
  onSave: (input: ExpenseInput) => Promise<void>;
  /** Only set when editing: removes the expense after a confirmation. */
  onDelete?: (expenseId: string) => Promise<void>;
}

const LABEL = 'text-sm font-medium';
/**
 * Add or edit one payment, laid out as the SCR-12 sheet of the prototype: what,
 * how much and which kind, who paid, one button. It all fits without scrolling. Shares are always recomputed evenly over the ticked members, which is
 * what keeps the total equal to the amount — the service rejects anything else.
 */
export function ExpenseFormDrawer({
  open,
  onOpenChange,
  tripId,
  members,
  myUserId,
  expense,
  stop,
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
  // next one. By id: a background refresh hands over new objects, and must not
  // wipe what is being typed.
  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmDelete(false);
    if (expense) {
      setAmount(formatAmount(expense.amount));
      setDescription(expense.description);
      setCategory(expense.category as TravelCategoryId);
      setDate(expense.expenseDate);
      setPaidBy(expense.paidByMemberId);
      setSharedWith(expense.splits.map((s) => s.memberId));
    } else {
      setAmount('');
      setDescription(stop?.name ?? '');
      setCategory((stop?.category as TravelCategoryId | undefined) ?? 'food');
      setDate(stop?.date ?? todayIso());
      const me = myUserId ? members.find((m) => m.userId === myUserId) : undefined;
      setPaidBy((me ?? members[0])?.id ?? '');
      setSharedWith(members.map((m) => m.id));
    }
    setReceiptFile(null);
    setScanNote('');
    setReceiptPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, expense?.id, stop?.id, myUserId]);

  // The preview is an object URL; drop it when the drawer goes away.
  useEffect(
    () => () => {
      if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    },
    [receiptPreview]
  );

  const parsed = parseAmount(amount);
  const perHead = sharedWith.length > 0 ? Math.floor(parsed / sharedWith.length) : 0;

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
        ...(expense ? { id: expense.id } : stop ? { tripPlaceId: stop.id } : {}),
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
    <Drawer open={open} onOpenChange={onOpenChange} busy={saving}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{expense ? 'Sửa khoản chi' : 'Thêm khoản chi'}</DrawerTitle>
        </DrawerHeader>

        <div className="space-y-3.5 overflow-y-auto px-4 pb-2 pt-1">
          <div className="space-y-1.5">
            <div className="flex min-h-9 items-center justify-between gap-2">
              <label className={LABEL} htmlFor="expense-desc">
                Nội dung chi
              </label>
              <ScanButton
                kind="receipt"
                compact
                label="Quét hoá đơn"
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
            </div>
            <Input
              id="expense-desc"
              value={description}
              placeholder="VD: Bữa tối lẩu gà lá é"
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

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

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <label className={LABEL} htmlFor="expense-amount">
                Số tiền (₫) <span className="text-destructive">*</span>
              </label>
              <Input
                id="expense-amount"
                inputMode="numeric"
                value={amount}
                placeholder="450.000"
                className="tabular font-semibold"
                onChange={(e) => {
                  const next = parseAmount(e.target.value);
                  setAmount(next ? formatAmount(next) : '');
                }}
              />
            </div>
            <div className="space-y-1.5">
              <label className={LABEL} htmlFor="expense-category">
                Danh mục
              </label>
              <Select
                id="expense-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TravelCategoryId)}
              >
                {TRAVEL_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="min-w-0 space-y-1.5">
              <label className={LABEL} htmlFor="expense-payer">
                Ai trả tiền?
              </label>
              <SelectField
                id="expense-payer"
                title="Người trả"
                options={members.map((m) => ({ id: m.id, label: m.displayName }))}
                value={paidBy}
                onChange={setPaidBy}
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label className={LABEL} htmlFor="expense-date">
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
          </div>

          {members.length > 1 && (
            <div role="group" aria-label="Chia đều cho" className="space-y-1.5">
              <p className={LABEL}>
                Chia đều {sharedWith.length} người
                {sharedWith.length > 0 && parsed > 0 && (
                  <span className="tabular font-normal text-muted-foreground">
                    {' '}
                    · ~{formatVnd(perHead)}/người
                  </span>
                )}
              </p>
              <ToggleChips
                options={members.map((m) => ({ id: m.id, label: m.displayName }))}
                value={sharedWith}
                onChange={setSharedWith}
              />
            </div>
          )}
        </div>

        <DrawerFooter>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          {confirmDelete ? (
            <ConfirmInline
              message="Xoá khoản này khỏi tổng chi và bảng chia tiền của cả nhóm?"
              confirmLabel="Xoá hẳn"
              disabled={saving}
              onCancel={() => setConfirmDelete(false)}
              onConfirm={() => {
                setConfirmDelete(false);
                void remove();
              }}
            />
          ) : (
            <div className="flex gap-2.5">
              {expense && onDelete && (
                <Button
                  variant="outline"
                  className="text-destructive"
                  disabled={saving}
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" /> Xoá
                </Button>
              )}
              <Button className="flex-1" disabled={saving} onClick={() => void submit()}>
                {saving ? 'Đang lưu…' : 'Lưu khoản chi'}
              </Button>
            </div>
          )}
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
