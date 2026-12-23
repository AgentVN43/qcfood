import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { forgetReturn, pendingReturn, rememberReturn } from '@/lib/pendingReturn';
import { InvitePage } from './InvitePage';

const auth = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  signUpWithPassword: vi.fn(async () => 'session'),
}));
const service = vi.hoisted(() => ({ getInvite: vi.fn(), joinTrip: vi.fn(async () => 'trip-1') }));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ ...auth, loading: false }) }));
vi.mock('@/components/Toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/services/profileService', async (original) => ({
  ...(await original<object>()),
  isUsernameFree: vi.fn(async () => true),
}));
vi.mock('../services/inviteService', () => service);

const tree = (
  <MemoryRouter initialEntries={['/invite/abc123']}>
    <Routes>
      <Route path="/invite/:code" element={<InvitePage />} />
      <Route path="/trips/:id" element={<p>Trong chuyến</p>} />
    </Routes>
  </MemoryRouter>
);
const invite = {
  name: 'Đà Lạt 3 ngày',
  startDate: '2026-06-12',
  endDate: '2026-06-14',
  destinationName: null,
  destinationImage: null,
  ownerName: 'An',
  tripId: null,
};

beforeEach(() => {
  forgetReturn();
  auth.user = null;
  auth.signUpWithPassword.mockClear();
  service.joinTrip.mockClear();
  service.getInvite.mockReset().mockResolvedValue(invite);
});

describe('InvitePage', () => {
  it('signs a new person up on the spot, then takes them into the trip', async () => {
    const user = userEvent.setup();
    const { rerender } = render(tree);

    expect(await screen.findByText('Đà Lạt 3 ngày')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Email'), 'binh@example.com');
    await user.type(screen.getByLabelText('Username'), 'binh');
    await user.type(screen.getByLabelText('Mật khẩu'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Đăng ký' }));

    expect(auth.signUpWithPassword).toHaveBeenCalledWith(
      'binh@example.com',
      'secret123',
      'binh',
      '/invite/abc123'
    );
    expect(service.joinTrip).not.toHaveBeenCalled();

    auth.user = { id: 'u1', email: 'binh@example.com' };
    rerender(<div>{tree}</div>);
    expect(await screen.findByText('Trong chuyến')).toBeInTheDocument();
    expect(service.joinTrip).toHaveBeenCalledTimes(1);
    expect(pendingReturn()).toBeNull();
  });

  it('asks someone already signed in before joining', async () => {
    auth.user = { id: 'u1', email: 'binh@example.com' };
    const user = userEvent.setup();
    render(tree);

    const button = await screen.findByRole('button', { name: 'Tham gia chuyến' });
    expect(service.joinTrip).not.toHaveBeenCalled();
    await user.click(button);
    expect(await screen.findByText('Trong chuyến')).toBeInTheDocument();
  });

  it('says when a link is dead, and stops sending people back to it', async () => {
    rememberReturn('/invite/abc123');
    service.getInvite.mockResolvedValue(null);
    render(tree);
    expect(await screen.findByText('Link mời không còn hiệu lực')).toBeInTheDocument();
    expect(pendingReturn()).toBeNull();
  });
});
