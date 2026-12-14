# Assignment submission and demo checklist

## Project overview

MedDose is a MERN caregiver coordination application for patient profiles, medication plans and inventory, dose schedules/history, refills, and analytics. It addresses the need to keep those records together while scoping access to the caregiver responsible for the patient.

## Main implementation

- Caregiver registration/login and protected application navigation.
- Patient management with caregiver-scoped access and history-aware deletion.
- Medication schedules, status management, and inventory adjustment.
- Dose scheduling and recording with duplicate prevention and stock updates.
- Refill alerts, workflow status, transaction-based inventory/history updates, and idempotent retries. Dose recording also updates inventory and dose history transactionally.
- Live dashboard and analytics reports.

See the [root README](../README.md), [setup guide](./SETUP.md), [API reference](./API.md), [architecture](./ARCHITECTURE.md), and [testing report](./TESTING.md) for details.

## Technology

React/Vite frontend; Node.js/Express backend; MongoDB/Mongoose data layer; JWT and bcryptjs authentication; Axios API client; Recharts; Node `node:test`; Vitest and Testing Library.

## Starting the application

1. Install dependencies in `server/` and `client/`.
2. Configure backend environment variables using placeholders in `server/.env.example`, then use a dedicated development database.
3. Start `npm run dev` in `server/`.
4. Start `npm run dev` in `client/`.
5. Open the Vite URL printed in the client terminal.

Follow [SETUP.md](./SETUP.md) for safe local setup and [API.md](./API.md) for endpoint details.

## Suggested demonstration sequence

These are demo steps to perform with an isolated development account and data. They are **not claimed as a completed end-to-end browser test**.

- [ ] Register a caregiver and log in.
- [ ] Create a patient and view/update the profile.
- [ ] Add a medication, adjust status, and check its inventory.
- [ ] Open the daily dose schedule and record a pending dose.
- [ ] Show the stock decrement and duplicate-dose protection.
- [ ] Open refill alerts, change workflow status, and record a refill.
- [ ] Show refill history and updated inventory.
- [ ] Open analytics and demonstrate date filtering and adherence summaries.
- [ ] Log out and confirm a protected route returns to login.

## Known limitations

- Full authenticated browser E2E and real MongoDB integration are pending.
- Deployed database index presence and dose/refill transactions require isolated deployment verification.
- Dose and refill transaction support requires a replica-set-capable MongoDB environment.
- Stale patient write/deletion lock recovery is not automatic.
- RefillLog-only patient deletion-history protection is pending (Stage 3B was not implemented).
- JWT storage in `localStorage` carries XSS exposure.
- No public deployment has been performed; provider configuration and credentials remain to be supplied by the deployment owner.

## Final submission checklist

- [x] Root README and supporting setup/API/architecture/testing/submission documents created.
- [x] Latest recorded unit-test, lint, and build outcomes stated with limitations.
- [ ] Perform the complete demo using isolated test data.
- [ ] Verify database indexes and dose/refill transactions against a disposable replica-set test database.
- [ ] Configure and verify a staging deployment before considering production deployment.
- [x] No secrets, database access, commit, push, or deployment were part of this documentation task.
