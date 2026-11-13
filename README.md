# Cavendish University Student Records Management System

An integrated, enterprise-grade Student Records Management System built for Cavendish University Uganda. Features automated GPA/CGPA calculations, official PDF transcripts, dynamic cryptographic QR code attendance tracking, strict Role-Based Access Control (RBAC), immutable audit logging, bulk CSV/Excel validation pipelines, live Chart.js analytics, and Docker containerization.

---

## 🚀 Key Upgrades & Features

### 1. Automated GPA & Official PDF Transcript Engine
- **NCHE Standard 5.0 Scale**: Real-time evaluation of coursework (0–40) and final exam (0–70) scores into quality points, semester GPA, and cumulative CGPA.
- **Academic Standing Logic**: Automatically determines **Normal Progress** ($\text{CGPA} \ge 2.00$), **Academic Probation**, or **Discontinuation**.
- **1-Click Official PDF Transcript**: Generates official Cavendish University transcripts with header crest, watermark, semester breakdown, and embedded cryptographic verification QR codes via `pdfkit` & `qrcode`.

### 2. Dynamic QR Code Attendance System
- **Time-Expiring Cryptographic Sessions**: Lecturers generate dynamic QR tokens for class projection that auto-expire (default 15 minutes).
- **Presence Verification**: Fast scan endpoint validating student enrollment, active token validity, and preventing duplicate scans.
- **Critical Attendance Alerts (<75%)**: Automatically evaluates attendance thresholds and flags students barred from examinations in warning red.

### 3. Granular RBAC & Immutable Audit Logging
- **Role Hierarchy**: Strict separation between `SUPER_ADMIN`, `REGISTRAR`, `LECTURER`, `FINANCE`, and `STUDENT`.
- **JWT Authentication & Route Guards**: Enforced at the middleware level on all protected REST endpoints.
- **Append-Only Audit Trail**: Dedicated `audit_logs` table tracking grade changes, payment recordings, and onboarding with user identity, previous vs. new values, and client IP addresses.

### 4. Bulk Data Import/Export Pipeline
- **Two-Phase Staging**: Drag-and-drop CSV or Excel (`.xlsx`) files with real-time pre-commit validation. Catches duplicate student IDs, malformed emails, and invalid course codes with row-level error tags before committing.
- **Atomic Transactions**: Validated batches commit in atomic `prisma.$transaction` blocks.
- **Excel Export**: Single-click export of complete student rosters and financial debtor lists.

### 5. Analytics & DevOps Polish
- **Interactive Dashboard Charts**: Real-time Chart.js telemetry:
  - Grade & Performance Distribution bar chart ($A$ through $F$).
  - Program Enrollment Breakdown doughnut chart (BIT, BBA, LLB, BCS).
  - Attendance Health Cohorts chart ($>85\%$, $75-84\%$, $<75\%$).
- **Database Optimization**: High-performance composite indexes on `regNo`, `[studentId, semester]`, `[sessionId, studentId]`, and `[entity, entityId]`.
- **Production Containerization**: Multi-stage `Dockerfile` and `docker-compose.yml` for unified, production-ready deployment.

---

## 🔑 Seeded Demo Accounts

All seeded accounts share the default password: **`Cavendish@2026`**

| Role | Email | Privileges |
| :--- | :--- | :--- |
| **Super Admin** | `admin@cavendish.ac.ug` | Full administrative override & audit trail |
| **Academic Registrar** | `registrar@cavendish.ac.ug` | Admissions, course allocations, result publication |
| **Lecturer** | `okello@cavendish.ac.ug` | Grade entry, dynamic QR attendance generation |
| **Finance Officer** | `finance@cavendish.ac.ug` | Tuition fee payments, collection reconciliation |
| **Student** | `john.musoke@student.cavendish.ac.ug` | Personal academic records & PDF transcript download |

---

## 🛠️ Quickstart

### Option A: Local Node.js
```bash
# 1. Install dependencies
npm install

# 2. Synchronize database and generate Prisma client
npm run db:push

# 3. Seed demo university accounts and course catalog
npm run db:seed

# 4. Start the application
npm start
```
Open **`http://localhost:3000`** in your browser.

### Option B: Docker Compose
```bash
docker-compose up --build
```
Access the application at **`http://localhost:3000`**.
