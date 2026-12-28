# LeadHarbor — Deployment and release verification

LeadHarbor consists of the Express API in `server/` and the React/Vite frontend in `client/`. The root `render.yaml` defines both Render services.

## Current hosted services

| Component | Hosted URL | Last observed state |
|---|---|---|
| Frontend | https://leadharbor-web-xfya.onrender.com | Render deploy reported live |
| API | https://leadharbor-api-xfya.onrender.com | Render deploy reported live |
| API liveness | https://leadharbor-api-xfya.onrender.com/api/health | Endpoint available |
| API readiness | https://leadharbor-api-xfya.onrender.com/api/health/ready | Checks MongoDB connection |

The latest deployment inspected during this release review used the `main` branch and commit `b623b0e4de82f5beb9198402e30328d414a06208`. Render logs showed the API connecting far enough to start listening, and the seed command reported that the administrator already existed. The latest GitHub Actions run for `main` completed successfully.

These platform and CI signals do not prove that every browser workflow has been exercised. The end-to-end checklist below remains the release sign-off standard.

## Architecture and hosting

| Resource | Configuration |
|---|---|
| API | Render Node web service, root `server/`, `npm ci`, `npm start` |
| Frontend | Render static site, root `client/`, `npm ci && npm run build`, publish `dist/`, SPA rewrite |
| Database | MongoDB Atlas, dedicated application database/user |

The API is configured with a database-aware health check at `/api/health/ready`. The frontend uses the public API base URL ending in `/api`. CORS must allow the exact frontend origin.

The Blueprint uses a free Render API plan for a low-cost portfolio demo. Free web services can spin down after inactivity and have cold starts; this is not a high-availability hosting configuration.

## Required environment configuration

Configure values in the Render Dashboard or another approved secret manager. Never paste actual values into this file, GitHub issues, commits, screenshots or public logs.

| Service | Variable | Purpose |
|---|---|---|
| API | `NODE_ENV` | Set to `production` |
| API | `MONGODB_URI` | MongoDB connection string (secret) |
| API | `JWT_SECRET` | JWT signing secret (secret; generate a high-entropy value) |
| API | `CORS_ORIGIN` | Exact frontend origin, without trailing slash |
| Frontend | `VITE_API_URL` | Public API base URL ending in `/api` |

For first-time administrator provisioning only, temporarily configure `ADMIN_USERNAME` and `ADMIN_PASSWORD` as private API environment variables, run the seed command once, and then remove those temporary variables. The seed script is idempotent for an existing username and does not update an existing password.

The current Blueprint starts the API directly. It does not run administrator provisioning on every deploy.

Vite embeds `VITE_*` values into the browser bundle. Never place credentials or other secrets in frontend variables.

## One-time administrator provisioning

Only do this when creating an administrator for a new database/environment:

1. Set `ADMIN_USERNAME` and a unique `ADMIN_PASSWORD` privately in the API service environment.
2. Open the Render Shell for the API service (service root is already `server/`).
3. Run `npm run seed` once.
4. Confirm the command reports successful creation, or that the username already exists.
5. Remove the temporary `ADMIN_USERNAME` and `ADMIN_PASSWORD` variables from the service environment.
6. Store the credentials in a password manager and change them through the application's supported account-management process when available.

Do not run the seed command as part of every deployment. The seed script intentionally does not overwrite an existing account's password.

## Release verification checklist

Use synthetic test data only. Do not put real customer information into screenshots or test records.

### Platform and health

- [x] Both Render services have successful live deployments.
- [x] API logs show successful startup after MongoDB connection.
- [x] API seed process confirms the administrator already exists.
- [ ] Confirm `GET /api/health` returns HTTP 200 from an external client.
- [ ] Confirm `GET /api/health/ready` returns HTTP 200 with database connected.
- [ ] Confirm the frontend root and a nested route load/refresh over HTTPS.
- [ ] Inspect browser console/network for failed API requests, mixed-content warnings or CORS errors.

### Authentication and authorization

- [ ] Sign in with the valid administrator account.
- [ ] Confirm an incorrect password is rejected.
- [ ] Confirm protected endpoints return HTTP 401 without a bearer token.
- [ ] Confirm sign-out clears the client-side token.
- [ ] Confirm the configured frontend origin is accepted and an unrelated browser origin is rejected.

### CRM workflows

- [ ] Submit a public inquiry and confirm it persists after reload.
- [ ] Search, filter, sort and paginate leads.
- [ ] Update a lead status and confirm activity history.
- [ ] Create a follow-up reminder, verify it appears in the queue, then complete/cancel it.
- [ ] Export CSV and verify the file opens correctly.
- [ ] Import a small test CSV and verify created/skipped counts, duplicate handling and activity records.
- [ ] Delete synthetic test records after verification.

### Security and operations

- [x] Review historical environment files and current tracked files; no usable production credentials were found in the historical files.
- [ ] Review current production secrets and ensure no secret appears in logs or frontend bundles.
- [ ] Review database network access and retain least-privilege database permissions.
- [ ] Keep the API at one instance until rate limiting uses a shared store.
- [ ] Confirm database backups, restore process and retention at the database provider.
- [ ] Record the deployed commit, verification date and any remaining warnings.

## Historical environment-file security review

The historical `backend/.env` and `server/.env` files were inspected at their original commit. Both contained only a localhost MongoDB connection URI (without embedded credentials) and a placeholder JWT signing value; neither contained a production database username/password or a usable JWT secret. These files were removed from the current branch, and the root and service-level ignore rules exclude local environment files while allowing only `.env.example` templates.

The production API's required `MONGODB_URI` and `JWT_SECRET` remain configured as private Render environment variables. The historical values were not production credentials, so there was no database password to revoke and no production signing key to rotate on account of this commit. Continue to rotate any credential if independent evidence shows it was reused elsewhere.

## Operational constraints

- The rate limiter stores counters in process memory and is intended for a single API instance.
- Free Render web services can spin down after inactivity.
- Database backup, restore, retention and alerting must be configured at the MongoDB provider.
- Removing a secret file from the current branch does not remove it from Git history. Rotate/revoke historical credentials before treating the repository as fully cleared.
- Static egress IPs, custom domains, paid always-on compute and multi-instance scaling are not provisioned by this Blueprint.

## Local development

### API

1. Install Node.js 20+ and make a MongoDB database available.
2. Run `cd server && npm ci`.
3. Copy `.env.example` to `.env`.
4. Set `MONGODB_URI`, a random `JWT_SECRET` (at least 32 characters), and `CORS_ORIGIN=http://localhost:5173`.
5. For a new local database only, set `ADMIN_USERNAME` and `ADMIN_PASSWORD`, then run `npm run seed`.
6. Run `npm run dev`.

### Frontend

1. Run `cd client && npm ci`.
2. Copy `.env.example` to `.env`.
3. Set `VITE_API_URL=http://localhost:5000/api`.
4. Run `npm run dev` and open the Vite URL.
