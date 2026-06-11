import { NavLink, Outlet } from 'react-router-dom';
import { Home, PlusCircle, Settings, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { InstallBanner } from '@/components/InstallBanner';

const navItems = [
  { to: '/', label: 'Trang chủ', icon: Home },
  { to: '/add', label: 'Thêm quán', icon: PlusCircle },
  { to: '/settings', label: 'Cài đặt', icon: Settings },
];

export function Layout() {
  const online = useOnlineStatus();

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col">
      <InstallBanner />
      {!online && (
        <div className="flex items-center justify-center gap-2 bg-amber-500 px-4 py-1.5 text-xs font-medium text-white">
          <WifiOff className="h-3.5 w-3.5" />
          Đang offline — ghi chú vẫn được lưu trên máy
        </div>
      )}
      <main className="flex-1 px-4 pb-24 pt-4">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background">
        <div className="mx-auto flex max-w-2xl items-stretch justify-around">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex flex-1 flex-col items-center gap-0.5 py-2 text-xs',
                  isActive ? 'text-primary' : 'text-muted-foreground'
                )
              }
            >
              <Icon className="h-5 w-5" />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
