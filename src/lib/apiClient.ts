import { auth } from './firebase';

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
}

async function getAuthHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required');
  }
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; publicRoute?: boolean } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (!options.publicRoute) {
    Object.assign(headers, await getAuthHeader());
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const payload = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!res.ok || !payload?.success) {
    throw new Error(payload?.message || `Request failed with HTTP ${res.status}`);
  }
  return payload.data;
}

export async function downloadAuthenticatedReport(dataset: string, format: 'csv' | 'json') {
  const headers = await getAuthHeader();
  const res = await fetch(`/api/v1/reports/export?dataset=${encodeURIComponent(dataset)}&format=${encodeURIComponent(format)}`, {
    headers,
  });
  if (!res.ok) {
    throw new Error('Failed to export report');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `garment-passport-${dataset}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
