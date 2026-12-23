import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthGate } from "@/components/AuthGate";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Layout } from "@/components/Layout";
import { ToastProvider } from "@/components/Toast";
import { AuthProvider } from "@/hooks/useAuth";
import { Skeleton } from "@/components/ui/skeleton";
import { DashboardPage } from "@/pages/Dashboard";

/*
 * Only the dashboard is in the first bundle — it is what opens from the home
 * screen. Every other screen is fetched when first visited, which keeps the
 * initial download small on the 4G someone actually travels with.
 */
const PlaceListPage = lazy(() =>
  import("@/pages/PlaceList").then((m) => ({ default: m.PlaceListPage })),
);
const SearchPage = lazy(() =>
  import("@/pages/Search").then((m) => ({ default: m.SearchPage })),
);
const OldSearchRedirect = lazy(() =>
  import("@/pages/Search").then((m) => ({ default: m.OldSearchRedirect })),
);
const PlaceDetailPage = lazy(() =>
  import("@/pages/PlaceDetail").then((m) => ({ default: m.PlaceDetailPage })),
);
const ReviewListPage = lazy(() =>
  import("@/pages/ReviewList").then((m) => ({ default: m.ReviewListPage })),
);
const AddNotePage = lazy(() =>
  import("@/pages/AddNote").then((m) => ({ default: m.AddNotePage })),
);
const EditNotePage = lazy(() =>
  import("@/pages/EditNote").then((m) => ({ default: m.EditNotePage })),
);
const SettingsPage = lazy(() =>
  import("@/pages/Settings").then((m) => ({ default: m.SettingsPage })),
);
const DestinationListPage = lazy(() =>
  import("@/pages/DestinationList").then((m) => ({
    default: m.DestinationListPage,
  })),
);
const SavedPage = lazy(() =>
  import("@/pages/Saved").then((m) => ({ default: m.SavedPage })),
);
const TripListPage = lazy(() =>
  import("@/pages/TripList").then((m) => ({ default: m.TripListPage })),
);
const TripEditorPage = lazy(() =>
  import("@/pages/TripEditor").then((m) => ({ default: m.TripEditorPage })),
);
const TripCreatePage = lazy(() =>
  import("@/features/trips/pages/TripCreate").then((m) => ({
    default: m.TripCreatePage,
  })),
);
const TripHubPage = lazy(() =>
  import("@/features/trips/pages/TripHub").then((m) => ({
    default: m.TripHubPage,
  })),
);
const InvitePage = lazy(() =>
  import("@/features/trips/pages/InvitePage").then((m) => ({
    default: m.InvitePage,
  })),
);
const SharedTripPage = lazy(() =>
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
              <Route path="/t/:shareCode" element={<SharedTripPage />} />
              {/* So does an invite: signing up is part of accepting it. */}
              <Route path="/invite/:code" element={<InvitePage />} />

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
