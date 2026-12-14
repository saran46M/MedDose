# API reference

The Express API is mounted at `/api`. Request bodies are JSON (maximum body size 32 KB). Protected routes require:

```http
Authorization: Bearer <JWT>
```

All patient, medication, dose, refill, and analytics routes require the caregiver role. Ownership is checked through the caregiver's patient records and associated data. A foreign caregiver's resource is generally reported as not found rather than disclosed.

## Health

| Method | Endpoint | Authentication | Purpose |
|---|---|---|---|
| `GET` | `/` | None | Returns the API welcome/status response. The process only listens after MongoDB connects. |

## Authentication

Login and registration are public and rate-limited to 10 unsuccessful attempts per IP per 15-minute window; successful attempts are skipped by the limiter.

| Method | Endpoint | Authentication | Request fields / purpose |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | JSON `name`, `email`, `password`. Creates a caregiver; the server assigns the role. Returns a token and safe user fields on success. |
| `POST` | `/api/auth/login` | Public | JSON `email`, `password`. Returns a token and safe user fields on success. Invalid credentials return `401`. |
| `GET` | `/api/auth/me` | Valid bearer JWT | Returns the authenticated user's safe profile. |

Registration requires a 2–60 character name, valid email, and password with at least 8 characters and no more than 72 UTF-8 bytes. JWTs are signed with HS256 and expire after seven days.

## Patients

| Method | Endpoint | Authentication | Request fields / purpose |
|---|---|---|---|
| `POST` | `/api/patients` | Caregiver | JSON `fullName` (2–80 characters), optional `dateOfBirth` (`YYYY-MM-DD` or `null`, not in the future). Creates a caregiver-associated patient. |
| `GET` | `/api/patients` | Caregiver | Lists the authenticated caregiver's patients. |
| `GET` | `/api/patients/:patientId` | Caregiver | Gets one accessible patient. |
| `PUT` | `/api/patients/:patientId` | Caregiver | Updates `fullName` and/or `dateOfBirth`. |
| `DELETE` | `/api/patients/:patientId` | Caregiver | Deletes a patient only when no medication or dose history is retained. Otherwise returns `409`; history is not purged. |

Malformed IDs and invalid patient fields return `400`; missing or inaccessible patient records return `404`. Deletion checks for retained medication or dose records, but does not independently guard RefillLog-only history if records have been removed outside the application.

## Medications

| Method | Endpoint | Authentication | Request fields / purpose |
|---|---|---|---|
| `POST` | `/api/medications` | Caregiver | Creates a medication. Frontend fields: `patientId`, `name`, `category`, `dosageAmount`, `dosageUnit`, `unitsPerDose`, `frequency`, `scheduledTimes`, `startDate`, optional `endDate`, `inventoryQuantity`, `refillThreshold`, and optional `instructions`. |
| `GET` | `/api/medications` | Caregiver | Lists non-archived medications for the caregiver. Optional query `patientId` filters by an accessible patient. |
| `GET` | `/api/medications/patient/:patientId` | Caregiver | Lists non-archived medications for one accessible patient. |
| `GET` | `/api/medications/:medicationId` | Caregiver | Retrieves one medication after checking its patient's ownership. |
| `PUT` | `/api/medications/:medicationId` | Caregiver | Updates medication fields, including `status` (`active`, `paused`, `completed`). Patient reassignment and inventory fields are rejected; use the inventory endpoint for stock changes. |
| `PATCH` | `/api/medications/:medicationId/inventory` | Caregiver | JSON `{ "adjustment": number }`. Adjustment must be nonzero and cannot reduce stock below zero. |
| `DELETE` | `/api/medications/:medicationId` | Caregiver | Archives rather than physically deletes a medication. Returns `409` if dose history exists. |

Medication schedules support `Daily` frequency and unique `Morning`, `Afternoon`, and/or `Night` slots. Dates use `YYYY-MM-DD`; end date must not precede start date. Create-time inventory may be zero or greater.

## Doses

| Method | Endpoint | Authentication | Query/body fields / purpose |
|---|---|---|---|
| `POST` | `/api/doses/record` | Caregiver | JSON `medicationId`, `scheduledDate` (`YYYY-MM-DD`), and `timeSlot` (`Morning`, `Afternoon`, or `Night`). Records the dose as `Taken` and decrements inventory in a MongoDB transaction. |
| `GET` | `/api/doses/today-schedule` | Caregiver | Query `date` and optional `timeZone`. The requested date must be today in that time zone. Returns the caregiver-wide schedule. |
| `GET` | `/api/doses/schedule/:patientId` | Caregiver | Requires query `startDate` and `endDate`. Returns scheduled slots and their `Pending`/recorded statuses; ranges may contain at most 31 inclusive dates. |
| `GET` | `/api/doses/history/:patientId` | Caregiver | Optional `startDate` and `endDate` filter history; when both are supplied the range is at most 31 inclusive dates. |

Duplicate dose slots return `409`. Invalid IDs, dates, slots, or date ranges return `400`. Inaccessible patients/medications return `404`. Dose recording requires MongoDB transaction support. The compound unique index is declared in the dose model; deployment of that index has not been verified.

## Refills

| Method | Endpoint | Authentication | Query/body fields / purpose |
|---|---|---|---|
| `GET` | `/api/refills` | Caregiver | Lists caregiver-owned low-stock medication alerts. |
| `GET` | `/api/refills/history` | Caregiver | Lists up to 100 refill records. Optional query `patientId` filters by an accessible patient. |
| `POST` | `/api/refills` | Caregiver | JSON `medicationId`, positive safe-integer `quantityAdded`, and unique `requestId` (8–128 characters). Adds stock and records history in a MongoDB transaction. |
| `PATCH` | `/api/refills/:medicationId/status` | Caregiver | JSON `refillStatus`: `low-stock`, `refill-needed`, or `refill-ordered`. Only eligible active/paused medications at or below their threshold can be updated. |

An identical retry using the same request ID returns the existing refill response rather than adding stock again. Reusing an ID for different refill data returns `409`. Transaction behavior requires MongoDB transaction support.

## Analytics

| Method | Endpoint | Authentication | Query fields / purpose |
|---|---|---|---|
| `GET` | `/api/analytics/report` | Caregiver | Required `startDate` and `endDate` (`YYYY-MM-DD`); optional `timeZone` (defaults to UTC) and `patientId`. Returns overview, daily/weekly summaries, patient/medication analysis, and refill activity. |
| `GET` | `/api/analytics/adherence/:patientId` | Caregiver | Returns a seven-day adherence series for one accessible patient, using the last seven UTC calendar dates. |

Report ranges are inclusive and limited to **366 calendar days**. Reversed, invalid, future, or over-limit ranges return `400`. Patient filtering is caregiver-scoped. Analytics currently includes active medications and derives missed status for past unrecorded scheduled slots; it does not create missing dose logs.

## Common error behavior

Endpoints return JSON with a `success` flag and a message for handled errors. Common statuses include `400` for invalid input, `401` for missing/invalid authentication, `403` for role/origin denial, `404` for inaccessible/missing records, `409` for conflicts, `413` for oversized JSON requests, and `500` for unexpected server errors. Individual response details vary by route.
