import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InstallBanner } from '@/components/InstallBanner';
import type { BeforeInstallPromptEvent } from '@/hooks/useInstallPrompt';

function fireBeforeInstallPrompt(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const event = new Event('beforeinstallprompt') as BeforeInstallPromptEvent;
  event.prompt = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(event, 'userChoice', {
    value: Promise.resolve({ outcome, platform: 'web' }),
  });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
}

beforeEach(() => {
  localStorage.clear();
});

describe('InstallBanner', () => {
  it('stays hidden until beforeinstallprompt fires', () => {
    render(<InstallBanner />);
    expect(screen.queryByTestId('install-banner')).not.toBeInTheDocument();
  });

  it('shows after beforeinstallprompt and calls prompt() on install click', async () => {
    const user = userEvent.setup();
    render(<InstallBanner />);
    const event = fireBeforeInstallPrompt();

    expect(await screen.findByTestId('install-banner')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cài đặt' }));
    expect(event.prompt).toHaveBeenCalledOnce();
  });

  it('hides after the prompt resolves (accepted or dismissed)', async () => {
    const user = userEvent.setup();
    render(<InstallBanner />);
    fireBeforeInstallPrompt('dismissed');

    await user.click(await screen.findByRole('button', { name: 'Cài đặt' }));
    expect(screen.queryByTestId('install-banner')).not.toBeInTheDocument();
  });

  it('remembers manual dismissal across mounts via localStorage', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<InstallBanner />);
    fireBeforeInstallPrompt();

    await user.click(await screen.findByRole('button', { name: 'Đóng gợi ý cài đặt' }));
    expect(screen.queryByTestId('install-banner')).not.toBeInTheDocument();

    unmount();
    render(<InstallBanner />);
    fireBeforeInstallPrompt();
    expect(screen.queryByTestId('install-banner')).not.toBeInTheDocument();
  });
});
