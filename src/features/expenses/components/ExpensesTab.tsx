import { useMemo } from 'react';
import { ArrowRight, Check, ChevronRight, Receipt, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/EmptyState';
import { travelCategory, TRAVEL_CATEGORIES } from '@/lib/travelCategories';
import { formatVnd, formatVndShort, shortDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { TripExpense, TripMember } from '@/types';
import {
  budgetState,
  computeBalances,
  remainingTransfers,
  splitsAreBalanced,
  totalsByCategory,
  type Transfer,
} from '../utils/splitCalculator';
import type { Settlement } from '../services/settlementsService';

export interface PendingExpense {
  /** The trip_places row. */
  id: string;
  name: string;
  category: string;
  /** The day it was reached. */
  date: string;
}

export interface ExpensesTabProps {
  expenses: TripExpense[];
  members: TripMember[];
  budget: number | null;
  dayCount: number;
  /** Transfers already made; they cancel out the debts shown here. */
  settlements: Settlement[];
  /** Places the group has reached with no amount written down yet. */
  pending: PendingExpense[];
  /** Opens the form for one of them, filled in but for the amount. */
  onFill: (stop: PendingExpense) => void;
  /** Nothing was paid there, or it is already in the list. */
  onNoExpense: (stop: PendingExpense) => void;
  onAdd: () => void;
  onEdit: (expense: TripExpense) => void;
  onSettle: (transfer: Transfer) => void;
  onUndoSettlement: (settlementId: string) => void;
  /** Opens the roster: who is on the trip decides how a cost is split. */
  onMembers: () => void;
  /** Offline: the screen still reads, but nothing here can be written. */
  readOnly?: boolean;
}

function Stat({
  label,
  value,
  className = 'text-primary',
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    // Reversed so the number reads first on screen and the label first aloud.
    <div className="flex flex-col-reverse rounded-2xl border border-border/70 bg-surface px-2 py-3 text-center shadow-card">
      <dt className="text-[11px] font-medium text-muted-foreground">{label}</dt>
      <dd className={cn('tabular truncate text-[17px] font-bold', className)}>{value}</dd>
    </div>
  );
}

/**
 * Laid out as SCR-12 of the prototype: three figures, who owes whom (the part
 * people act on), then one card holding the breakdown and every expense.
 */
export function ExpensesTab({
  expenses,
  members,
  budget,
  dayCount,
  settlements,
  pending,
  onFill,
  onNoExpense,
  onAdd,
  onEdit,
  onSettle,
  onUndoSettlement,
  onMembers,
  readOnly = false,
}: ExpensesTabProps) {
  const nameOf = useMemo(() => {
    const map = new Map(members.map((m) => [m.id, m.displayName]));
    // An expense can still point at someone removed from the roster.
    return (id: string) => map.get(id) ?? 'Đã rời chuyến';
  }, [members]);

  const { total, byCategory } = useMemo(() => totalsByCategory(expenses), [expenses]);
  const transfers = useMemo(
    () =>
      remainingTransfers(
        computeBalances(
          expenses,
          members.map((m) => m.id)
        ),
        settlements
      ),
    [expenses, members, settlements]
  );

  const recent = useMemo(
    () =>
      [...expenses].sort(
        (a, b) => b.expenseDate.localeCompare(a.expenseDate) || b.createdAt - a.createdAt
      ),
    [expenses]
  );

  const state = budgetState(total, budget);
  const left = budget !== null ? budget - total : null;

  const stats = (
    <dl className="grid grid-cols-3 gap-2.5">
      <Stat label="Thời lượng" value={`${dayCount}N${dayCount - 1}Đ`} />
      <Stat
        label={left === null ? 'Ngân sách' : left < 0 ? 'Vượt ngân sách' : 'Còn lại'}
        value={left === null ? 'Chưa đặt' : formatVndShort(Math.abs(left))}
        className={
          left === null
            ? 'text-muted-foreground'
            : state === 'over'
              ? 'text-destructive'
              : state === 'near'
                ? 'text-warning'
                : 'text-primary'
        }
      />
      <Stat label="Đã chi" value={formatVndShort(total)} />
    </dl>
  );

  const toFill = pending.length > 0 && (
    <section className="rounded-2xl border border-border/70 bg-surface p-4 shadow-card">
      <h3 className="text-base font-semibold tracking-tight">
        Đã đến, chưa nhập tiền ({pending.length})
      </h3>
      <ul className="mt-2">
        {pending.map((stop) => {
          const category = travelCategory(stop.category);
          return (
            <li key={stop.id} className="border-t border-border/70 py-2.5">
              <p className="break-words text-sm font-semibold">{stop.name}</p>
              <p className="tabular text-xs text-muted-foreground">
                {shortDate(stop.date)} · {category.label}
              </p>
              <div className="mt-2 flex gap-2">
                <Button
                  size="sm"
                  className="flex-1"
                  disabled={readOnly}
                  aria-label={`Nhập số tiền cho ${stop.name}`}
                  onClick={() => onFill(stop)}
                >
                  Nhập số tiền
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={readOnly}
                  aria-label={`Bỏ qua ${stop.name}`}
                  onClick={() => onNoExpense(stop)}
                >
                  Bỏ qua
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );

  if (expenses.length === 0 && settlements.length === 0) {
    return (
      <div className="space-y-4">
        {stats}
        {toFill}
        <EmptyState
          icon={Receipt}
          title="Chưa có khoản chi nào"
          description="Bấm «Đã đến» ở Lịch trình thì điểm đó hiện ở đây để nhập tiền. Mua quà, mua sắm thì thêm tay, để cả nhóm biết đã tiêu bao nhiêu và ai đang trả hộ ai."
          action={
            <Button onClick={onAdd} disabled={readOnly}>
              Thêm khoản chi
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {stats}
      {toFill}

      {/* Alone there is nobody to settle with, and "cả nhóm đã sòng phẳng" is noise. */}
      {(members.length > 1 || transfers.length > 0 || settlements.length > 0) && (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold tracking-tight">Ai trả ai bao nhiêu</h3>
            <Button variant="ghost" size="sm" onClick={onMembers}>
              <Users className="h-4 w-4" aria-hidden="true" />
              {members.length} người
            </Button>
          </div>
          {transfers.length === 0 ? (
            <p className="rounded-2xl bg-success-soft px-3.5 py-3 text-sm font-medium text-success">
              Cả nhóm đã sòng phẳng.
            </p>
          ) : (
            <ul className="space-y-2">
              {transfers.map((t, i) => (
                <li
                  key={`${t.fromMemberId}-${t.toMemberId}-${i}`}
                  className="space-y-2 rounded-2xl border border-border/70 bg-surface px-3.5 py-3 text-sm shadow-card"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex min-w-0 items-center gap-1.5 font-semibold">
                      <span className="min-w-0 truncate">{nameOf(t.fromMemberId)}</span>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                        aria-label="trả cho"
                      />
                      <span className="min-w-0 truncate">{nameOf(t.toMemberId)}</span>
                    </p>
                    <span className="tabular shrink-0 font-bold text-primary">
                      {formatVnd(t.amount)}
                    </span>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={readOnly}
                      onClick={() => onSettle(t)}
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Đánh dấu đã trả
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {settlements.length > 0 && (
            <ul className="space-y-1.5">
              {settlements.map((paid) => (
                <li
                  key={paid.id}
                  className="flex items-center gap-2 rounded-xl bg-surface-subtle pl-3 text-xs text-muted-foreground"
                >
                  <Check className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">
                    {nameOf(paid.fromMemberId)} đã trả {nameOf(paid.toMemberId)}
                  </span>
                  <span className="tabular shrink-0">{formatVnd(paid.amount)}</span>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => onUndoSettlement(paid.id)}
                    aria-label={`Hoàn tác: ${nameOf(paid.fromMemberId)} đã trả ${nameOf(paid.toMemberId)} ${formatVnd(paid.amount)}`}
                    className="h-10 shrink-0 rounded-xl px-3 font-semibold text-primary disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    Hoàn tác
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {expenses.length > 0 && (
        <section className="rounded-2xl border border-border/70 bg-surface p-4 shadow-card">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h3 className="text-base font-semibold tracking-tight">
              Các khoản đã chi ({expenses.length})
            </h3>
            <span className="tabular shrink-0 text-sm font-semibold">{formatVnd(total)}</span>
          </div>

          <ul className="mb-3 space-y-2.5">
            {TRAVEL_CATEGORIES.filter((c) => (byCategory[c.id] ?? 0) > 0).map((c) => {
              const amount = byCategory[c.id] ?? 0;
              const pct = total > 0 ? (amount / total) * 100 : 0;
              return (
                <li key={c.id} className="space-y-1">
                  <div className="tabular flex justify-between gap-2 text-xs font-semibold">
                    <span>{c.label}</span>
                    <span>
                      {formatVnd(amount)} ({pct < 1 ? '<1' : Math.round(pct)}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-subtle">
                    <div
                      className={cn('h-full rounded-full', c.fill)}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          <ul>
            {recent.map((expense) => {
              const category = travelCategory(expense.category);
              return (
                <li key={expense.id} className="border-t border-border/70">
                  <button
                    type="button"
                    onClick={() => onEdit(expense)}
                    className="flex min-h-14 w-full items-center gap-2 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {expense.description || category.label}
                      </span>
                      <span className="tabular block truncate text-xs text-muted-foreground">
                        {shortDate(expense.expenseDate)} · {nameOf(expense.paidByMemberId)} trả ·
                        chia {expense.splits.length} · {category.label}
                      </span>
                      {!splitsAreBalanced(expense) && (
                        <Badge variant="warning" className="mt-1">
                          Phần chia chưa khớp
                        </Badge>
                      )}
                    </span>
                    <span className="tabular shrink-0 text-sm font-semibold">
                      {formatVnd(expense.amount)}
                    </span>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
