/**
 * Central API / Socket configuration for FLYT-ADMIN.
 */

const raw =
  (process.env.NEXT_PUBLIC_API_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? '').trim() ||
  (process.env.NODE_ENV === 'development' ? 'http://localhost:5050/api/v1' : '');

const root = raw.replace(/\/$/, '');
const apiRoot = !root ? '' : root.endsWith('/api/v1') ? root : `${root}/api/v1`;
const origin = apiRoot ? apiRoot.replace(/\/api\/v1$/, '') : '';

export const apiConfig = {
  baseUrl: apiRoot,
  socketUrl: (process.env.NEXT_PUBLIC_SOCKET_URL ?? '').trim() || origin,
  requestTimeoutMs: 20_000,
} as const;

export function isLiveApiConfigured(): boolean {
  return Boolean(apiConfig.baseUrl);
}
