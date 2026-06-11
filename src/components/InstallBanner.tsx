import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';

const DISMISS_KEY = 'install-banner-dismissed';

export function InstallBanner() {
  const { canInstall, promptInstall } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem(DISMISS_KEY) === '1'
  );

  if (!canInstall || dismissed) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1');
    setDismissed(true);
  };

  return (
    <div
      className="flex items-center gap-2 border-b border-border bg-primary/10 px-4 py-2"
      data-testid="install-banner"
    >
      <Download className="h-4 w-4 shrink-0 text-primary" />
      <p className="flex-1 text-xs">Cài app vào màn hình chính để mở nhanh và dùng offline.</p>
      <Button size="sm" onClick={() => void promptInstall()}>
        Cài đặt
      </Button>
      <Button size="icon" variant="ghost" aria-label="Đóng gợi ý cài đặt" onClick={dismiss}>
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}
