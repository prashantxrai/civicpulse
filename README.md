<div align="center">

# CivicPulse

**Every street seen. Every fix verified.**

AI-Powered Civic Problem Detection, Spatial Hotspot Intelligence & Citizen-Verified Municipal Resolution

[![Live Demo](https://img.shields.io/badge/Live%20Demo-civicpulse--virid--six.vercel.app-0A84FF?style=for-the-badge)](https://civicpulse-virid-six.vercel.app)
[![Next.js 15](https://img.shields.io/badge/Next.js-15.5-000000?style=for-the-badge&logo=nextdotjs)](https://nextjs.org)
[![Vision AI](https://img.shields.io/badge/Vision%20AI-Gemini%203.5%20Flash%20Lite-4285F4?style=for-the-badge&logo=google)](https://ai.google.dev)
[![CI](https://github.com/prashantxrai/civicpulse/actions/workflows/ci-deploy.yml/badge.svg)](https://github.com/prashantxrai/civicpulse/actions/workflows/ci-deploy.yml)

[Live App](https://civicpulse-virid-six.vercel.app) · [Pitch Deck](docs/civicpulse-pitch-deck.html) · [Architecture Diagram](docs/civicpulse-architecture.html) · [Report an Issue](https://civicpulse-virid-six.vercel.app/report)

</div>

![CivicPulse Bengaluru Hero](apps/web/public/images/bengaluru-hero.jpg)

---

## The Problem & Opportunity (Pitch Summary)

Across Indian cities, citizens deal with infrastructure failures every day — potholes, open manholes, water pipeline bursts, choked stormwater drains, broken streetlights, and garbage blackspots. **Reporting isn't the bottleneck; fragmented accountability is.**

| Failure Mode Today | How CivicPulse Solves It |
|---|---|
| **Departmental Silos** (Roads, Water, Electrical, Solid Waste disconnected) | Unified command platform routing every issue to the responsible Bengaluru ward and wing automatically |
| **Duplicate Complaint Floods** drowning critical hazards | **64-dim visual embeddings + Haversine distance** match nearby open reports and prompt citizens to upvote instead of filing duplicates |
| **Unprioritized Queues** where urgent safety risks wait weeks | **Multimodal Vision AI** classifies 8 civic categories, scores urgency (`0–100`), and attaches SLA deadlines (`6h–96h`) |
| **Paper Closures Without Proof** | Field engineers must upload **after-repair photography**; AI ROI verification blocks recycled photos and sends a **Web Push** prompt for citizen sign-off or ticket reopen |

---

## The Closed-Loop Workflow

```
1. Citizen PWA Capture        2. Vision AI & Dedupe       3. Geospatial Command        4. Verified Closure
   Photo (auto-compressed) ─▶   8-category triage       ─▶  DBSCAN 750m hotspots   ─▶  Field crew after-photo
   + GPS / Offline IndexedDB    Urgency 0–100 + SLA          8-ward BBMP dispatch        AI delta check + Citizen OK
```

1. **Citizen Reporter (`/report`) & Installable PWA**: Upload or capture street photos (compressed client-side for mobile uploads) with live GPS coordinates. Works offline via an **IndexedDB photo & report queue** that auto-syncs once connectivity returns.
2. **Multimodal AI Engine**: Powered by **Gemini 3.5 Flash Lite Vision** (with automatic deterministic Edge CV fallback) plus 64-dimensional visual embeddings + spatial proximity for duplicate prevention.
3. **Live GIS Command Map (`/#live-map`)**: Interactive dark-mode Bengaluru street map displaying severity-coded markers, **DBSCAN geographic hotspot clusters**, ward filters, and priority triage cards.
4. **Authority Dispatch Console (`/dashboard`)**: Executive SLA KPIs, ward-level health breakdown, category distributions, and 1-click field crew assignment.
5. **Field Engineering Portal (`/field`) & Citizen Verification (`/reports/[id]`)**: GPS navigation links, repair status updates, after-photo upload with recycled-photo detection, interactive draggable **Before/After slider**, and chronological audit trail.

---

## Interactive Pitch & Architecture Assets

- **Interactive 5-Slide Pitch Deck:** Open [`docs/civicpulse-pitch-deck.html`](docs/civicpulse-pitch-deck.html) locally in any browser (use `←` / `→` arrow keys to present).
- **Technical Architecture Diagram:** Open [`docs/civicpulse-architecture.html`](docs/civicpulse-architecture.html) for the full serverless, AI, GIS, storage, and push notification topology.

---

## Technology Stack

| Layer | Technologies | Location |
|---|---|---|
| **Frontend & PWA** | Next.js 15 (`App Router`), React 19, TypeScript, Tailwind CSS v4, GSAP + ScrollTrigger, Lenis, Leaflet + OpenStreetMap, Service Worker + IndexedDB | [`apps/web`](apps/web) |
| **Serverless API** | Next.js Node.js API Routes (20 endpoints), HMAC-SHA256 JWT + `scrypt` RBAC, Web Push (`web-push` VAPID) | [`apps/web/src/app/api`](apps/web/src/app/api) |
| **Vision AI & GIS** | Gemini 3.5 Flash Lite Vision API, Edge CV fallback, 64-dim visual cosine similarity, Haversine & DBSCAN spatial clustering | [`apps/web/src/lib/server`](apps/web/src/lib/server) |
| **Storage & Database** | Vercel Blob CDN with AES-256-GCM encrypted versioned state snapshots; PostgreSQL + PostGIS schema & standalone Express/FastAPI services also included | [`db/postgres-postgis.sql`](db/postgres-postgis.sql), [`apps/api`](apps/api), [`services/ai`](services/ai) |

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

- **Encryption at Rest:** Application state stored in object storage is encrypted with **AES-256-GCM** using versioned snapshots.
- **RBAC & IDOR Protection:** Strict role checks on dispatch/status endpoints; only the reporting citizen or an authority can verify or reopen resolution tickets.
- **Upload Validation:** Server-side JPEG/PNG/WebP/GIF magic-byte inspection (`4.2 MB` cap) paired with client-side mobile image compression.
- **HTTP Hardening:** `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.

Run the automated E2E API, security, and PWA verification suite:
```bash
# Read-only verification against live production
node scripts/test-e2e.mjs https://civicpulse-virid-six.vercel.app

# Full 13-test write-lifecycle verification against local server
node scripts/test-e2e.mjs http://localhost:3000 --write-tests
```
