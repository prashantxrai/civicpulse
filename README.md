<div align="center">

# CivicPulse

**Every street seen. Every fix verified.**

AI-Powered Multi-City Civic Intelligence, Spatial Hotspot GIS, Contractor Warranty Accountability & Citizen-Verified Resolution

**Live Working Prototype · Engineered by Prashant Rai, CSE Engineer**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-civicpulse--virid--six.vercel.app-0A84FF?style=for-the-badge)](https://civicpulse-virid-six.vercel.app)
[![Next.js 15](https://img.shields.io/badge/Next.js-15.5-000000?style=for-the-badge&logo=nextdotjs)](https://nextjs.org)
[![Vision AI](https://img.shields.io/badge/Vision%20AI-Gemini%203.5%20Flash%20Lite-4285F4?style=for-the-badge&logo=google)](https://ai.google.dev)
[![CI](https://github.com/prashantxrai/civicpulse/actions/workflows/ci-deploy.yml/badge.svg)](https://github.com/prashantxrai/civicpulse/actions/workflows/ci-deploy.yml)

[Live App](https://civicpulse-virid-six.vercel.app) · [Report Issue](https://civicpulse-virid-six.vercel.app/report) · [Authority Dashboard](https://civicpulse-virid-six.vercel.app/dashboard) · [Field Ops](https://civicpulse-virid-six.vercel.app/field) · [Pitch Deck](docs/civicpulse-pitch-deck.html) · [Architecture Diagram](docs/civicpulse-architecture.html)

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

1. **Multi-City Tenant Switcher (`/`, `/#live-map`, `/dashboard`)**: Switch seamlessly between **Bengaluru · BBMP** (8 wards), **Pune · PMC** (4 wards), and **Indore · IMC** (4 wards) — backed by `?city=` API filtering across reports, wards, and analytics plus smooth Leaflet `flyTo` transitions and a live GIS HUD telemetry strip.
2. **Live Full-Stack Backend Workbench (`/#live-workbench`, `GET /api/system/status`)**: Real-time diagnostics panel monitoring all 6 live backend subsystems (Vision AI, DBSCAN GIS, Encrypted State Store, WhatsApp Cloud Webhook, HttpOnly Cookie + HS256 RBAC/PII Guard, Web Push/SSE), 1-click live API probes, scannable **WhatsApp / Mobile Intake QR Code**, and a live audit ledger.
3. **Citizen Reporter (`/report`), WhatsApp Webhook & Simulator**: Submit photos via web/mobile PWA (client-compressed + offline **IndexedDB** sync queue) or scan the QR deep-link (`/report?wa=1`) to launch the **WhatsApp Bot** simulator powered by `/api/webhooks/whatsapp`.
4. **Public Ward Scorecard & Investor ROI Simulator (`/scorecard`, `/dashboard`)**: Transparent multi-city citizen leaderboard ranking wards by Civic Index, contractor warranty compliance, and an interactive **Municipal SaaS & Escrow ROI Simulator** calibrated to live telemetry.
5. **Authority Dispatch & Official Escrow Freeze Notice (`/dashboard`)**: Monitor avoided duplicate truck dispatches, frozen escrow payouts (`₹`), SLA compliance, **1-click Official Escrow Freeze Notice modal** (printable PDF / `.txt` legal brief), formula-safe **Audit CSV Export**, and **Executive Brief**.
6. **Field Engineering Portal (`/field`) & Proof Verification (`/reports/[id]`)**: Multi-city crew queue (`All 3 Cities | Bengaluru | Pune | Indore`), GPS routing, after-photo AI verification, interactive **Before/After slider**, and chronological audit trail.
7. **Scroll-Driven 3D Flythrough & Dark-Copper UI (`CivicFlythrough`)**: Zero-rerender GPU-composited `420vh` scroll runway travelling down the corridor past Z-projected signs, an expandable **AI Triage Zone** drawer, a 3-card receding depth fan (**Citizen · Command · Warranty**), and an overhead orthographic city diorama carousel, paired with `CityCorridorMarquee` and `Lenis` smooth scrolling (`prefers-reduced-motion` aware).

---

## Interactive Pitch & Architecture Assets

- **Interactive 6-Slide Pitch Deck:** Open [`docs/civicpulse-pitch-deck.html`](docs/civicpulse-pitch-deck.html) locally in any browser (use `←` / `→` arrow keys to present).
- **Technical Architecture Diagram:** Open [`docs/civicpulse-architecture.html`](docs/civicpulse-architecture.html) for the full serverless, AI, GIS, storage, and push notification topology.

---

<!-- AUTO-SYNC:START -->
### Live Repository Inventory *(auto-synced)*

| Metric | Current Repository State |
|---|---|
| **Web UI Pages** (8) | `/`, `/dashboard`, `/embed/ward/[code]`, `/field`, `/login`, `/report`, `/reports/[id]`, `/scorecard` |
| **Serverless API Endpoints** | `26` Next.js App Router handlers (`/api/*`) |
| **Active City Tenants** | `3` configured tenants — Bengaluru (BBMP), Pune (PMC), Indore (IMC) |
| **Automated E2E Coverage** | `17` read-only production checks · `19` total full-write & security checks |
| **Environment Variables** (`.env.example`) | `JWT_SECRET`, `GEMINI_API_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `BLOB_READ_WRITE_TOKEN`, `DATABASE_URL`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `DISABLE_DEMO_LOGIN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_WHATSAPP_NUMBER` |
<!-- AUTO-SYNC:END -->

---

## Technology Stack

| Layer | Technologies | Location |
|---|---|---|
| **Frontend, Motion & PWA** | Next.js 15 (`App Router`), React 19, TypeScript, Tailwind CSS v4, Lenis Smooth Scroll, GPU Transform Flythrough (`CivicFlythrough`), Leaflet + OpenStreetMap, Service Worker + IndexedDB | [`apps/web`](apps/web) |
| **Serverless API** | Next.js Node.js API Routes (26 endpoints incl. Meta WhatsApp Cloud API webhook), HMAC-SHA256 JWT + `scrypt` RBAC, Web Push (`web-push` VAPID), SSE live notifications | [`apps/web/src/app/api`](apps/web/src/app/api) |
| **Vision AI, GIS & Ledger** | Gemini 3.5 Flash Lite Vision API, Edge CV fallback, 64-dim visual cosine similarity, Haversine & DBSCAN clustering, contractor warranty SLA ledger | [`apps/web/src/lib/server`](apps/web/src/lib/server) |
| **Storage & Database** | Managed **PostgreSQL + PostGIS** adapter (`DATABASE_URL`) or Vercel Blob CDN / Local JSON with **AES-256-GCM** encrypted state snapshots (`v2`), plus standalone Express/FastAPI services | [`db/postgres-postgis.sql`](db/postgres-postgis.sql), [`apps/api`](apps/api), [`services/ai`](services/ai) |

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

## Live Demo Accounts (`/login` or 1-Click Role Switcher)

| Role | Name | Email | Password |
|---|---|---|---|
| **Citizen** | Aarav Sharma | `citizen@civicpulse.in` | `CivicPulse@2026` |
| **Municipal Authority** | Rajesh Kulkarni, IAS | `authority@civicpulse.in` | `CivicPulse@2026` |
| **Field Engineer** | Vikram Nair (Roads) | `field@civicpulse.in` | `CivicPulse@2026` |

*(Public registration creates Citizen accounts only; set `DISABLE_DEMO_LOGIN=true` in production environments to disable 1-click role switching.)*

---

## Security & Verification

- **Encryption at Rest:** Application state (both Vercel Blob high-entropy versioned snapshots and local `.civicpulse-state.json` files) is encrypted with **AES-256-GCM** using a `JWT_SECRET`-derived key.
- **RBAC, JWT & IDOR Protection:** `HttpOnly; Secure; SameSite=Lax` session cookies + `HS256` algorithm/expiry validation (header/cookie auth only on standard APIs, query tokens rejected on `/api/auth/me`), staff email/phone PII redaction on `/api/auth/workers` for non-authorities, optional **Upstash Redis** distributed rate limiting (`UPSTASH_REDIS_REST_URL`) + **Cloudflare Turnstile** protection (`TURNSTILE_SECRET_KEY`), and ticket ownership + state-machine checks on verification & dispatch endpoints.
- **Upload, SSRF & Secret Hygiene:** Server-side JPEG/PNG/WebP/GIF magic-byte inspection with pre-buffer `4.2 MB` size checks, strict HTTPS/path allowlists for before-image verification fetches, and header-based `x-goog-api-key` authentication for Gemini Vision requests (never passed in URL query strings).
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
# 17 read-only checks against live production
node scripts/test-e2e.mjs https://civicpulse-virid-six.vercel.app

# Full 19-test write-lifecycle verification against local server
node scripts/test-e2e.mjs http://localhost:3000 --write-tests
```
