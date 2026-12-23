import { Loader2 } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';

/** Branded full-screen loader shown while the auth session is restoring. */
export function SplashScreen() {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-primary/5 px-6 text-center"
      data-testid="splash-screen"
    >
      <BrandMark />
      <div>
        <h1 className="text-xl font-bold">Kivoy</h1>
        <p className="text-sm text-muted-foreground">Lưu nơi từng đến, xếp trọn hành trình</p>
      </div>
      <Loader2 className="h-5 w-5 animate-spin text-primary" />
    </div>
  );
}
