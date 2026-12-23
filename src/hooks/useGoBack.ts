import { useNavigate } from 'react-router-dom';

/** Back in history, or to `fallback` when the screen was opened directly. */
export function useGoBack(fallback = '/'): () => void {
  const navigate = useNavigate();
  return () => {
    if (window.history.length > 1) navigate(-1);
    else navigate(fallback);
  };
}
