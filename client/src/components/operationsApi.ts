import { useEffect, useState } from 'react';
export const demo = import.meta.env.VITE_DEMO === '1';
export function projectApi(index: number) {
  return 'http://localhost:5000/api/projects/' + index + '/';
}
export async function request<T>(url: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    signal,
    ...(body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || response.statusText);
  return data;
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : 'Service unavailable';
}
export function useData<T>(url: string, interval = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number;
    async function load() {
      try {
        const result = await request<T>(url, undefined, signal);
        if (!signal.aborted) {
          setData(result);
          setError('');
        }
      } catch (e) {
        if (!signal.aborted) setError(message(e));
      } finally {
        if (!signal.aborted) {
          setLoading(false);
          if (interval) timer = window.setTimeout(load, interval);
        }
      }
    }
    load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [url, revision, interval]);
  return {
    data,
    error,
    loading,
    refresh: () => {
      setLoading(true);
      setRevision((v) => v + 1);
    },
  };
}
