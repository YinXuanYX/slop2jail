import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/HomePage';
import { TabletopPage } from './pages/TabletopPage';

const InviteAcceptPage = lazy(() =>
  import('./pages/InviteAcceptPage').then((m) => ({ default: m.InviteAcceptPage })),
);
const PeoplePage = lazy(() =>
  import('./pages/PeoplePage').then((m) => ({ default: m.PeoplePage })),
);
const AvatarStudio = lazy(() => import('./pages/AvatarStudio'));
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const LeaderboardPage = lazy(() =>
  import('./pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage })),
);
const VersusPage = lazy(() =>
  import('./pages/VersusPage').then((m) => ({ default: m.VersusPage })),
);
const TierListPage = lazy(() =>
  import('./pages/TierListPage').then((m) => ({ default: m.TierListPage })),
);
const ChatPage = lazy(() =>
  import('./pages/ChatPage').then((m) => ({ default: m.ChatPage })),
);
const RandomPage = lazy(() =>
  import('./pages/RandomPage').then((m) => ({ default: m.RandomPage })),
);
const GachaPage = lazy(() =>
  import('./pages/GachaPage').then((m) => ({ default: m.GachaPage })),
);
const AchievementsPage = lazy(() =>
  import('./pages/AchievementsPage').then((m) => ({ default: m.AchievementsPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })),
);

function RouteFallback({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={
        fullScreen
          ? 'min-h-[100dvh] bg-[var(--facet-bg)]'
          : 'min-h-[60vh]'
      }
    >
      <span className="sr-only">Loading</span>
    </div>
  );
}

function AppRoutes() {
  const { loading, authenticated, effectiveMotion } = useApp();

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[var(--facet-bg)] text-[var(--facet-text-muted)] text-sm">
        Loading FACET...
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion={effectiveMotion === 'reduced' ? 'always' : 'user'}>
      <Routes>
        <Route
          path="/invite/:token"
          element={(
            <Suspense fallback={<RouteFallback fullScreen />}>
              <InviteAcceptPage />
            </Suspense>
          )}
        />
        {!authenticated ? (
          <Route path="*" element={<LoginPage />} />
        ) : (
          <Route
            path="*"
            element={(
              <Layout>
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
                    <Route path="/" element={<TabletopPage />} />
                    <Route path="/dashboard" element={<HomePage />} />
                    <Route path="/people" element={<PeoplePage />} />
                    <Route path="/profiles/:id/avatar" element={<AvatarStudio />} />
                    <Route path="/profiles/:id" element={<ProfilePage />} />
                    <Route path="/leaderboard" element={<LeaderboardPage />} />
                    <Route path="/versus" element={<VersusPage />} />
                    <Route path="/tiers" element={<TierListPage />} />
                    <Route path="/chat" element={<ChatPage />} />
                    <Route path="/random" element={<RandomPage />} />
                    <Route path="/gacha" element={<GachaPage />} />
                    <Route path="/achievements" element={<AchievementsPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="/admin" element={<AdminPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </Layout>
            )}
          />
        )}
      </Routes>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppRoutes />
      </AppProvider>
    </BrowserRouter>
  );
}
