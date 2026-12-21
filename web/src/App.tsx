import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { InviteAcceptPage } from './pages/InviteAcceptPage';
import { HomePage } from './pages/HomePage';
import { TabletopPage } from './pages/TabletopPage';
import { PeoplePage } from './pages/PeoplePage';
import { ProfilePage } from './pages/ProfilePage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { VersusPage } from './pages/VersusPage';
import { TierListPage } from './pages/TierListPage';
import { RandomPage } from './pages/RandomPage';
import { GachaPage } from './pages/GachaPage';
import { AchievementsPage } from './pages/AchievementsPage';
import { AdminPage } from './pages/AdminPage';
import { SettingsPage } from './pages/SettingsPage';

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
        <Route path="/invite/:token" element={<InviteAcceptPage />} />
        {!authenticated ? (
          <Route path="*" element={<LoginPage />} />
        ) : (
          <Route
            path="*"
            element={
              <Layout>
                <Routes>
                  <Route path="/" element={<TabletopPage />} />
                  <Route path="/dashboard" element={<HomePage />} />
                  <Route path="/people" element={<PeoplePage />} />
                  <Route path="/profiles/:id" element={<ProfilePage />} />
                  <Route path="/leaderboard" element={<LeaderboardPage />} />
                  <Route path="/versus" element={<VersusPage />} />
                  <Route path="/tiers" element={<TierListPage />} />
                  <Route path="/random" element={<RandomPage />} />
                  <Route path="/gacha" element={<GachaPage />} />
                  <Route path="/achievements" element={<AchievementsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/admin" element={<AdminPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Layout>
            }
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
