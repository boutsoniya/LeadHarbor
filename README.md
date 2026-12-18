# LeadHarbor

**A full-stack lead management platform for capturing inquiries, organizing customer relationships and tracking follow-ups.**

LeadHarbor is being rebuilt from an earlier Mini CRM prototype into a reliable, documented and deployable application. The current foundation uses React, Express and MongoDB, with a focus on persistent data, secure authentication, validated APIs and maintainable configuration.

> **Project status:** Core CRM workflows are implemented, including analytics, explainable lead prioritization, reminders, server-side search and CSV data operations. A Render Blueprint and database-aware readiness check are prepared; applying the Blueprint, provisioning MongoDB/admin credentials, credential rotation, and live release verification remain outstanding.

## Product scope

LeadHarbor has two primary experiences:

- **Public inquiry form:** visitors submit their contact details and message.
- **Private lead workspace:** an authenticated administrator reviews inquiries, updates lead status, records follow-up notes and removes records when appropriate.

### Current capabilities

- Public lead submission with server-side validation.
- Lead persistence through MongoDB.
- Admin login using bcrypt-hashed credentials and short-lived JWTs.
- Protected lead listing with server-side name/email search, status/source/priority filters, sortable results and bounded pagination; update and delete endpoints.
- Lead status lifecycle: `new`, `contacted`, `converted`.
- Append-only lead activity records for creation, updates and deletion events, with an authenticated activity-history endpoint.
- Dashboard summary counts, status filters, conversion/acquisition analytics, priority sorting and a live overdue/upcoming follow-up queue.
- Persistent follow-up reminders with due dates, completion tracking and a per-lead activity timeline.
- Explainable rule-based lead priority scores with visible scoring reasons.
- CSV import/export with row validation, duplicate detection, audit events and import summaries.
- Configurable frontend API URL and backend CORS allowlist.
- Liveness endpoint at `/api/health` and MongoDB-backed readiness endpoint at `/api/health/ready`.
- Render Blueprint for the API and static frontend, including SPA routing and baseline browser security headers.

### Planned capabilities

- Optional AI assistance for lead categorization and follow-up drafting, gated on a provider, evaluation dataset and human-review workflow.

## Technology

| Layer | Stack |
|---|---|
| Frontend | React 19, Vite, React Router |
| Backend | Node.js, Express 5 |
| Database | MongoDB, Mongoose |
| Authentication | bcryptjs, JSON Web Tokens |
| HTTP | Axios, REST |
| Quality | Node.js test runner, MongoDB-backed integration tests, ESLint, GitHub Actions |

## Architecture

```mermaid
flowchart LR
    Visitor[Website visitor] --> Web[React + Vite]
    Admin[Administrator] --> Web
    Web -->|REST / JSON| API[Express API]
    API --> Auth[JWT authentication]
    API --> Validation[Request validation]
    Auth --> Leads[Lead routes]
    Validation --> Leads
    Leads --> DB[(MongoDB)]
```

## Repository structure

The supported application paths are:

```text
.
├── client/                 # React + Vite application
│   └── src/
│       ├── components/
│       ├── lib/api.js       # Shared Axios client
│       └── pages/
├── server/                 # Express API
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── app.js
│   ├── server.js
│   └── seed.js
├── .github/workflows/      # CI checks
└── DEPLOYMENT.md
```

The duplicate `frontend/` and `backend/` application trees have been removed after the active `client/` and `server/` implementations were established. Their previous contents remain available in Git history.

## Run locally

### Requirements

- Node.js 20 or newer
- MongoDB local instance or MongoDB Atlas database

### 1. Configure the API

```bash
cd server
npm install
```

Copy `.env.example` to `.env` and set:

- `MONGODB_URI`
- `JWT_SECRET` (at least 32 characters; use a cryptographically random value)
- `ADMIN_USERNAME`
- `ADMIN_PASSWORD` (at least 14 characters)
- `CORS_ORIGIN=http://localhost:5173`

Provision the first admin account:

```bash
npm run seed
```

Start the API:

```bash
npm run dev
```

The API listens on port 5000 by default. Check `http://localhost:5000/api/health`.

### 2. Configure the frontend

In another terminal:

```bash
cd client
npm install
```

Copy `.env.example` to `.env` and set `VITE_API_URL=http://localhost:5000/api`.

Start the frontend:

```bash
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`).

## Deployment\n\nThe repository includes a Render Blueprint for the Node API and Vite static site. Follow [DEPLOYMENT.md](DEPLOYMENT.md) to provision persistent MongoDB, apply the Blueprint, seed the administrator, and complete the live verification checklist. The Blueprint is deployment configuration—not evidence that a live service has been deployed.\n\n## API overview

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | Process liveness |\n| GET | `/api/health/ready` | Public | Database-backed readiness (503 until MongoDB is connected) |
| POST | `/api/auth/login` | Public, rate limited | Obtain a JWT |
| POST | `/api/leads` | Public, rate limited | Submit an inquiry |
| GET | `/api/leads` | Authenticated | Search, filter, sort and paginate leads with explainable priority scores (`search`, `status`, `source`, `priority`, `sort`, `page`, `pageSize`) |
| GET | `/api/leads/export.csv` | Authenticated | Export leads as spreadsheet-safe CSV |
| POST | `/api/leads/import` | Authenticated | Import CSV (`text/csv` body, max 500 rows / 1 MB) with duplicate and row validation |
| PUT | `/api/leads/:id` | Authenticated | Update status/notes |
| GET | `/api/leads/follow-ups/overview` | Authenticated | Read overdue and next-seven-day reminders |
| POST | `/api/leads/:id/follow-ups` | Authenticated | Create a reminder for a lead |
| GET | `/api/leads/:id/follow-ups` | Authenticated | List reminders for a lead |
| PATCH | `/api/leads/:id/follow-ups/:followUpId` | Authenticated | Complete or cancel a pending reminder |
| GET | `/api/leads/:id/activities` | Authenticated | Read the latest 100 activity events for a lead |
| DELETE | `/api/leads/:id` | Authenticated | Delete a lead |

Authenticated requests use `Authorization: Bearer <token>`.

## Quality checks

The API test suite includes unit tests for CSV parsing and explainable lead-scoring rules, fast HTTP validation tests and MongoDB-backed integration tests for login, lead CRUD, search, filtering, pagination, CSV import/export, analytics, scoring and follow-up reminder lifecycle. CI provisions an isolated MongoDB 7 service for each run; the integration suite drops its dedicated test database during teardown.

For local API tests, start a disposable MongoDB instance and set `MONGODB_URI` to a dedicated test database before running:

```bash
cd server
MONGODB_URI=mongodb://127.0.0.1:27017/leadharbor_test npm test
```

On Windows PowerShell, set the variable with `$env:MONGODB_URI="mongodb://127.0.0.1:27017/leadharbor_test"` before `npm test`.

CI uses `npm ci` and blocks high/critical dependency advisories in both workspaces before running tests and builds. Re-run audits when dependencies change.

Frontend checks:

```bash
cd client
npm run lint
npm run build
```

## Security notes

- Dependency lockfiles were refreshed through [PR #3](https://github.com/boutsoniya/LeadHarbor/pull/3). The post-update CI audit reported zero vulnerabilities for both API and frontend workspaces; rerun audits regularly because advisories change over time. Track any newly discovered issues in [issue #2](https://github.com/boutsoniya/LeadHarbor/issues/2).
- The previously committed environment files were removed from the current tree, but credentials must still be rotated because Git history retains earlier versions. Track this in [issue #1](https://github.com/boutsoniya/LeadHarbor/issues/1).
- Never commit `.env` files or production credentials.
- Use a unique, high-entropy JWT secret in every environment.
- The initial admin is provisioned explicitly; there is no default `admin/admin123` account.
- Configure `CORS_ORIGIN` to the exact deployed frontend origin(s).
- The current rate limiter is in-memory and intended for a single API instance. Use a shared store before horizontal scaling.
- Use synthetic data in screenshots and demos; do not publish real customer information.

## Roadmap

1. [x] Replace ephemeral MongoDB with configured persistent MongoDB connection.
2. [x] Remove automatic default-admin creation and add explicit admin provisioning.
3. [x] Centralize API configuration and improve request validation.
4. [x] Reconcile and remove legacy duplicate application directories.
5. [x] Add MongoDB-backed integration tests for authentication and lead CRUD.
6. [x] Add server-side lead search, filtering, sorting and pagination.
7. [x] Complete responsive dashboard layouts and operational states.
8. [x] Add conversion and acquisition-source analytics.
9. [x] Add explainable rule-based lead prioritization.
10. [x] Add persistent follow-up reminders and activity timeline.
11. [ ] Deploy frontend and API with production environment configuration.
12. [ ] Rotate credentials previously committed in Git history and verify old credentials are revoked.
13. [ ] Add team roles and lead ownership when multi-user access is required.
14. [ ] Evaluate optional AI-assisted workflows with a documented quality and safety evaluation.

## License

A license has not yet been selected. All rights are reserved by default until one is added.
