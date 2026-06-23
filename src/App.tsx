import type { ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { SplashScreen } from '@/components/SplashScreen';
import { ToastProvider } from '@/components/Toast';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { DashboardPage } from '@/pages/Dashboard';
import { PlaceListPage } from '@/pages/PlaceList';
import { SearchInputPage } from '@/pages/SearchInput';
import { SearchResultPage } from '@/pages/SearchResult';
import { PlaceDetailPage } from '@/pages/PlaceDetail';
import { ReviewListPage } from '@/pages/ReviewList';
import { AddNotePage } from '@/pages/AddNote';
import { EditNotePage } from '@/pages/EditNote';
import { LoginScreen } from '@/pages/Login';
import { SettingsPage } from '@/pages/Settings';
import { DestinationListPage } from '@/pages/DestinationList';
import { TripListPage } from '@/pages/TripList';
import { TripEditorPage } from '@/pages/TripEditor';
import { TripDetailPage } from '@/pages/TripDetail';

/**
 * Gates the app behind login when Supabase is configured: splash while the
 * session restores, login screen when signed out. When Supabase is not
 * configured (e.g. local-only build or tests) the app renders directly.
 */
function AuthGate({ children }: { children: ReactNode }) {
  const { configured, loading, user } = useAuth();
  if (configured && loading) return <SplashScreen />;
  if (configured && !user) return <LoginScreen />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AuthGate>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/destinations" element={<DestinationListPage />} />
              <Route path="/trips" element={<TripListPage />} />
              <Route path="/trips/new" element={<TripEditorPage />} />
              <Route path="/trips/:id" element={<TripDetailPage />} />
              <Route path="/trips/:id/edit" element={<TripEditorPage />} />
              <Route path="/destination/:id" element={<PlaceListPage />} />
              <Route path="/destination/:id/search" element={<SearchInputPage />} />
              <Route path="/destination/:id/results" element={<SearchResultPage />} />
              <Route path="/place/:id" element={<PlaceDetailPage />} />
              <Route path="/place/:id/reviews" element={<ReviewListPage />} />
              <Route path="/add" element={<AddNotePage />} />
              <Route path="/note/:id/edit" element={<EditNotePage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Routes>
        </AuthGate>
      </ToastProvider>
    </AuthProvider>
  );
}
