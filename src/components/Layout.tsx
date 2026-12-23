import { useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Bookmark, Compass, Map, UserRound, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { InstallBanner } from '@/components/InstallBanner';

/**
 * Four destinations, trips first — the app is trip-centric now. Adding a place
 * is not one of them: "Khám phá" already carries a + button, and sharing from
 * Google Maps lands on /add directly, so a tab for it only split the same job
 * across two places. "Khám phá" keeps living at `/` so old links and the share
 * target still land where they always did. «Đã lưu» is the personal side: where
 * you want to go and where you have been, wanted often enough to be one tap away.
 */
const navItems = [
  { to: '/trips', label: 'Chuyến đi', icon: Map },
  { to: '/', label: 'Khám phá', icon: Compass },
  { to: '/saved', label: 'Đã lưu', icon: Bookmark },
  { to: '/settings', label: 'Cá nhân', icon: UserRound },
];

export function Layout() {
  const online = useOnlineStatus();
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  // Start each screen at the top so navigation doesn't keep the old scroll.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-lg flex-col">
      <InstallBanner />
      {!online && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 bg-warning px-4 py-1.5 text-xs font-medium text-white"
        >
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          Đang offline — đang xem bản đã lưu trên máy
        </div>
      )}
      <main ref={mainRef} className="flex-1 px-4 pb-28 pt-4">
        {/* Re-key by route so each screen plays a subtle enter animation. */}
        <div
          key={pathname}
          className="animate-in fade-in-0 slide-in-from-bottom-2 duration-200 ease-out motion-reduce:animate-none"
        >
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg">
        <div className="mx-auto flex max-w-lg items-stretch justify-around">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors',
                  isActive ? 'text-primary' : 'text-muted-foreground'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
                      isActive && 'bg-primary-soft'
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
