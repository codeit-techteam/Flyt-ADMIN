/**
 * Central API / Socket configuration for FLYT-ADMIN.
 *
 * Two ways to reach the Azure backend (flyt-api):
 * 1. Direct (production): NEXT_PUBLIC_API_URL = https://<flyt-api>/api/v1.
 *    Works only from origins in the backend's CORS_ORIGINS
 *    (https://admin.flyt.com) — production CORS rejects localhost.
 * 2. Same-origin proxy (local dev): NEXT_PUBLIC_API_PROXY=true makes the
 *    browser call this Next app's own /api/v1, which next.config.ts
 *    rewrites to Azure server-side. No CORS, no "Network request failed"
 *    when running `next dev` on localhost against the live Azure API.
 */

const useProxy = process.env.NEXT_PUBLIC_API_PROXY === "true";

const raw =
  (process.env.NEXT_PUBLIC_API_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? '').trim() ||
  (process.env.NODE_ENV === 'development' ? 'http://localhost:5050/api/v1' : '');

const root = raw.replace(/\/$/, '');
const directApiRoot = !root ? '' : root.endsWith('/api/v1') ? root : `${root}/api/v1`;
const directOrigin = directApiRoot ? directApiRoot.replace(/\/api\/v1$/, '') : '';

const apiRoot = useProxy ? '/api/v1' : directApiRoot;
const origin = directOrigin;

export const apiConfig = {
  baseUrl: apiRoot,
  /** Same-origin ("/") in proxy mode so Socket.IO polling rides the rewrite. */
  socketUrl: useProxy ? '/' : (process.env.NEXT_PUBLIC_SOCKET_URL ?? '').trim() || origin,
  /** Public Azure health endpoint (Backend/DB/Storage track), via proxy locally. */
  azureHealthUrl: useProxy ? '/api/azure-health' : origin ? `${origin}/health` : '',
  /** Absolute Azure origin (empty in proxy mode — use relative URLs then). */
  apiOrigin: origin,
  useProxy,
  requestTimeoutMs: 20_000,
} as const;

export function isLiveApiConfigured(): boolean {
  return Boolean(apiConfig.baseUrl);
}

// Fail loudly (not silently demo) when a production build was produced
// without the Azure API URL — NEXT_PUBLIC_* vars are inlined at build time.
if (process.env.NODE_ENV === "production" && !useProxy && !directApiRoot) {
  console.error(
    "[flyt-admin] NEXT_PUBLIC_API_BASE_URL is not set for this production build. " +
      "Rebuild with the Azure API URL (see .env.example). The console will show " +
      "NOT_CONFIGURED errors instead of demo data.",
  );
}
