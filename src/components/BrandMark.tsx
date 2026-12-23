import { Route } from 'lucide-react';

/**
 * The app's mark. The splash in `index.html` draws the same shape inline,
 * because it is on screen before any of this code runs.
 */
export function BrandMark() {
  return (
    <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg">
      <Route className="h-10 w-10" aria-hidden="true" />
    </div>
  );
}
