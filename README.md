# PawPal — Animal Rescue & Pet Care Management Platform

**Course:** CSE-4113: Internet Programming Lab  
**Department:** Computer Science and Engineering, University of Dhaka  
**Team:** QuadrupleA  
**Technology Stack:** PostgreSQL, Express.js, React.js (Vite), Node.js (PERN Stack)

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
    DB[("PostgreSQL 16 Database<br/>Host Port: 5433 | Container: 5432")]
    Storage[("Local Uploads Storage<br/>/server/uploads")]

    Client -->|HTTP Requests| Proxy
    Proxy -->|Forward /api & /uploads| Server
    Server --> Middleware
    Middleware -->|Parameterized Queries via pg| DB
    Middleware -->|Save Animal Photos| Storage
```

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

## 🚀 Getting Started (Milestone Zero)

### 1. Prerequisites
* **Node.js:** v24 LTS (`.nvmrc` specifies `24`)
* **Docker Desktop:** Installed & running
* **Git**

### 2. Initial Setup
Clone the repository and initialize your environment files:
```powershell
# Copy environment configuration files
Copy-Item .env.example .env
Copy-Item server/.env.example server/.env

# Install dependencies across all modules
npm install
npm install --prefix server
npm install --prefix client
```

### 3. Start Database, Migrations & Seeds
```powershell
# 1. Start Dockerized PostgreSQL (exposed on host port 5433)
npm run db:up

# 2. Run schema migrations
npm run db:migrate

# 3. Seed demo accounts & sample rescue cases
npm run db:seed
```

### 4. Run the Full Application (One-Command Runner)
From the project root:
```powershell
npm run dev
```
* **Frontend:** `http://localhost:5173`
* **Backend API:** `http://localhost:5000`
* **Database:** `127.0.0.1:5433`

---

## 🧪 Testing Suite
Execute the automated test suite (Unit, Validation, Database Integration, File Upload, Search & Filters, Timeline, Volunteer Coordination, Pet Profile Security, Medical History, Reminders Engine, and Clinic Directory):
```powershell
npm test
```
*All 67 automated tests run across your local environment covering Phase 1, Phase 2, and Phase 3 with 100% pass rate.*

---

## 📚 API Documentation & Postman
* **Full API Documentation:** Detailed endpoint parameters and response schemas are documented in [docs/API.md](docs/API.md).
* **Postman Collection:** An exportable, pre-configured collection is provided at [docs/PawPal.postman_collection.json](docs/PawPal.postman_collection.json).
