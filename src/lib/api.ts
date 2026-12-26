// Admin bearer token held strictly in memory (never stored in localStorage/sessionStorage)
let adminToken: string | null = null;

export function setAdminToken(token: string | null): void {
  adminToken = token;
}

export function getAdminToken(): string | null {
  return adminToken;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly data?: Record<string, unknown>;
  constructor(message: string, status: number, data?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (adminToken) {
    headers['Authorization'] = `Bearer ${adminToken}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'same-origin',
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let payload: Record<string, unknown> = {};
    if (contentType.includes('application/json')) {
      payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    }
    const message =
      (typeof payload.error === 'string' && payload.error) ||
      `Request failed with status ${res.status}`;
    throw new ApiError(message, res.status, payload);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export async function downloadAuthenticatedCsv(
  path: string,
  filename: string
): Promise<void> {
  const headers: Record<string, string> = {};
  if (adminToken) headers['Authorization'] = `Bearer ${adminToken}`;
  const res = await fetch(path, { headers, credentials: 'same-origin' });
  if (!res.ok) {
    throw new Error('Could not export CSV. Please ensure you are signed in.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
