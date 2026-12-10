# JKCS-MS Inventory UI

React + TypeScript frontend for the JKCS-MS inventory API.

## Run locally

1. Start the JKCS-MS backend and its configured database. The API defaults to `http://localhost:4000/api/v1`.
2. Copy `.env.example` to `.env.local` if the API is hosted at a different URL, then set `VITE_API_BASE_URL`.
3. Run `npm run dev` in this project.

The admin sign-in uses the API's `POST /auth/login` endpoint. The documented demo credentials are `admin@jkcs.local` / `Admin@123`. The frontend stores the JWT in browser local storage and sends it as a bearer token for protected requests.

The customer storefront uses the public `/store/*` endpoints. Admin screens use the documented product, master, inventory, dashboard, scan, and label endpoints. API errors are shown in the UI; data is not silently replaced with local demo records.

## Checks

- `npm run build`
- `npm run lint`
