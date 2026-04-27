# Implementation Plan: University Student Records Management System

This plan covers the design and development phases (Parts B, C, and D) of the system.

## 1. System Design (Part B)

### 1.1 Use Case Diagram
This illustrates the interaction between actors and the system's core functions.

```mermaid
usecaseDiagram
    actor "Admin" as A
    actor "Registrar" as R
    actor "Finance Officer" as F
    actor "Lecturer" as L
    actor "Student" as S

    package "Records Management System" {
        usecase "Manage Users & RBAC" as UC1
        usecase "Register Students" as UC2
        usecase "Manage Courses" as UC3
        usecase "Enroll in Courses" as UC4
        usecase "Record Payments" as UC5
        usecase "Record Grades" as UC6
        usecase "View Results" as UC7
        usecase "Generate Reports" as UC8
    }

    A --> UC1
    A --> UC8
    R --> UC2
    R --> UC3
    R --> UC4
    F --> UC5
    F --> UC8
    L --> UC6
    S --> UC7
    S --> UC4
```

### 1.2 Context Diagram (Level 0)
The high-level view showing the system's boundaries and external entities.

```mermaid
graph TD
    S[Student] <--> |Profile & Enrollment Info| SYS((Student Records System))
    R[Registry] <--> |Student & Course Data| SYS
    F[Finance] <--> |Payment Records| SYS
    L[Lecturer] <--> |Grades & Course Load| SYS
    A[Admin] <--> |System Config & RBAC| SYS
```

### 1.3 Level 1 Data Flow Diagram (DFD)
Detailed flow showing internal processes and data stores.

```mermaid
graph LR
    subgraph Processes
        P1[1.0 Registration]
        P2[2.0 Academic Mgmt]
        P3[3.0 Finance]
        P4[4.0 Reporting]
    end

    subgraph Data_Stores
        DS1[(Student DB)]
        DS2[(Course DB)]
        DS3[(Finance DB)]
        DS4[(Results DB)]
    end

    S[Student] --> |Application| P1
    P1 --> |Save Profile| DS1
    R[Registry] --> |Manage Courses| P2
    P2 --> |Course Info| DS2
    S --> |Enroll| P2
    P2 --> |Enrollment Data| DS1
    F[Finance] --> |Update Payments| P3
    P3 --> |Payment History| DS3
    L[Lecturer] --> |Enter Grades| P2
    P2 --> |Save Grades| DS4
    A[Admin] --> |Query| P4
    P4 -.-> DS1
    P4 -.-> DS3
    P4 -.-> DS4
```

### 1.4 Entity Relationship Diagram (ERD)

### 1.2 Entity Relationship Diagram (ERD)
The database will be normalized to 3NF to avoid the "Data Duplication" problem identified in the analysis.

```mermaid
erDiagram
    USER ||--o{ ROLE : assigned
    STUDENT ||--o{ ENROLLMENT : has
    COURSE ||--o{ ENROLLMENT : contains
    STUDENT ||--o{ PAYMENT : makes
    LECTURER ||--o{ COURSE : teaches
    DEPARTMENT ||--o{ COURSE : offers
    DEPARTMENT ||--o{ STUDENT : belongs_to

    STUDENT {
        string student_id PK
        string first_name
        string last_name
        string email
        date dob
        string department_id FK
    }

    COURSE {
        string course_code PK
        string title
        int credits
        string lecturer_id FK
    }

    ENROLLMENT {
        int id PK
        string student_id FK
        string course_code FK
        string semester
        float grade
    }

    PAYMENT {
        string payment_id PK
        string student_id FK
        float amount
        date payment_date
        string status
    }
```

---

## 2. System Architecture (Part C)

We will use a **Client-Server Architecture**.
- **Client:** Modern Web Browser (Next.js/React).
- **Server:** Node.js environment (Next.js Server Actions).
- **Database:** SQLite (for the prototype) or PostgreSQL (for production).

### Technology Stack (Part D Suggestion)
I recommend the **MERN** or **Next.js Fullstack** approach for your prototype:
- **Framework:** Next.js (Fastest for prototyping with built-in routing).
- **Styling:** Tailwind CSS (Professional, premium UI).
- **Database:** SQLite with Prisma ORM (Easy to share with group members).
- **Auth:** NextAuth.js for Role-Based Access Control (RBAC).

---

## 3. Proposed Development Steps

### Step 1: Database Setup [NEW]
Define the `schema.prisma` file and push to a local SQLite database.

### Step 2: Authentication & RBAC [NEW]
Implement login functionality with roles: `ADMIN`, `REGISTRAR`, `FINANCE`, `LECTURER`, `STUDENT`.

### Step 3: Core Modules [NEW]
1.  **Registration Module:** Forms for student intake.
2.  **Finance Module:** Fee tracking and status updates.
3.  **Academic Module:** Course enrollment and result entry.

---

## 4. Verification Plan

### Automated Tests
- Unit tests for Grade Calculation and Fee Balance logic.
- Integration tests for RBAC (Ensuring a Student cannot record grades).

### Manual Verification
- Walkthrough of the "Registration-to-Graduation" data flow.
- UI responsiveness check on mobile and desktop.
