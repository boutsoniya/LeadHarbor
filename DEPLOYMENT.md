# LeadHarbor — Local setup, deployment and release verification

This repository contains two deployable applications: the Express API in `server/` and the React/Vite frontend in `client/`. A root-level `render.yaml` defines both Render services as one Blueprint.

## Local development

### API

1. Install Node.js 20+ and make a MongoDB database available.
2. Run `cd server && npm ci`.
3. Copy `.env.example` to `.env`.
4. Set `MONGODB_URI`, a random `JWT_SECRET` of at least 32 characters, `ADMIN_USERNAME`, `ADMIN_PASSWORD` (at least 14 characters), and `CORS_ORIGIN=http://localhost:5173`.
5. Run `npm run seed` once to create the first admin.
6. Run `npm run dev`.

The API listens on `PORT` (default 5000). Check `GET /api/health` for process liveness and `GET /api/health/ready` for MongoDB-backed readiness.

### Web client

1. Run `cd client && npm ci`.
2. Copy `.env.example` to `.env`.
3. Set `VITE_API_URL=http://localhost:5000/api`.
4. Run `npm run dev` and open the Vite URL.

## Render deployment (Blueprint)

The root `render.yaml` provisions two resources in the Singapore region where applicable:

| Resource | Configuration |
|---|---|
| `leadharbor-api` | Node web service, root `server/`, `npm ci`, `npm start`, readiness health check |
| `leadharbor-web` | Static Vite site, root `client/`, `npm ci && npm run build`, publish `dist/`, SPA rewrite |

The Blueprint uses the free API plan for a low-cost portfolio demo. The API may spin down after inactivity and have a cold start. The static frontend is served independently. Upgrade the API plan if always-on availability or production traffic becomes a requirement.

### Before applying the Blueprint

1. Push/merge the Blueprint to the repository's `main` branch.
2. Provision a persistent MongoDB database (for example, MongoDB Atlas). Use a dedicated database and least-privilege database user; do not use an in-memory database or a local development URI.
3. Confirm that the database provider's network access policy permits connections from the Render API service. Prefer a provider-supported static egress/IP option where available; do not weaken database access controls without understanding the exposure.
4. In Render, choose **New → Blueprint**, connect `boutsoniya/LeadHarbor`, select `main`, and review the two planned services before applying.
5. During the initial Blueprint sync, enter the real values for `MONGODB_URI`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` in Render's secret fields. Do not put these values in GitHub, this document, screenshots, or chat. Render generates `JWT_SECRET` automatically.
6. The Blueprint's default public origins are `https://leadharbor-api.onrender.com` and `https://leadharbor-web.onrender.com`. If Render assigns different hostnames, update `VITE_API_URL` on the static site and `CORS_ORIGIN` on the API to the exact corresponding origins. A frontend environment change requires a new static-site build; an API CORS change requires a new API deploy.

### Provision the first administrator

After the API service is live and its database connection is healthy:

1. Open the API service's Shell in Render.
2. Run `npm run seed` from the service root (the Blueprint root directory is already `server/`).
3. Confirm that the command reports successful creation. The seed command is idempotent for an existing username and does not overwrite an existing password.
4. Store the administrator credentials in a password manager. Never reuse a personal password.

Do not run the seed command as part of every deploy.

## Release verification checklist

Run these checks against the actual deployed hostnames. A green build is not evidence that the production application works.

### Platform and health

- [ ] Both Render services show a successful, live deploy for the expected Git commit.
- [ ] API `GET /api/health` returns HTTP 200.
- [ ] API `GET /api/health/ready` returns HTTP 200 and reports the database as connected.
- [ ] API logs show a successful startup and MongoDB connection, with no repeated crashes or connection errors.
- [ ] Frontend root URL loads over HTTPS, and a nested client route refreshes successfully (SPA rewrite).
- [ ] The browser console and network panel show no failed API requests, mixed-content warnings, or CORS errors.

### Authentication and authorization

- [ ] A valid administrator can sign in.
- [ ] An incorrect password is rejected.
- [ ] A request to a protected API endpoint without a bearer token returns HTTP 401.
- [ ] The JWT expires as configured; sign-out clears the client-side token.
- [ ] The API accepts the configured frontend origin and rejects an unrelated browser origin.

### Core CRM workflow (use synthetic test data only)

- [ ] Submit a public inquiry and confirm it persists after a page reload.
- [ ] Search, filter, sort, and paginate leads.
- [ ] Update a lead status and confirm its activity history.
- [ ] Create a follow-up reminder, verify it appears in the queue, then complete or cancel it.
- [ ] Export CSV and confirm the downloaded file opens correctly.
- [ ] Import a small test CSV; verify created/skipped counts, duplicate handling, and activity records.
- [ ] Delete the synthetic test records after verification.

### Security and operations

- [ ] Confirm production environment variables are configured in Render, not committed to source.
- [ ] Rotate credentials that appeared in historical Git commits; update the hosting environment and revoke the old database credentials/secrets at their issuer.
- [ ] Review Render logs for leaked secrets, stack traces containing sensitive data, or unexpected authentication failures.
- [ ] Confirm the API is running as a single instance: the current in-memory rate limiter is not shared across instances.
- [ ] Record the deployed commit SHA, service URLs, verification date, and any remaining warnings.

## Environment variable reference

| Service | Variable | Purpose |
|---|---|---|
| API | `NODE_ENV=production` | Production runtime behavior |
| API | `MONGODB_URI` | Persistent MongoDB connection string (secret) |
| API | `JWT_SECRET` | JWT signing secret (generated by Render) |
| API | `ADMIN_USERNAME` | One-off administrator provisioning |
| API | `ADMIN_PASSWORD` | One-off administrator provisioning (secret) |
| API | `CORS_ORIGIN` | Exact public frontend origin, no trailing slash |
| Frontend | `VITE_API_URL` | Public API base URL ending in `/api` |

Vite embeds `VITE_*` variables into the built browser bundle. Never put secrets in frontend environment variables.

## Operational constraints and known follow-up work

- The API rate limiter stores counters in process memory. Keep the API at one instance until a shared rate-limit store is implemented.
- Free Render web services can spin down after inactivity; expect cold starts. Do not describe this configuration as high-availability production hosting.
- Database backup, restore, retention, and alerting must be configured at the MongoDB provider.
- Removing an `.env` file from the current tree does not remove it from Git history. Credential rotation/revocation is mandatory; history rewriting is a separate coordinated repository operation.
- Custom domains, static egress IPs, paid always-on compute, and multi-instance scaling are intentionally not provisioned by this Blueprint.

## Current deployment status

The Blueprint and application-side readiness checks are committed as deployment preparation. No LeadHarbor Render service or live production deployment has yet been verified. Actual deployment remains blocked on applying the Blueprint, providing the MongoDB connection securely, provisioning the admin, and completing the release checklist.
