# FLYT Admin — Production Audit & Implementation Map

Generated during Batch 1–2 production wiring (Admin Login → Dashboard → Live Ops → Ride / Customer / Pilot detail).

## Module status

| Module | Status | API | Notes |
|--------|--------|-----|-------|
| Auth login | Live | `POST /auth/admin/login` | JWT + refresh stored; refresh on 401 |
| Token refresh | Live | `POST /auth/refresh` | Wired in `api-client.ts` |
| Dashboard | Live | `GET /admin/dashboard?from&to` | Expanded KPIs + charts |
| Live Operations | Live | `GET /admin/live-operations` | Real GPS; stale hidden; socket refresh |
| Fleet pilots map data | Live | `GET /admin/fleet/pilots` | REST snapshot for map |
| Rides list/detail | Live | `GET /admin/rides`, `GET /admin/rides/:id` | UUID ids; OTP hash redacted |
| Customers list/detail | Live | `GET /admin/customers`, `GET /admin/customers/:id` | Stats + history |
| Customer suspend | Live | `PATCH /admin/customers/:id/status` | Reason + audit log |
| Pilots list/detail | Live | `GET /admin/pilots`, `GET /admin/pilots/:id` | Documents metadata (no storage keys) |
| Pilot approve/reject/status | Live | `POST .../approve`, `.../reject`, `PATCH .../status` | Audited |
| SOS / Safety | Live (existing) | `/admin/sos/*` | Already production-oriented |
| Surge / Heatmap | Live (existing) | `/admin/pricing/*`, `/admin/heatmap/*` | Existing modules |
| Payments / finance | Live | `GET /admin/finance/overview`, payments, commissions, payouts, cash-collections | Mark payout paid + settle cash audited; refund create later |
| Payment detail | Live | `GET /admin/payments/:id` | Provider signature redacted |
| Global search | Live | `GET /admin/search` | Customers, Pilots, Rides, SOS |
| Audit logs | Live | `GET /admin/audit-logs` | Filter by action |
| Scheduled rides | Live | `GET /admin/scheduled-rides` | Attention queues; no force-dispatch |
| Pilot KYC documents | Live | `POST .../documents/:id/review` | View path + approve/reject |
| Vehicles | Live | `GET /admin/vehicles`, `GET/PATCH .../status` | Status maps to ACTIVE/PENDING/INACTIVE/REJECTED; docs via Pilot |
| Support tickets | Live | `GET/PATCH /admin/support-tickets`, customer `POST /customers/me/support-tickets` | Status mapped to OPEN/IN_PROGRESS/RESOLVED; category/priority defaults until schema expands |
| Promotions | Live | `GET/POST/PATCH /admin/promotions` | CMS promo list create/pause; banners still demo |
| Notifications / CMS banners | Mock | — | Inbox/composer + banner model later |
| Base pricing rate cards | Live | `GET/PATCH /admin/pricing-configurations` | Audited edits; surge remains separate |
| Fine-grained RBAC | Partial | UserType.ADMIN gate | Permission codes seeded, not enforced per-route |

## Socket events used by Admin

- `admin:ride:update`
- `admin:pilot:location`
- `admin:sos:alert` / `admin:sos:update`

Client: `src/lib/admin-socket.ts`

## Production config required

- `NEXT_PUBLIC_DEMO_MODE=false`
- `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_API_BASE_URL`
- `NEXT_PUBLIC_SOCKET_URL`
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (maps)
- Backend JWT secrets, Postgres, Redis

## Definition of done for Batch 1–2 milestone

1. Admin login against backend JWT
2. Dashboard KPIs from Postgres aggregations
3. Live Operations from `/admin/live-operations` with real coordinates
4. Ride / Customer / Pilot detail from backend
5. Pilot approve / Customer suspend audited via backend
