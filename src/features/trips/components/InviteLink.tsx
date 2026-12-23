import { useState } from 'react';
import { Check, Copy, Link2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { localIso, shortDate } from '@/lib/format';
import { createInvite, inviteUrl, revokeInvite, type TripInvite } from '../services/inviteService';

export interface InviteLinkProps {
  tripId: string;
  tripName: string;
  /** Only the owner can cancel a link. */
  isOwner: boolean;
}

/** The quickest way to bring someone in: they need no username beforehand. */
export function InviteLink({ tripId, tripName, isOwner }: InviteLinkProps) {
  const [invite, setInvite] = useState<TripInvite | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState('');

  const run = async (work: () => Promise<TripInvite | null>) => {
    setBusy(true);
    setMessage('');
    try {
      setInvite(await work());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không làm được. Thử lại nhé.');
    } finally {
      setBusy(false);
    }
  };

  const url = invite ? inviteUrl(invite.code) : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setMessage('Trình duyệt không cho chép tự động. Giữ vào link để chép tay.');
    }
  };

  const send = async () => {
    try {
      await navigator.share({ title: tripName, text: `Vào chuyến «${tripName}» với mình nhé`, url });
    } catch {
      // Closing the share sheet lands here too; there is nothing to report.
    }
  };

  return (
    <div className="space-y-2">
      {!invite ? (
        <Button
          className="w-full"
          disabled={busy}
          onClick={() => void run(() => createInvite(tripId))}
        >
          <Link2 className="h-4 w-4" aria-hidden="true" />
          {busy ? 'Đang tạo link…' : 'Mời bằng link'}
        </Button>
      ) : (
        <>
          <p className="select-all break-all rounded-xl bg-surface-subtle px-3 py-2 text-xs">{url}</p>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => void copy()}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Đã chép' : 'Chép link'}
            </Button>
            {'share' in navigator && (
              <Button className="flex-1" onClick={() => void send()}>
                <Send className="h-4 w-4" aria-hidden="true" /> Gửi
              </Button>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Ai có link đều vào được chuyến và thấy chi tiêu. Hết hạn{' '}
              {shortDate(localIso(new Date(invite.expiresAt)))}.
            </p>
            {isOwner && (
              <Button
                variant="ghost"
                size="sm"
                className="shrink-0 text-destructive"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await revokeInvite(tripId);
                    return null;
                  })
                }
              >
                Huỷ link
              </Button>
            )}
          </div>
        </>
      )}
      {message && (
        <p className="text-sm text-destructive" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}
