import { useMemo } from 'react';
import { ArrowRight, Check, Pencil, Receipt, Undo2, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/EmptyState';
import { travelCategory, TRAVEL_CATEGORIES } from '@/lib/travelCategories';
import { formatVnd, longDate } from '@/lib/format';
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

export interface ExpensesTabProps {
  expenses: TripExpense[];
  members: TripMember[];
  budget: number | null;
  /** Transfers already made; they cancel out the debts shown here. */
  settlements: Settlement[];
  onAdd: () => void;
  onEdit: (expense: TripExpense) => void;
  onSettle: (transfer: Transfer) => void;
  onUndoSettlement: (settlementId: string) => void;
  /** Offline: the screen still reads, but nothing here can be written. */
  readOnly?: boolean;
}

/** Expenses grouped by day, the per-group totals, and who owes whom. */
export function ExpensesTab({
  expenses,
  members,
  budget,
  settlements,
  onAdd,
  onEdit,
  onSettle,
  onUndoSettlement,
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

  const byDay = useMemo(() => {
    const groups = new Map<string, TripExpense[]>();
    for (const expense of expenses) {
      const list = groups.get(expense.expenseDate) ?? [];
      list.push(expense);
      groups.set(expense.expenseDate, list);
    }
    return [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [expenses]);

  const state = budgetState(total, budget);

  if (expenses.length === 0 && settlements.length === 0) {
    return (
      <EmptyState
        icon={Receipt}
        title="Chưa có khoản chi nào"
        description="Thêm khoản đầu tiên để cả nhóm biết đã tiêu bao nhiêu và ai đang trả hộ ai."
        action={
          <Button onClick={onAdd} disabled={readOnly}>
            Thêm khoản chi
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border/70 bg-surface p-4 shadow-card">
        <p className="text-xs text-muted-foreground">Tổng đã chi</p>
        <p className="tabular text-2xl font-bold tracking-tight">{formatVnd(total)}</p>
        {budget !== null && (
          <p
            className={cn(
              'tabular mt-0.5 text-sm',
              state === 'over'
                ? 'text-destructive'
                : state === 'near'
                  ? 'text-warning'
                  : 'text-muted-foreground'
            )}
          >
            {state === 'over'
              ? `Vượt ${formatVnd(total - budget)} so với ngân sách`
              : `Còn lại ${formatVnd(budget - total)} / ${formatVnd(budget)}`}
          </p>
        )}

        <ul className="mt-3 space-y-1.5">
          {TRAVEL_CATEGORIES.filter((c) => (byCategory[c.id] ?? 0) > 0).map((c) => {
            const amount = byCategory[c.id] ?? 0;
            const pct = total > 0 ? (amount / total) * 100 : 0;
            return (
              <li key={c.id} className="flex items-center gap-2">
                <c.icon className={cn('h-4 w-4 shrink-0', c.text)} aria-hidden="true" />
                <span className="w-20 shrink-0 text-xs">{c.label}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-subtle">
                  <span
                    className={cn('block h-full rounded-full', c.fill)}
                    style={{ width: `${pct}%` }}
                  />
                </span>
                <span className="tabular w-24 shrink-0 text-right text-xs">
                  {formatVnd(amount)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-2">
        <h3 className="text-base font-semibold tracking-tight">Ai trả ai bao nhiêu</h3>
        {transfers.length === 0 ? (
          <p className="rounded-2xl bg-success-soft px-3.5 py-3 text-sm text-success">
            Cả nhóm đã sòng phẳng.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {transfers.map((t, i) => (
              <li
                key={`${t.fromMemberId}-${t.toMemberId}-${i}`}
                className="space-y-2 rounded-2xl border border-border/70 bg-surface px-3.5 py-3 text-sm shadow-card"
              >
                <p className="flex items-center gap-2 font-medium">
                  <span className="min-w-0 truncate">{nameOf(t.fromMemberId)}</span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-muted-foreground"
                    aria-label="trả cho"
                  />
                  <span className="min-w-0 truncate">{nameOf(t.toMemberId)}</span>
                </p>
                <div className="flex items-center justify-between gap-2">
                  <span className="tabular text-base font-semibold text-primary">
                    {formatVnd(t.amount)}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={readOnly}
                    onClick={() => onSettle(t)}
                    className="shrink-0"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    Đã trả
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {settlements.length > 0 && (
          <ul className="space-y-1.5 pt-1">
            {settlements.map((paid) => (
              <li
                key={paid.id}
                className="flex items-center gap-2 rounded-2xl bg-surface-subtle px-3.5 py-2 text-sm text-muted-foreground"
              >
                <Check className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                <span className="truncate">
                  {nameOf(paid.fromMemberId)} đã trả {nameOf(paid.toMemberId)}
                </span>
                <span className="tabular ml-auto shrink-0">{formatVnd(paid.amount)}</span>
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => onUndoSettlement(paid.id)}
                  aria-label={`Hoàn tác: ${nameOf(paid.fromMemberId)} đã trả ${nameOf(paid.toMemberId)} ${formatVnd(paid.amount)}`}
                  className="shrink-0 rounded-full p-1.5 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                >
                  <Undo2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {byDay.map(([day, items]) => (
        <section key={day} className="space-y-2">
          <h3 className="tabular text-sm font-semibold tracking-tight text-muted-foreground">
            {longDate(day)}
          </h3>
          <ul className="space-y-1.5">
            {items.map((expense) => {
              const category = travelCategory(expense.category);
              const balanced = splitsAreBalanced(expense);
              return (
                <li key={expense.id}>
                  <button
                    type="button"
                    onClick={() => onEdit(expense)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-border/70 bg-surface p-3.5 text-left shadow-card transition-transform active:scale-[0.99] motion-reduce:active:scale-100"
                  >
                    <span
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                        category.soft,
                        category.text
                      )}
                    >
                      <category.icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {expense.description || category.label}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {nameOf(expense.paidByMemberId)} trả · chia {expense.splits.length} người
                      </span>
                      {!balanced && (
                        <Badge variant="warning" className="mt-1">
                          Phần chia chưa khớp
                        </Badge>
                      )}
                    </span>
                    <span className="tabular shrink-0 text-sm font-semibold">
                      {formatVnd(expense.amount)}
                    </span>
                    <Pencil className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <p className="flex items-center justify-center gap-1.5 pt-1 text-xs text-muted-foreground">
        <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
        Chạm vào một khoản để sửa hoặc xoá
      </p>
    </div>
  );
}
