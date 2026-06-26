# 🎓 EduTrace ERP
### Intelligent School Asset & Textbook Management Platform

> *Track Every Book. Manage Every Asset. Account for Every Rand.*

**Built by Tshepiso Freddy Thosago | Rem0Beg Solutions**

[![Node.js](https://img.shields.io/badge/Node.js-20-green?style=for-the-badge&logo=node.js)](https://nodejs.org)
[![Next.js](https://img.shields.io/badge/Next.js-14-black?style=for-the-badge&logo=next.js)](https://nextjs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-blue?style=for-the-badge&logo=postgresql)](https://postgresql.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=for-the-badge&logo=typescript)](https://typescriptlang.org)
[![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?style=for-the-badge)](https://prisma.io)

---

## 💡 The Problem This Solves

South African government schools lose **R250,000–R300,000 per year** in textbooks and school assets due to:
- Manual paper-based tracking
- No real-time accountability
- Poor textbook return rates
- Zero audit capability

EduTrace ERP replaces this with a barcode-driven digital platform that tracks every book and asset from procurement to disposal.

**ROI:** One school. One year. R250,000 saved. Across 20,000+ SA schools = **R5 billion+ potential savings.**

---

## ✨ Modules

| Module | Description |
|---|---|
| 📊 **Dashboard** | KPI cards, return rates, lost book value, activity feed |
| 📚 **Books** | Title catalogue + individual barcode copies management |
| 👨‍🎓 **Students** | Profiles, CEMIS numbers, issued items, outstanding invoices |
| 👩‍🏫 **Teachers** | Department assignments, issued assets and books |
| 🖥️ **Assets** | Laptops, projectors, furniture — full asset register |
| 📷 **Scanner** | Instant USB / phone camera barcode scan → issue or return |
| 🔍 **Audits** | Walk-the-shelves scanning with missing item detection |
| 🧾 **Invoices** | Auto-generate bills for lost or damaged items |
| 📈 **Reports** | Inventory, overdue, supplier spend — CSV/PDF export |

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│  Next.js Frontend (React + TypeScript + Tailwind)        │
│  React Query (data fetching) · Zustand (state)           │
└──────────────────────┬──────────────────────────────────┘
                       │ REST API
┌──────────────────────▼──────────────────────────────────┐
│  Express.js Backend (Node.js + TypeScript)               │
│  JWT Auth · Role-based Access · Zod Validation           │
│  Rate Limiting · Helmet Security Headers                  │
└──────────────────────┬──────────────────────────────────┘
                       │ Prisma ORM
┌──────────────────────▼──────────────────────────────────┐
│  PostgreSQL Database                                     │
│  14 tables · Multi-tenant · Full audit trail             │
└─────────────────────────────────────────────────────────┘
```

---

## 🗄️ Database Schema (14 tables)

```
School ──┬── Users (roles: Admin, HOD, Teacher, Student)
         ├── Students (CEMIS numbers, parent details)
         ├── Teachers (departments, subjects)
         ├── Books (titles)
         │      └── BookCopies (barcodes, conditions, status)
         ├── Assets (laptops, projectors, furniture)
         ├── Transactions (every move — full audit trail)
         ├── Audits (shelf-walk sessions)
         ├── Invoices (lost/damaged billing)
         ├── Departments
         └── Grades
```

**Key design decisions:**
- **Multi-tenant by design** — `schoolId` on every table. One deployment serves thousands of schools
- **Event-sourced transactions** — nothing is deleted, every state change is a new record
- **Prisma `$transaction()`** — issue + status update happen atomically (both succeed or both fail)
- **Role hierarchy**: `SUPER_ADMIN > PRINCIPAL > DEPUTY_PRINCIPAL > ADMINISTRATOR > HOD > TEACHER > STUDENT`

---

## 🔐 API Endpoints

```
POST   /api/auth/login              — JWT login
GET    /api/auth/me                 — Current user profile

GET    /api/dashboard               — KPI aggregates

GET    /api/books                   — List books (search, filter)
POST   /api/books                   — Add book title + generate barcodes
GET    /api/books/:id               — Book detail with all copies

GET    /api/students                — List students
POST   /api/students                — Register student
GET    /api/students/:id            — Student profile + history

GET    /api/assets                  — Asset register
POST   /api/assets                  — Add asset (auto-generates barcode)

POST   /api/scanner/lookup          — Scan barcode → instant item details
POST   /api/scanner/issue           — Issue item to student/teacher
POST   /api/scanner/return          — Return item (updates stock)

POST   /api/audits/start            — Begin shelf audit session
POST   /api/audits/:id/scan         — Log a scan during audit
POST   /api/audits/:id/complete     — Finish audit, get missing items list

GET    /api/reports/inventory       — Stock valuation report
GET    /api/reports/overdue         — Items not returned after N days

GET    /api/invoices                — Invoice list
POST   /api/invoices                — Generate invoice
PATCH  /api/invoices/:id/pay        — Mark as paid
```

---

## 🚀 Local Setup

```bash
# Clone
git clone https://github.com/tshepisofrominnostation/edutrace-erp.git
cd edutrace-erp

# ── Backend ──
cd backend
npm install
cp .env.example .env           # Fill in DATABASE_URL, JWT_SECRET
npx prisma migrate dev         # Create tables
npx prisma db seed             # Load demo data
npm run dev                    # Runs on http://localhost:4000

# ── Frontend ──
cd ../frontend
npm install
cp .env.example .env.local     # Set NEXT_PUBLIC_API_URL=http://localhost:4000/api
npm run dev                    # Runs on http://localhost:3000
```

---

## ☁️ Deploy to Railway

**Backend:**
1. New Project → Deploy from GitHub → `edutrace-erp/backend`
2. Add PostgreSQL database
3. Set env vars: `DATABASE_URL` (auto from Railway), `JWT_SECRET`, `NODE_ENV=production`

**Frontend:**
1. New Service → GitHub → `edutrace-erp/frontend`
2. Set `NEXT_PUBLIC_API_URL` = your backend Railway URL

---

## 💡 Interview Talking Points

**"Why Prisma over raw SQL?"**
> Prisma generates TypeScript types from the schema — every query is type-safe at compile time. You can't accidentally select a column that doesn't exist. It also handles migrations (schema version control) and provides a visual DB browser with `prisma studio`.

**"How does multi-tenancy work?"**
> Every table has a `schoolId` foreign key. Every query filters by the current user's `schoolId` (from their JWT). This means a single API and database can serve thousands of schools with complete data isolation — no school can access another's data.

**"Why JWT over sessions?"**
> JWTs are stateless — the server doesn't store session data. This means the API can run on multiple servers (horizontal scaling) without sharing session state. The token contains everything needed: userId, schoolId, and role.

**"What prevents a teacher from accessing admin endpoints?"**
> The `requireRole()` middleware checks `req.user.role` (decoded from the JWT) against an allowed roles array before the handler runs. If the role isn't in the list, the middleware returns 403 Forbidden and the handler never executes.

**"Why Prisma `$transaction()` for issue/return?"**
> When issuing a book, two writes must happen: create a Transaction record AND update the BookCopy status to ISSUED. If one fails, both must fail. `$transaction()` wraps them in a database transaction — either both commit or both roll back. This prevents inconsistent state (e.g. status shows Available but there's a transaction saying it was issued).

---

## 👤 About

**Developer:** Tshepiso Freddy Thosago
**Company:** Rem0Beg Solutions
**Version:** 1.0 · June 2026
**Target Market:** South African government schools (23,000+ institutions)
