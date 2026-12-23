import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TravelFab } from './TravelFab';

describe('TravelFab', () => {
  it('acts on the first tap when there is no group to choose', async () => {
    const onPress = vi.fn();
    render(<TravelFab label="Nhập ảnh" onPress={onPress} />);
    await userEvent.click(screen.getByRole('button', { name: 'Nhập ảnh' }));
    expect(onPress).toHaveBeenCalledOnce();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('still opens the dial where the group matters', async () => {
    const onPick = vi.fn();
    render(<TravelFab label="Thêm địa điểm" onPick={onPick} />);
    await userEvent.click(screen.getByRole('button', { name: 'Thêm địa điểm' }));
    await userEvent.click(screen.getByRole('button', { name: /Ăn uống/ }));
    expect(onPick).toHaveBeenCalledWith('food');
  });
});
