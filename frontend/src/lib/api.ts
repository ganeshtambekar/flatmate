const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "production"
    ? "https://flatmate-sepia.vercel.app"
    : "http://127.0.0.1:8000");

export interface ApiTelemetrySnapshot {
  cacheStatus: string | null;
  processTimeMs: string | null;
  requestId: string | null;
  rateLimitRemaining: string | null;
  path: string;
}

let lastTelemetry: ApiTelemetrySnapshot | null = null;

export function getLastTelemetry(): ApiTelemetrySnapshot | null {
  return lastTelemetry;
}

export function getWsBaseUrl(): string {
  return API_BASE.replace(/^http/, "ws");
}

export function isWebSocketSupported(): boolean {
  return API_BASE.includes("localhost") || API_BASE.includes("127.0.0.1");
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("flatmate_token");
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("flatmate_refresh_token");
}

export function setToken(token: string | null, refreshToken?: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    localStorage.setItem("flatmate_token", token);
  } else {
    localStorage.removeItem("flatmate_token");
  }
  if (refreshToken !== undefined) {
    if (refreshToken) {
      localStorage.setItem("flatmate_refresh_token", refreshToken);
    } else {
      localStorage.removeItem("flatmate_refresh_token");
    }
  }
}

async function tryRotateRefreshToken(): Promise<string | null> {
  const rt = getRefreshToken();
  if (!rt) return null;
  try {
    const res = await fetch(`${API_BASE}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: rt }),
    });
    if (!res.ok) {
      setToken(null, null);
      return null;
    }
    const data = await res.json();
    setToken(data.access_token, data.refresh_token);
    return data.access_token as string;
  } catch {
    return null;
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}, _retried = false): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && !_retried && !path.includes("/api/auth/")) {
    const newAccess = await tryRotateRefreshToken();
    if (newAccess) {
      return apiFetch<T>(path, options, true);
    }
  }

  lastTelemetry = {
    cacheStatus: res.headers.get("X-Cache"),
    processTimeMs: res.headers.get("X-Process-Time-Ms"),
    requestId: res.headers.get("X-Request-ID"),
    rateLimitRemaining: res.headers.get("X-RateLimit-Remaining"),
    path,
  };

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) message = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail);
    } catch {
      // ignore parse failure
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}
