'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export class ApiError extends Error { constructor(readonly status: number, message: string) { super(message); } }
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api${path}`, { method: opts.method ?? (opts.body ? 'POST' : 'GET'), headers: opts.body ? { 'Content-Type': 'application/json' } : undefined, body: opts.body ? JSON.stringify(opts.body) : undefined, cache: 'no-store' }); }
  catch { throw new ApiError(0, 'No connection. Check your internet and try again.'); }
  const text = await r.text(); let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* proxy error page */ }
  if (!r.ok) {
    if (r.status === 401 && !path.startsWith('/auth/login') && !location.pathname.startsWith('/chat')) location.href = '/login';
    throw new ApiError(r.status, body?.error?.message ?? 'The server did not answer. It may be waking up; try again in a minute.');
  }
  return body;
}
/** Fetch, then refresh quietly while the tab is visible. Keeps the last good data when a refresh fails. */
export function useApi<T = any>(path: string | null, everyMs = 0) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState<string | null>(null), [loading, setLoading] = useState(!!path);
  const current = useRef(path);
  const load = useCallback(async () => {
    if (!path) return;
    try { const d = await api<T>(path); if (current.current === path) { setData(d); setError(null); } }
    catch (e: any) { if (current.current === path) setError(e.message); }
    finally { if (current.current === path) setLoading(false); }
  }, [path]);
  useEffect(() => {
    current.current = path; setLoading(!!path); void load();
    if (!everyMs) return;
    const t = setInterval(() => { if (!document.hidden) void load(); }, everyMs);
    return () => clearInterval(t);
  }, [path, everyMs, load]);
  return { data, error, loading, reload: load, setData };
}
