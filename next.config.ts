import type { NextConfig } from "next";

/**
 * Production hardening for the Admin console.
 *
 * CSP notes:
 * - `connect-src` must include the Azure API origin (REST + Socket.IO wss).
 *   If the API moves to a custom domain, update BOTH origins below.
 * - Google Maps JS API needs maps.googleapis.com / maps.gstatic.com.
 * - Next.js requires 'unsafe-inline' for its bootstrap scripts/styles;
 *   keep the rest of the policy as tight as possible.
 */
const AZURE_API_ORIGIN =
  "https://flyt-api-fweyaaf7g3d9ggck.centralindia-01.azurewebsites.net";
const AZURE_API_WS =
  "wss://flyt-api-fweyaaf7g3d9ggck.centralindia-01.azurewebsites.net";

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://maps.googleapis.com https://maps.gstatic.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  `connect-src 'self' ${AZURE_API_ORIGIN} ${AZURE_API_WS} https://maps.googleapis.com`,
  "frame-src 'self' https://maps.googleapis.com https://www.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(self)",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
