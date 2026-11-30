// Resolve the API base URL from the first env var that is set, falling back
// to localhost. The three env var names are all supported so the same build
// works locally and hosted (the evaluator supplies one of them).
export const API_BASE_URL =
  (import.meta as any).env.VITE_API_BASE_URL ||
  (import.meta as any).env.REACT_APP_API_BASE_URL ||
  (import.meta as any).env.API_BASE_URL ||
  "http://127.0.0.1:8000";