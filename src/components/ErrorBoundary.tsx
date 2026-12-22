import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Shown instead of the default screen, e.g. to keep a screen's chrome. */
  fallback?: (error: Error, reset: () => void) => ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Catches a render-time throw and shows something readable.
 *
 * Without one of these, React 18 unmounts the whole tree when any component
 * throws — the user is left on a blank white page with no message, no button
 * and, on a phone, no console to look at. A blank page also looks exactly like
 * a failed deploy or a dead network, so it sends people to fix the wrong thing.
 *
 * The error text is shown on purpose. On a phone it is the only way to tell a
 * bad chunk from a bad response, and this app ships no secrets through error
 * messages: they come from our own code or from Supabase's client.
 *
 * It does NOT catch errors thrown inside an event handler or a promise — React
 * boundaries never see those, and they do not blank the screen either.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Màn hình gặp lỗi', error, info.componentStack);
  }

  reset = () => this.setState({ error: null });

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(error, this.reset);

    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
        <h1 className="text-lg font-semibold">Màn hình này gặp lỗi</h1>
        <p className="text-sm text-muted-foreground">
          Lỗi đã được ghi lại. Thử lại, hoặc tải lại ứng dụng nếu vẫn không được.
        </p>
        <p className="max-w-full break-words rounded-xl bg-surface-subtle px-3 py-2 text-xs text-muted-foreground">
          {error.message || 'Không có thông tin lỗi.'}
        </p>
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={this.reset}
            className="h-10 rounded-xl border border-border-strong bg-surface px-4 text-sm font-medium"
          >
            Thử lại
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-10 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Tải lại ứng dụng
          </button>
        </div>
      </div>
    );
  }
}
