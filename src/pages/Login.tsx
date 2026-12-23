import { BrandMark } from '@/components/BrandMark';
import { AuthForm } from '@/components/AuthForm';

/** Shown by the auth gate when signed out. */
export function LoginScreen() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 py-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <BrandMark />
        <div>
          <h1 className="text-2xl font-bold">Kivoy</h1>
          <p className="text-sm text-muted-foreground">Lưu nơi từng đến, xếp trọn hành trình</p>
        </div>
      </div>
      <AuthForm />
    </div>
  );
}
