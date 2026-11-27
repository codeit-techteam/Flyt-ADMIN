# FLYT Admin — Production Audit & Implementation Map

Updated for multi-city production wiring (Hyderabad + Kolkata) and mock-data removal from live ops paths.

## Module status

| Module | Status | API | Notes |
|--------|--------|-----|-------|
| Auth login | Live | `POST /auth/admin/login` | JWT + refresh stored; refresh on 401 |
| Token refresh | Live | `POST /auth/refresh` | Wired in `api-client.ts` |
| Cities / ops filter | Live | `GET /admin/cities` | Sidebar + dashboard city selector; persisted in localStorage |
| Dashboard | Live | `GET /admin/dashboard?from&to&cityId` | KPIs, charts, events, fleetAttention; city-filtered |
| Zone analytics | Live | `GET /admin/analytics/zones`, `/city-snapshot` | DEMO badge only when demo mode |
| Live Operations | Live | `GET /admin/live-operations?cityId` | Real GPS; stale hidden; socket refresh |
| Fleet pilots map data | Live | `GET /admin/fleet/pilots` | REST snapshot for map |
| Rides list/detail | Live | `GET /admin/rides?cityId`, `GET /admin/rides/:id` | City from pickup GPS; no Hyderabad fallback |
| Customers list/detail | Live | `GET /admin/customers`, `GET /admin/customers/:id` | City field not yet on Customer model → "Unknown location" |
| Customer suspend | Live | `PATCH /admin/customers/:id/status` | Reason + audit log |
| Pilots list/detail | Live | `GET /admin/pilots`, `GET /admin/pilots/:id` | Uses pilot.city when present |
| Pilot approve/reject/status | Live | `POST .../approve`, `.../reject`, `PATCH .../status` | Audited |
| SOS / Safety | Live | `/admin/sos/*` | City resolved from incident GPS |
| Surge / Heatmap | Live | `/admin/pricing/*`, `/admin/heatmap/*` | Per-city; worker defaults still lean HYD — backend follow-up |
| Payments / finance | Live | `GET /admin/finance/*` | Global finance; city join not yet applied |
| Global search | Live | `GET /admin/search` | Customers, Pilots, Rides, SOS |
| Audit logs | Live | `GET /admin/audit-logs` | Powers Operational Events on dashboard |
| Scheduled rides | Live | `GET /admin/scheduled-rides` | Attention queues |
| Vehicles | Live | `GET /admin/vehicles` | Fleet attention from live list |
| Support tickets | Live | `GET/PATCH /admin/support-tickets` | |
| Promotions | Live | `GET/POST/PATCH /admin/promotions` | |
| Service Areas | Live | cities + zone analytics | Empty when no ServiceZone rows for city |
| Notifications / CMS banners | Mock | — | Inbox + banners still demo fixtures |
| Admin users | Mock | — | No backend admin roster API yet |
| Fine-grained RBAC | Partial | UserType.ADMIN gate | Permission codes seeded, not enforced per-route |

## Location resolution (critical)

1. Backend enriches rides with `cityId` / `city` / `state` via `findCityForLatLng(pickupLat, pickupLng)`.
2. Admin filters use city bounding boxes on pickup coordinates (`ride-city-filter.ts`).
3. Frontend `mapBackendRide` prefers API city fields, else GPS resolution, else **"Unknown location"** — never Hyderabad.
4. `zoneId` is null when unmapped — never forced to `gachibowli`.
5. Unresolved locations stay unknown; no silent city fallback.

## Production config required

- `NEXT_PUBLIC_DEMO_MODE=false` (default is now false)
- `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_API_BASE_URL`
- `NEXT_PUBLIC_SOCKET_URL`
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (maps)
- Backend JWT secrets, Postgres, Redis

## Remaining blockers

1. Notifications inbox + CMS banners still mock.
2. Admin users roster still mock.
3. Customer records lack a stored city — list shows "Unknown location".
4. Finance / payments not yet city-filtered.
5. Surge worker / heatmap defaults may still lean Hyderabad for pricing cells (separate from Admin display).
6. Live zone detail pages for UUID zones link to Analytics, not a dedicated detail route.
