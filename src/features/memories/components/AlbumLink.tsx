import { useEffect, useState } from 'react';
import { ExternalLink, Images } from 'lucide-react';
import { LoadFailed } from '@/components/LoadFailed';
import { useToast } from '@/components/Toast';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmInline } from '@/components/ui/confirm-inline';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { getMyAlbum, saveMyAlbum } from '../services/albumService';
import { albumLink } from '../utils/albumLink';

/** One person's album for the trip: a link, never the photos themselves. */
export function AlbumLink({ tripId, readOnly }: { tripId: string; readOnly: boolean }) {
  const { toast } = useToast();
  /** Undefined until it has loaded. */
  const [saved, setSaved] = useState<string | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'view' | 'edit' | 'remove'>('view');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    getMyAlbum(tripId)
      .then((url) => !cancelled && setSaved(url))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [tripId, attempt]);

  const save = async (url: string | null) => {
    setSaving(true);
    try {
      await saveMyAlbum(tripId, url);
      setSaved(url);
      setMode('view');
      setText('');
      toast(url ? 'Đã lưu link album.' : 'Đã bỏ link album.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Không lưu được link.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const submit = () => {
    const url = albumLink(text);
    setError(url ? '' : 'Dán link bắt đầu bằng https:// nhé.');
    if (url) void save(url);
  };

  if (failed) return <LoadFailed what="link album" onRetry={() => setAttempt((n) => n + 1)} />;
  if (saved === undefined) return <Skeleton className="h-40 w-full" />;

  // Checked again on the way out: it is about to become a link.
  const href = saved && albumLink(saved);
  const editing = !saved || mode === 'edit';

  return (
    <section className="space-y-3 rounded-2xl border border-border/70 bg-surface p-4 shadow-card">
      <div className="flex items-start gap-3">
        <Images className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">Album của bạn</h2>
          <p className="text-sm text-muted-foreground">
            Ảnh nằm nguyên trong Google Photos, iCloud…, Kivoy chỉ giữ link. Bạn đồng hành không
            thấy link này.
          </p>
        </div>
      </div>

      {editing ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="text-sm font-medium" htmlFor="album-link">
            Link album
          </label>
          <Input
            id="album-link"
            inputMode="url"
            placeholder="https://photos.app.goo.gl/…"
            value={text}
            disabled={readOnly || saving}
            aria-invalid={error !== ''}
            aria-describedby="album-hint"
            onChange={(e) => {
              setText(e.target.value);
              setError('');
            }}
          />
          <p
            id="album-hint"
            role={error ? 'alert' : undefined}
            className={error ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}
          >
            {error ||
              'Ai mở được ảnh là do bạn đặt trong ứng dụng ảnh. Link chia sẻ thì ai có link cũng xem được.'}
          </p>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1" disabled={readOnly || saving || !text.trim()}>
              {saving ? 'Đang lưu…' : 'Lưu link'}
            </Button>
            {saved && (
              <Button variant="outline" disabled={saving} onClick={() => setMode('view')}>
                Huỷ
              </Button>
            )}
          </div>
        </form>
      ) : mode === 'remove' ? (
        <ConfirmInline
          message="Bỏ link album khỏi chuyến? Ảnh của bạn không bị ảnh hưởng."
          confirmLabel="Bỏ link"
          disabled={saving}
          onCancel={() => setMode('view')}
          onConfirm={() => void save(null)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          {href && (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants(), 'flex-1')}
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Mở album
            </a>
          )}
          <Button
            variant="outline"
            disabled={readOnly}
            onClick={() => {
              setText(saved);
              setMode('edit');
            }}
          >
            Đổi link
          </Button>
          <Button variant="ghost" disabled={readOnly} onClick={() => setMode('remove')}>
            Bỏ link
          </Button>
        </div>
      )}
    </section>
  );
}
