import { useEffect, useState } from 'react';
import { MapPinOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '@/components/EmptyState';
import { SplashScreen } from '@/components/SplashScreen';
import { Button } from '@/components/ui/button';
import { reloadLatestApp } from '@/lib/latestApp';

/**
 * An address no screen answers to. A saved copy of the app may simply be older
 * than the link, so that is ruled out before saying the page does not exist.
 */
export function NotFoundPage() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(() => !!navigator.serviceWorker?.controller);

  useEffect(() => {
    if (!checking) return;
    void reloadLatestApp().then((reloading) => {
      if (!reloading) setChecking(false);
    });
  }, [checking]);

  if (checking) return <SplashScreen />;
  return (
    <EmptyState
      icon={MapPinOff}
      title="Không tìm thấy trang này"
      description="Link có thể bị thiếu hoặc thừa ký tự. Kiểm tra lại link, hoặc nhờ người gửi gửi lại."
      action={<Button onClick={() => navigate('/')}>Về trang chủ</Button>}
    />
  );
}
