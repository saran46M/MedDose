
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function ProtectedRoute() {
  const { user, loading, sessionError, retrySession, logout } = useAuth();

  if (loading) {
    return (
      <main aria-live="polite" className="protected-route-loading" role="status">
        Loading MedDose…
      </main>
    );
  }

  if (sessionError) {
    return (
      <main className="protected-route-error" role="alert">
        <p>{sessionError}</p>
        <div>
          <button onClick={retrySession} type="button">Retry</button>
          <button onClick={logout} type="button">Sign in</button>
        </div>
      </main>
    );
  }

  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

export default ProtectedRoute;
