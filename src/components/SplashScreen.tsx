import { Loader2, Utensils } from 'lucide-react';

/** Branded full-screen loader shown while the auth session is restoring. */
export function SplashScreen() {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-primary/5 px-6 text-center"
      data-testid="splash-screen"
    >
      <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg">
        <Utensils className="h-10 w-10" />
      </div>
      <div>
        <h1 className="text-xl font-bold">Sổ tay Ăn uống</h1>
        <p className="text-sm text-muted-foreground">Lưu quán, ghi chú, đánh giá món ngon</p>
      </div>
      <Loader2 className="h-5 w-5 animate-spin text-primary" />
    </div>
  );
}
