import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { CalendarPage } from './pages/CalendarPage';
import { AuthPage } from './pages/AuthPage';
import { UpdatePasswordPage } from './pages/UpdatePasswordPage';
import { SetupRequiredPage } from './pages/SetupRequiredPage';
import { useAuth } from './features/auth/AuthProvider';
import { isSupabaseConfigured } from './lib/supabase/client';

function LoadingScreen() {
  return (
    <main className="loading-screen" aria-label="Загрузка приложения">
      <div className="brand-mark" aria-hidden="true"><span /></div>
      <p>Готовим расписание…</p>
    </main>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { session, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <LoadingScreen />;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

export function App() {
  if (!isSupabaseConfigured) return <SetupRequiredPage />;

  return (
    <Routes>
      <Route path="/login" element={<AuthPage />} />
      <Route path="/reset-password" element={<UpdatePasswordPage />} />
      <Route
        path="/app/calendar"
        element={
          <ProtectedRoute>
            <CalendarPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/app/calendar" replace />} />
    </Routes>
  );
}
