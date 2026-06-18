import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ScreenHeaderProps {
  title: string;
  /** Optional fallback route if there is no history to go back to. */
  fallback?: string;
  /** Optional trailing content (e.g., a search box or action). */
  children?: React.ReactNode;
}

/** Shared screen header with a back arrow (history back, or fallback route). */
export function ScreenHeader({ title, fallback = '/', children }: ScreenHeaderProps) {
  const navigate = useNavigate();
  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate(fallback);
  };
  return (
    <div className="mb-3 flex items-center gap-2">
      <Button size="icon" variant="ghost" aria-label="Quay lại" onClick={goBack}>
        <ArrowLeft className="h-5 w-5" />
      </Button>
      <h1 className="flex-1 truncate text-xl font-bold">{title}</h1>
      {children}
    </div>
  );
}
