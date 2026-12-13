# Eventra — Event Ticket Booking System

Eventra is a full-stack event discovery and ticket booking application developed for the Incubyte Software Craftsperson assessment. It supports authenticated event search, ticket reservations, personal booking history, cancellation and administrator-managed events and inventory.

The central engineering objective is **correct ticket inventory under concurrent requests**, with explicit database constraints, transactional workflows and testable business rules.

## Features

| Customer | Administrator |
| --- | --- |
| Register and sign in | All customer capabilities |
| Browse upcoming events | Create and edit events |
| Filter by name, venue, category, date and price | Add seats through a dedicated operation |
| Book a positive whole-number ticket quantity | Delete eligible events without destroying booking history |
| View personal booking history and stored prices | View upcoming event capacity and availability |
| Cancel eligible bookings before event start | Manage events through role-protected routes |

The responsive React interface disables booking for sold-out and started events. The server independently validates every operation; frontend checks are not security boundaries.

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, React Router, Axios, Lucide React |
| Backend | Node.js, Express, TypeScript, Zod, parameterized SQL with `pg` |
| Database | PostgreSQL 16, versioned SQL migrations, Docker Compose |
| Security | Argon2id, signed JWTs, Helmet, CORS, express-rate-limit |
| Tests | Vitest, Supertest, React Testing Library, JSDOM, V8 coverage |
| Quality | TypeScript compilation, frontend ESLint, Git Red–Green–Refactor history |

## Quick start

### Prerequisites

- Node.js compatible with the repository's `.nvmrc` (verified with v26.13.1).
- npm (verified with 11.20.0).
- Docker with Docker Compose (verified with Docker 29.5.3 and Compose 5.1.4).
- Git and a modern web browser.
- OpenSSL or Node.js for generating a local JWT signing secret.

Clone the repository or extract the submitted Git bundle, then run the following commands from the repository root. The default PostgreSQL host port is **5433**, backend port **3000**, and frontend port **5173**. Ensure these ports are available.

### 1. Install dependencies and configure environment

```sh
(cd backend && npm ci)
(cd frontend && npm ci)
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env
```

Generate a fresh, random 32-byte signing secret:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set the following values in `backend/.env`. The database credentials shown are the local Docker Compose development defaults, not production credentials.

```dotenv
NODE_ENV=development
PORT=3000
DATABASE_URL=postgres://eventra:eventra_local_password@127.0.0.1:5433/eventra
TEST_DATABASE_URL=postgres://eventra:eventra_local_password@127.0.0.1:5433/eventra_test
FRONTEND_ORIGIN=http://localhost:5173
JWT_SECRET=REPLACE_WITH_GENERATED_64_HEX_CHARACTER_SECRET
```

Replace the JWT placeholder with the generated value. Do not commit `.env` files or reuse the local database password for deployment.

The frontend environment (`frontend/.env`) contains public configuration only:

```dotenv
VITE_API_URL=http://localhost:3000/api
```

### 2. Start PostgreSQL and apply migrations

From the repository root:

```sh
docker compose up -d postgres
docker compose exec postgres pg_isready -U eventra -d eventra
```

If PostgreSQL is still initializing, repeat the readiness command until it reports that connections are accepted.

```sh
cd backend
npm run db:migrate
npm run db:migrate:test
cd ..
```

The development database is `eventra`; the isolated integration-test database is `eventra_test`. The Compose initialization SQL creates the test database on first initialization of an empty volume. For an existing development volume where `eventra_test` is missing, create it once:

```sh
docker compose exec postgres psql -U eventra -d eventra -c 'CREATE DATABASE eventra_test;'
```

Then rerun the test migrations. Do not point the tests at the development or production database. Do not delete a database volume to troubleshoot an existing installation without first considering data loss.

### 3. Provision an administrator

Add these values to the ignored `backend/.env` file, choosing your own email and a unique password of at least 15 characters (maximum 128):

```dotenv
ADMIN_NAME=Eventra Administrator
ADMIN_EMAIL=admin@eventra.example
ADMIN_PASSWORD=REPLACE_WITH_YOUR_OWN_STRONG_PASSWORD
```

```sh
cd backend
npm run db:seed:admin
cd ..
```

The seed operation does not promote an existing regular account or overwrite an existing administrator's password. Public registration always creates a regular user. Remove the administrator password from the environment when provisioning is complete if it is no longer needed.

### 4. Run the application

Terminal 1 (from repository root):

```sh
cd backend
npm run dev
```

Terminal 2 (from repository root):

```sh
cd frontend
npm run dev
```

Open **http://localhost:5173**. The API health endpoint is **http://localhost:3000/api/health**.

Log in as the administrator provisioned above and create future events using the Admin page. To test the customer workflow, register a separate regular account. A newly initialized database may have no events until an administrator creates them.

For production compilation checks, run `npm run build` in both directories. The backend also supports `npm start` after compilation. Serving the built SPA in production requires an appropriate static host with fallback to `index.html` for client-side routes, HTTPS and matching API/CORS configuration.

## Screenshots

<!-- Replace this comment with relative links to actual screenshots captured from the running application. Suggested names: docs/screenshots/01-login.png, 03-event-discovery.png, 04-advanced-search.png, 05-booking-dialog.png, 06-my-bookings.png, 07-admin-dashboard.png, 08-create-event.png and 10-mobile-view.png. Do not publish mockups as screenshots. -->

Application screenshots are to be added after browser verification.

## API reference

Base URL: `http://localhost:3000/api`. Protected endpoints require `Authorization: Bearer <access_token>`. All request bodies are JSON where applicable.

| Method | Path | Access | Operation |
| --- | --- | --- | --- |
| GET | `/health` | Public | Health check |
| POST | `/auth/register` | Public | Register a regular user |
| POST | `/auth/login` | Public | Obtain a signed, expiring token |
| GET | `/events` | Authenticated | List upcoming, non-deleted events |
| GET | `/events/search` | Authenticated | Search upcoming events |
| POST | `/events` | Admin | Create event |
| PUT | `/events/:id` | Admin | Update event metadata |
| DELETE | `/events/:id` | Admin | Soft-delete eligible event |
| POST | `/events/:id/add-seats` | Admin | Increase capacity and availability |
| POST | `/events/:id/book` | Authenticated | Book tickets |
| GET | `/bookings/me` | Authenticated | List own bookings |
| POST | `/bookings/:id/cancel` | Booking owner | Cancel an eligible booking |

Registration accepts `name`, `email` and `password`; login accepts `email` and `password`. Login returns `{ token, user }`. No public role selection is supported.

Example event creation body (replace `startsAt` with a future instant at the time of execution):

```json
{
  "eventCode": "SUMMIT-001",
  "name": "Engineering Summit",
  "venue": "Bengaluru",
  "category": "conference",
  "startsAt": "2027-02-20T04:30:00.000Z",
  "ticketPriceMinor": 50000,
  "totalSeats": 5
}
```

The update endpoint accepts the six metadata fields above but excludes `totalSeats`. Inventory changes must use the dedicated endpoint with `{ "seats": 5 }`. Booking accepts `{ "tickets": 3 }`. Cancellation requires no booking-owner identifier in the body; the server derives the identity from authentication.

### Search semantics

| Query parameter | Behavior |
| --- | --- |
| `name` | Case-insensitive literal substring |
| `venue` | Case-insensitive literal substring |
| `category` | Case-insensitive exact match |
| `dateFrom` | Inclusive timezone-aware lower bound |
| `dateTo` | Exclusive timezone-aware upper bound |
| `minPriceMinor` | Inclusive lower price bound in paise |
| `maxPriceMinor` | Inclusive upper price bound in paise |

Filters combine using AND. Results are ordered by start time and ID. SQL values are bound as parameters, and LIKE metacharacters are escaped for literal searches. The UI converts a selected end date to the start of the next local day.

Event and booking API responses use a `{ data: ... }` envelope. Successful deletion returns 204 with no body. Errors use `{ error: { code, message, details? } }` with appropriate HTTP status codes (400 validation, 401 authentication, 403 permission, 404 unavailable resource, 409 business conflict, 429 rate limit, 500 unexpected error).

## Architecture

```mermaid
flowchart TD
    UI[React SPA] --> HTTP[Typed Axios API functions]
    HTTP --> API[Express API routes]
    API --> AUTH[JWT authentication and role guards]
    AUTH --> C[Feature controllers]
    C --> S[Domain services]
    S --> R[SQL repositories]
    S --> T[Transaction helper]
    R --> DB[(PostgreSQL)]
    T --> DB
```

A modular monolith keeps authentication, event and booking responsibilities separate without adding distributed-system complexity. Controllers manage HTTP boundaries and validation; services coordinate business rules and transactions; repositories handle persistence. Dependencies such as database pools and transaction clients are explicit. Shared error handling and the transaction helper reduce duplication. The frontend uses feature-oriented components, a typed API client and a small in-memory authentication store exposed through React Context.

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : owns
    EVENTS ||--o{ BOOKINGS : receives
    USERS {
        int id PK
        text email UK
        text password_hash
        text role
    }
    EVENTS {
        int id PK
        text event_code UK
        timestamptz starts_at
        int ticket_price_minor
        int total_seats
        int seats_available
        timestamptz deleted_at
    }
    BOOKINGS {
        int id PK
        int user_id FK
        int event_id FK
        int tickets
        int unit_price_minor
        bigint total_price_minor
        text status
        timestamptz booked_at
        timestamptz cancelled_at
    }
```

Database constraints enforce uniqueness, valid roles/statuses, non-negative prices, positive ticket quantities, foreign keys, consistent stored totals and valid seat ranges. Versioned migrations record applied files and use a transaction-level advisory lock to coordinate migration execution.

## Business rules and transaction correctness

- Event codes are trimmed, normalized to uppercase and unique, including archived records. Emails are trimmed and lowercased.
- An event may have a zero ticket price or zero initial capacity. Booking quantities must be positive whole numbers within available capacity and PostgreSQL integer limits.
- Booking and cancellation are not permitted at or after the event start time.
- Only the owner may cancel a booking; administrator status does not bypass ownership. A cancelled booking cannot restore seats twice.
- Event metadata updates cannot change inventory. Adding seats increases both capacity and availability.
- An upcoming event with confirmed bookings cannot be deleted. Soft deletion preserves historical booking references. Started events cannot be rescheduled; eligible future events may be rescheduled to another future instant.
- Historical booking prices remain unchanged when the event price changes. Prices use INR minor units (paise); booking totals use PostgreSQL BIGINT and JSON decimal strings, with BigInt arithmetic and formatting in JavaScript.

### Preventing overselling

For inventory mutations, all relevant workflows acquire the event row lock first using `SELECT ... FOR UPDATE`. Cancellation then locks and revalidates the owned booking row. The transaction helper passes the same PostgreSQL client to all transactional operations.

Under the default Read Committed isolation level, subsequent statements see committed changes after acquiring the relevant lock. Eligibility is evaluated using fresh database time after lock acquisition, rather than the transaction's original start time. Inventory updates and booking state changes commit or roll back together.

```mermaid
sequenceDiagram
    participant A as Booking A (4 tickets)
    participant B as Booking B (3 tickets)
    participant P as PostgreSQL event row (5 seats)
    A->>P: Acquire row lock
    B->>P: Request lock (wait)
    A->>P: Validate, deduct 4, insert booking
    A->>P: Commit and release lock
    P-->>B: Acquire lock, observe 1 seat
    B->>P: Reject insufficient inventory and roll back
```

The same locking protocol coordinates administrative inventory and eligibility changes. The intended cross-table invariant is:

```text
total_seats = seats_available + SUM(confirmed booking tickets)
```

This invariant is maintained by the transactional service protocol, not by a cross-table database CHECK constraint. The concurrency suite observes actual blocking through `pg_blocking_pids()` and asserts final persisted state. Failure-injection tests verify that booking insertion failure and inventory restoration failure roll back partial changes.

## Authentication and security

- Argon2id password hashing; plaintext passwords are not persisted or returned.
- JWT HS256 with explicit issuer, audience, subject, expiration and algorithm verification. Tokens expire after 30 minutes.
- The API loads the current user's role from PostgreSQL for authorization instead of trusting client-side role claims.
- Public registration cannot assign administrator privileges. Database uniqueness also protects concurrent duplicate registration.
- Login failures use a generic invalid-credentials response; a dummy hash verification path reduces obvious timing differences. Duplicate registration still returns a conflict.
- Separate in-memory IP limits allow ten login and five registration requests per 15-minute window. Exceeding a limit returns 429 before password hashing or verification.
- Strict Zod validation, parameterized SQL, bounded JSON request size, Helmet and configured CORS origin.
- The frontend keeps access tokens only in memory. Refreshing the browser requires login again. Session generation tracking prevents delayed 401 responses from invalidating a newer session.
- Frontend mutation guards discourage rapid duplicate submissions; mutations are not automatically retried when outcomes are uncertain.

## Testing and verification

Run PostgreSQL and apply test migrations before executing backend tests.

```sh
# Backend (from root)
(cd backend && npm test && npm run build && npm run typecheck)
(cd backend && npm run test:coverage)

# Frontend (from root)
(cd frontend && npm test && npm run build && npm run typecheck && npm run lint)
(cd frontend && npm run test:coverage)
```

### Recorded automated results

Verification date: **13 December 2026**. Tested application source revision: `c9d4011b61d40f9ceb33dcfcfa22a196a9a016d3`.

| Metric | Backend | Frontend |
| --- | ---: | ---: |
| Passing tests | 150/150 | 107/107 |
| Passing suites | 12/12 | 9/9 |
| Statement coverage | 79.26% | 83.79% |
| Branch coverage | 70.17% | 81.54% |
| Function coverage | 91.39% | 79.59% |
| Line coverage | 79.21% | 84.25% |
| Build | Passed | Passed |
| Type checking | Passed | Passed |

**Total: 257 passing tests across 21 suites.** The recorded frontend lint run completed with zero errors and four warnings in generated coverage files; the earlier source lint run was clean. CLI entry points and some defensive/error branches are not fully covered. The backend uses real PostgreSQL integration tests; frontend component tests mock API behavior and do not replace real-browser verification.

Recorded evidence: [backend test report](docs/test-reports/backend-tests.txt), [frontend test report](docs/test-reports/frontend-tests.txt), [backend coverage](docs/test-reports/backend-coverage.json), [frontend coverage](docs/test-reports/frontend-coverage.json), [backend quality checks](docs/test-reports/backend-quality.txt), [frontend quality checks](docs/test-reports/frontend-quality.txt), and [verification environment](docs/test-reports/environment.txt).

The two generic application-error messages in the concurrency test output are expected from deliberate database failure injection; their tests pass.

### Manual acceptance

The recommended full-stack verification uses two regular users and an administrator with one future event priced at INR 500:

| Action | Capacity | Available | Confirmed tickets |
| --- | ---: | ---: | ---: |
| Admin creates event | 5 | 5 | 0 |
| User A books 3 | 5 | 2 | 3 |
| User B books 2 | 5 | 0 | 5 |
| User A cancels | 5 | 3 | 2 |
| Admin adds 5 seats | 10 | 8 | 2 |
| User B cancels | 10 | 10 | 0 |

Also verify price changes preserve previous totals, deletion is blocked with confirmed upcoming bookings, archived booking history remains visible, regular users cannot access administrator operations, and search filters, keyboard interaction and mobile layouts work. These are expected outcomes for the manual scenario, not a claim that the scenario has already been executed. Fresh-checkout installation and browser acceptance still require confirmation.

## TDD and software craftsmanship

Tests were developed in small increments with Red and Green commits. Later regression tests and refactoring strengthened the transaction protocol. Representative commits from the recorded development history:

| Behavior | Red | Green / refactor |
| --- | --- | --- |
| Health endpoint | `a81da12` | `889eb5f` |
| Database transaction helper | `70cf52b` | `c7371a9` |
| Registration and login | `23473dd` | `538cb62` |
| Parameterized event search | `365ba95` | `cfae535` |
| Transactional booking and cancellation | `27e676b` | `383c926` |
| Lock contention and failure injection | Additional regression coverage: `c16b05a` | `3a9ddea` (refactor) |
| Exact frontend monetary formatting | `6c75f0b` | `bfa6c7c` |
| Event discovery and booking UI | `47e01f0` | `9d61af7` |
| Authentication rate limiting | `714364b` | `c9d4011` |

Inspect the actual development sequence with `git log --oneline --reverse` and `git show <commit>`. Additional tests that passed immediately are regression coverage, not manufactured RED stages.

The design favors single-purpose controllers, services, repositories and middleware; focused interfaces; explicit dependencies; reusable transaction/error handling; and domain-specific frontend forms. Raw SQL provides explicit control over locking and query semantics at the cost of manual mapping. A single backend and database avoid premature operational complexity.

## Repository structure

```text
eventra/
├── backend/
│   ├── migrations/
│   ├── src/
│   │   ├── database/
│   │   ├── middleware/
│   │   ├── modules/{auth,events,bookings}/
│   │   └── shared/
│   └── tests/
├── frontend/
│   └── src/
│       ├── app/
│       ├── components/
│       ├── features/{auth,events,bookings,admin}/
│       ├── lib/
│       └── types/
├── docker/postgres/
├── docs/test-reports/
├── docs/screenshots/
├── prompts/
├── compose.yaml
└── README.md
```

## Known limitations and trade-offs

- A popular event's inventory is serialized through one row lock; the design prioritizes correctness over maximum throughput.
- There is no persisted booking idempotency key. Separate requests can create separate valid bookings; an uncertain network outcome should be checked against booking history before retrying.
- In-memory JWT storage requires reauthentication on refresh. Logout clears the client session but does not revoke an already issued token server-side.
- IP-based rate limiting is process-local and resets on restart. Multiple backend instances require coordinated limiting and carefully configured trusted proxies.
- Event discovery is not paginated; substring search is suitable for the assessment dataset, not an optimized large-scale search service.
- The administrator UI lists upcoming events rather than providing a historical event archive. Metadata updates do not use optimistic version checks.
- There is no payment processing, seat-map selection or notification delivery. Booking prices are estimates until confirmed by the backend; no payment is collected.
- Frontend tests use JSDOM and mocked HTTP responses; real-browser accessibility and layout checks are separate.

## My AI Usage

ChatGPT was used throughout the development process, including a primary implementation conversation and a separate engineering-review conversation. Its contributions included architecture discussions, schema and transaction design, security review, test scenarios, runnable code and test generation, debugging, frontend components, monetary formatting and documentation. AI assistance was substantial, not limited to brainstorming.

The independent review conversation challenged the locking protocol, time-of-decision semantics, historical pricing, stale-session handling, duplicate submission protection and final release priorities. Suggestions were adopted or deferred according to the assessment scope. For example, observed PostgreSQL contention and exact BigInt arithmetic were incorporated, while Redis, refresh-token infrastructure and microservices were deferred.

The implementation and review outputs were applied to the local repository and checked through actual test execution, compilation, linting and inspection of terminal results. Failures such as rate-limiter test-state leakage and ambiguous frontend selectors required corrections rather than treating generated code as automatically correct. The main lesson was to validate AI-generated changes against domain invariants and reproducible tests.

AI-assisted commit messages use the assessment's co-authorship trailer format. The recorded history contains five commits without trailers (`75e255b`, `889eb5f`, `ac86c7d`, `3050fee`, `82fa91e`); attribution for those commits must be reviewed and any omissions handled transparently before submission.

The complete AI conversation records or permitted share links belong in [`prompts/`](prompts/). Both implementation and review sessions must be included, without selective summaries or editing beyond permitted privacy/credential redactions. This section describes the observed collaboration and should be checked by the author for accuracy before submission.

---

Developed by Vaibhav Vyas for the Incubyte Software Craftsperson assessment.
