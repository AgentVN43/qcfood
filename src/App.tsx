import { lazy, Suspense, type ComponentType, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthGate } from "@/components/AuthGate";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Layout } from "@/components/Layout";
import { ToastProvider } from "@/components/Toast";
import { AuthProvider } from "@/hooks/useAuth";
import { SplashScreen } from "@/components/SplashScreen";
import { Skeleton } from "@/components/ui/skeleton";
import { reloadLatestApp } from "@/lib/latestApp";
import { DashboardPage } from "@/pages/Dashboard";
import { NotFoundPage } from "@/pages/NotFound";

/**
 * A screen fetched when first visited. Its file is gone once a newer release is
 * out, so failing to get it means reloading into that release first.
 */
function lazyScreen(load: () => Promise<{ default: ComponentType }>) {
  return lazy(() =>
    load().catch(async (error: unknown) => {
      // Never settles: the page is on its way out.
      if (await reloadLatestApp()) return new Promise<never>(() => {});
      throw error;
    }),
  );
}

/*
 * Only the dashboard is in the first bundle — it is what opens from the home
 * screen. Every other screen is fetched when first visited, which keeps the
 * initial download small on the 4G someone actually travels with.
 */
const PlaceListPage = lazyScreen(() =>
  import("@/pages/PlaceList").then((m) => ({ default: m.PlaceListPage })),
);
const SearchPage = lazyScreen(() =>
  import("@/pages/Search").then((m) => ({ default: m.SearchPage })),
);
const OldSearchRedirect = lazyScreen(() =>
  import("@/pages/Search").then((m) => ({ default: m.OldSearchRedirect })),
);
const PlaceDetailPage = lazyScreen(() =>
  import("@/pages/PlaceDetail").then((m) => ({ default: m.PlaceDetailPage })),
);
const ReviewListPage = lazyScreen(() =>
  import("@/pages/ReviewList").then((m) => ({ default: m.ReviewListPage })),
);
const AddNotePage = lazyScreen(() =>
  import("@/pages/AddNote").then((m) => ({ default: m.AddNotePage })),
);
const EditNotePage = lazyScreen(() =>
  import("@/pages/EditNote").then((m) => ({ default: m.EditNotePage })),
);
const SettingsPage = lazyScreen(() =>
  import("@/pages/Settings").then((m) => ({ default: m.SettingsPage })),
);
const DestinationListPage = lazyScreen(() =>
  import("@/pages/DestinationList").then((m) => ({
    default: m.DestinationListPage,
  })),
);
const SavedPage = lazyScreen(() =>
  import("@/pages/Saved").then((m) => ({ default: m.SavedPage })),
);
const TripListPage = lazyScreen(() =>
  import("@/pages/TripList").then((m) => ({ default: m.TripListPage })),
);
const TripEditorPage = lazyScreen(() =>
  import("@/pages/TripEditor").then((m) => ({ default: m.TripEditorPage })),
);
const TripCreatePage = lazyScreen(() =>
  import("@/features/trips/pages/TripCreate").then((m) => ({
    default: m.TripCreatePage,
  })),
);
const TripHubPage = lazyScreen(() =>
  import("@/features/trips/pages/TripHub").then((m) => ({
    default: m.TripHubPage,
  })),
);
const InvitePage = lazyScreen(() =>
  import("@/features/trips/pages/InvitePage").then((m) => ({
    default: m.InvitePage,
  })),
);
const SharedTripPage = lazyScreen(() =>
  import("@/features/memories/pages/SharedTripPage").then((m) => ({
    default: m.SharedTripPage,
  })),
);

/** Placeholder while a screen's chunk arrives — shaped like a page, not a spinner. */
function RouteFallback() {
  return (
    <div className="space-y-3" aria-busy="true">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-28 w-full" />
    </div>
  );
}

/** Opened from a link by someone who may have nothing cached: the splash stays
 *  up while the screen arrives, instead of faint blocks on an empty page. */
function FromLink({ children }: { children: ReactNode }) {
  return <Suspense fallback={<SplashScreen />}>{children}</Suspense>;
}

/** Everything that needs an account. The gate sits inside the route tree, not around it. */
function PrivateArea() {
  return (
    <AuthGate>
      <Layout />
    </AuthGate>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Outside the gate: a shared itinerary must open with no account. */}
              <Route path="/t/:shareCode" element={<FromLink><SharedTripPage /></FromLink>} />
              {/* So does an invite: signing up is part of accepting it. */}
              <Route path="/invite/:code" element={<FromLink><InvitePage /></FromLink>} />
              <Route path="*" element={<NotFoundPage />} />

              <Route element={<PrivateArea />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/destinations" element={<DestinationListPage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/saved" element={<SavedPage />} />
                {/* Its old address, kept for links people already have. */}
                <Route
                  path="/wishlist"
                  element={<Navigate to="/saved" replace />}
                />
                <Route path="/trips" element={<TripListPage />} />
                <Route path="/trips/new" element={<TripCreatePage />} />
                <Route path="/trips/:id" element={<TripHubPage />} />
                <Route path="/trips/:id/edit" element={<TripEditorPage />} />
                <Route path="/destination/:id" element={<PlaceListPage />} />
                <Route
                  path="/destination/:id/search"
                  element={<OldSearchRedirect />}
                />
                <Route
                  path="/destination/:id/results"
                  element={<OldSearchRedirect />}
                />
                <Route path="/place/:id" element={<PlaceDetailPage />} />
                <Route path="/place/:id/reviews" element={<ReviewListPage />} />
                <Route path="/add" element={<AddNotePage />} />
                <Route path="/note/:id/edit" element={<EditNotePage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
            </Routes>
          </Suspense>
        </ToastProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
