# Testing and verification

## Commands

Run from each package directory:

```powershell
# Backend: Node.js built-in test runner
Set-Location "E:\Frigga Cloud\mern-app\server"
npm test

# Frontend: Vitest + Testing Library
Set-Location "E:\Frigga Cloud\mern-app\client"
npm test
npm run lint
npm run build
```

There is no root test script. Backend JavaScript syntax checks and route imports can be run separately when backend source changes. The frontend build output is written to `client/dist`.

## Latest verified results

These checks were rerun while validating the Module 10 documentation. No application code was changed.

| Check | Result |
|---|---|
| Backend `npm test` | **80 passed, 0 failed, 0 skipped.** Uses `node:test`, mocks, and pure utilities. |
| Frontend `npm test` | **15 passed.** Uses Vitest, jsdom, and Testing Library. |
| Frontend `npm run lint` | Passed with two warnings: `react(set-state-in-effect)` in `src/pages/Patients.jsx` and `react(only-export-components)` in `src/context/AuthContext.jsx`. |
| Frontend `npm run build` | Passed. Vite reported a minified JavaScript chunk of 877.66 KB, above its 500 KB warning threshold. |
| `git diff --check` | Passed. New and updated Markdown files also passed local-link, trailing-whitespace, and final-newline checks. |

The Module 9 browser smoke check verified the protected `/patients` route redirected to login and that the registration page rendered. It did **not** execute an authenticated caregiver workflow.

## Coverage represented by the tests

The current tests include authentication and middleware, registration/login validation and password hashing, caregiver isolation, patient create/list/update/deletion guards, medication creation/status/inventory/archive guards, schedule construction, transactional dose duplicate/inventory/date checks, refill quantity/idempotency/transaction-failure behavior, mocked index-metadata verification, request validation, analytics calculations and date boundaries, and frontend auth/patient/medication/dose/refill/dashboard/analytics workflows.

## Not verified

- No test connected to a MongoDB instance.
- No isolated replica-set integration test verified deployed database indexes or actual dose/refill transaction rollback/commit behavior.
- No complete authenticated browser end-to-end test was run.
- No production startup against deployment configuration, provider deployment, or production health check was performed.
- The operational database-index verification script (`npm run verify:dose-index`) was not run because it uses the configured MongoDB URI; only run it against an explicitly isolated target. Automated tests for its metadata comparison use mocked index results.

Mocks verify application decisions and response paths, not database deployment state. Use a disposable test database and isolated test account before attempting integration or full browser workflow verification.
