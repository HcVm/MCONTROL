import type { IncomingHttpHeaders } from 'http';
const clients = new Set(
  ['localhost', '127.0.0.1', '[::1]'].flatMap((host) =>
    [5173, 4173].map((port) => 'http://' + host + ':' + port),
  ),
);
export function allowedOrigin(origin?: string) {
  if (!origin || clients.has(origin)) return true;
  return (process.env.MCONTROL_CLIENT_ORIGINS || '').split(',').some((value) => value.trim() === origin);
}
export function directLocal(address: string | undefined, headers: IncomingHttpHeaders) {
  if (!address || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address)) return false;
  if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(headers.host || '')) return false;
  return !Object.keys(headers).some(
    (h) => h === 'forwarded' || h === 'via' || h === 'x-real-ip' || h.startsWith('x-forwarded-'),
  );
}
