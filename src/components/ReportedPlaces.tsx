import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Flag } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/Toast';
import { reportReasonLabel } from '@/lib/reportReasons';
import * as reports from '@/services/reportsService';

/** Admin's list of places people say are wrong: open one, fix it, mark it done. */
export function ReportedPlaces() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [items, setItems] = useState<reports.ReportedPlace[] | null>(null);
  const [problem, setProblem] = useState('');
  const [resolving, setResolving] = useState('');

  useEffect(() => {
    reports
      .getReportedPlaces()
      .then(setItems)
      .catch((error: unknown) =>
        setProblem(error instanceof Error ? error.message : 'Không tải được báo lỗi.')
      );
  }, []);

  const resolve = async (item: reports.ReportedPlace) => {
    setResolving(item.placeId);
    try {
      await reports.resolveReports(item);
      setItems(await reports.getReportedPlaces());
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không lưu được.', 'error');
    } finally {
      setResolving('');
    }
  };

  return (
    <section className="space-y-2">
      <h2 className="flex items-center gap-1.5 font-semibold">
        <Flag className="h-4 w-4 text-primary" aria-hidden="true" />
        Địa điểm bị báo lỗi{items && items.length > 0 ? ` (${items.length})` : ''}
      </h2>
      {problem ? (
        <p className="text-sm text-destructive">{problem}</p>
      ) : items === null ? (
        <p className="text-sm text-muted-foreground">Đang tải…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Không có báo lỗi nào đang chờ.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.placeId}
              className="space-y-2 rounded-2xl border border-border/70 bg-surface p-3.5 shadow-card"
            >
              <p className="text-sm font-semibold">
                {item.placeName}{' '}
                <span className="font-normal text-muted-foreground">· {item.count} người báo</span>
              </p>
              <div className="flex flex-wrap gap-1">
                {item.reasons.map(({ id, count }) => (
                  <Badge key={id} variant="secondary">
                    {reportReasonLabel(id)}
                    {count > 1 ? ` ×${count}` : ''}
                  </Badge>
                ))}
              </div>
              {item.notes.map((note, index) => (
                <p key={index} className="whitespace-pre-wrap break-words text-sm text-foreground-soft">
                  “{note}”
                </p>
              ))}
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => navigate(`/place/${item.placeId}`)}>
                  Xem địa điểm
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={resolving !== ''}
                  onClick={() => void resolve(item)}
                >
                  <Check className="h-4 w-4" /> Đã xử lý
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
