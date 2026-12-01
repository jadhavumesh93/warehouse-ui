# DESIGN

This document explains how I interpreted the warehouse-management brief, the
decisions I made where it left things open, and the trade-offs I accepted. It is
the design authority for the system; `README.md` covers install, run, seed, test
and deployment commands and links to the API repository's README.

## 1. Interpretation of the brief

- The warehouse is a 5×5 grid: columns A–E, rows 1–5, giving locations A1–E5.
- **A1 is a transfer point, not a storage location.** Pallets pass through A1 on
  the way in and out, but A1 is never counted as occupied, never appears in the
  occupancy statistics, and is never persisted as a pallet's location.
- **The other 24 cells are storage locations.** Each holds at most one pallet.
  "Occupied" means "a storage cell that currently holds a pallet."
- **Load** is a single action: a pallet is created and placed
  directly into its destination cell. It is not required to set the state of the pallet to be A1.
- **Unload** is a single action: the pallet is returned to A1 and removed from
  warehouse stock. The brief explicitly says there is no separate tray-clear
  step, so unload has no second stage. Hence, just like the load operation, there is no "at A1" state before removing the pallet.
- **Operations complete immediately.** No movement animation, no timing, no
  hardware communication.
- **One shuttle**, whose identifier, status and battery percentage are stored in
  the database. The brief says status editing, battery simulation and hardware
  communication are not required, so the shuttle is a read-only display.
- Where the brief is silent or leaves a scenario open — for example, how to define "daily" occupancy and whether pallet numbers can be reused — I made a decision and documented the reasoning in §13 and §15.

## 2. Scope

**Built**
- Login and role-based access (admin / auditor / technician).
- Warehouse map with legend, occupancy indicators, and display pallet details on cell(storage location) click.
- Polling is leveraged so changes from another session appear within 5 seconds.
- Load dialog with the five specified fields, validation and clear success or
  failure feedback.
- Unload from a selected occupied cell with proper error handling.
- Shuttle page (identifier, status, battery) read from the database, visible to
  all logged-in roles.
- Auditor dashboard: current occupied/free counts, a 7-day occupancy/free chart,
  and a current-pallet inspection table.
- Admin user management: create, reset password, assign auditor/technician role,
  deactivate.
- Backend-enforced permissions on every endpoint.
- Reproducible, idempotent seed of demo users, one shuttle, 25 locations, and
  seven days of history.
- Playwright end-to-end tests against the running UI and API.

**Deliberately out of scope** (allowed by the brief, recorded in §14)
- Shuttle position tracking, movement animation, battery simulation.
- Multi-shuttle routing or assignment.
- Multi-product pallets (one product line per pallet).
- Barcode scanning hardware.
- Audit log, rate limiting, multi-warehouse.

## 3. Architecture

React + TypeScript single-page application (Vite) → HTTPS → Django REST
Framework API → relational database.

- **Local database:** SQLite at the path supplied in `SQLITE_PATH`.
- **Hosted database:** a managed Postgres instance so data survives redeploys
  (the brief forbids relying on an ephemeral server filesystem).
- **Authentication:** JWT access + refresh tokens. The SPA keeps the access token in memory (React state) and stores the refresh token in localStorage; on a 401 it attempts one refresh, then redirects to login. Storing the refresh token in localStorage is convenient and survives a page reload; it is not a hardened production choice (XSS could exfiltrate it), but it matches the scope of this exercise and is noted in §14.
- **Freshness:** the map polls `/api/locations/` every 3 seconds while the tab is
  visible, and refetches immediately after any successful mutation (§10).
- **API base URL:** the frontend resolves `VITE_API_BASE_URL`, then
  `REACT_APP_API_BASE_URL`, then `API_BASE_URL`, so the same build works locally
  and hosted.
- **CORS and hosts:** `CORS_ALLOWED_ORIGINS` and `DJANGO_ALLOWED_HOSTS` are read
  from environment variables, never hard-coded.

Deployment runs a free HTTPS UI host and a free HTTPS API host plus a free
managed Postgres. Free-tier cold starts are expected and documented in
`README.md`.

## 4. Data model and relationships

| Model | Fields | Notes |
|---|---|---|
| `User` | `username`, `password`, `role` (`admin` / `auditor` / `technician`), `is_active` | Custom user model; `role` drives permissions. |
| `StorageLocation` | `label` (`A1`–`E5`), `is_transfer_point` (bool) | 25 rows seeded once; `A1` has `is_transfer_point=True`. Rows persist regardless of occupancy. |
| `Pallet` | `pallet_number`, `barcode`, `item_name`, `quantity`, `location` (OneToOneField to `StorageLocation`, nullable), `created_at`, `created_by` (FK to `User`) | One product line per pallet. The row exists only while the pallet is in stock. |
| `Shuttle` | `identifier`, `status`, `battery_percentage` | **Singleton**: exactly one row, enforced by a fixed-pk upsert in the seed and a database constraint preventing a second row. |
| `OccupancySnapshot` | `date` (unique), `occupied_count`, `free_count` | Seeded for past days; today's point is computed live. |

**Relationships and constraints**

- **A pallet occupies at most one storage cell; a storage cell holds at most one
pallet**. Modelled as a nullable `OneToOneField` from `Pallet` to
`StorageLocation`; the database enforces the one-to-one at the schema level,
not only in application code.
- **Cells persist; pallets do not.** `StorageLocation` rows exist whether
  occupied or free. A `Pallet` row is created on Load and removed on Unload.
  This is why the map can always render all 25 cells.
- **A1 is never stored as a pallet's location.** On Load the pallet is written
  directly with its destination cell; on Unload the pallet row is removed. A1 is
  a coordinate rendered by the UI, not a persisted pallet state.
- **`pallet_number` is unique across all pallets in the table**. Because unload
is a hard delete (§14), every remaining row is a pallet currently in stock, so
a plain database `unique` constraint is exactly "unique among in-stock
pallets"; see §13 and §15.
- **`quantity` is a positive integer** (database check constraint plus serializer
  validation).
- **`Shuttle.battery_percentage` is constrained to 0–100.**
- **`Shuttle.status` is a constrained set of values**, seeded to `Available`;
  see §13.
- **`OccupancySnapshot.date` is unique**, which makes the seed idempotent per day
  (§11).

## 5. Roles, authentication and permissions

All endpoints except `/health/`, `/api/auth/login/` and `/api/auth/refresh/`
require a valid JWT.

| Capability | Admin | Auditor | Technician |
|---|---|---|---|
| View map, pallet details, shuttle status | ✓ | ✓ | ✓ |
| Load a pallet | ✓ | ✗ | ✓ |
| Unload a pallet | ✓ | ✗ | ✓ |
| Auditor dashboard (current counts + 7-day chart) | ✓ | ✓ | ✗ |
| Create users, reset passwords, assign roles, deactivate users | ✓ | ✗ | ✗ |

- **The backend is the source of truth.** Permissions are enforced by Django Rest Framework
  permission classes on every view. The UI hides controls a role cannot use, but
  a direct API call with the wrong role returns `403`.
- **Auditor access is read-only.** No auditor-reachable endpoint mutates state.
- **Admin can perform technician and auditor actions.** Roles are hierarchical
  for these features, not disjoint (see §15).
- **Removing a user means deactivating the account**, not deleting the row, so
  `Pallet.created_by` references remain valid and the admin retains the ability
  to reactivate. Deactivated users cannot log in and cannot refresh tokens.

## 6. API contract

All routes are prefixed with `/api/`. Summary only; request and response bodies
are defined by the serializers in the API repository.

| Method | Path | Roles | Purpose |
|---|---|---|---|
| POST | `/api/auth/login/` | public | Obtain access + refresh tokens |
| POST | `/api/auth/refresh/` | valid refresh token in body | New access token (401 if refresh invalid/expired) |
| GET | `/api/auth/me/` | any authenticated | Current user and role |
| GET | `/api/locations/` | any authenticated | All 25 cells with occupancy and, where occupied, a pallet summary |
| GET | `/api/pallets/{id}/` | any authenticated | Full pallet details |
| GET | `/api/pallets/check-number/?value=` | admin, technician | Availability check for the Load dialog (UX aid only; submit revalidates) |
| POST | `/api/pallets/load/` | admin, technician | Create a pallet and place it |
| POST | `/api/pallets/{id}/unload/` | admin, technician | Remove a pallet from stock |
| GET | `/api/shuttle/` | any authenticated | Shuttle identifier, status, battery |
| GET | `/api/dashboard/summary/` | admin, auditor | Current occupied/free counts |
| GET | `/api/dashboard/history/` | admin, auditor | Seven-day occupancy/free series |
| CRUD | `/api/users/` | admin | User administration, including a password-reset action |
| GET | `/health/` | none | Readiness check, returns 200 |

**Error format.** Every non-2xx response returns
`{"error": "<code>", "detail": "<human-readable message>"}`. The UI branches on
`error`; `detail` is shown to the user.

| Status | Example codes | When |
|---|---|---|
| 400 | `missing_field`, `invalid_quantity`, `invalid_destination` | Bad input |
| 401 | `not_authenticated`, `token_invalid`, `invalid_credentials` | Missing, tampered or expired token; bad login credentials |
| 403 | `forbidden` | Authenticated but wrong role |
| 404 | `pallet_not_found`, `location_not_found`, `user_not_found`, `not_found` | Unknown pallet or user id; unseeded shuttle |
| 409 | `destination_occupied`, `pallet_number_in_use`, `username_in_use`,`last_admin`  | Conflict with current state |

`/health/` returns 200 without authentication when the app is ready, so the
evaluator's readiness check works.

## 7. Workflows

**Map.** The grid renders all 25 locations with labels and a legend. Storage
cells are **green when free and red when occupied**, and each occupied cell also
carries a text or icon marker so colour is never the only signal. **A1 is styled
distinctly** and labelled "Transfer point". Selecting an occupied cell opens a
panel with that pallet's number, barcode, item, quantity and created timestamp;
selecting a free cell shows "free". The map is responsive (§12). It refetches
immediately after the user's own load or unload and polls every 3 seconds
otherwise (§10).

**Load.** A technician or admin opens the Load dialog with five fields: pallet
number, barcode, item/product name, quantity, and destination storage location.
The pallet-number field performs a debounced availability check and shows
*available* or *already in stock at {location}* before submit; the server
revalidates on submit. On success the dialog closes, the map refetches, the
destination cell turns red, and a success message names the pallet and
destination. On failure the dialog stays open, the offending field is
highlighted, and the message explains the cause (for example "B2 is occupied;
choose another cell").

**Unload.** A technician or admin selects an occupied cell and presses Unload,
after a confirmation step. The API removes the pallet from stock, the map
refetches, and the cell turns green. If the pallet was removed by another session
first, the UI reports "already removed" and refreshes.

**Shuttle.** A read-only page shows the one shuttle's identifier, status and
battery percentage, read from the database. It is visible to every logged-in
role. Load and unload do not modify the shuttle, because operations complete immediately and hardware simulation is out of scope (§13).

**Auditor dashboard.** Available to auditors and admins. It shows the current
occupied and free storage counts for the 24 storage cells, the seven-day
occupancy/free chart (§11), and a current-pallet table (pallet number, item,
quantity, location) for inspection. The chart is described in §11 and the current
counts are computed live from the `Pallet` table.

**User administration.** Admins see a user list and can create a user (username,
role, initial password), reset a password, change a role, and deactivate a user.
Every action calls an admin-only endpoint; the UI does not hide the fact that
non-admins would be rejected (§5).

## 8. Validation, constraints and safeguards

**Validation rules**

| Rule | Enforced by |
|---|---|
| Required fields present and non-empty | Client and API view |
| `quantity` is an integer ≥ 1 | Client and API plus database check constraint |
| Destination is a storage cell, not A1 | API (and `is_transfer_point` data) |
| Destination is currently free | API plus the database unique constraint on `Pallet.location` |
| `pallet_number` unique among in-stock pallets | API plus database unique constraint |
| `barcode` non-empty | Client and API |
| Unload only from an occupied cell | API |
| A user may not act outside their role | DRF permission classes on every view |
| Shuttle battery is 0–100 | Database constraint |
| One shuttle row only | Database constraint plus fixed-pk seed upsert |

**Safeguards**
- **Database constraints back every invariant** that matters (one pallet per cell,
  unique in-stock pallet number, one shuttle row, battery range). Application code
  does not rely solely on "check then write".
- **Confirmation before unload** and **before user deactivation**, because both are
  destructive from the user's point of view.
- **Backend enforcement of every permission**, with the UI hiding controls as a
  convenience only.
- **Idempotent, non-destructive seed** (§11 and §15) so re-running setup cannot
  duplicate demo accounts or destroy non-demo data.

## 9. Failure scenarios and consequences

| Scenario | Behaviour |
|---|---|
| Two users load to the same cell concurrently | The second request receives `409 destination_occupied`; the dialog explains and the map refreshes |
| Two users load the same pallet number concurrently | The second receives `409 pallet_number_in_use`; the availability check also warns before submit |
| Unload a pallet already removed elsewhere | `404 pallet_not_found`; UI reports "already removed" and refreshes |
| Unload a nonexistent pallet (a free cell has no pallet id) | The UI only offers Unload on an occupied cell; a direct API call returns`404 pallet_not_found` |
| Access token expired | One refresh attempt; on failure, redirect to login |
| Refresh token invalid or user deactivated | Redirect to login; no state changes are applied |
| Polling request fails | Client retries; after repeated failures a "connection lost" banner appears until the next success |
| User attempts an action their role forbids | API returns `403`; UI also hides the control |
| Invalid input | Client-side check prevents submit where possible; API returns `400` with a field-level message |

**Consequences of actions**
- **Load** increases occupied count by one and creates a stock record; it is
  reversible only by unloading.
- **Unload** removes the pallet from stock permanently; the row is deleted, so no audit trail of unloaded pallets is retained (see §14 and §16).
- **Deactivating a user** prevents future login and token refresh but does not invalidate an already-issued access token before it expires (see §14).
- **Changing a user's role** takes effect on the next request because permissions
  are checked per request, not cached in the token's claims for authorisation.

## 10. Freshness: the five-second requirement

The map polls `/api/locations/` every **3 seconds** while the tab is visible,
which is below the brief's five-second ceiling under normal local and network
conditions. The acting user's own change appears **immediately**, because the app
refetches right after a successful mutation rather than waiting for the next
poll. Polling pauses when the tab is hidden and resumes with an immediate
refetch when the user returns. Worst-case staleness for another session is 3
seconds.

## 11. Historical chart: meaning and provenance

Each data point is an **end-of-day snapshot** over the 24 storage cells; A1 is
excluded:

- `occupied_count` = number of storage cells holding a pallet at the end of that
  day.
- `free_count` = 24 − `occupied_count`.
- The two values always sum to 24.

**Where the data comes from.** The previous six days are seeded
`OccupancySnapshot` rows with synthetic but internally consistent values. The
seventh point (today) is **computed live** from the current `Pallet` table when
the history endpoint is called, so the most recent chart point always matches the
live map. This is why the latest point changes as users load and unload while
earlier points stay fixed.

**How the seed relates to current state.** `seed_demo` uses `get_or_create` on
date, so re-running it creates a snapshot only for dates that don't already
have one — it does not overwrite existing snapshots, and it leaves non-demo data
untouched. Seeded history is **not** generated from the
current `Pallet` table; it is sample history supplied as the brief permits, and
the only point guaranteed consistent with live state is today's live-computed
point.

## 12. Frontend structure, responsiveness and accessibility

Components are organised by feature:

- `App` → auth provider → layout with role-aware navigation
- `MapPage` → `Grid` → `Cell` → `PalletDetailsPanel`
- `LoadDialog`
- `ShuttlePage`
- `DashboardPage` (counts, chart, pallet inspection table)
- `AdminUsersPage`

Server state is handled with plain `fetch` and `useState / useEffect` in each
page; there is no state-management library and no data-fetching library. Auth
state lives in a small React context; the API base URL is resolved from
`VITE_API_BASE_URL` / `REACT_APP_API_BASE_URL` / `API_BASE_URL` in that order.

**Responsiveness.** The grid uses CSS grid with square cells that scale to the
viewport. On narrow screens the legend moves below the map, dialogs become
full-screen, and touch targets are at least 44px. The layout was checked at
approximately 375px and 1440px widths.

**Accessibility of occupancy.** Green/red is never the only indicator: occupied
cells show a text or icon marker and free cells show their state in the details
panel and legend, so the map remains readable for colour-blind users and in
greyscale.

## 13. Shuttle decision

`Shuttle` is a **singleton**: one row with `identifier`, `status` and
`battery_percentage`, enforced by a fixed-pk upsert in the seed and by a database
constraint that prevents a second row. `status` is a small fixed set of values
seeded to `Available`; `battery_percentage` is a seeded integer in 0–100.

The shuttle is **not** a live position tracker. It is not updated by load or
unload. The brief asks for a display backed by database values and explicitly
excludes status editing, battery simulation and hardware communication. A1 is
rendered as a transfer point on the map, and pallets are never persisted at A1,
so there is no shuttle state to reflect after an operation.

## 14. Trade-offs and alternatives considered

- **Unload as `POST /api/pallets/{id}/unload/` rather than
  `DELETE /api/pallets/{id}/`.** Unload is a domain operation with role checks
  and preconditions, and if unloaded pallets are ever retained for audit it
  becomes a status transition rather than a deletion; an action endpoint survives
  that change while `DELETE` would not. The cost is losing HTTP's built-in
idempotency, which is compensated for by returning `404 pallet_not_found` on a
repeat call (the row is gone after the first unload) so the UI can tell the user
the pallet is already gone. `DELETE`
  remains available if a separate admin hard-delete is ever needed.
- **Polling instead of WebSockets.** Simpler, meets the five-second requirement,
  and avoids a persistent connection on free hosting. Trade-off: up to 3 seconds
  of staleness and some redundant requests.
- **JWT instead of session cookies.** Cleaner for a separately hosted UI and API.
  Trade-off: refresh handling is required, and there is no server-side token
  revocation, so a deactivated user's existing access token remains valid until
  it expires. Documented as a limitation.
- **Seeded history instead of a scheduled snapshot job.** Allowed by the brief
  and keeps scope realistic; a production system would write a snapshot on a
  schedule.
- **Hard delete on unload.** Matches "leaves warehouse stock". No audit trail of
  unloaded pallets is kept.
- **Manual pallet numbers rather than auto-generated.** The brief's Load dialog
  says the technician enters the number, so the field stays manual. Friction from
  the uniqueness rule is reduced by a live availability check rather than
  removing the field.
- **One product line per pallet rather than multi-product pallets.** Matches the
  dialog's single item and quantity fields.

## 15. Assumptions

- A1 is never counted in occupancy statistics and is never persisted as a
  pallet's location.
- A pallet carries one product line with a positive integer quantity. One Load
  submission creates exactly one pallet.
- The pallet number is entered by the technician, per the Load dialog. It is
  unique among **current stock** only; a number becomes available again when its
  pallet is unloaded. The brief does not state this, so I chose the smallest rule
  that keeps unload and cell-detail lookup unambiguous.
- There is one shuttle. `status` is a small fixed set seeded to `Available`; it is
  not updated by any operation. `battery_percentage` is static in 0–100.
- Admins may perform technician and auditor actions.
- Removing a user means deactivating the account, not deleting the row.
- "Quantity" means units of the single product on the pallet, not the number of
  pallets.
- Demo accounts are seeded from the `EVAL_*` environment variables, so local
  evaluation uses the organiser-supplied credentials rather than embedded ones.
  Hosted passwords are not stored in either repository.
- The seed is idempotent and non-destructive: it updates demo accounts and shuttle
values in place, creates snapshot rows only for dates that don't already have
one, and does not delete non-demo data.

## 16. Deferred work

- Shuttle position tracking and movement animation (explicitly out of scope).
- Audit log of loads, unloads and admin actions.
- Multi-product pallets via a line-item table.
- Barcode scanning input.
- Bulk operations and CSV import.
- Server-side token revocation on deactivation.
- Optimistic UI with rollback.
- i18n and multi-warehouse support.

## 17. Appendix: requirement traceability

| Brief requirement | Where answered |
|---|---|
| 5×5 grid A–E / 1–5, labels, legend | §1, §7 (Map) |
| A1 transfer point distinguished; not counted | §1, §4, §7, §13, §15 |
| 24 storage cells, one pallet each | §1, §4, §8 |
| Operations complete immediately, no hardware | §1, §7, §13 |
| Unload returns to A1 and leaves stock, no tray-clear | §1, §7 (Unload) |
| All users log in | §3, §5 |
| Everyone views map, pallet details, shuttle | §5, §7 |
| Admin: all features, user CRUD, role assignment, remove access | §5, §7 (User administration) |
| Auditor: read-only, dashboard | §5, §7 |
| Technician: load and unload | §5, §7 |
| Dashboard for auditor and admin | §5, §7 |
| User admin for admin only | §5 |
| Stock operations for technician and admin | §5 |
| Backend restrictions plus UI reflection | §5, §8 |
| Map green free / red occupied, non-colour indicator | §7, §12 |
| Selecting occupied cell shows pallet details | §7 |
| Update after own operations; other sessions within 5 seconds; polling acceptable | §10 |
| Desktop and mobile usability | §12 |
| Load dialog with five fields; result shown; success or failure clear | §7 (Load) |
| Unload from selected location; state reflected | §7 (Unload) |
| Shuttle page with identifier, status, battery from DB; all roles | §7 (Shuttle), §13 |
| No shuttle editing, simulation or hardware | §13, §14 |
| Current occupied/free counts | §7 (Dashboard) |
| Seven-day occupancy/free chart | §11 |
| Reproducible sample history; daily values defined | §11 |
| Useful pallet and warehouse information | §7 (Dashboard) |
| History related to current state documented | §11 |
| Assumptions about behaviour, data, permissions, interactions | §15 |
| Validation, workflow constraints, failure scenarios, consequences | §8, §9 |
| Safeguards | §8 |
| Trade-offs | §14 |
| Deferred work | §14, §16 |
| Architecture and data relationships | §3, §4 |
| Permissions | §5 |
| Historical chart meaning | §11 |