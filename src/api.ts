// Thin fetch wrapper. Handles:
//   - attaching the JWT access token to every request
//   - automatic refresh on 401 (one retry)
//   - parsing the {"error","detail"} envelope from the API
import { API_BASE_URL } from "./config";

let accessToken: string | null = null;
let refreshToken: string | null = localStorage.getItem("refresh");

export function setTokens(access: string, refresh: string) {
  accessToken = access;
  refreshToken = refresh;
  localStorage.setItem("refresh", refresh);
}

export function clearTokens() {
  accessToken = null;
  refreshToken = null;
  localStorage.removeItem("refresh");
}

export function hasRefresh(): boolean {
  return !!refreshToken;
}

export function getRefresh(): string | null {
  return refreshToken;
}

async function tryRefresh(): Promise<boolean> {
  if (!refreshToken) return false;
  const res = await fetch(`${API_BASE_URL}/api/auth/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh: refreshToken }),
  });
  if (!res.ok) {
    clearTokens();
    return false;
  }
  const data = await res.json();
  accessToken = data.access;
  return true;
}

export interface ApiResult<T = any> {
  ok: boolean;
  status: number;
  data: T & { detail?: string; error?: string; field?: string };
}

export async function api<T = any>(
  path: string,
  options: RequestInit = {},
  retry = true
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };
  if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;

  const res = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });

  if (res.status === 401 && retry && refreshToken) {
    const refreshed = await tryRefresh();
    if (refreshed) return api<T>(path, options, false);
  }

  if (res.status === 204) return { ok: true, status: 204, data: null as any };

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  return { ok: res.ok, status: res.status, data };
}