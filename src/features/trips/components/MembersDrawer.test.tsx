import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TripMember } from '@/types';
import { MembersDrawer } from './MembersDrawer';

const findUser = vi.hoisted(() => vi.fn(async () => null));
vi.mock('../services/tripMembersService', () => ({ findUserByUsername: findUser }));

const member = (id: string, displayName: string, role: 'owner' | 'editor') =>
  ({ id, tripId: 't', userId: id, displayName, role, createdAt: 0 }) as TripMember;

// Two people with the same name: only the role tells them apart.
const members = [member('1', 'An', 'owner'), member('2', 'An', 'editor')];

describe('MembersDrawer', () => {
  it('asks before removing someone, and never offers it for the owner', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn(async () => undefined);
    render(
      <MembersDrawer open onOpenChange={vi.fn()} members={members} isOwner onAdd={vi.fn()} onRemove={onRemove} />
    );

    await user.click(screen.getByRole('button', { name: 'Bỏ An khỏi chuyến' }));
    expect(onRemove).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Bỏ' }));
    expect(onRemove).toHaveBeenCalledWith(members[1]);
  });

  it('looks up a username typed with its @, then offers a guest', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn(async () => undefined);
    render(
      <MembersDrawer open onOpenChange={vi.fn()} members={members} isOwner={false} onAdd={onAdd} onRemove={vi.fn()} />
    );

    await user.type(screen.getByLabelText('Thêm người đi cùng'), '@binh{Enter}');
    expect(findUser).toHaveBeenCalledWith('binh');
    await user.click(await screen.findByRole('button', { name: /Thêm «binh» làm khách/ }));
    expect(onAdd).toHaveBeenCalledWith({ userId: null, displayName: 'binh' });
  });
});
