import { useEffect, useState } from 'react';
import { MailCheck, Utensils } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/hooks/useAuth';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MIN_PASSWORD = 6;

type Mode = 'signin' | 'signup';

/**
 * Full-screen auth shown by the auth gate when signed out. Two modes:
 * đăng nhập (email + password) and đăng ký (email + password + confirm).
 * Magic link stays as a sign-in fallback (rate-limited → resend cooldown).
 */
export function LoginScreen() {
  const { toast } = useToast();
  const { signInWithPassword, signInWithEmail, signUpWithPassword } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  // Signup succeeded but the project requires clicking a confirmation email.
  const [confirmEmailTo, setConfirmEmailTo] = useState<string | null>(null);

  const [sendingLink, setSendingLink] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  // Counts down the magic-link resend cooldown so the email quota isn't burned.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const validEmail = (): string | null => {
    const trimmed = email.trim();
    if (!EMAIL_RE.test(trimmed)) {
      toast('Email không hợp lệ.', 'error');
      return null;
    }
    return trimmed;
  };

  const signInPassword = async () => {
    const trimmed = validEmail();
    if (!trimmed) return;
    if (!password) {
      toast('Hãy nhập mật khẩu.', 'error');
      return;
    }
    setBusy(true);
    try {
      await signInWithPassword(trimmed, password);
      // The auth gate switches to the app once the session updates.
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Đăng nhập thất bại.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const signUp = async () => {
    const trimmed = validEmail();
    if (!trimmed) return;
    if (password.length < MIN_PASSWORD) {
      toast(`Mật khẩu tối thiểu ${MIN_PASSWORD} ký tự.`, 'error');
      return;
    }
    if (password !== confirm) {
      toast('Mật khẩu nhập lại không khớp.', 'error');
      return;
    }
    setBusy(true);
    try {
      const result = await signUpWithPassword(trimmed, password);
      if (result === 'confirm_email') {
        setConfirmEmailTo(trimmed);
      } else {
        toast('Đăng ký thành công!', 'success');
        // Session is live — the auth gate takes over.
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Đăng ký thất bại.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const sendLink = async () => {
    if (cooldown > 0) return;
    const trimmed = validEmail();
    if (!trimmed) return;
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

  const switchMode = (next: Mode) => {
    setMode(next);
    setPassword('');
    setConfirm('');
    setConfirmEmailTo(null);
  };

  const submit = () => void (mode === 'signin' ? signInPassword() : signUp());

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg">
          <Utensils className="h-10 w-10" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Sổ tay Ăn uống</h1>
          <p className="text-sm text-muted-foreground">
            {mode === 'signin'
              ? 'Đăng nhập để đồng bộ và chia sẻ quán ăn'
              : 'Tạo tài khoản mới bằng email và mật khẩu'}
          </p>
        </div>
      </div>

      <div className="w-full max-w-sm space-y-3">
        {confirmEmailTo ? (
          <div
            className="flex flex-col items-center gap-2 rounded-xl border border-border bg-muted/40 p-4 text-center"
            data-testid="signup-confirm"
          >
            <MailCheck className="h-7 w-7 text-primary" />
            <p className="text-sm">
              Đã gửi email xác nhận tới <strong>{confirmEmailTo}</strong>. Mở email và bấm vào
              link để kích hoạt tài khoản, sau đó quay lại đăng nhập.
            </p>
            <Button variant="outline" size="sm" onClick={() => switchMode('signin')}>
              Về trang đăng nhập
            </Button>
          </div>
        ) : (
          <>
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
                aria-label="Email"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="login-password" className="text-sm font-medium">
                Mật khẩu
              </label>
              <Input
                id="login-password"
                type="password"
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                placeholder={mode === 'signin' ? '••••••••' : `Tối thiểu ${MIN_PASSWORD} ký tự`}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onKeyDown={(event) => mode === 'signin' && event.key === 'Enter' && submit()}
                aria-label="Mật khẩu"
              />
            </div>
            {mode === 'signup' && (
              <div className="space-y-1">
                <label htmlFor="login-confirm" className="text-sm font-medium">
                  Nhập lại mật khẩu
                </label>
                <Input
                  id="login-confirm"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  onKeyDown={(event) => event.key === 'Enter' && submit()}
                  aria-label="Nhập lại mật khẩu"
                />
              </div>
            )}
            <Button className="w-full" size="lg" disabled={busy} onClick={submit}>
              {busy
                ? mode === 'signin'
                  ? 'Đang đăng nhập…'
                  : 'Đang đăng ký…'
                : mode === 'signin'
                  ? 'Đăng nhập'
                  : 'Đăng ký'}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              {mode === 'signin' ? (
                <>
                  Chưa có tài khoản?{' '}
                  <button
                    type="button"
                    className="font-medium text-primary underline"
                    onClick={() => switchMode('signup')}
                  >
                    Đăng ký
                  </button>
                </>
              ) : (
                <>
                  Đã có tài khoản?{' '}
                  <button
                    type="button"
                    className="font-medium text-primary underline"
                    onClick={() => switchMode('signin')}
                  >
                    Đăng nhập
                  </button>
                </>
              )}
            </p>

            {mode === 'signin' && (
              <>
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
                      Đã gửi link đăng nhập tới <strong>{sentTo}</strong>. Mở email và bấm vào
                      link.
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
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
