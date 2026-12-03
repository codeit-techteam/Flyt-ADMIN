# FLYT Admin — Azure track (Backend · DB · Storage)

The Admin Console talks **only** to the Azure-hosted backend. There is no
local-backend requirement any more. Verified live 2026-12-03
(`az resource list -g rg-flyt-production`, `GET /health`).

## Azure resources (`rg-flyt-production`, Central India)

| Track | Azure resource | Name / host | How Admin reaches it |
|---|---|---|---|
| **Backend** | App Service `flyt-api` (role `api`) + `flyt-worker` (role `worker`, BullMQ) on plan `flyt-prod-plan` | `https://flyt-api-fweyaaf7g3d9ggck.centralindia-01.azurewebsites.net` | REST `/api/v1/*`, Socket.IO, public `GET /health` |
| **DB** | Azure Database for PostgreSQL Flexible Server 16 | `flyt-prod-postgres` | Only via flyt-api/flyt-worker (`DATABASE_URL`, Key Vault). Never from the browser. |
| **Storage** | StorageV2, LRS, HTTPS-only, TLS 1.2, no public blob access | `flytproductionstorage` — containers: `customer-profiles`, `pilot-profiles`, `pilot-kyc-documents`, `pilot-vehicles`, `customer-documents`, `ride-attachments`, `admin-uploads` | Only via flyt-api: short-lived SAS after owner/admin authorisation (Managed Identity, no account keys). Postgres `stored_files` holds metadata only. |
| Redis (queues/realtime support) | Azure Cache / Managed Redis | `flyt-prod-redis` | Only via flyt-api/flyt-worker (BullMQ + Socket.IO adapter). |

Backend health: `GET /health` → `checks { database, redis, storage, queues }`,
`GET /health/ready` is the App Service health-check path.

## Why login showed “Network request failed”

`fetch` throws that (wrapped in `src/lib/api-client.ts`, code `NETWORK`) only
when the backend never answers — it is **not** an Azure outage:

1. `next dev` loads **`.env.local`, not `.env.production`**. The old
   `.env.local` pointed at `http://localhost:5050`, where no backend runs.
2. Azure production `CORS_ORIGINS=https://admin.flyt.com` only, and the
   backend refuses to boot with localhost in production CORS — so a browser
   on `http://localhost:3000` can **never** call flyt-api directly.

## The fix (implemented)

- `.env.local` points at Azure **and** sets `NEXT_PUBLIC_API_PROXY=true`.
- `next.config.ts` rewrites proxy same-origin → Azure server-side:
  `/api/v1/:path*`, `/socket.io/:path*`, `/api/azure-health` (`/health`).
  The browser only talks to `localhost:3000`; no CORS is involved.
- `.env.production` (deployed Admin at `https://admin.flyt.com`, which **is**
  in `CORS_ORIGINS`) calls Azure directly with `NEXT_PUBLIC_API_PROXY=false`.
- Do not “fix” this by adding localhost to Azure `CORS_ORIGINS`: production
  validation in FLYT-Backend `src/config/env.ts` rejects it on purpose.

## Azure Status Track in the UI

`src/components/layout/azure-status-track.tsx` +
`src/services/azure-health.ts` poll the public Azure `/health` (via the
proxy locally) every 30 s and show **Backend · Database · Storage**
(+ Redis · Queues in the full variant):

- On the **login page** (compact) — before sign-in, so a network error can
  be told apart from a real Azure outage.
- In **Settings** (full) — plus, after sign-in, Settings → Integrations
  (`GET /admin/integrations/health`) now live-probes Azure Blob instead of
  only reporting that it is configured.

## Accounts: first admin is bootstrapped, not seeded

The production reference seed (`scripts/seed-production-reference.ts`)
deliberately creates **no users**, so a fresh production DB returns
`401 Invalid credentials` for everyone. The first `super_admin` was created
2026-12-03 via the audited bootstrap in FLYT-Backend:
`.github/workflows/production-bootstrap-admin.yml` →
`scripts/bootstrap-production-admin.ts`, run on the VNet migration runner
with the password taken only from the (now deleted)
`BOOTSTRAP_ADMIN_PASSWORD` GitHub secret. It is idempotent and will not
touch an existing admin unless re-run with `reset_password=true`.
**Rotate the bootstrapped password, and create named per-person admins via
Admin → Admin Users instead of sharing this account.**

## Run it

```bash
cd FLYT-ADMIN
cp .env.example .env.local   # already committed locally with Azure + proxy
npm run dev                  # http://localhost:3000/login
```

Restart `next dev` after changing any `.env*` file — Next inlines
`NEXT_PUBLIC_*` at startup/build, not per request.
