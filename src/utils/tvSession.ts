const STORAGE_KEY = 'beaver.tv.session';

export interface TvStoredSession {
  token: string;
  expiresAt: string;
}

export function isTvRoute(): boolean {
  const hash = window.location.hash.replace(/^#/, '').split('?')[0]?.replace(/^\//, '') ?? '';
  return hash === 'tv';
}

export function openTvRoute(): void {
  if (!isTvRoute()) {
    window.location.hash = 'tv';
  }
}

export function closeTvRoute(): void {
  if (isTvRoute()) {
    window.location.hash = '';
  }
}

function decodeTokenExpiry(token: string): number | null {
  const encoded = token.split('.')[0];
  if (!encoded) return null;
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(encoded.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

export function saveTvSession(token: string, expiresAt?: string): void {
  const expMs = expiresAt ? Date.parse(expiresAt) : decodeTokenExpiry(token);
  if (!expMs || Number.isNaN(expMs)) return;
  const payload: TvStoredSession = {
    token,
    expiresAt: new Date(expMs).toISOString(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export function readTvSession(): TvStoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TvStoredSession;
    if (!parsed?.token || !parsed.expiresAt) return null;
    if (Date.parse(parsed.expiresAt) <= Date.now() + 15_000) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearTvSession(): void {
  localStorage.removeItem(STORAGE_KEY);
}
