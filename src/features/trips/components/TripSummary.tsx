import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronRight, Lightbulb, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatVnd, formatVndShort } from '@/lib/format';
import type { FoodNote, TripPlaceItem } from '@/types';
import { lessonsFrom, type TripStats } from '../utils/tripSummary';

const CARD = 'rounded-2xl border border-border/70 bg-surface p-4 shadow-card';
/** Answering one brings up the next, so a long list never has to be scrolled. */
const SHOWN = 4;

/** On the trip itself once it is over: the way in to its summary. */
export function SummaryCard({ openCount }: { openCount: number }) {
  return (
    <Link
      to="?tab=summary"
      className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary-soft p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Chuyến đã xong, xem tổng kết</span>
        <span className="block text-sm text-muted-foreground">
          {openCount > 0
            ? `Còn ${openCount} việc cần chốt lại`
            : 'Chi tiêu, nơi đã đi và kinh nghiệm cho chuyến sau'}
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
    </Link>
  );
}

export interface TripSummaryProps {
  stats: TripStats;
  budget: number | null;
  /** Transfers still to be made between members. */
  owedCount: number;
  toReview: FoodNote[];
  loved: string[];
  avoid: string[];
  nameOf: (item: TripPlaceItem) => string;
  onArrived: (item: TripPlaceItem) => void;
  onSkipped: (item: TripPlaceItem) => void;
  onReview: (place: FoodNote) => void;
  readOnly: boolean;
  /** The group's own words, under what the numbers say. */
  children: ReactNode;
}

function More({ total }: { total: number }) {
  return total > SHOWN ? (
    <p className="pt-2 text-xs text-muted-foreground">và {total - SHOWN} nơi khác</p>
  ) : null;
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-border/70 py-2 first:border-t-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="tabular text-right text-sm font-semibold">{value}</dd>
    </div>
  );
}

/** A finished trip: what is still open, what the numbers say, what to do better. */
export function TripSummary({
  stats,
  budget,
  owedCount,
  toReview,
  loved,
  avoid,
  nameOf,
  onArrived,
  onSkipped,
  onReview,
  readOnly,
  children,
}: TripSummaryProps) {
  // Opened from the middle of the trip's page, which the router leaves scrolled.
  // Braces matter: newer browsers return a promise from scrollTo, which React
  // would take for the cleanup and call on the way out.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const { undecided, missed, unpricedCount, left, topCategory, topDay } = stats;
  const lessons = lessonsFrom(stats);
  const nothingOpen =
    unpricedCount === 0 && undecided.length === 0 && owedCount === 0 && toReview.length === 0;

  const toExpenses = (text: string) => (
    <Link
      to="?tab=expenses"
      className="flex min-h-11 items-center justify-between gap-2 border-t border-border/70 py-2 text-sm font-medium"
    >
      {text}
      <ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
    </Link>
  );

  return (
    <div className="space-y-4 pb-10">
      <section className={CARD}>
        <h2 className="text-base font-semibold tracking-tight">Việc còn lại</h2>
        {nothingOpen ? (
          <p className="mt-2 flex items-center gap-2 text-sm text-success">
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            Đã chốt xong mọi thứ.
          </p>
        ) : (
          <div className="mt-2">
            {unpricedCount > 0 && toExpenses(`${unpricedCount} điểm chưa nhập tiền`)}
            {owedCount > 0 && toExpenses(`${owedCount} khoản chưa trả nhau`)}
            {undecided.length > 0 && (
              <div className="border-t border-border/70 py-2.5">
                <h3 className="text-sm font-medium">
                  {undecided.length} điểm chưa rõ có đi không
                </h3>
                <ul>
                  {undecided.slice(0, SHOWN).map((item) => {
                    const name = nameOf(item);
                    return (
                      <li key={item.id} className="flex items-center gap-2 pt-2">
                        <span className="min-w-0 flex-1 break-words text-sm">{name}</span>
                        <Button
                          size="sm"
                          disabled={readOnly}
                          aria-label={`Đã đến ${name}`}
                          onClick={() => onArrived(item)}
                        >
                          Đã đến
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={readOnly}
                          aria-label={`Không đi ${name}`}
                          onClick={() => onSkipped(item)}
                        >
                          Không đi
                        </Button>
                      </li>
                    );
                  })}
                </ul>
                <More total={undecided.length} />
              </div>
            )}
            {toReview.length > 0 && (
              <div className="border-t border-border/70 py-2.5">
                <h3 className="text-sm font-medium">{toReview.length} nơi bạn chưa đánh giá</h3>
                <ul>
                  {toReview.slice(0, SHOWN).map((place) => (
                    <li key={place.id} className="flex items-center gap-2 pt-2">
                      <span className="min-w-0 flex-1 break-words text-sm">{place.placeName}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={readOnly}
                        aria-label={`Đánh giá ${place.placeName}`}
                        onClick={() => onReview(place)}
                      >
                        <Star className="h-4 w-4" aria-hidden="true" />
                        Đánh giá
                      </Button>
                    </li>
                  ))}
                </ul>
                <More total={toReview.length} />
              </div>
            )}
          </div>
        )}
      </section>

      <section className={CARD}>
        <h2 className="text-base font-semibold tracking-tight">Chi tiêu</h2>
        {stats.total === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Chưa ghi khoản chi nào.</p>
        ) : (
          <dl className="mt-1">
            <Fact label="Tổng chi" value={formatVnd(stats.total)} />
            {left !== null && budget !== null && (
              <Fact
                label={`Ngân sách ${formatVndShort(budget)}`}
                value={
                  <span className={left < 0 ? 'text-destructive' : 'text-success'}>
                    {left < 0 ? `Vượt ${formatVnd(-left)}` : `Còn ${formatVnd(left)}`}
                  </span>
                }
              />
            )}
            <Fact label="Một người mỗi ngày" value={formatVnd(stats.perPersonDay)} />
            {topCategory && (
              <Fact
                label="Tốn nhất"
                value={`${topCategory.label} · ${formatVndShort(topCategory.amount)} (${topCategory.percent}%)`}
              />
            )}
            {topDay && (
              <Fact
                label="Ngày tốn nhất"
                value={`Ngày ${topDay.day} · ${formatVndShort(topDay.amount)}`}
              />
            )}
          </dl>
        )}
        {unpricedCount > 0 && (
          <p className="mt-2 text-xs text-warning">
            Còn {unpricedCount} điểm chưa nhập tiền nên tổng chi có thể thấp hơn thực tế.
          </p>
        )}
      </section>

      {stats.planned > 0 && (
        <section className={CARD}>
          <h2 className="text-base font-semibold tracking-tight">Kế hoạch và thực tế</h2>
          <dl className="mt-1">
            <Fact label="Đã đến" value={`${stats.reachedCount}/${stats.planned} điểm`} />
            {stats.days.map((d) => (
              <Fact key={d.day} label={`Ngày ${d.day}`} value={`${d.reached}/${d.planned}`} />
            ))}
          </dl>
          {missed.length > 0 && (
            <p className="mt-2 break-words text-sm text-muted-foreground">
              Không đi: {missed.map(nameOf).join(', ')}
            </p>
          )}
        </section>
      )}

      {(loved.length > 0 || avoid.length > 0) && (
        <section className={`${CARD} space-y-1.5 text-sm`}>
          <h2 className="text-base font-semibold tracking-tight">Nhóm chấm điểm</h2>
          {loved.length > 0 && (
            <p className="break-words">
              <span className="font-medium text-success">Muốn quay lại:</span> {loved.join(', ')}
            </p>
          )}
          {avoid.length > 0 && (
            <p className="break-words">
              <span className="font-medium text-destructive">Không muốn quay lại:</span>{' '}
              {avoid.join(', ')}
            </p>
          )}
        </section>
      )}

      <section className={`${CARD} space-y-3`}>
        <h2 className="text-base font-semibold tracking-tight">Cho chuyến sau</h2>
        {lessons.length > 0 && (
          <ul className="space-y-2">
            {lessons.map((lesson) => (
              <li key={lesson} className="flex gap-2 text-sm">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                {lesson}
              </li>
            ))}
          </ul>
        )}
        {undecided.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Trả lời các điểm chưa rõ ở trên để có nhận xét về nhịp đi.
          </p>
        )}
        {children}
      </section>
    </div>
  );
}
