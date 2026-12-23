# Nikita Containers frontend · Phase 8

Use Node.js 22.12+ or 24 LTS with npm. React and React DOM remain at 19.1.0.
Extract into a new folder so old CRA files cannot shadow the JSX modules.

## Run locally

1. Start the backend as described in the root README.
2. In this folder run `npm ci` and `npm run dev`. The `npm start` alias also works.
3. Open http://localhost:5173. This port is fixed. Stop any previous client first.

## Environment

Development connects to http://localhost:8001. Production defaults to the origin serving the client. No frontend environment file is required for those defaults.

For a separate host, copy .env.example to .env.production.local and set VITE_API_URL to the API base address. VITE_IMAGE_URL defaults to the same base. VITE_SOCKET_URL defaults to the API origin. Override either if served separately. Use .env.development.local for development overrides. Restart dev or rebuild production after edits. Never put passwords, JWT secrets, database credentials or SAP settings in VITE_ variables. They are public.

## Build and deploy

Run `npm run build` here. The output is frontend/build. For the existing Express host, deploy its contents into backend/build alongside app.js, preserving backend/.env and uploads. Start the server from backend. For a separate web host deploy at the domain root, enable SPA fallback to index.html for client routes and configure the API and socket host before building.

`npm run preview` serves the compiled UI locally. To test with a separate local API set VITE_API_URL=http://localhost:8001 in .env.production.local before that test build. Remove the override and rebuild before deploying.

## Smoke checks

Check login, OTP and logout, department permissions, direct route reload, machine calendar, customer-wise SO review and Excel import/export with a test account and test data. Verify real-time updates between two sessions before rollout.

## Review copy

This independent client uses the uploaded application source with the Phase 8 dependency set, including React 19.1.0, MUI 7 and FullCalendar 6. It uses vite.config.js with ES modules. Unused Vite demo files and the newer template ESLint setup are omitted. Extract to a fresh folder and run npm ci. Keep any private environment overrides outside the archive. The backend is unchanged and is not included.
