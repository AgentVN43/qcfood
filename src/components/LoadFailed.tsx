import { CloudOff } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';

/** Could not be loaded, which is not the same as gone: says so, and offers a retry. */
export function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <EmptyState
      icon={CloudOff}
      title={`Không tải được ${what}`}
      description="Kiểm tra kết nối mạng rồi thử lại."
      action={<Button onClick={onRetry}>Thử lại</Button>}
    />
  );
}
