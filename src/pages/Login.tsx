import { useEffect, useState } from 'react';
import { MailCheck, Utensils } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/hooks/useAuth';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Full-screen login shown by the auth gate when signed out.
 * Primary: email + password. Secondary: magic link (rate-limited, so it has
 * a resend cooldown and only used as a fallback).
 */
export function LoginScreen() {
  const { toast } = useToast();
  const { signInWithPassword, signInWithEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [sendingLink, setSendingLink] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  // Counts down the magic-link resend cooldown so the email quota isn't burned.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const signInPassword = async () => {
    const trimmed = email.trim();
    if (!EMAIL_RE.test(trimmed)) {
      toast('Email không hợp lệ.', 'error');
      return;
    }
    if (!password) {
      toast('Hãy nhập mật khẩu.', 'error');
      return;
    }
    setSigningIn(true);
    try {
      await signInWithPassword(trimmed, password);
      // The auth gate switches to the app once the session updates.
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Đăng nhập thất bại.', 'error');
    } finally {
      setSigningIn(false);
    }
  };

  const sendLink = async () => {
    if (cooldown > 0) return;
    const trimmed = email.trim();
    if (!EMAIL_RE.test(trimmed)) {
      toast('Email không hợp lệ.', 'error');
      return;
    }
    setSendingLink(true);
    try {
      await signInWithEmail(trimmed);
      setSentTo(trimmed);
      setCooldown(60);
      toast('Đã gửi link đăng nhập tới email của bạn.', 'success');
    } catch (error) {
      setCooldown(60);
      toast(error instanceof Error ? error.message : 'Không gửi được link đăng nhập.', 'error');
    } finally {
      setSendingLink(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg">
          <Utensils className="h-10 w-10" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Sổ tay Ăn uống</h1>
          <p className="text-sm text-muted-foreground">Đăng nhập để đồng bộ và chia sẻ quán ăn</p>
        </div>
      </div>

      <div className="w-full max-w-sm space-y-3">
        <div className="space-y-1">
          <label htmlFor="login-email" className="text-sm font-medium">
            Email
          </label>
          <Input
            id="login-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="email@vidu.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-label="Email đăng nhập"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="login-password" className="text-sm font-medium">
            Mật khẩu
          </label>
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && void signInPassword()}
            aria-label="Mật khẩu"
          />
        </div>
        <Button
          className="w-full"
          size="lg"
          disabled={signingIn}
          onClick={() => void signInPassword()}
        >
          {signingIn ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </Button>

        <div className="flex items-center gap-3 py-1">
          <span className="h-px flex-1 bg-border" />
          <span className="text-xs text-muted-foreground">hoặc</span>
          <span className="h-px flex-1 bg-border" />
        </div>

        {sentTo ? (
          <div
            className="flex flex-col items-center gap-2 rounded-xl border border-border bg-muted/40 p-4 text-center"
            data-testid="login-sent"
          >
            <MailCheck className="h-7 w-7 text-primary" />
            <p className="text-sm">
              Đã gửi link đăng nhập tới <strong>{sentTo}</strong>. Mở email và bấm vào link.
            </p>
          </div>
        ) : (
          <Button
            variant="outline"
            className="w-full"
            disabled={sendingLink || cooldown > 0}
            onClick={() => void sendLink()}
          >
            {sendingLink
              ? 'Đang gửi…'
              : cooldown > 0
                ? `Gửi lại link sau ${cooldown}s`
                : 'Gửi link đăng nhập qua email'}
          </Button>
        )}
        <p className="text-center text-xs text-muted-foreground">
          Chưa có mật khẩu? Tạo trong Supabase → Authentication → Users, hoặc dùng link email.
        </p>
      </div>
    </div>
  );
}
