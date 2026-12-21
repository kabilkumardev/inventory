# Vallalar Fast Fashion Architecture

## System Overview

The repository has two deployment paths:

1. Docker web deployment: React frontend, Express API, and MySQL.
2. Standalone Windows deployment: Electron, bundled React frontend, bundled Express API, and SQLite.

MySQL, migrations, and Docker remain the primary web database path. SQLite is used only when the desktop backend sets `DB_DIALECT=sqlite`.

## Frontend

The frontend remains in `frontend/`.

- `src/components/`: existing reusable UI and page components.
- `src/routes/`: authentication and route guards.
- `src/hooks/`: inventory, storefront, and scanner state.
- `src/services/`: HTTP API clients.
- `src/types/`, `src/utils/`: shared types and client-side rules.
- `public/`: favicon and Vallalar brand assets.

The existing `App.tsx` remains the application composition root. A future feature-based split should move features incrementally rather than rewriting it.
The current incremental layout also separates authentication, store, admin, masters, and product UI under `src/features/`, routes and layouts under `src/app/`, and reusable controls under `src/components/common/`.

## Backend

The backend remains in `backend/`.

- `src/modules/`: business modules and routes.
- `src/models/`: Sequelize models.
- `src/config/`: environment and Sequelize configuration.
- `src/middlewares/`: authentication, validation, and error handling.
- `src/routes/`: API route composition.
- `src/docs/`: OpenAPI documentation.
- `database/migrations/`: existing Sequelize migrations.
- `database/seeders/`: existing Sequelize seeders.
- `tests/`: backend tests.

The existing MySQL migrations and seeders are not moved or rewritten. Docker continues to use MySQL.

## Desktop

The desktop application is in `desktop/`.

- `src/main.cjs`: Electron lifecycle, local HTTP servers, and backend process.
- `src/preload.cjs`: context-isolated bridge with a small IPC surface.
- `src/services/`: desktop-only configuration.
- `assets/`: Windows icon and application branding.
- `electron-builder.yml`: NSIS and portable installer configuration.

The renderer uses `contextIsolation=true`, `nodeIntegration=false`, and a preload bridge. Persistent desktop data is stored outside the installation directory through `app.getPath('userData')`.

## Docker

`docker-compose.yml` remains at the repository root. It owns MySQL, migrations, API, and Nginx frontend services. Docker builds continue using `backend/Dockerfile` and `frontend/Dockerfile`.

## Database Protection

The existing MySQL database volume is preserved. Restructuring does not run destructive migrations or delete Docker volumes. SQLite desktop initialization is isolated to desktop startup and does not affect MySQL data.

Use `npm run db:backup` to create a timestamped MySQL dump. Use `npm run db:restore -- -BackupFile <path>` only after explicit confirmation.
