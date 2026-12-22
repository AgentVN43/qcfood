import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorBoundary } from './ErrorBoundary';

function Boom({ fail }: { fail: boolean }): JSX.Element {
  if (fail) throw new Error('vỡ rồi');
  return <p>nội dung</p>;
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    // React logs the caught error; the test asserts behaviour, not the noise.
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('renders its children while nothing throws', () => {
    render(
      <ErrorBoundary>
        <Boom fail={false} />
      </ErrorBoundary>
    );
    expect(screen.getByText('nội dung')).toBeInTheDocument();
  });

  it('shows a readable screen instead of a blank page when a child throws', () => {
    render(
      <ErrorBoundary>
        <Boom fail />
      </ErrorBoundary>
    );
    expect(screen.getByText('Màn hình này gặp lỗi')).toBeInTheDocument();
  });

  it('shows the error message, which on a phone is the only clue available', () => {
    render(
      <ErrorBoundary>
        <Boom fail />
      </ErrorBoundary>
    );
    expect(screen.getByText('vỡ rồi')).toBeInTheDocument();
  });

  it('offers a way back: retry and reload', () => {
    render(
      <ErrorBoundary>
        <Boom fail />
      </ErrorBoundary>
    );
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tải lại ứng dụng' })).toBeInTheDocument();
  });

  it('renders the children again after a retry that no longer throws', () => {
    function Harness() {
      return (
        <ErrorBoundary>
          <Boom fail={false} />
        </ErrorBoundary>
      );
    }
    const { rerender } = render(
      <ErrorBoundary>
        <Boom fail />
      </ErrorBoundary>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    rerender(<Harness />);
    expect(screen.getByText('nội dung')).toBeInTheDocument();
  });

  it('uses a custom fallback when one is given', () => {
    render(
      <ErrorBoundary fallback={(e) => <p>thay thế: {e.message}</p>}>
        <Boom fail />
      </ErrorBoundary>
    );
    expect(screen.getByText('thay thế: vỡ rồi')).toBeInTheDocument();
  });
});
