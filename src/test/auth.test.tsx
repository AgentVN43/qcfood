import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { resetDb } from './helpers';

const authState: { session: { user: { id: string; email: string } } | null } = {
  session: null,
};
const signInWithOtp = vi.fn().mockResolvedValue({ error: null });
const signInWithPassword = vi.fn().mockResolvedValue({ error: null });
const signUp = vi.fn().mockResolvedValue({
  data: { user: { id: 'new-user', identities: [{}] }, session: null },
  error: null,
});
const signOut = vi.fn().mockResolvedValue({ error: null });

// Chainable query builder stub: every method returns the builder, and it is
// awaitable, resolving to an empty result set.
function queryBuilder() {
  const result = { data: [], error: null };
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'order', 'upsert', 'delete', 'match', 'insert']) {
    builder[method] = vi.fn(() => builder);
  }
  builder.maybeSingle = vi.fn(async () => ({ data: null, error: null }));
  builder.then = (resolve: (value: typeof result) => unknown) => resolve(result);
  return builder;
}

const fakeClient = {
  auth: {
    getSession: vi.fn(async () => ({ data: { session: authState.session } })),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    signInWithOtp,
    signInWithPassword,
    signUp,
    signOut,
  },
  from: vi.fn(() => queryBuilder()),
};

vi.mock('@/services/supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => fakeClient,
}));

vi.mock('@/services/imageUpload', () => ({
  uploadImage: vi.fn(),
  getThumbnailUrl: (url: string) => url,
  getFullUrl: (url: string) => url,
}));

function renderSettings() {
  return render(
    <MemoryRouter initialEntries={['/settings']}>
      <App />
    </MemoryRouter>
  );
}

beforeEach(async () => {
  await resetDb();
  authState.session = null;
  signInWithOtp.mockClear();
  signInWithPassword.mockClear();
  signUp.mockClear();
  signOut.mockClear();
});

describe('auth login screen', () => {
  it('signs in with email and password', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.type(await screen.findByLabelText('Email'), 'me@example.com');
    await user.type(screen.getByLabelText('Mật khẩu'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    await waitFor(() => expect(signInWithPassword).toHaveBeenCalledTimes(1));
    expect(signInWithPassword.mock.calls[0]?.[0]).toEqual({
      email: 'me@example.com',
      password: 'secret123',
    });
  });

  it('requires a password before signing in', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.type(await screen.findByLabelText('Email'), 'me@example.com');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(await screen.findByText('Hãy nhập mật khẩu.')).toBeInTheDocument();
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it('sends a magic link for a valid email', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.type(await screen.findByLabelText('Email'), 'me@example.com');
    await user.click(screen.getByRole('button', { name: 'Gửi link đăng nhập qua email' }));

    await waitFor(() => expect(signInWithOtp).toHaveBeenCalledTimes(1));
    expect(signInWithOtp.mock.calls[0]?.[0]).toMatchObject({ email: 'me@example.com' });
    expect(await screen.findByTestId('login-sent')).toBeInTheDocument();
  });

  it('lets a link that never left be asked for again at once, unless the server says wait', async () => {
    const user = userEvent.setup();
    renderSettings();
    const button = () => screen.getByRole('button', { name: /link/ });
    await user.type(await screen.findByLabelText('Email'), 'me@example.com');

    signInWithOtp.mockResolvedValueOnce({ error: { message: 'Failed to fetch' } } as never);
    await user.click(button());
    expect(await screen.findByText(/Không kết nối được/)).toBeInTheDocument();
    expect(button()).toBeEnabled();

    signInWithOtp.mockResolvedValueOnce({
      error: { status: 429, message: 'For security purposes, you can only request this after 40 seconds.' },
    } as never);
    await user.click(button());
    expect(await screen.findByText(/Vừa gửi một email rồi/)).toBeInTheDocument();
    expect(button()).toBeDisabled();
  });

  it('rejects an invalid email without calling Supabase', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.type(await screen.findByLabelText('Email'), 'không-phải-email');
    await user.click(screen.getByRole('button', { name: 'Gửi link đăng nhập qua email' }));

    expect(await screen.findByText('Email không hợp lệ.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInvalid();
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it('signs up with email and password (confirmation email flow)', async () => {
    const user = userEvent.setup();
    renderSettings();

    // Switch to the signup mode.
    await user.click(await screen.findByRole('button', { name: 'Đăng ký' }));

    await user.type(screen.getByLabelText('Email'), 'new@example.com');
    await user.type(screen.getByLabelText('Mật khẩu'), 'secret123');
    await user.type(screen.getByLabelText('Username'), 'New_User');
    await user.click(screen.getByRole('button', { name: 'Đăng ký' }));

    await waitFor(() => expect(signUp).toHaveBeenCalledTimes(1));
    expect(signUp.mock.calls[0]?.[0]).toMatchObject({
      email: 'new@example.com',
      password: 'secret123',
      options: { data: { username: 'new_user' } },
    });
    // No session in the mock → confirmation email notice.
    expect(await screen.findByTestId('signup-confirm')).toBeInTheDocument();
  });

  it('rejects a signup with a username friends could not type', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(await screen.findByRole('button', { name: 'Đăng ký' }));
    await user.type(screen.getByLabelText('Email'), 'new@example.com');
    await user.type(screen.getByLabelText('Username'), 'tên có dấu');
    await user.type(screen.getByLabelText('Mật khẩu'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Đăng ký' }));

    expect(
      await screen.findByText('Chỉ dùng chữ thường, số và dấu gạch dưới.')
    ).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
  });

  it('shows the signed-in account and signs out', async () => {
    authState.session = { user: { id: 'user-1', email: 'me@example.com' } };
    const user = userEvent.setup();
    renderSettings();

    expect(await screen.findByText('me@example.com')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
