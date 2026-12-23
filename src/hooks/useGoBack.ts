import { useNavigate } from 'react-router-dom';

/**
 * Back to the screen before, or to `fallback` when this is the first one opened.
 * The browser's own history is no guide: a link tapped in a chat or a web page
 * leaves that page behind us, and going back would leave the app. The router
 * numbers the entries it made itself, starting from 0.
 */
export function useGoBack(fallback = '/'): () => void {
  const navigate = useNavigate();
  return () => {
    const { idx } = (window.history.state ?? {}) as { idx?: number };
    if (idx) navigate(-1);
    else navigate(fallback, { replace: true });
  };
}
