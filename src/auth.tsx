import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { API_BASE_URL } from "./config";
import { api, clearTokens, hasRefresh, setTokens, getRefresh } from "./api";

export interface User {
  id: number;
  username: string;
  role: "admin" | "auditor" | "technician";
  is_active: boolean;
}

interface AuthCtx {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<string | null>;
  logout: () => void;
}

const AuthContext = createContext<AuthCtx>(null!);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // On page load, if we have a refresh token, mint a new access token and
  // fetch the profile so a reload doesn't force a re-login.
  useEffect(() => {
    async function restore() {
      if (!hasRefresh()) {
        setLoading(false);
        return;
      }
      const refresh = getRefresh()!;
      const r = await fetch(`${API_BASE_URL}/api/auth/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
      if (!r.ok) {
        clearTokens();
        setLoading(false);
        return;
      }
      const { access } = await r.json();
      setTokens(access, refresh);
      const me = await api<User>("/api/auth/me/");
      if (me.ok) setUser(me.data);
      else clearTokens();
      setLoading(false);
    }
    restore();
  }, []);

  async function login(username: string, password: string): Promise<string | null> {
    const r = await fetch(`${API_BASE_URL}/api/auth/login/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await r.json();
    if (!r.ok) return data.detail || "Login failed.";
    setTokens(data.access, data.refresh);
    const me = await api<User>("/api/auth/me/");
    if (!me.ok) {
      clearTokens();
      return me.data.detail || "Could not load profile.";
    }
    setUser(me.data);
    return null;
  }

  function logout() {
    clearTokens();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}