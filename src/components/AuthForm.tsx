import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Eye, EyeOff, MailCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/Toast';
import { EmailLimitError, useAuth } from '@/hooks/useAuth';
import { isNetworkError } from '@/services/offlineCopy';
import { isUsernameFree, validateUsername } from '@/services/profileService';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MIN_PASSWORD = 6;

export type AuthMode = 'signin' | 'signup';
type Field = 'email' | 'username' | 'password';

const FIELD_ID: Record<Field, string> = {
  email: 'login-email',
  username: 'login-username',
  password: 'login-password',
};

/** What is wrong with one box, under that box, until it is typed in again. */
function FieldError({ field, message }: { field: Field; message: string | undefined }) {
  if (!message) return null;
  return (
    <p id={`${FIELD_ID[field]}-error`} role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

function reason(error: unknown, fallback: string): string {
  if (isNetworkError(error)) return 'Không kết nối được. Kiểm tra mạng rồi thử lại.';
  return error instanceof Error ? error.message : fallback;
}

/** "Check your inbox": the same box for both kinds of email. */
function MailNotice({ children, testId }: { children: ReactNode; testId: string }) {
  return (
    <div
      className="flex flex-col items-center gap-2 rounded-2xl bg-primary-soft p-4 text-center text-sm"
      role="status"
      data-testid={testId}
    >
      <MailCheck className="h-7 w-7 text-primary" aria-hidden="true" />
      {children}
    </div>
  );
}

export interface AuthFormProps {
  initialMode?: AuthMode;
  /** The path a link in an email comes back to. */
  returnTo?: string;
  /** Just before anything is sent, so an invite can be remembered. */
  onAttempt?: () => void;
}

/**
 * Sign in or sign up, wherever it is needed: the login screen and an invite.
 * Signing up asks for a username at once, since that is how friends find you.
 * The password is typed once and can be shown, instead of typed twice blind.
 */
export function AuthForm({ initialMode = 'signin', returnTo = '', onAttempt }: AuthFormProps) {
  const { toast } = useToast();
  const { signInWithPassword, signInWithEmail, signUpWithPassword } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [username, setUsername] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

  const reject = (field: Field, message: string) => {
    setErrors({ [field]: message });
    document.getElementById(FIELD_ID[field])?.focus();
  };
  const clearError = (field: Field) =>
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
  const errorProps = (field: Field) =>
    errors[field]
      ? { 'aria-invalid': true, 'aria-describedby': `${FIELD_ID[field]}-error` }
      : {};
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
      reject('email', 'Email không hợp lệ.');
      return null;
    }
    return trimmed;
  };

  const signInPassword = async () => {
    const trimmed = validEmail();
    if (!trimmed) return;
    if (!password) {
      reject('password', 'Hãy nhập mật khẩu.');
      return;
    }
    setBusy(true);
    try {
      onAttempt?.();
      await signInWithPassword(trimmed, password);
      // The screen moves on by itself once the session updates.
    } catch (error) {
      toast(reason(error, 'Đăng nhập thất bại.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const signUp = async () => {
    const trimmed = validEmail();
    if (!trimmed) return;
    const problem = validateUsername(username);
    if (problem) {
      reject('username', problem);
      return;
    }
    if (password.length < MIN_PASSWORD) {
      reject('password', `Mật khẩu tối thiểu ${MIN_PASSWORD} ký tự.`);
      return;
    }
    setBusy(true);
    try {
      const wanted = username.trim();
      if (!(await isUsernameFree(wanted))) {
        reject('username', 'Username này đã có người dùng.');
        return;
      }
      onAttempt?.();
      const result = await signUpWithPassword(trimmed, password, wanted, returnTo);
      if (result === 'confirm_email') {
        setConfirmEmailTo(trimmed);
      } else {
        toast('Đăng ký thành công!', 'success');
      }
    } catch (error) {
      toast(reason(error, 'Đăng ký thất bại.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const sendLink = async () => {
    if (cooldown > 0) return;
    setErrors({});
    const trimmed = validEmail();
    if (!trimmed) return;
    setSendingLink(true);
    try {
      onAttempt?.();
      await signInWithEmail(trimmed, returnTo);
      setSentTo(trimmed);
      setCooldown(60);
      toast('Đã gửi link đăng nhập tới email của bạn.', 'success');
    } catch (error) {
      // Nothing was sent, so there is nothing to wait for, unless the server says so.
      if (error instanceof EmailLimitError) setCooldown(60);
      toast(reason(error, 'Không gửi được link đăng nhập.'), 'error');
    } finally {
      setSendingLink(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setPassword('');
    setErrors({});
    setConfirmEmailTo(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setErrors({});
    void (mode === 'signin' ? signInPassword() : signUp());
  };

  return (
    <div className="w-full max-w-sm space-y-3">
      {confirmEmailTo ? (
        <MailNotice testId="signup-confirm">
          <p>
            Đã gửi email xác nhận tới <strong>{confirmEmailTo}</strong>. Mở email và bấm vào link
            là xong.
          </p>
          <Button variant="outline" size="sm" onClick={() => switchMode('signin')}>
            Về trang đăng nhập
          </Button>
        </MailNotice>
      ) : (
        <>
          <form className="space-y-3" noValidate onSubmit={submit}>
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
                onChange={(event) => {
                  setEmail(event.target.value);
                  clearError('email');
                }}
                aria-label="Email"
                {...errorProps('email')}
              />
              <FieldError field="email" message={errors.email} />
            </div>
            {mode === 'signup' && (
              <div className="space-y-1">
                <label htmlFor="login-username" className="text-sm font-medium">
                  Username
                </label>
                <Input
                  id="login-username"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="vd: an_nk"
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value.toLowerCase());
                    clearError('username');
                  }}
                  {...errorProps('username')}
                />
                <FieldError field="username" message={errors.username} />
                <p className="text-xs text-muted-foreground">
                  3–20 ký tự: chữ thường không dấu, số, gạch dưới.
                </p>
              </div>
            )}
            <div className="space-y-1">
              <label htmlFor="login-password" className="text-sm font-medium">
                Mật khẩu
              </label>
              <div className="relative">
                <Input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'signin' ? '••••••••' : `Tối thiểu ${MIN_PASSWORD} ký tự`}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    clearError('password');
                  }}
                  aria-label="Mật khẩu"
                  className="pr-12"
                  {...errorProps('password')}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  onClick={() => setShowPassword((shown) => !shown)}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <FieldError field="password" message={errors.password} />
              {mode === 'signin' && (
                <p className="text-xs text-muted-foreground">
                  Quên mật khẩu? Dùng link đăng nhập qua email ở bên dưới.
                </p>
              )}
            </div>
            <Button type="submit" className="w-full" size="lg" disabled={busy}>
              {busy
                ? mode === 'signin'
                  ? 'Đang đăng nhập…'
                  : 'Đang đăng ký…'
                : mode === 'signin'
                  ? 'Đăng nhập'
                  : 'Đăng ký'}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            {mode === 'signin' ? (
              <>
                Chưa có tài khoản?{' '}
                <button
                  type="button"
                  className="min-h-10 font-medium text-primary underline underline-offset-2"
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
                  className="min-h-10 font-medium text-primary underline underline-offset-2"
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
                <span className="text-xs text-muted-foreground">hoặc không cần mật khẩu</span>
                <span className="h-px flex-1 bg-border" />
              </div>

              {sentTo ? (
                <MailNotice testId="login-sent">
                  <p>
                    Đã gửi link đăng nhập tới <strong>{sentTo}</strong>. Mở email và bấm vào link.
                  </p>
                </MailNotice>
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
  );
}
