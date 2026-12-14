# Local setup and environment

This guide covers local development and deployment configuration for the existing MedDose application. It does not configure or deploy a production service.

## Prerequisites

- Node.js and npm. Node.js 24 was used for the most recent verified test and build run.
- A dedicated MongoDB development database for running the API.
- A replica-set-capable MongoDB deployment to exercise dose and refill transactions. Unit tests do not require a database.

## Install dependencies

There is no root package manifest. Install each application separately:

```powershell
Set-Location "E:\Frigga Cloud\mern-app\server"
npm install

Set-Location "E:\Frigga Cloud\mern-app\client"
npm install
```

## Configure the backend

The repository includes [server/.env.example](../server/.env.example), with placeholder values. Create a local file only if one does not already exist so an existing configuration is not overwritten:

```powershell
Set-Location "E:\Frigga Cloud\mern-app\server"
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Edit `server/.env` locally. For development:

- Set `NODE_ENV=development`.
- Set `MONGODB_URI` to a development-only MongoDB database you control.
- Set a unique `JWT_SECRET`.
- `PORT` is optional and defaults to `5000`.
- `CORS_ORIGINS` is optional in development; the server includes Vite localhost origins by default.

Do not paste environment values into source files, documentation, issue trackers, or chat. Do not use production/personal data for local tests. The root `.gitignore` excludes `.env` files and permits `.env.example` templates.

The server validates `JWT_SECRET` at startup. Production additionally requires at least 32 UTF-8 bytes for the secret and one or more exact HTTPS origins in `CORS_ORIGINS`. The database connection must succeed before the server starts listening.

## Configure the frontend

[client/.env.example](../client/.env.example) contains `VITE_API_URL=/api`, intended for same-origin production routing. The Vite configuration has no API proxy. For local development, leave `client/.env` absent to use the development fallback `http://localhost:5000/api`, or configure `VITE_API_URL` to that backend URL.

`VITE_` environment values are compiled into the browser bundle. Do not put credentials, JWT secrets, MongoDB URIs, or other secrets in frontend environment variables.

## Run locally

Start the backend and frontend in separate PowerShell terminals. The backend command connects to the configured MongoDB database:

```powershell
Set-Location "E:\Frigga Cloud\mern-app\server"
npm run dev
```

```powershell
Set-Location "E:\Frigga Cloud\mern-app\client"
npm run dev
```

Open the Vite URL printed in the client terminal (normally `http://localhost:5173`). The API defaults to `http://localhost:5000`; `PORT` can change the backend port.

## Production preparation

1. Set `NODE_ENV=production`.
2. Supply `MONGODB_URI` for the intended production database, a strong unique `JWT_SECRET`, and exact HTTPS frontend origins in `CORS_ORIGINS`.
3. Configure `VITE_API_URL` at build time if the API is not routed at same-origin `/api`.
4. Build the client with `npm run build` from `client/`; serve `client/dist` using a static host.
5. Start the API with `npm start` from `server/` after production environment values are provisioned.
6. Use a transaction-capable MongoDB deployment for dose and refill writes, and verify database indexes using an explicitly isolated deployment process.

The Express API does not serve the Vite static bundle. Use separate frontend/backend hosting or a reverse proxy that routes `/api` to Express and the remaining frontend paths to the static app. No provider-specific configuration has been added or tested.

## Troubleshooting

- **Startup fails:** check that `JWT_SECRET` is present and `MONGODB_URI` points to a reachable, intended development database. The server fails startup instead of serving requests without a database connection.
- **CORS error:** confirm the frontend origin is included exactly in production `CORS_ORIGINS`; production entries must use HTTPS.
- **Client cannot reach the API:** check the `VITE_API_URL` value and ensure it is a URL base ending in `/api`, or configure the same-origin proxy.
- **Dose/refill transaction unsupported:** use a replica-set-capable test/deployment environment. The existing mock tests do not verify server-side MongoDB transaction semantics.
