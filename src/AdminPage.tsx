import { useEffect, useState } from "react";
import { api } from "./api";

interface User {
  id: number;
  username: string;
  role: "admin" | "auditor" | "technician";
  is_active: boolean;
}

export default function AdminPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [creating, setCreating] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<User["role"]>("technician");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  async function fetchUsers() {
    const r = await api<User[]>("/api/users/");
    if (r.ok) setUsers(r.data);
  }

  useEffect(() => {
    fetchUsers();
  }, []);

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const r = await api("/api/users/", {
      method: "POST",
      body: JSON.stringify({
        username: newUsername,
        password: newPassword,
        role: newRole,
      }),
    });
    if (r.ok) {
      setCreating(false);
      setNewUsername("");
      setNewPassword("");
      setNewRole("technician");
      setToast("User created.");
      fetchUsers();
    } else {
      setError(r.data.detail || "Create failed.");
    }
  }

  async function changeRole(id: number, role: string) {
    const r = await api(`/api/users/${id}/`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    });
    setToast(r.ok ? "Role updated." : r.data.detail || "Update failed.");
    fetchUsers();
  }

  async function deactivate(id: number) {
    if (!confirm("Deactivate this user?")) return;
    const r = await api(`/api/users/${id}/`, { method: "DELETE" });
    setToast(r.ok ? "User deactivated." : r.data.detail || "Deactivation failed.");
    fetchUsers();
  }

  async function resetPassword(id: number) {
    const pw = prompt("New password (12+ chars, no spaces):");
    if (!pw) return;
    const r = await api(`/api/users/${id}/reset-password/`, {
      method: "POST",
      body: JSON.stringify({ password: pw }),
    });
    setToast(r.ok ? "Password reset." : r.data.detail || "Reset failed.");
  }

  return (
    <div className="page">
      <header className="page-header">
        <h1>Users</h1>
        <button className="primary" onClick={() => setCreating(true)}>
          Create user
        </button>
      </header>

      <table className="table">
        <thead>
          <tr>
            <th>Username</th>
            <th>Role</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.username}</td>
              <td>
                <select
                  value={u.role}
                  onChange={(e) => changeRole(u.id, e.target.value)}
                >
                  <option value="technician">Technician</option>
                  <option value="auditor">Auditor</option>
                  <option value="admin">Admin</option>
                </select>
              </td>
              <td>{u.is_active ? "Active" : "Inactive"}</td>
              <td className="actions">
                <button onClick={() => resetPassword(u.id)}>Reset password</button>
                {u.is_active && (
                  <button className="danger" onClick={() => deactivate(u.id)}>
                    Deactivate
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {creating && (
        <div className="modal-backdrop" onClick={() => setCreating(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={createUser}>
            <h2>Create user</h2>
            <label>
              Username
              <input
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                required
              />
            </label>
            <label>
              Initial password
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </label>
            <label>
              Role
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as User["role"])}
              >
                <option value="technician">Technician</option>
                <option value="auditor">Auditor</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            {error && <p className="error">{error}</p>}
            <div className="modal-actions">
              <button type="button" onClick={() => setCreating(false)}>
                Cancel
              </button>
              <button type="submit" className="primary">
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div className="toast" onClick={() => setToast(null)}>
          {toast}
        </div>
      )}
    </div>
  );
}