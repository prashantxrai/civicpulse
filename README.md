<div align="center">

# CivicPulse

**Every street seen. Every fix verified.**

AI-Powered Multi-City Civic Intelligence, Spatial Hotspot GIS, Contractor Warranty Accountability & Citizen-Verified Resolution

**Production Municipal Cloud Platform · Backed by Neon PostgreSQL · Engineered by Prashant Rai, CSE Engineer**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-civicpulse--virid--six.vercel.app-0A84FF?style=for-the-badge)](https://civicpulse-virid-six.vercel.app)
[![Next.js 15](https://img.shields.io/badge/Next.js-15.5-000000?style=for-the-badge&logo=nextdotjs)](https://nextjs.org)
[![Vision AI](https://img.shields.io/badge/Vision%20AI-Gemini%203.5%20Flash%20Lite-4285F4?style=for-the-badge&logo=google)](https://ai.google.dev)
[![CI](https://github.com/prashantxrai/civicpulse/actions/workflows/ci-deploy.yml/badge.svg)](https://github.com/prashantxrai/civicpulse/actions/workflows/ci-deploy.yml)

[Live App](https://civicpulse-virid-six.vercel.app) · [Report Issue](https://civicpulse-virid-six.vercel.app/report) · [Authority Dashboard](https://civicpulse-virid-six.vercel.app/dashboard) · [Field Ops](https://civicpulse-virid-six.vercel.app/field) · [Contractor Portal](https://civicpulse-virid-six.vercel.app/contractors) · [City SaaS & Billing](https://civicpulse-virid-six.vercel.app/onboarding) · [Pitch Deck](docs/civicpulse-pitch-deck.html) · [Architecture Diagram](docs/civicpulse-architecture.html)

</div>

![CivicPulse Smart Corridor Hero](apps/web/public/images/city-corridor-flythrough.jpg)

---

## The Problem & Opportunity (Pitch Summary)

Across Indian cities, citizens deal with infrastructure failures every day — potholes, open manholes, water pipeline bursts, choked stormwater drains, broken streetlights, and garbage blackspots. **Reporting isn't the bottleneck; fragmented accountability is.**

| Failure Mode Today | How CivicPulse Solves It |
|---|---|
| **Departmental Silos** (Roads, Water, Electrical, Solid Waste disconnected) | Multi-city municipal tenant isolation (**Bengaluru · BBMP**, **Pune · PMC**, **Indore · IMC**) routing every issue to the responsible ward and wing automatically |
| **Duplicate Complaint Floods** drowning critical hazards | **64-dim visual embeddings + Haversine distance** match nearby open reports and consolidate redundant truck dispatches |
| **Unprioritized Queues** where urgent safety risks wait weeks | **Multimodal Vision AI** classifies 8 civic categories via web PWA or **WhatsApp Cloud API webhook**, scores urgency (`0–100`), and attaches SLA deadlines |
| **Zero Warranty Accountability After Bad Repairs** | **Contractor Warranty Ledger** enforces 90–180 day defect windows and automatically freezes escrow payout when a failure recurs within `45 m` |

---

## The Closed-Loop Workflow

```
1. Omnichannel Capture        2. Vision AI & Dedupe       3. Multi-City GIS Command  4. Warranty & Verified Closure
   Web PWA + WhatsApp Bot  ─▶   8-category triage       ─▶  DBSCAN 750m hotspots   ─▶  Field crew after-photo
   + GPS / Offline IndexedDB    Urgency 0–100 + 45m check   16 wards (BLR·PMC·IMC)     Escrow hold + Citizen sign-off
```

1. **Multi-City GeoJSON Polygon GIS (`/`, `/#live-map`, `/dashboard`)**: Switch seamlessly between **Bengaluru · BBMP** (8 wards), **Pune · PMC** (4 wards), and **Indore · IMC** (4 wards) — backed by **GeoJSON Ward Polygon boundaries + Ray-Casting Point-in-Polygon matching**, DBSCAN hotspot clustering, 7-day monsoon failure risk scoring (`/api/gis/risk`), and smooth Leaflet `flyTo` transitions.
2. **Proactive Sensing & Universal 2G/WhatsApp/Voice Intake (`/report`, `/dashboard`)**: Detect hazards *before* citizen complaints via **Satellite & Transit-Dashcam Change Detection** (`/api/sensing/imagery-scan`), **LoRaWAN/NB-IoT Drain & Streetlight Telemetry Webhooks** (`/api/iot/ingest`), **Social Listening Geo-NER** (`/api/sensing/social`), **2G Basic-Phone SMS Shortcode & Missed-Call Bridge** (`/api/webhooks/sms`), multilingual **EN/HI/KN/MR Voice Dictation + 5-Photo Batch Street Scanner**, and **Meta WhatsApp Cloud API** (`/api/webhooks/whatsapp`).
3. **Commissioner AI Suite & GovTech Interop (`/dashboard`)**: Natural-language **Commissioner Copilot** (`/api/ai/copilot`), **Monday Auto Weekly Executive Brief** (`/api/ai/weekly-brief`), **90-Day Quarterly Repair & Monsoon Budget Forecaster** (`/api/gis/budget-forecast`), **SLA Auto-Escalation Cron** (`/api/cron/escalate`), and **CPGRAMS / State Grievance Portal Two-Way Sync** (`/api/interop/cpgrams`).
4. **Tamper-Proof Evidence, BoQ Estimator & SHA-256 RTI Audit Chain (`/reports/[id]`, `/api/audit/ledger`)**: Automated **CPWD/SOR Material & Bill of Quantities (BoQ) Cost Estimator**, **Photo Authenticity & EXIF/Entropy Forensics**, and a **SHA-256 Hash-Chained Audit Ledger** with **1-Click Certified RTI Act Section-4 Dossier Export** (`?format=rti`).
5. **Field Crew Route TSP Optimizer & Live Duty GPS (`/field`)**: Urgency-weighted **Nearest-Neighbor TSP Morning Route Planner** (`/api/field/route-plan`) with fuel/distance savings and 1-click multi-stop Google Maps turn-by-turn navigation, **Live Crew GPS Telemetry & ETAs** (`/api/field/gps`), and post-repair AI photo verification.
6. **Empaneled Contractor Portal & 180-Day Escrow Lock (`/contractors`)**: Dedicated vendor workspace showing active work orders, 180-day warranty countdowns, frozen escrow holds (`<= 45 m` repeat defect lock), reliability scores (`0–100`), **Official Escrow Freeze Notice PDF/TXT generator**, and evidence-backed **Warranty Dispute Filing & Authority Adjudication** (`/api/contractors/disputes`).
7. **Self-Serve City Onboarding & B2G SaaS Billing Studio (`/onboarding`, `/scorecard`)**: Upload/validate municipal **Ward GeoJSON `FeatureCollection` polygons** (`/api/tenants/onboard`), preview `<city>.civicpulse.in` white-label grids, monitor live cloud usage metering, and generate **Razorpay Subscription Orders & 18% IGST Pro-Forma Tax Invoices** (`/api/saas/billing`), paired with the public `/scorecard` and embeddable `/embed/ward/[code]` widget.

---

## Interactive Pitch & Architecture Assets

- **Interactive 6-Slide Pitch Deck:** Open [`docs/civicpulse-pitch-deck.html`](docs/civicpulse-pitch-deck.html) locally in any browser (use `←` / `→` arrow keys to present).
- **Technical Architecture Diagram:** Open [`docs/civicpulse-architecture.html`](docs/civicpulse-architecture.html) for the full serverless, AI, GIS, storage, and push notification topology.

---

<!-- AUTO-SYNC:START -->
### Live Repository Inventory *(auto-synced)*

| Metric | Current Repository State |
|---|---|
| **Web UI Pages** (11) | `/`, `/contractors`, `/dashboard`, `/embed/ward/[code]`, `/field`, `/login`, `/onboarding`, `/profile`, `/report`, `/reports/[id]`, `/scorecard` |
| **Serverless API Endpoints** | `45` Next.js App Router handlers (`/api/*`) |
| **Active City Tenants** | `3` configured tenants — Bengaluru (BBMP), Pune (PMC), Indore (IMC) |
| **Automated E2E Coverage** | `24` read-only production checks · `27` total full-write & security checks |
| **Environment Variables** (`.env.example`) | `JWT_SECRET`, `GEMINI_API_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `BLOB_READ_WRITE_TOKEN`, `DATABASE_URL`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `DISABLE_DEMO_LOGIN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, `IOT_WEBHOOK_SECRET`, `SMS_WEBHOOK_SECRET`, `CRON_SECRET`, `RESEND_API_KEY`, `RAZORPAY_KEY_ID` |
<!-- AUTO-SYNC:END -->

---

## Technology Stack

| Layer | Technologies | Location |
|---|---|---|
| **Frontend, Motion & PWA** | Next.js 15 (`App Router`), React 19, TypeScript, Tailwind CSS v4, Lenis Smooth Scroll, GPU Transform Flythrough (`CivicFlythrough`), Leaflet + OpenStreetMap, Service Worker + IndexedDB | [`apps/web`](apps/web) |
| **Serverless API** | Next.js Node.js API Routes (45 endpoints incl. Meta WhatsApp Cloud API webhook), HMAC-SHA256 JWT + `scrypt` RBAC, Web Push (`web-push` VAPID), SSE live notifications | [`apps/web/src/app/api`](apps/web/src/app/api) |
| **Vision AI, GIS & Ledger** | Gemini 3.5 Flash Lite Vision API, Edge CV fallback, 64-dim visual cosine similarity, Haversine & DBSCAN clustering, contractor warranty SLA ledger | [`apps/web/src/lib/server`](apps/web/src/lib/server) |
- **Storage & Database** | Live **Neon Serverless PostgreSQL** (`DATABASE_URL` / `POSTGRES_URL`) with transactional advisory locks (`pg_advisory_xact_lock`), unlimited indexed SQL rows (`civicpulse_users`, `civicpulse_wards`, `civicpulse_reports`, `civicpulse_events`, `civicpulse_revoked_tokens`, `civicpulse_rate_limits`, `civicpulse_password_resets`, `civicpulse_email_outbox`, `civicpulse_telemetry`) + **PostgreSQL Binary Media Storage** (`/api/media/[id]`) | [`apps/web/src/lib/server/pgStore.ts`](apps/web/src/lib/server/pgStore.ts), [`db/postgres-postgis.sql`](db/postgres-postgis.sql) |

---

## Quick Start (Local Development)

### 1. Configure Environment Variables safely
Copy the template and add your keys locally (`.env.local` is gitignored and never committed):

```bash
cp .env.example apps/web/.env.local
```

Generate fresh secrets if running your own instance:
```bash
# JWT secret (required in production)
openssl rand -hex 32

# VAPID Web Push keys (optional, for push alerts)
npx web-push generate-vapid-keys
```

### 2. Run the Full-Stack App + PWA
```bash
npm --prefix apps/web install
npm --prefix apps/web run dev
```
Open **http://localhost:3000**.

### Optional: Docker / Multi-Service Backend
A containerized multi-service configuration (`apps/web`, standalone Express API `apps/api`, Python FastAPI AI microservice `services/ai`, and PostgreSQL + PostGIS schema [`db/postgres-postgis.sql`](db/postgres-postgis.sql)) is also included:
```bash
docker compose up --build
```

---

## Provisioned Municipal Accounts (`/login`)

| Role | Name | Email | Password |
|---|---|---|---|
| **Citizen** | Aarav Sharma | `citizen@civicpulse.in` | `CivicPulse@2026` |
| **Municipal Authority** | Rajesh Kulkarni, IAS | `authority@civicpulse.in` | `CivicPulse@2026` |
| **Field Engineer** | Vikram Nair (Roads) | `field@civicpulse.in` | `CivicPulse@2026` |

*(Public self-registration via `/login` creates permanent Citizen accounts in Neon PostgreSQL; `DISABLE_DEMO_LOGIN=true` is enabled in production to enforce strict credentialed authentication.)*

---

## Security & Verification

- **Encryption at Rest:** Application state (both Vercel Blob high-entropy versioned snapshots and local `.civicpulse-state.json` files) is encrypted with **AES-256-GCM** using a `JWT_SECRET`-derived key.
- **RBAC, JWT Revocation, 2FA & Distributed Protection:** `HttpOnly; Secure; SameSite=Lax` session cookies + `HS256` JWT validation with `jti` revocation blocklists (`/api/auth/logout`), optional **RFC 6238 TOTP 2FA** + password change/reset (`/profile`, `/api/profile`, `/api/auth/password-reset`), staff PII redaction, **PostgreSQL/Upstash Redis distributed rate limiting**, and Cloudflare Turnstile verification on `/report` & `/api/reports/analyze`.
- **Upload Polyglot, SSRF & Automated Cron Hygiene:** Server-side JPEG/PNG/WebP/GIF magic-byte + `<script`/`<?php` polyglot payload inspection, `CRON_SECRET`-protected daily automated SLA sweeps ([`vercel.json`](apps/web/vercel.json)), and header-based `x-goog-api-key` authentication for Gemini Vision requests.
- **HTTP & CSP Hardening:** Strict `Content-Security-Policy` (`media-src 'self' blob:`, scoped `img-src`, `font-src`), `Strict-Transport-Security`, `Cross-Origin-Opener-Policy: same-origin`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store` on `/api/*`, `poweredByHeader: false`, and formula-safe RFC-4180 CSV export (`sanitizeCsvCell`).
- **Webhook Security:** Meta WhatsApp Cloud API endpoint (`/api/webhooks/whatsapp`) verifies `X-Hub-Signature-256` HMAC-SHA256 digests and runs in non-mutating `sandbox_preview` mode when app secrets are absent.

### Optional Production Integration Keys

| Variable | Purpose |
|---|---|
| `WHATSAPP_VERIFY_TOKEN` / `WHATSAPP_APP_SECRET` | Enable verified Meta WhatsApp Cloud API webhooks for live ticket creation |
| `DATABASE_URL` | Connect managed PostgreSQL + PostGIS using [`db/postgres-postgis.sql`](db/postgres-postgis.sql) |
| `DISABLE_DEMO_LOGIN=true` | Disable 1-click demo role switching when shipping live municipal pilots |

Run the automated E2E API, multi-city, webhook, security, and PWA verification suite:
```bash
# 24 read-only checks against live production
node scripts/test-e2e.mjs https://civicpulse-virid-six.vercel.app

# Full 27-test write-lifecycle verification against local server
node scripts/test-e2e.mjs http://localhost:3000 --write-tests
```
