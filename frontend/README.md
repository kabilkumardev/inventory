# Vallalar Fast Fashion Inventory Frontend

React and TypeScript frontend for the Vallalar Fast Fashion inventory API.

## Web development

```powershell
npm.cmd install
npm.cmd run dev
```

The web frontend runs at `http://127.0.0.1:5173`.

To change the API address, copy `.env.example` to `.env.local` and set:

```text
VITE_API_BASE_URL=http://localhost:4000/api/v1
```

## Desktop development

Start the standalone desktop app:

```powershell
cd D:\inventory
npm.cmd run desktop:dev
```

## Build Windows app

```powershell
cd D:\inventory
npm.cmd run desktop:build
```

Generated installer and executable files are written to the root `release-standalone` directory.

The standalone build bundles the frontend and Express backend. It creates a SQLite database in the Windows user-data directory and does not require Docker or Node.js at runtime.

## Checks

```powershell
npm.cmd run build
npm.cmd run lint
```
