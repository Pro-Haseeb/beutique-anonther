# Beautique — University Project Documentation Template (AI in Business)

> **Integrity Notice:** This document provides accurate system documentation and structured templates. No business evidence, customer interviews, testimonials, or user-testing feedback have been fabricated. Replace bracketed placeholders (`[ ... ]`) with your verified real-world observations and consenting participant notes.

---

## 1. Selected Real Salon Business
- **Salon Name:** `[Insert real salon name / Beautique case study]`
- **Location:** `[Insert city / neighborhood]`
- **Operating Model:** Single-location salon offering hair care, styling, makeup, bridal artistry, skincare, nail care, and beauty packages.
- **Primary Contact / Interviewee (with consent):** `[Role, Date of interview]`

## 2. Five Existing Business Gaps (Replace with Real Evidence)
1. **Manual Phone/WhatsApp Scheduling:** `[Insert real observation, e.g., hours spent replying, missed messages]`
2. **Double-Booking & Overlap Errors:** `[Insert real evidence from salon register/diary]`
3. **Lack of Structured Customer History (CRM):** `[Insert real evidence on tracking repeat clients/allergies/spend]`
4. **Slow Service Discovery & Budget Planning:** `[Insert real evidence on repeated pricing/package inquiries]`
5. **Limited Operational Analytics:** `[Insert real evidence on missing peak-hour, retention, or staff workload reports]`

## 3. Proposed Digital Solution
Beautique unifies customer self-service booking, a real-time availability engine with automatic staff assignment, atomic collision prevention, a Mini CRM, staff scheduling, analytics reporting, and a database-grounded OpenRouter AI Beauty Assistant in one connected system.

## 4. Database Architecture (19 Mongoose Collections)
Defined in `server/models/mongooseSchemas.ts`:
- `admins`, `login_attempts`, `audit_logs`
- `service_categories`, `services`, `staff`, `staff_services`, `staff_schedules`, `staff_breaks`, `staff_leaves`
- `customers`, `customer_notes`
- `appointments`, `appointment_services`, `appointment_status_history`, `resource_reservations`
- `business_hours`, `salon_holidays`, `salon_settings`

**Concurrency Protection Strategy:** `resource_reservations` stores 5-minute atomic bucket keys (`staffId:utcBucketMs`) with a unique compound index (`slotKey`). Concurrent overlapping bookings fail deterministically with HTTP `409 Conflict`.

## 5. User-Testing Template (Minimum 4 Consenting Real Users)

| Participant (Consent Given?) | Role (Customer / Admin) | Tasks Tested | Issues Encountered | Exact Feedback | Suggested Improvement |
| --- | --- | --- | --- | --- | --- |
| User 1 (`[Initials]`, Yes/No) | `[Customer]` | Multi-service booking + AI prompt | `[Record genuine issue]` | `[Record verbatim feedback]` | `[Action]` |
| User 2 (`[Initials]`, Yes/No) | `[Customer]` | My Appointments reschedule/cancel | `[Record genuine issue]` | `[Record verbatim feedback]` | `[Action]` |
| User 3 (`[Initials]`, Yes/No) | `[Admin]` | Calendar + Staff schedule + Conflict check | `[Record genuine issue]` | `[Record verbatim feedback]` | `[Action]` |
| User 4 (`[Initials]`, Yes/No) | `[Admin]` | CRM profile + Reports + AI Insights | `[Record genuine issue]` | `[Record verbatim feedback]` | `[Action]` |

### Two Improvements Implemented from Real Feedback
1. **Improvement 1:** `[Describe genuine feedback source → code change made → verified result]`
2. **Improvement 2:** `[Describe genuine feedback source → code change made → verified result]`

## 6. 15-Minute Presentation Outline
1. **0:00–2:00** — Selected salon profile & 5 evidenced business gaps
2. **2:00–4:30** — System architecture & database design (honest stack overview + double-booking prevention)
3. **4:30–8:30** — Live customer demo: Services → AI Beauty Assistant (English/Roman Urdu) → 4-step Booking Wizard → My Appointments
4. **8:30–12:00** — Live admin demo: Overview KPIs/charts → Appointment Calendar → Mini CRM → Staff Schedules & conflict guard → AI Business Insights (zero PII)
5. **12:00–13:30** — Security measures, testing results & real user-testing improvements
6. **13:30–15:00** — Known limitations & future roadmap (WhatsApp Business API, multi-branch, online payments)

## 7. Expected Viva Questions
1. How does your system prevent two customers from booking the same specialist simultaneously?
2. Why did you remove manual staff selection from the customer booking wizard?
3. How do you prevent duplicate customer records while still allowing family members to share one phone number?
4. How does the AI Beauty Assistant avoid hallucinating prices, services, or discounts?
5. What personal data is sent to OpenRouter during AI Business Insights generation?
6. What happens if OpenRouter or MongoDB is temporarily unavailable?
7. Why are service prices and durations snapshotted inside appointments?

## 8. Honest AI-Assisted Development Mistakes & Corrections Log
Record genuine mistakes spotted during your own review and testing:
- **Example Entry Template:** `[Date] — [What the AI initially generated incorrectly] — [How you detected it] — [Exact fix applied]`
