import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '../components/ui/Toast';
import { ActivityPage } from '../features/activity/ActivityPage';
import { AnalyticsPage } from '../features/analytics/AnalyticsPage';
import { LoginPage, RegisterPage } from '../features/auth/AuthPages';
import { CalculatorPage } from '../features/calculator/CalculatorPage';
import { FriendsPage } from '../features/friends/FriendsPage';
import { GroupDetailPage } from '../features/groups/GroupDetailPage';
import { GroupsPage } from '../features/groups/GroupsPage';
import { LandingPage } from '../features/landing/LandingPage';
import { NotificationsPage } from '../features/notifications/NotificationsPage';
import { OverviewPage } from '../features/overview/OverviewPage';
import { PublicStatementPage } from '../features/public/PublicStatementPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { AppConfigProvider } from './AppConfigContext';
import { AuthProvider } from './AuthContext';
import { ThemeProvider } from './ThemeContext';
import { useAuth } from './useAuth';

function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-muted">
      Loading workspace...
    </div>
  );
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function GuestRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function HomeRoute() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  return user ? <OverviewPage /> : <LandingPage />;
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppConfigProvider>
          <ToastProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/share/:token" element={<PublicStatementPage />} />
                <Route path="/calculator" element={<CalculatorPage />} />
                <Route path="/welcome" element={<LandingPage />} />
                <Route
                  path="/login"
                  element={
                    <GuestRoute>
                      <LoginPage />
                    </GuestRoute>
                  }
                />
                <Route
                  path="/register"
                  element={
                    <GuestRoute>
                      <RegisterPage />
                    </GuestRoute>
                  }
                />
                <Route path="/" element={<HomeRoute />} />
                <Route
                  path="/groups"
                  element={
                    <ProtectedRoute>
                      <GroupsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/groups/:groupId"
                  element={
                    <ProtectedRoute>
                      <GroupDetailPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/friends"
                  element={
                    <ProtectedRoute>
                      <FriendsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/analytics"
                  element={
                    <ProtectedRoute>
                      <AnalyticsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/activity"
                  element={
                    <ProtectedRoute>
                      <ActivityPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/notifications"
                  element={
                    <ProtectedRoute>
                      <NotificationsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <ProtectedRoute>
                      <SettingsPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </ToastProvider>
        </AppConfigProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
