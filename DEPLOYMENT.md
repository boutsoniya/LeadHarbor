# LeadHarbor — Local setup and deployment

This guide covers the supported application directories: `server/` and `client/`.

## Local development

### API

1. Install Node.js 20+ and make a MongoDB database available.
2. Run `cd server && npm install`.
3. Copy `.env.example` to `.env`.
4. Set `MONGODB_URI`, a random `JWT_SECRET` of at least 32 characters, `ADMIN_USERNAME`, `ADMIN_PASSWORD` (at least 14 characters), and `CORS_ORIGIN=http://localhost:5173`.
5. Run `npm run seed` once to create the first admin.
6. Run `npm run dev`.

The API listens on `PORT` (default 5000). Verify `GET /api/health`. The authenticated workspace supports CSV import (maximum 500 rows and 1 MB) and CSV export.

### Web client

1. Run `cd client && npm install`.
2. Copy `.env.example` to `.env`.
3. Set `VITE_API_URL=http://localhost:5000/api`.
4. Run `npm run dev` and open the Vite URL.

## Production deployment

Deploy the API and web client as separate services.

### API service

- Root directory: `server`
- Build command: `npm install`
- Start command: `npm start`
- Environment: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGIN`
- Configure `CORS_ORIGIN` to the exact public frontend origin (no trailing slash).
- Provision the admin securely as a one-off command with `ADMIN_USERNAME` and `ADMIN_PASSWORD` set, then run `npm run seed`. Do not keep the admin password in source control or expose it in build logs.

### Frontend static site

- Root directory: `client`
- Build command: `npm install && npm run build`
- Publish directory: `dist`
- Environment: `VITE_API_URL=https://<your-api-host>/api`

Replace the placeholder API host with the actual deployed API URL.

## Operational notes

- MongoDB must be a persistent managed database or a persistent self-hosted instance. Do not use an in-memory database in production.
- The API rate limiter currently stores counters in process memory. It is not shared across multiple instances; add a shared store before horizontal scaling.
- Configure HTTPS on both services.
- Keep secrets in the hosting provider's environment-variable manager.
- Use synthetic demo records only.
- Run `npm ci`, `npm audit --audit-level=high`, API tests, frontend lint and frontend production build before release. GitHub Actions enforces the same dependency audit threshold.

### Release blockers to resolve outside source control

- Rotate any database credentials and JWT secrets that appeared in earlier Git commits; update the hosting environment and verify the old credentials are revoked. Removing `.env` from the current tree does not remove secrets from Git history.
- Set the real `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGIN`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` in the hosting provider. Provision the admin with the one-off seed command.
- Confirm a live health check, login, CSV round-trip and reminder workflow after deployment. A successful build alone is not a production deployment.

## Current deployment status

LeadHarbor's deployment configuration is being prepared. A successful local test and live deployment have not yet been verified.
