# Architecture

## Components and request flow

```mermaid
flowchart TD
  User[Caregiver in browser]
  App[React app and React Router]
  Auth[AuthContext and ProtectedRoute]
  Shell[AppShell navigation]
  Pages[Dashboard, patients, medications, doses, refills, analytics]
  Axios[Axios client and bearer-token interceptor]
  Express[Express API]
  Middleware[JWT protection and caregiver role checks]
  Controllers[Controllers and request validation]
  Mongoose[Mongoose models]
  Database[(MongoDB)]

  User --> App
  App --> Auth
  Auth --> Shell --> Pages
  Pages --> Axios --> Express
  Express --> Middleware --> Controllers --> Mongoose --> Database
  Controllers --> Express --> Axios
```

The frontend uses `AuthProvider` for session state, `ProtectedRoute` for protected pages, and `AppShell` for shared navigation/logout. The Axios interceptor reads the JWT from `localStorage` and adds it to API requests. The backend uses Express routes, authentication/role middleware, controllers, request helpers, and Mongoose models. There is no separate dashboard route: the dashboard combines several API responses.

## Data model

- **User:** name, normalized email, bcrypt-hashed password, and role. Password hashes are excluded from normal queries.
- **Patient:** profile data and caregiver associations, plus write/deletion guard state.
- **Medication:** belongs to a patient; includes dosage, daily schedule slots, date bounds, status, inventory, and refill threshold/status.
- **DoseLog:** patient, medication, scheduled date, time slot, recorded status, caregiver, and timestamp. The schema declares a unique compound index on medication/date/slot.
- **RefillLog:** patient, medication, before/added/after quantities, caregiver, timestamp, and unique request ID.

Patient management and related-record access is caregiver-scoped. Medication ownership is verified through its patient. Patient deletion is blocked when medication or dose records remain; medication archival is blocked when dose history exists. Patient deletion does not independently check for RefillLog-only history, so Stage 3B deletion-history protection remains pending.

## Medication and dose flow

Medication schedules currently support `Daily` frequency with `Morning`, `Afternoon`, and `Night` slots. Schedule utilities derive slot rows from active medication date bounds and dose logs. Dose recording checks caregiver ownership, schedule eligibility, duplicate logs, and available stock; it updates inventory and creates the dose log in a MongoDB transaction.

The duplicate-prevention index is present in the model schema, but its deployment is not confirmed. Mock tests exercise transaction outcomes and duplicate-key handling, not live MongoDB transaction or index installation.

## Refill flow

Refill alerts are selected from caregiver-owned active/paused medication at or below the inventory threshold. A recorded refill adds stock and creates the history record within `withTransaction`; a unique request ID makes retries idempotent. Dose and refill transactions require a transaction-capable MongoDB deployment, generally a replica set. This runtime behavior has not been verified against an isolated database.

## Analytics and dashboard

The dashboard composes the analytics report, caregiver-wide today's schedule, refill alerts, and refill history. Analytics uses inclusive date ranges up to 366 calendar days and an optional IANA time zone. It summarizes current active medications, dose logs, refill activity, and low-stock counts. Medication status history is not stored, and some missed statuses are derived for past slots rather than persisted.

Patient-specific dose schedule/history endpoints limit a supplied range to at most 31 inclusive days.

## Security boundaries

- Authentication middleware verifies signed, expiring JWTs and looks up the user.
- Caregiver routes use role checks and ownership filters; clients do not establish ownership by supplying IDs alone.
- Production configuration requires a strong JWT secret and exact HTTPS CORS origins.
- Helmet, a 32 KB JSON request limit, authentication rate limiting, and generic production error handling are configured.
- The frontend stores JWTs in `localStorage`, so an XSS vulnerability could expose them.
- `patientWriteGuard` coordinates concurrent patient writes/deletion with pending tokens and deletion locks. A process crash can leave stale values; automatic expiry/recovery is not implemented because removal must be race-safe.
- No production database, deployment, or live user data was used for the documented tests.
