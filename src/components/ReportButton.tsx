import { useState } from 'react';
import { Flag } from 'lucide-react';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ToggleChips } from '@/components/PlaceFields';
import { useToast } from '@/components/Toast';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { REPORT_NOTE_MAX, REPORT_REASONS, reportProblem } from '@/lib/reportReasons';
import * as reports from '@/services/reportsService';

/** The flag on a place, and the sheet of ready-made reasons behind it. */
export function ReportButton({ placeId, className }: { placeId: string; className?: string }) {
  const { toast } = useToast();
  const online = useOnlineStatus();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reasons, setReasons] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  // Sending replaces the earlier report, so start from what it said.
  const openSheet = async () => {
    setReasons([]);
    setNote('');
    setOpen(true);
    setLoading(true);
    try {
      const mine = await reports.getMyOpenReport(placeId);
      if (mine) {
        setReasons(mine.reasons);
        setNote(mine.note);
      }
    } catch {
      // Nothing to prefill; sending will report a real problem.
    } finally {
      setLoading(false);
    }
  };

  const send = async () => {
    const problem = online ? reportProblem(reasons, note) : 'Cần kết nối mạng để báo lỗi.';
    if (problem) {
      toast(problem, 'error');
      return;
    }
    setSending(true);
    try {
      await reports.sendReport(placeId, { reasons, note });
      setOpen(false);
      toast('Đã gửi báo lỗi. Cảm ơn bạn!', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Không gửi được báo lỗi.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Button
        size="icon"
        variant="ghost"
        aria-label="Báo lỗi địa điểm"
        {...(className ? { className } : {})}
        onClick={() => void openSheet()}
      >
        <Flag className="h-5 w-5" />
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Báo lỗi địa điểm</DrawerTitle>
            <DrawerDescription>Chọn những chỗ chưa đúng, admin sẽ kiểm tra lại.</DrawerDescription>
          </DrawerHeader>
          <fieldset className="space-y-4 px-4" disabled={loading || sending}>
            <ToggleChips options={REPORT_REASONS} value={reasons} onChange={setReasons} />
            <div className="space-y-1">
              <label htmlFor="report-note" className="text-sm font-medium">
                Ghi thêm (tuỳ chọn)
              </label>
              <Textarea
                id="report-note"
                rows={2}
                maxLength={REPORT_NOTE_MAX}
                placeholder="VD: quán đã chuyển sang số 12…"
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
          </fieldset>
          <DrawerFooter>
            <Button disabled={loading || sending} onClick={() => void send()}>
              {sending ? 'Đang gửi…' : 'Gửi báo lỗi'}
            </Button>
            <DrawerClose asChild>
              <Button variant="outline">Huỷ</Button>
            </DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}
