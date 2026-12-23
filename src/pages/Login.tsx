import { Utensils } from 'lucide-react';
import { AuthForm } from '@/components/AuthForm';

/** Shown by the auth gate when signed out. */
export function LoginScreen() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 py-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg">
          <Utensils className="h-10 w-10" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Sổ tay Ăn uống</h1>
          <p className="text-sm text-muted-foreground">Lưu quán ngon, lên lịch trình cùng bạn bè</p>
        </div>
      </div>
      <AuthForm />
    </div>
  );
}
