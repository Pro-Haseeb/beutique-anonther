# Beautique — Your Beauty, Your Way

**AI-Powered Salon Booking and Management System**

Beautique is a full-stack salon appointment booking, customer relationship management (Mini CRM), dynamic scheduling, and OpenRouter AI assistant platform built with TypeScript.

---

## Architecture Note (Google AI Studio Runtime vs. Next.js/Vercel)

Your brief listed **Next.js App Router + Route Handlers + Auth.js + shadcn/ui + Vercel** as the preferred stack. Because this Google AI Studio container natively runs **Vite + React 19 + Express (`server.ts`)** rather than Next.js, this implementation is built transparently on the supported runtime while preserving your full backend & MongoDB Atlas architecture:

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts
- **Backend API:** Express (`server.ts`) with modular TypeScript services and Zod validation
- **Database ODM:** Mongoose 9 (`server/models/mongooseSchemas.ts`) with all 19 collections, indexes, transactions, and unique compound slot-reservation keys
- **Dual-Mode Repository (`server/db/repository.ts`):**
  - When `MONGODB_URI` is provided → connects directly to **MongoDB Atlas** using Mongoose multi-document transactions and unique `ResourceReservation.slotKey` index enforcement.
  - When `MONGODB_URI` is **not yet set** → runs transparently on a **serialized local development store** (`./data/beautique-dev-store.json`) guarded by an async mutex and identical unique-bucket collision checks so HTTP `409 Conflict` double-booking prevention works end-to-end in preview. The active mode is shown openly in **Admin → Settings → Environment & Integration Status** and `/api/health`.
- **Authentication:** `bcryptjs` password hashing, HMAC-SHA256 signed session tokens (held in memory on the client — never `localStorage`), IP + email login attempt rate limiting, and a one-time **First-Run Admin Setup** form that locks immediately after creating the first administrator.
- **AI Integration:** Server-side **OpenRouter API** (`server/services/aiService.ts`) with timeout, rate limiting, prompt-injection sanitization, strict database grounding (hallucinated service IDs discarded; totals calculated exclusively on the backend), and zero-PII aggregation for Admin AI Business Insights.

### Exporting to Next.js / Vercel
If deploying directly as a Next.js App Router app on Vercel:
1. Reuse `/shared/types.ts`, `/shared/phone.ts`, `/server/models/mongooseSchemas.ts`, and `/server/services/*` verbatim.
2. Map each Express endpoint in `server.ts` (`/api/*`) to a Next.js Route Handler under `src/app/api/**/route.ts`.
3. Move customer/admin page components under `src/app/**/page.tsx` with `'use client'`.
4. Swap `server/services/authService.ts` to Auth.js Credentials Provider backed by the same `Admin` Mongoose model and `bcryptjs`.

---

## Environment Variables (`.env.example`)

```env
MONGODB_URI=""
AUTH_SECRET=""
OPENROUTER_API_KEY=""
OPENROUTER_MODEL="openai/gpt-4o-mini"
INITIAL_ADMIN_EMAIL=""
INITIAL_ADMIN_PASSWORD=""
APP_URL="http://localhost:3000"
```

Never commit real credentials to GitHub. In production, configure these in your hosting environment's Secrets panel and remove `INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD` after initial administrator setup.

---

## Setup Guides

### 1. MongoDB Atlas
1. Create a free M0 cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and add your IP / Vercel / Cloud Run egress network access.
3. Copy the connection string (`mongodb+srv://...`) into `MONGODB_URI`.
4. **Important:** MongoDB multi-document transactions require a replica set (all Atlas clusters including M0 support transactions by default).

### 2. OpenRouter API
1. Create an API key at [OpenRouter](https://openrouter.ai/).
2. Set `OPENROUTER_API_KEY` and optionally `OPENROUTER_MODEL` (default: `openai/gpt-4o-mini`).
3. If unconfigured, the AI Beauty Assistant displays a clear message and standard online booking continues operating unaffected.

### 3. Administrator Setup
- **Preview / First Run:** Visit `/admin/login`. If no administrator exists and env credentials are unset, the one-time setup form lets you choose your administrator name, email, and password (minimum 8 characters). It hashes the password via `bcryptjs` and permanently locks itself.
- **Environment Override:** Setting `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` overrides any claimed fallback hash.

---

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Express + Vite dev server on port 3000 |
| `npm run build` | Build frontend (`dist/`) and bundle server (`dist-server/server.js`) |
| `npm run start` | Run production server |
| `npm run lint` | Run TypeScript type check (`tsc --noEmit`) |
| `npm run seed` | Reset and seed clearly labeled demonstration data |
| `npm test` | Run automated scheduling, concurrency, CRM, auth, and AI tests |

---

## Security Safeguards Verified
- API keys (`OPENROUTER_API_KEY`, `MONGODB_URI`) stay strictly server-side.
- Guest booking never exposes internal staff IDs, admin notes, or customer profiles.
- Public booking requests never overwrite existing customer records.
- Failed bookings roll back cleanly with zero orphan customer records.
- Historical appointment service names, prices, and durations are snapshotted at booking time.
- AI Business Insights strips all customer and staff PII before calling OpenRouter.
- Testimonials remain empty on the homepage until genuine verified quotes are entered in **Admin → Settings**.
