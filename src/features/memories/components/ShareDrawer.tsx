import { useState } from 'react';
import { Check, Copy, Link2, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { itineraryToText } from '../utils/itineraryText';
import { shareUrl, type SharedStop } from '../services/shareService';

export interface ShareDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripName: string;
  startDate: string;
  endDate: string;
  stops: SharedStop[];
  shareCode: string | null;
  isOwner: boolean;
  onToggleShare: (shared: boolean) => Promise<void>;
}

/**
 * Sharing in one place: the on/off switch (owner only), the link, and the
 * plain-text copy for chat apps. Turning sharing back on mints a new code, so
 * the drawer says so before the user flips it.
 */
export function ShareDrawer({
  open,
  onOpenChange,
  tripName,
  startDate,
  endDate,
  stops,
  shareCode,
  isOwner,
  onToggleShare,
}: ShareDrawerProps) {
  const [copied, setCopied] = useState<'link' | 'text' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const link = shareCode ? shareUrl(shareCode) : null;

  const copy = async (what: 'link' | 'text') => {
    const value =
      what === 'link'
        ? (link ?? '')
        : itineraryToText({
            name: tripName,
            startDate,
            endDate,
            stops,
            ...(link ? { shareLink: link } : {}),
          });
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setError('Trình duyệt không cho chép tự động — bạn chép tay giúp mình nhé.');
    }
  };

  const toggle = async (next: boolean) => {
    setBusy(true);
    setError('');
    try {
      await onToggleShare(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không đổi được chế độ chia sẻ.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Chia sẻ chuyến đi</DrawerTitle>
        </DrawerHeader>

        <div className="space-y-4 overflow-y-auto px-4 pb-2">
          {link ? (
            <>
              <div className="space-y-1.5">
                <p className="text-sm font-medium">Link xem công khai</p>
                <p className="text-xs text-muted-foreground">
                  Ai có link đều xem được lịch trình mà không cần đăng nhập. Chi tiêu, ghi chú
                  nhóm và danh sách tài khoản không nằm trong link này.
                </p>
                <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-subtle px-3 py-2">
                  <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-xs">{link}</span>
                </div>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => void copy('link')}>
                  {copied === 'link' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied === 'link' ? 'Đã chép' : 'Chép link'}
                </Button>
                <Button variant="outline" className="flex-1" onClick={() => void copy('text')}>
                  {copied === 'text' ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
                  {copied === 'text' ? 'Đã chép' : 'Chép dạng text'}
                </Button>
              </div>

              {isOwner && (
                <Button variant="ghost" disabled={busy} onClick={() => void toggle(false)}>
                  {busy ? 'Đang tắt…' : 'Tắt chia sẻ (link cũ hết hiệu lực)'}
                </Button>
              )}
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Chuyến này đang riêng tư. Bật chia sẻ để tạo một link ngắn cho người ngoài xem
                lịch trình — họ chỉ thấy các điểm đã chốt, không thấy chi tiêu.
              </p>
              {isOwner ? (
                <Button disabled={busy} onClick={() => void toggle(true)}>
                  {busy ? 'Đang tạo link…' : 'Bật chia sẻ'}
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Chỉ chủ chuyến mới bật được chia sẻ.
                </p>
              )}
            </>
          )}

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>

        <DrawerFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
