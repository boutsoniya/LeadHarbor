# LeadHarbor

**A full-stack lead management platform for capturing inquiries, organizing customer relationships and tracking follow-ups.**

LeadHarbor is a React, Express and MongoDB CRM demo. It provides a public inquiry form and a private administrator workspace for managing leads through their lifecycle.

> **Deployment status:** The frontend and API are deployed on Render. The latest verified Render deployments were live, the API completed startup after connecting to MongoDB, and the administrator seed reported that the existing account was present. The complete browser-level production workflow and final security sign-off are still pending.

## Live demo

- **Frontend:** https://leadharbor-web-xfya.onrender.com
- **API liveness:** https://leadharbor-api-xfya.onrender.com/api/health
- **API readiness:** https://leadharbor-api-xfya.onrender.com/api/health/ready

The API readiness endpoint checks the MongoDB connection. A live hosting status alone does not replace end-to-end verification of login and CRM workflows.

## Product capabilities

- Public lead submission with server-side validation and MongoDB persistence.
- Administrator login with bcrypt password hashing and JWT authentication.
- Protected lead listing with server-side search, filtering, sorting and pagination.
- Lead status lifecycle: `new`, `contacted`, `converted`.
- Lead activity history and follow-up reminders.
- Dashboard summary counts, conversion/acquisition analytics and overdue/upcoming reminders.
- Explainable rule-based lead priority scores with visible scoring reasons.
- CSV import/export with row validation, duplicate detection and import summaries.
- Configurable API URL, backend CORS allowlist, readiness checks and baseline browser security headers.

Optional AI-assisted categorization and follow-up drafting remain a future capability; they are not represented as implemented.

## Technology

| Layer | Stack |
|---|---|
| Frontend | React 19, Vite, React Router |
| Backend | Node.js, Express 5 |
| Database | MongoDB, Mongoose |
| Authentication | bcryptjs, JSON Web Tokens |
| HTTP | Axios, REST |
| Quality | Node.js test runner, MongoDB integration tests, ESLint, GitHub Actions |
| Hosting | Render (static frontend + Node web service), MongoDB Atlas |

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

```text
.
├── client/                 # React + Vite application
│   └── src/
├── server/                 # Express API
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── app.js
│   ├── server.js
│   └── seed.js
├── .github/workflows/      # CI checks
├── render.yaml             # Render Blueprint
└── DEPLOYMENT.md           # Deployment and release runbook
```

## Run locally

Requirements: Node.js 20+ and a MongoDB database.

### 1. API

```bash
cd server
npm ci
```

Copy `.env.example` to `.env` and configure:

- `MONGODB_URI`
- `JWT_SECRET` (at least 32 characters; use a cryptographically random value)
- `ADMIN_USERNAME` and `ADMIN_PASSWORD` (only when provisioning the first admin)
- `CORS_ORIGIN=http://localhost:5173`

Provision the first admin once:

```bash
npm run seed
```

Start the API:

```bash
npm run dev
```

The API listens on port 5000 by default. Check `http://localhost:5000/api/health`.

### 2. Frontend

In another terminal:

```bash
cd client
npm ci
```

Copy `.env.example` to `.env`, set `VITE_API_URL=http://localhost:5000/api`, then run:

```bash
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`).

## API overview

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | Process liveness |
| GET | `/api/health/ready` | Public | MongoDB-backed readiness |
| POST | `/api/auth/login` | Public, rate limited | Obtain a JWT |
| POST | `/api/leads` | Public, rate limited | Submit an inquiry |
| GET | `/api/leads` | Authenticated | Search, filter, sort and paginate leads |
| GET | `/api/leads/export.csv` | Authenticated | Export leads as spreadsheet-safe CSV |
| POST | `/api/leads/import` | Authenticated | Import CSV (maximum 500 rows / 1 MB) |
| PUT | `/api/leads/:id` | Authenticated | Update status/notes |
| GET | `/api/leads/follow-ups/overview` | Authenticated | Read overdue and next-seven-day reminders |
| POST | `/api/leads/:id/follow-ups` | Authenticated | Create a reminder |
| GET | `/api/leads/:id/follow-ups` | Authenticated | List reminders |
| PATCH | `/api/leads/:id/follow-ups/:followUpId` | Authenticated | Complete or cancel a reminder |
| GET | `/api/leads/:id/activities` | Authenticated | Read lead activity history |
| DELETE | `/api/leads/:id` | Authenticated | Delete a lead |

Authenticated requests use `Authorization: Bearer <token>`.

## Quality checks

The API test suite includes CSV parsing and lead-scoring unit tests, HTTP validation tests, and MongoDB-backed integration tests for authentication, lead CRUD, search, filtering, pagination, CSV import/export, analytics and follow-up reminders.

CI provisions an isolated MongoDB service, runs API tests, audits dependencies, and runs frontend lint/build checks.

Run checks locally:

```bash
cd server && npm ci && npm test
cd ../client && npm ci && npm run lint && npm run build
```

The API integration suite requires a dedicated disposable test database. Never point tests at production data.

## Security and configuration

- Never commit `.env` files, API keys, passwords, JWT secrets, database URIs, access tokens or customer data.
- Keep production secrets in Render's private environment configuration and database credentials in the relevant secret manager.
- `VITE_*` values are embedded in the browser bundle; they must never contain secrets.
- Use a dedicated least-privilege database user and review database network access controls.
- Use unique high-entropy credentials. Rotate any credentials that may have appeared in earlier repository history; deleting a file from the current branch does not erase old Git objects.
- The current rate limiter is in-memory and intended for a single API instance. A shared store is required before horizontal scaling.
- Use synthetic records in screenshots and demos.

## Release checklist

- [x] Render frontend and API services provisioned.
- [x] Latest recorded deployments report live.
- [x] Production environment variable names configured on both services.
- [x] API starts after connecting to MongoDB.
- [x] Administrator provisioning completed; repeat seed did not overwrite the existing account.
- [x] Latest `main` CI run passed.
- [ ] Complete browser-level login and end-to-end CRM smoke tests.
- [ ] Verify public inquiry, lead updates, reminders, CSV import/export and deletion using synthetic data.
- [ ] Complete credential-history rotation/revocation review and final database network-access review.
- [ ] Record final production sign-off after live workflow verification.

## License

A license has not yet been selected. All rights are reserved by default until one is added.
