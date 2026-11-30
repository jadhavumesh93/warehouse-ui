import { type ReactNode } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  Link,
  useNavigate,
} from "react-router-dom";
import { AuthProvider, useAuth } from "./auth";
import LoginPage from "./LoginPage";
import MapPage from "./MapPage";
import ShuttlePage from "./ShuttlePage";
import DashboardPage from "./DashboardPage";
import AdminPage from "./AdminPage";

function Nav() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  if (!user) return null;
  return (
    <nav className="nav">
      <Link to="/map">Map</Link>
      <Link to="/shuttle">Shuttle</Link>
      {(user.role === "admin" || user.role === "auditor") && (
        <Link to="/dashboard">Dashboard</Link>
      )}
      {user.role === "admin" && <Link to="/admin">Users</Link>}
      <span className="nav-spacer" />
      <span className="nav-user">
        {user.username} ({user.role})
      </span>
      <button
        onClick={() => {
          logout();
          nav("/login");
        }}
      >
        Sign out
      </button>
    </nav>
  );
}

function Guard({
  children,
  roles,
}: {
  children: ReactNode;
  roles?: Array<User["role"]>;
}) {
  const { user, loading } = useAuth();
  if (loading) return <p className="loading">Loading…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <p className="error">403 — you do not have access to this page.</p>;
  }
  return <>{children}</>;
}

import type { User } from "./auth";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Nav />
        <main className="main">
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/map"
              element={
                <Guard>
                  <MapPage />
                </Guard>
              }
            />
            <Route
              path="/shuttle"
              element={
                <Guard>
                  <ShuttlePage />
                </Guard>
              }
            />
            <Route
              path="/dashboard"
              element={
                <Guard roles={["admin", "auditor"]}>
                  <DashboardPage />
                </Guard>
              }
            />
            <Route
              path="/admin"
              element={
                <Guard roles={["admin"]}>
                  <AdminPage />
                </Guard>
              }
            />
            <Route path="*" element={<Navigate to="/map" replace />} />
          </Routes>
        </main>
      </BrowserRouter>
    </AuthProvider>
  );
}