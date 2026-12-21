# Vallalar Fast Fashion Inventory

Inventory and billing application with a React storefront/admin frontend, an Express API, and MySQL.

The desktop app is a standalone Electron package. It bundles the React frontend and Express backend and uses a local SQLite database. Docker and MySQL are not required.

## Prerequisites

- Windows 10 or Windows 11
- Node.js 20 or newer
- npm

## Docker mode

Docker remains available for the original web deployment:

```powershell
cd D:\inventory
Copy-Item .env.example .env
docker compose up -d --build
```

Docker URLs:

- Web app: `http://localhost:8080`
- API: `http://localhost:4000/api/v1`
- API documentation: `http://localhost:4000/api/docs`

Do not use `docker compose down -v` unless existing MySQL data may be deleted.

## Frontend development

```powershell
cd D:\inventory\frontend
npm.cmd install
npm.cmd run dev
```

The frontend runs at `http://127.0.0.1:5173`.

## Standalone desktop development

Run:

```powershell
cd D:\inventory
npm.cmd run desktop:dev
```

This starts Vite and opens Electron after Vite is reachable.

## Build Windows desktop app

```powershell
cd D:\inventory
npm.cmd run desktop:build
```

The standalone build creates:

- Installer: `release-standalone\<version>\Vallalar Fast Fashion Setup <version>.exe`
- Portable executable: `release-standalone\<version>\Vallalar Fast Fashion <version>.exe`
- Unpacked application: `release-standalone\<version>\win-unpacked`

Each build increments the patch version (for example, `0.0.0` to `0.0.1`). Use
`npm run desktop:build:minor` or `npm run desktop:build:major` for the other
semantic-version increments. The build also creates a dated entry in `CHANGELOG.md`.

The installer installs no Docker or database service. It includes the frontend, Express backend, SQLite driver, and local database initialization.

See [Installation and Update Guide](docs/INSTALLATION_AND_UPDATES.md) for setup, backup, restore, uninstall, and rollback steps.

## Backend development

```powershell
cd D:\inventory\backend
npm.cmd install
npm.cmd run dev
```

Backend scripts include:

- `npm.cmd run build` - Compile TypeScript
- `npm.cmd run test` - Run tests
- `npm.cmd run db:migrate` - Apply database migrations
- `npm.cmd run db:seed` - Seed database records

The Docker container runs migrations and seeds automatically.

## Database backup and restore

```powershell
npm.cmd run db:backup
npm.cmd run db:restore -- -BackupFile D:\backups\inventory-20261221.sql
```

Restore requires typing `RESTORE` and is intentionally confirmation-gated.

## Checks

```powershell
cd D:\inventory\frontend
npm.cmd run build
npm.cmd run lint

cd D:\inventory\backend
npm.cmd run typecheck
npm.cmd run test
```
