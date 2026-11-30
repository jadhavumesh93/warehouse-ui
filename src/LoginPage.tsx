import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "./auth";

export default function LoginPage() {
  const { login, user } = useAuth();
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // ✅ Redirect in a useEffect to prevent "Cannot update a component while rendering" errors
  useEffect(() => {
    if (user) {
      nav("/map", { replace: true });
    }
  }, [user, nav]);

  // If user is already logged in, render nothing while the useEffect redirects
  if (user) {
    return null;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const err = await login(username, password);
    setBusy(false);
    if (err) {
      setError(err);
    }
    // Note: We don't need to call nav() here. The useEffect above 
    // will automatically redirect once the `user` state updates.
  }

  return (
    <div className="login">
      <form onSubmit={submit} className="card">
        <h1>Warehouse login</h1>
        <label>
          Username
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoFocus
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}