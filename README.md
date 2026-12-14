# MedDose

**MedDose — Smart Medication & Caregiver Coordination Platform** is a MERN application for caregivers to coordinate patient profiles, medication schedules, dose records, refills, and adherence reporting. This repository presents the project implementation and verification status for a software developer internship submission.

## Problem statement

Caregivers may need to coordinate medication information and dose routines across several patients. MedDose provides one caregiver-scoped workspace for tracking patient profiles, daily schedules, inventory, refill activity, and adherence summaries.

## Objectives

- Keep patient and medication records associated with the caregiver who manages them.
- Make scheduled doses and their recorded status visible.
- Track inventory changes associated with doses and refills.
- Provide dashboard and analytics views from live API data.
- Protect authenticated routes and retain audit history where deletion would remove medication or dose history.

## Features

- Caregiver registration, login, JWT authentication, protected routes, and logout.
- Caregiver-scoped patient list, create, details, update, and guarded deletion.
- Medication creation, editing, pause/resume, completion, inventory adjustment, and archival.
- Daily medication schedules and dose recording with duplicate protection and inventory decrement.
- Low-stock alerts, refill workflow statuses, refill history, and idempotent refill recording.
- Live dashboard data and analytics reports with patient filtering and date/time-zone selection.
- Loading, empty, error, and success states in the frontend.

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for boundaries and limitations, and [docs/API.md](./docs/API.md) for all implemented routes.

## Roles and access model

The user schema defines `caregiver` and `patient` roles. The current self-service registration endpoint creates caregiver accounts; it does not accept a client-selected role. Patient, medication, dose, refill, and analytics management routes require a valid bearer JWT and the caregiver role. Controllers scope records to patients associated with the authenticated caregiver. Inaccessible patient-owned resources generally return a non-disclosing 404.

## Technology stack

| Area | Technologies |
|---|---|
| Frontend | React, Vite, React Router, Axios, Recharts, Lucide React |
| Backend | Node.js, Express, Mongoose |
| Data | MongoDB |
| Authentication | JWT, bcryptjs |
| Tests | Node.js `node:test`, Vitest, Testing Library, jsdom |
| Lint | Oxlint |

## System architecture

```mermaid
flowchart LR
  Browser[React application]
  Router[React Router and protected routes]
  ApiClient[Axios API client with bearer token]
  Express[Express API]
  Auth[JWT and caregiver authorization]
  Controllers[Controllers and validation]
  Models[Mongoose models]
  Mongo[(MongoDB)]

  Browser --> Router --> ApiClient --> Express
  Express --> Auth --> Controllers --> Models --> Mongo
  Controllers --> Express
  Express --> ApiClient
```

The frontend has no dedicated dashboard API endpoint: the dashboard combines analytics, today's schedule, refill alerts, and refill history responses. The backend starts listening only after its MongoDB connection succeeds. Dose and refill writes use MongoDB transactions and therefore need a transaction-capable deployment.

## Application workflow

1. A caregiver registers or logs in.
2. The frontend stores the issued JWT in browser `localStorage` and attaches it to API requests.
3. The caregiver manages patient profiles and their medications.
4. Daily schedules are derived from active medication schedules and dose logs. Recording a dose updates inventory and creates a dose log in a transaction.
5. Refill alerts use caregiver-owned medication inventory. Recording a refill updates inventory and writes refill history in a transaction.
6. The dashboard and analytics pages display live schedule, refill, and adherence data.
7. Logging out removes the local token; protected routes redirect to login.

## Screenshots and demonstration

No product screenshots or recorded demo video are currently included in this repository. Add genuine captures before final submission; suggested screenshots are the dashboard, patient/medication management, dose tracking, refills, and analytics.

Screenshot placeholders:

- **Dashboard:** add an actual application capture here.
- **Patient, medication, dose, refill, and analytics workflows:** add genuine captures here after running the application.

Suggested live demonstration sequence (a guide, not a claim that this end-to-end sequence has been browser-verified):

1. Register a caregiver account and log in.
2. Create a patient, then add and update a medication.
3. Review the dose schedule and record a dose.
4. Show the inventory change and duplicate-dose protection.
5. Open refill alerts, record a refill, and review refill history.
6. Open analytics and demonstrate a date range and patient filter.
7. Log out and confirm a protected page requires authentication.

## Project structure

```text
mern-app/
├── client/
│   ├── src/
│   │   ├── components/     # Shared shell and protected-route UI
│   │   ├── context/        # Authentication context
│   │   ├── pages/          # Auth, dashboard, patients, medications, doses, refills, analytics
│   │   ├── services/       # Axios API client
│   │   └── test/           # Vitest component/workflow tests
│   ├── .env.example
│   └── package.json
├── server/
│   ├── config/             # Database and security configuration
│   ├── controllers/        # API handlers
│   ├── middleware/         # Authentication and role checks
│   ├── models/             # User, Patient, Medication, DoseLog, RefillLog
│   ├── routes/             # Express API routes
│   ├── scripts/            # Operational scripts
│   ├── tests/              # Isolated backend tests
│   ├── utils/              # Validation, schedules, analytics, write guards
│   ├── .env.example
│   └── package.json
└── docs/
    ├── API.md
    ├── ARCHITECTURE.md
    ├── SETUP.md
    ├── SUBMISSION.md
    └── TESTING.md
```

There is no root `package.json`; install dependencies and run scripts from `client/` and `server/`.

## Prerequisites

- Node.js and npm. Node.js 24 was used for the verified test/build run.
- A MongoDB development database for running the application. Use a disposable or dedicated development database, not production data.
- A transaction-capable MongoDB deployment (typically a replica set) for dose and refill transactions.

## Installation and local run

Detailed Windows PowerShell instructions are in [docs/SETUP.md](./docs/SETUP.md). In brief, install dependencies separately:

```powershell
Set-Location "E:\Frigga Cloud\mern-app\server"
npm install

Set-Location "E:\Frigga Cloud\mern-app\client"
npm install
```

Configure the backend environment using [server/.env.example](./server/.env.example) as a placeholder template. For local development, set `NODE_ENV=development`, provide your own `MONGODB_URI`, and set a unique `JWT_SECRET`. Do not commit `.env` files. The frontend development API default is `http://localhost:5000/api`.

To create the backend local environment file without overwriting an existing one:

```powershell
Set-Location "E:\Frigga Cloud\mern-app\server"
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Edit `server/.env` locally with your own development values. Keep `client/.env` absent for the documented local default, or set `VITE_API_URL` to the reachable API base. Never place secrets in `VITE_` variables.

Run the backend and frontend in separate terminals:

```powershell
# Terminal 1
Set-Location "E:\Frigga Cloud\mern-app\server"
npm run dev
```

```powershell
# Terminal 2
Set-Location "E:\Frigga Cloud\mern-app\client"
npm run dev
```

Vite prints the local frontend URL (normally `http://localhost:5173`). The backend defaults to port `5000`.

## Environment configuration

| Variable | Component | Purpose |
|---|---|---|
| `NODE_ENV` | Server | Set to `production` for production security requirements; use `development` locally. |
| `PORT` | Server | Listening port; defaults to `5000`. |
| `MONGODB_URI` | Server | MongoDB connection URI. Use a dedicated development/staging database for non-production verification. |
| `JWT_SECRET` | Server | JWT signing secret; required at startup and must be at least 32 UTF-8 bytes in production. |
| `CORS_ORIGINS` | Server | Comma-separated exact frontend origins; production requires HTTPS origins. Development permits the configured Vite localhost origins. |
| `VITE_API_URL` | Client | API base URL at build/dev time. The development fallback is `http://localhost:5000/api`; production falls back to same-origin `/api`. |

The checked-in `.env.example` files contain placeholders only. `VITE_` values are included in browser bundles; never place secrets in frontend environment variables. Production hosting must either route `/api` to the backend or build with the backend API URL. See [docs/SETUP.md](./docs/SETUP.md).

## API overview

All resource endpoints are mounted under `/api`. Except for registration and login, routes require `Authorization: Bearer <token>`; caregiver data routes additionally require the caregiver role. The API route list is in [docs/API.md](./docs/API.md).

| Resource | Route group |
|---|---|
| Authentication | `/api/auth` |
| Patients | `/api/patients` |
| Medications | `/api/medications` |
| Doses | `/api/doses` |
| Refills | `/api/refills` |
| Analytics | `/api/analytics` |

`GET /` is an unauthenticated API health response. It is not a separate database integration check; the process only listens after the database connection succeeds.

## Tests and quality checks

Run from the relevant package directory:

```powershell
# Backend
Set-Location "E:\Frigga Cloud\mern-app\server"
npm test

# Frontend
Set-Location "E:\Frigga Cloud\mern-app\client"
npm test
npm run lint
npm run build
```

The latest verified results are **80 backend tests passed** and **15 frontend tests passed**. Frontend lint passed with two existing warnings (in `AuthContext.jsx` and `Patients.jsx`); the server package has no lint script. The production build passed with a Vite chunk-size warning (877.66 KB, over the 500 KB warning threshold). The tests are isolated/mock-based; they do not prove deployed MongoDB index or transaction behavior. Full results and pending checks are in [docs/TESTING.md](./docs/TESTING.md).

## Code0 AI development experience

I used Code0 as an AI assistant for post-development review, testing, reliability improvements, and documentation. Code0 assisted with analysis and targeted changes; it was not the original developer of the application. I reviewed the resulting work and ran the listed project checks.

Specific Code0-assisted tasks included:

1. **Project architecture and code review:** reviewed the client/server structure, API routes, controllers, models, and data flow to identify how existing features fit together.
2. **Backend security and business-logic review:** examined JWT authentication, caregiver ownership checks, request validation, patient deletion safeguards, and medication/inventory behavior.
3. **Frontend quality and usability review:** reviewed protected navigation and patient, medication, dose, refill, and analytics workflows, including loading and error states.
4. **Backend/frontend testing and quality verification:** expanded automated coverage and ran the backend and frontend test suites, frontend lint, and production build.
5. **Reliability improvements:** added transaction-based dose inventory/log writes, strengthened refill idempotency and transaction error handling, and added database-index metadata verification with isolated tests.

These are AI-assisted review and engineering activities, not a claim that Code0 independently designed or authored the original MedDose application. Live MongoDB transaction/index verification and a complete authenticated browser E2E flow remain unverified.

## Production build and deployment preparation

Build the static frontend from `client/` with `npm run build` (output: `client/dist`). The backend production start script is `npm start` from `server/`; it connects to MongoDB before listening. The Express server does not serve the Vite static files, so deploy the frontend and API as separate services or configure a same-origin reverse proxy for `/api`.

Before deployment, provide the real production-only values outside source control, set exact HTTPS `CORS_ORIGINS`, use a strong unique `JWT_SECRET`, and use a transaction-capable MongoDB deployment. No provider-specific deployment configuration or production deployment has been completed.

## Current limitations and future improvements

- The medication scheduler currently supports daily frequency and Morning/Afternoon/Night slots.
- Analytics accepts date ranges up to **366 inclusive calendar days**. Dose schedule/history endpoints limit supplied ranges to 31 inclusive days.
- Analytics includes currently active medications; status history is not stored. Missed doses may be derived for past scheduled slots and are not necessarily persisted as dose records.
- The dose unique compound index is declared in the schema, but deployment of that index has not been verified against a database.
- Dose and refill transaction behavior has not been verified against a replica-set test database.
- Patient write/deletion locks can remain stale after a process crash; automatic lock expiry/recovery is not implemented.
- Patient deletion does not independently check for RefillLog-only history; protecting that case remains pending.
- JWTs are stored in browser `localStorage`; an XSS issue could expose them.
- A full authenticated end-to-end workflow and production deployment remain unverified.

Potential future work includes isolated replica-set integration tests, complete browser automation, operational lock recovery, RefillLog deletion-history protection, and a deployment-specific health/readiness strategy. See [docs/SUBMISSION.md](./docs/SUBMISSION.md) for a concise demo and submission checklist.
