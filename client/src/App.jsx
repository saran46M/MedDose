
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import { AuthProvider, useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import AppShell from "./components/AppShell";
import AuthPage from "./pages/AuthPage";
import Dashboard from "./pages/Dashboard";
import Patients from "./pages/Patients";
import Medications from "./pages/Medications";
import DoseTracking from "./pages/DoseTracking";
import Refills from "./pages/Refills";
import Analytics from "./pages/Analytics";
import LandingPage from "./pages/LandingPage";

function HomeRoute() {
  const { user, loading, sessionError } = useAuth();

  if (loading) {
    return (
      <main aria-live="polite" className="protected-route-loading" role="status">
        Loading MedDose…
      </main>
    );
  }

  if (user || sessionError) {
    return <Navigate to="/dashboard" replace />;
  }

  return <LandingPage />;
}

function AppRoutes() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/" element={<HomeRoute />} />

      <Route
        path="/login"
        element={
          user ? <Navigate to="/dashboard" replace /> : <AuthPage mode="login" />
        }
      />

      <Route
        path="/register"
        element={
          user ? <Navigate to="/dashboard" replace /> : <AuthPage mode="register" />
        }
      />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/patients" element={<Patients />} />
          <Route path="/medications" element={<Medications />} />
          <Route path="/doses" element={<DoseTracking />} />
          <Route path="/refills" element={<Refills />} />
          <Route path="/analytics" element={<Analytics />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
