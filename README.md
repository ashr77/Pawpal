# PawPal — Animal Rescue & Pet Care Management Platform

**Course:** CSE-4113: Internet Programming Lab  
**Department:** Computer Science and Engineering, University of Dhaka  
**Team:** QuadrupleA  
**Technology Stack:** PostgreSQL, Express.js, React.js (Vite), Node.js (PERN Stack) + Supabase (hosted PostgreSQL, Auth, Storage)

---

## 🐾 Project Overview
PawPal is a full-stack, web-based animal rescue and pet-care management platform designed to improve animal welfare, rescue coordination, and everyday pet-care practices in Bangladesh. It bridges the gap between chaotic social media groups and real-time on-the-ground rescue operations.

---

## 🏛️ System Architecture Flow

```mermaid
flowchart TD
    Client["React.js Frontend (Vite + React Router)<br/>Port: 5173"]
    Proxy["Vite Dev Reverse Proxy (/api, /uploads)"]
    Server["Express.js REST API Backend<br/>Port: 5000"]
    Middleware["Middlewares<br/>(Helmet, CORS, Sessions, Zod, Multer)"]
    DB[("Supabase PostgreSQL<br/>(session pooler, SSL)<br/>fallback: local Docker PostgreSQL 16")]
    Auth[("Supabase Auth<br/>fallback: bcrypt in PostgreSQL")]
    Storage[("Supabase Storage (private bucket)<br/>fallback: /backend/uploads")]

    Client -->|HTTP Requests| Proxy
    Proxy -->|Forward /api & /uploads| Server
    Server --> Middleware
    Middleware -->|Parameterized Queries via pg| DB
    Middleware -->|Check passwords| Auth
    Middleware -->|Save / serve animal photos| Storage
```

The frontend only talks to the Express API; it never receives Supabase keys. Which backend is used is set in `backend/.env` (see the **Supabase (current setup)** section).

---

## 🗄️ Database Entity-Relationship Diagram (Phase 1, Phase 2 & Phase 3)

```mermaid
erDiagram
    USERS ||--o{ RESCUE_REPORTS : "submits"
    USERS ||--o{ RESCUE_UPDATES : "logs"
    USERS ||--o{ HELP_OFFERS : "volunteers"
    USERS ||--o{ PETS : "owns"
    USERS ||--o{ SESSION : "maintains"

    RESCUE_REPORTS ||--o{ RESCUE_UPDATES : "tracks"
    RESCUE_REPORTS ||--o{ HELP_OFFERS : "receives"

    PETS ||--o{ PET_HEALTH_RECORDS : "tracks"

    USERS {
        uuid id PK
        string name
        string email UK
        string password_hash
        string phone
        string area
        string role
        timestamptz created_at
        timestamptz updated_at
    }

    PETS {
        uuid id PK
        uuid owner_id FK
        string name
        string animal_type
        string breed
        date date_of_birth
        string gender
        text image_url
        text additional_information
        timestamptz created_at
        timestamptz updated_at
    }

    PET_HEALTH_RECORDS {
        uuid id PK
        uuid pet_id FK
        string record_category
        string item_name
        date administered_date
        date next_due_date
        text notes
        timestamptz created_at
    }

    CLINICS {
        uuid id PK
        string name
        text address
        string area
        string phone
        string opening_hours
        text services
        boolean emergency_available
        string approximate_cost
        timestamptz created_at
    }

    RESCUE_REPORTS {
        uuid id PK
        uuid reporter_id FK
        string report_type
        string animal_type
        string image_url
        string location
        text description
        string animal_condition
        string contact_information
        string urgency
        string status
        string verification_status
        timestamptz created_at
        timestamptz updated_at
    }

    RESCUE_UPDATES {
        uuid id PK
        uuid report_id FK
        uuid author_id FK
        string event_type
        text description
        timestamptz created_at
    }

    HELP_OFFERS {
        uuid id PK
        uuid report_id FK
        uuid volunteer_id FK
        string help_type
        text message
        string status
        timestamptz created_at
    }

    SESSION {
        string sid PK
        json sess
        timestamp expire
    }
```

---

## 👥 Four-Member Sequential Architecture
1. **Phase 1 (Member 1):** Project Foundation, Authentication, Direct Upload & Basic Reporting (`feature/01-foundation-auth`)
2. **Phase 2 (Member 2):** Advanced Rescue Workflows & Volunteer Coordination (`feature/02-rescue-volunteers`)
3. **Phase 3 (Member 3):** Pet Health Management & Veterinary Directory (`feature/03-pet-health-clinics`)
4. **Phase 4 (Member 4):** Knowledge Hub, Admin Moderation & Final Integration (`feature/04-knowledge-admin`)

---

## 📁 Project Structure

```text
Project/
├── frontend/          # React + Vite single-page app (UI, routing, API client)
│   ├── public/
│   └── src/           # pages/, components/, context/, services/, styles/
├── backend/           # Express REST API
│   ├── src/           # routes/, controllers/, middleware/, validators/, config/
│   ├── test/          # node:test + supertest suites
│   ├── scripts/       # Supabase migration, copy, verify, image & user import tools
│   ├── certs/         # Supabase CA certificate (public, used for verified SSL)
│   └── uploads/       # user-uploaded images (git-ignored; local storage fallback)
├── database/
│   ├── migrations/    # node-pg-migrate schema migrations (run from backend/)
│   └── seeds/
├── docs/              # API reference, Postman collection, Supabase guide (SUPABASE.md)
├── compose.yaml       # PostgreSQL 16 container (reads root .env)
└── package.json       # root scripts: dev, test, db:*, frontend:build
```

---

## 🚀 How to Run the Project Locally

All commands below are run in **PowerShell** (e.g. the VS Code terminal) from the **project root folder** (the folder that contains `frontend/`, `backend/` and `compose.yaml`) unless stated otherwise.

### ⚡ Quick start (current setup: Supabase)
PawPal now runs on **Supabase** (database, login and image storage), so **Docker is not needed**:
1. Make sure `backend/.env` contains the Supabase settings (see the **Supabase (current setup)** section). The values are secret: ask the project owner, never commit them.
2. Install dependencies once: `npm install`, `npm install --prefix backend`, `npm install --prefix frontend`
3. Start: `npm run dev`, then open <http://localhost:5173>. Stop with **`Ctrl + C`**.

An internet connection is required. The step-by-step guide below is for the **local database mode** (Docker), which remains available as a fallback.

### Step 0 — Install the prerequisites (once per computer)
| Tool | Version | Check it with |
|---|---|---|
| [Node.js](https://nodejs.org/) | v24 LTS (see `.nvmrc`) | `node -v` |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) (local database mode only) | latest | `docker -v` |
| [Git](https://git-scm.com/) | any | `git --version` |

### Step 1 — Create the environment files (once)
```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
```
Then open both files and set **the same database password** in each:
* `.env` → `POSTGRES_PASSWORD=your_password`
* `backend/.env` → `DATABASE_URL=postgresql://pawpal:your_password@localhost:5433/pawpal_dev`

Also replace `SESSION_SECRET` in `backend/.env` with any long random string.

> If both `.env` files already exist, skip this step.

### Step 2 — Install dependencies (once, and again after pulling new packages)
```powershell
npm install
npm install --prefix backend
npm install --prefix frontend
```

> **Steps 3–5 are only for the local database mode.** With Supabase, go straight to Step 6.

### Step 3 — Start Docker Desktop
Open **Docker Desktop** from the Start menu and wait until it shows **"Engine running"**.
Check it from PowerShell — this must print a list (even an empty one), not an error:
```powershell
docker ps
```

### Step 4 — Start the PostgreSQL database
```powershell
npm run db:up
```
This starts PostgreSQL in Docker on **port 5433**. Data is stored in a Docker volume, so it survives restarts.

### Step 5 — Create the tables and demo data (first run, or after a database reset)
```powershell
npm run db:migrate
npm run db:seed
```
Both commands are safe to run again (the seed skips data that already exists).

### Step 6 — Start the application
```powershell
npm run dev
```
This starts **both** servers in one terminal. Wait until you see both of these lines:
```text
[BACKEND]  🐾 PawPal Server running on http://localhost:5000
[FRONTEND] ➜  Local:   http://localhost:5173/
```

### Step 7 — Open the website
| What | URL |
|---|---|
| **Website (open this one)** | <http://localhost:5173> |
| Backend health check | <http://localhost:5000/api/health> |
| Database (for DB tools) | Supabase: Dashboard → Table Editor / SQL Editor. Local mode: `127.0.0.1:5433`, user `pawpal`, database `pawpal_dev` |

**Demo accounts** (present in both Supabase and the local database):
| Role | Email | Password |
|---|---|---|
| User | `demo@pawpal.com` | `Password123!` |
| Admin | `admin@pawpal.com` | `Admin123!` |

### Stopping everything
1. In the terminal running `npm run dev`, press **`Ctrl + C`** (answer `Y` if asked). This frees ports 5173 and 5000.
2. Local database mode only: stop the database with `npm run db:down` (your data is kept).

### Next time you want to run it
* **Supabase (current):** just `npm run dev`.
* **Local database mode:** start Docker Desktop → `npm run db:up` → `npm run dev`.

### Troubleshooting
| Problem | Fix |
|---|---|
| Frontend opens on **5174** instead of 5173, or backend says **`EADDRINUSE: address already in use :::5000`** | An old copy is still running. Close other terminals running the app, or free the ports with the command below, then run `npm run dev` again. |
| `failed to connect to the docker API` / `docker ps` errors | Docker Desktop is not running — start it and wait for "Engine running" (Step 3). |
| `ECONNREFUSED 127.0.0.1:5433` or `password authentication failed` | Run `npm run db:up`, and make sure the password in `.env` and `backend/.env` match (Step 1). |
| `relation "..." does not exist` | Run `npm run db:migrate`. |
| Login fails with demo accounts | Run `npm run db:seed`. |
| `Cannot find module ...` | Re-run the three install commands in Step 2. |
| `DATABASE_URL points to Supabase but DATABASE_SSL is not "true"` | Set `DATABASE_SSL=true` in `backend/.env`. |
| Login returns **503** "Authentication service is temporarily unavailable" | Supabase is unreachable: check the internet connection and the Supabase project status (free projects pause after a week of inactivity; resume it in the dashboard). |

Free ports 5173 / 5174 / 5000 (PowerShell) — stops whatever process is holding them:
```powershell
Get-NetTCPConnection -State Listen -LocalPort 5173,5174,5000 -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

### Useful commands
| Command (from project root) | What it does |
|---|---|
| `npm run dev` | Start backend (port 5000) + frontend (port 5173) together |
| `npm run dev --prefix backend` | Start only the backend |
| `npm run dev --prefix frontend` | Start only the frontend |
| `npm test` | Run the backend test suite. ⚠️ It writes test data into the database in `DATABASE_URL`; never run it against Supabase (see Testing Suite) |
| `npm run frontend:build` | Production build of the frontend into `frontend/dist` |
| `npm run db:up` / `npm run db:down` | Start / stop the PostgreSQL container |
| `npm run db:migrate` | Apply database migrations from `database/migrations` |
| `npm run db:seed` | Insert demo users, reports, pets and clinics |

---

## ☁️ Supabase (current setup)
Since **8 Dec 2026** PawPal runs on **Supabase PostgreSQL, Auth and Storage** (project region: Seoul, `ap-northeast-2`), while Express remains the API. Existing users, reports, pets, health records, clinics and images were migrated with the same ids and passwords. Everything is controlled from `backend/.env`:

| Setting | Supabase (current) | Local fallback |
|---|---|---|
| `DATABASE_URL` / `DATABASE_SSL` | Supabase session pooler URL (port 5432) / `true` | local Docker URL / `false` |
| `DATABASE_SSL_CA` | `certs/supabase-ca.crt` (verifies the server certificate) | ignored |
| `AUTH_PROVIDER` | `supabase` (Supabase Auth) | `local` (bcrypt in PostgreSQL) |
| `STORAGE_DRIVER` | `supabase` (private bucket, images served via `/api/images/...`) | `local` (`backend/uploads`) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DATABASE_URL` | required (secret, never commit) | not needed |

* **Security:** Row Level Security on every table, private storage bucket, public sign-ups disabled, SSL enforced. The frontend never receives Supabase keys; the service-role key stays in `backend/.env`.
* **Switch back to local:** set `DATABASE_URL` to the `LOCAL_DATABASE_URL` value, `DATABASE_SSL=false`, `AUTH_PROVIDER=local`, `STORAGE_DRIVER=local`, start Docker (`npm run db:up`) and restart the app.
* Helper scripts (run in `backend/`): `db:migrate:supabase`, `db:copy:supabase`, `db:verify:supabase`, `db:migrate-uploads:supabase`, `db:import-users:supabase`.
* **Full guide** (configuration, security model, migration runbook, rollback): [docs/SUPABASE.md](docs/SUPABASE.md).

---

## 🧪 Testing Suite
Execute the automated test suite (Unit, Validation, Database Integration, File Upload, Search & Filters, Timeline, Volunteer Coordination, Pet Profile Security, Medical History, Reminders Engine, and Clinic Directory):
```powershell
npm test
```
*122 automated tests (Phases 1–3 plus the Supabase integration: storage, protected images, Supabase Auth with mocks, upload security, session security and migration-script safety checks) pass with a 100% pass rate.*

> ⚠️ The tests create users, reports and pets in the database that `DATABASE_URL` points to. Now that `backend/.env` points to **Supabase**, run them against the **local** database instead (Docker running, PowerShell):
> ```powershell
> $env:DATABASE_URL = '<your LOCAL_DATABASE_URL value>'; $env:DATABASE_SSL = 'false'; $env:AUTH_PROVIDER = 'local'; $env:STORAGE_DRIVER = 'local'; npm test
> ```

---

## 📚 API Documentation & Postman
* **Full API Documentation:** Detailed endpoint parameters and response schemas are documented in [docs/API.md](docs/API.md).
* **Postman Collection:** An exportable, pre-configured collection is provided at [docs/PawPal.postman_collection.json](docs/PawPal.postman_collection.json).
