# Testing and Documentation Guide (Parts E & F)

## 1. Part E: Testing & Error Handling

### 1.1 Key Test Cases
| ID | Test Scenario | Expected Result |
| :--- | :--- | :--- |
| **TC01** | Student Registration with missing email | System displays "Email is required" validation error. |
| **TC02** | Enroll student in a course already full | System blocks enrollment and suggests waitlist or other section. |
| **TC03** | Enter grade > 100 or < 0 | System rejects input and alerts "Invalid Grade Range". |
| **TC04** | Unauthorized role accessing Finance | System returns "403 Forbidden" and redirects to dashboard. |
| **TC05** | Search for non-existent Student ID | System displays "No results found" with a "Try again" option. |

### 1.2 Error Handling Strategy
*   **Input Validation:** Use client-side validation (HTML5 'required', Regex) to prevent bad data from reaching the server.
*   **Graceful Failures:** If the database is offline, show a custom "Maintenance Mode" page instead of a raw code error.
*   **Audit Logging:** Every time a record is modified (e.g., a grade is changed), log the *User ID*, *Timestamp*, and *Previous Value* for security.

---

## 2. Part F: Final Report Structure (SDLC)

Your final report should be structured around the **System Development Life Cycle (SDLC)**. Use this outline:

1.  **Introduction & Preliminary Investigation**
    *   Project Overview.
    *   Problem Statement (Use the 5 Key Problems provided earlier).
    *   Feasibility Study (Technical, Operational, Economic).

2.  **System Analysis (Part A)**
    *   Fact-Finding Techniques used (Interviews, Document Review).
    *   Functional & Non-Functional Requirements.
    *   Stakeholder Analysis.

3.  **System Design (Part B & C)**
    *   Include the **Context Diagram**, **DFD Level 1**, **Use Case Diagram**, and **ERD** from our plan.
    *   Input Screen Designs (Attach screenshots of our prototype).
    *   System Architecture Diagram.

4.  **System Implementation & Development (Part D)**
    *   Technology Stack Rationale (Next.js, Prisma, SQLite).
    *   Database Schema details (Normalized tables).

5.  **Testing & Quality Assurance (Part E)**
    *   Test Plan and Results.
    *   Error handling mechanisms.

6.  **Conclusion & Recommendations**
    *   Future improvements (e.g., Mobile App integration, Biometric Login).

> [!IMPORTANT]
> **Group Tip:** When submitting, emphasize how the **Integrated Nature** of this system solves the "Fragmentation" problem you identified at the start.
