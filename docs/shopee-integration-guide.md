# Shopee OAuth Integration Guide for Lovable + Cloudflare Workers

> **For:** Developers integrating Lovable apps (TanStack Start + Cloudflare Workers) with Shopee Open Platform via OAuth 2.0.
>
> **Status:** Production-ready, battle-tested through intensive debugging.
>
> **Date:** November 15, 2026

---

## Overview

This guide documents the **complete process** of integrating Shopee OAuth into a Lovable application, including:
- Architecture and OAuth flow
- Setup on Shopee Open Platform Console
- Secrets configuration in Lovable Cloud
- Database migrations (Supabase/PostgreSQL)
- **All Cloudflare Workers pitfalls** encountered and their solutions
- Troubleshooting guide

---

## Table of Contents

1. [Architecture](#architecture)
2. [Shopee Open Platform Setup](#shopee-open-platform-setup)
3. [Lovable Configuration](#lovable-configuration)
4. [Database Migrations](#database-migrations)
5. [OAuth Flow Step-by-Step](#oauth-flow-step-by-step)
6. [Cloudflare Workers Pitfalls (CRITICAL!)](#cloudflare-workers-pitfalls)
7. [Troubleshooting](#troubleshooting)
8. [Deployment Checklist](#deployment-checklist)

---

## Architecture

```
┌─────────────┐     ┌──────────────┐     ┌──────────────┐
│   Browser   │────▶│  Lovable App │────▶│  Shopee API  │
│  (User)     │◀────│ (Cloudflare  │◀────│ (OAuth +     │
│             │     │  Workers)    │     │  Business)   │
└─────────────┘     └──────────────┘     └──────────────┘
                           │
                           ▼
                    ┌──────────────┐
                    │   Supabase   │
                    │  (Database)  │
                    │ - shopee_    │
                    │   connections│
                    │ - shopee_    │
                    │   auth_      │
                    │   attempts   │
                    └──────────────┘
```

### Key Components

| File | Purpose |
|---|---|
| `src/lib/shopee-api.server.ts` | Shopee API client (signature, token encrypt/decrypt, exchange, refresh) |
| `src/lib/shopee.server.ts` | Business logic (begin auth, callback, check connection) |
| `src/lib/shopee-store.server.ts` | Database layer (Supabase RPC calls) |
| `src/lib/shopee-runtime.server.ts` | Factory function (config + store + API) |
| `src/lib/shopee.functions.ts` | TanStack Start server functions for UI |
| `src/routes/integrasi-shopee.tsx` | Shopee Connection UI page |
| `src/routes/api/public/shopee/callback.ts` | OAuth callback endpoint |
| `drizzle/migrations/0051_*.sql` | Sandbox migration (tables + RPC functions) |
| `drizzle/migrations/0052_*.sql` | Production migration (extend environment) |

---

## Shopee Open Platform Setup

### 1. Create an App

1. Open [Shopee Open Platform Console](https://open.shopee.com/console/app)
2. Login with your seller account
3. Click **"Add New APP"**
4. Select category: **"Seller In House System"**
5. Enter app name (e.g., "My Shop Inventory")
6. Submit

### 2. Get Credentials

After app creation, go to app details:

| Credential | Location | Example |
|---|---|---|
| **Test Partner ID** | App Detail → Test Partner_id | `1253547` |
| **Test API Partner Key** | App Detail → Test API Partner Key (click key icon) | `abc123...` |
| **Live Partner ID** | App Detail → Live Partner_id | `2054052` |
| **Live API Partner Key** | App Detail → Live API Partner Key (click key icon) | `xyz789...` |

### 3. Set Redirect URL Domain

1. Click **"Edit"** in app details
2. Find **"Authorization Information"** section
3. Fill in:
   - **Test Redirect URL Domain:** `your-app.lovable.app`
   - **Live Redirect URL Domain:** `your-app.lovable.app`
4. **Save**

### 4. Go Live Application (for Production)

1. In App List, click your app
2. Click **"Go Live"** (or status changes automatically after review)
3. Fill the form:
   - **Active product URL:** `https://your-app.lovable.app`
   - **Test Username:** your app admin username
   - **Test Password:** admin password (fill directly in form, DO NOT share in chat)
   - **Brief Introduction:** app description (max 500 characters)
   - **Screenshots:** 3 PNG/JPG images of app interface
   - **Test/Live Redirect URL Domain:** `your-app.lovable.app`
4. Submit and wait for approval (may take several days)


---

## Lovable Configuration

### 1. Add Secrets

Via Lovable AI chat or dashboard, add these secrets:

| Secret Name | Value | Type | Example |
|---|---|---|---|
| `SHOPEE_ENVIRONMENT` | `production` or `sandbox` | String | `production` |
| `SHOPEE_LIVE_PARTNER_ID` | Live Partner ID from Shopee | String (number as string) | `2054052` |
| `SHOPEE_LIVE_PARTNER_KEY` | Live API Partner Key from Shopee | String | `abc123...xyz` |
| `SHOPEE_LIVE_REDIRECT_URI` | Full callback URL | String (HTTPS URL) | `https://your-app.lovable.app/api/public/shopee/callback` |
| `SHOPEE_TOKEN_ENCRYPTION_KEY` | Token encryption key (32 bytes base64) | String | Generate: `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` |

**For Sandbox (testing):**
- Replace prefix `LIVE` with `SANDBOX`
- `SHOPEE_ENVIRONMENT` = `sandbox`
- `SHOPEE_SANDBOX_PARTNER_ID` = Test Partner ID
- `SHOPEE_SANDBOX_PARTNER_KEY` = Test API Partner Key
- `SHOPEE_SANDBOX_REDIRECT_URI` = callback URL (can be same as production)

### Important: Secret Format

- **All secrets must be STRINGS** — not numbers, booleans, or JSON
- **DO NOT use quotes** around values in Lovable UI
- `SHOPEE_LIVE_PARTNER_ID` must be string `"2054052"`, not number `2054052`
- `SHOPEE_TOKEN_ENCRYPTION_KEY` must be valid base64 (44 characters for 32 bytes)

### 2. Verify Secrets

Via Lovable AI chat:
```
Show all secrets stored for this project, especially those starting with SHOPEE_
```

---

## Database Migrations

### Migration Files

1. `drizzle/migrations/0051_integrasi_shopee_sandbox.sql` — Create tables and functions for sandbox
2. `drizzle/migrations/0052_integrasi_shopee_production.sql` — Extend for production

### Tables Created

#### `shopee_connections`
Stores encrypted tokens for each shop.

| Column | Type | Description |
|---|---|---|
| `id` | uuid | Primary key |
| `environment` | text | `sandbox` or `production` |
| `toko` | text | Shop slot name (e.g., `SHOP_A`, `SHOP_B`) |
| `partner_id` | bigint | Partner ID from Shopee |
| `shop_id` | bigint | Shop ID from Shopee |
| `nama_toko` | text | Shop name |
| `token_ciphertext` | text | Encrypted token (AES-GCM) |
| `access_expires_at` | timestamptz | Access token expiry |
| `refresh_expires_at` | timestamptz | Refresh token expiry |
| `authorization_expires_at` | timestamptz | Authorization expiry (365 days) |
| `token_version` | integer | Version for optimistic locking |
| `refresh_owner` | text | Refresh lease owner (concurrent safety) |
| `refresh_lease_until` | timestamptz | Lease expiry |
| `needs_reauth` | boolean | Flag for re-authorization needed |
| `connected_by` | uuid | User ID who connected |
| `checked_at` | timestamptz | Last checked |
| `updated_at` | timestamptz | Last updated |

**Constraints:**
- `UNIQUE(environment, toko)` — 1 shop per environment
- `UNIQUE(environment, shop_id)` — 1 shop ID per environment
- Row Level Security (RLS) enabled
- Only `service_role` can access

#### `shopee_auth_attempts`
Stores temporary state for OAuth flow.

| Column | Type | Description |
|---|---|---|
| `environment` | text | `sandbox` or `production` |
| `toko` | text | Shop slot name |
| `state_hash` | text | SHA-256 hash of state (64 hex chars) |
| `browser_binding_hash` | text | SHA-256 hash of cookie binding (64 hex chars) |
| `initiated_by` | uuid | User ID who started auth |
| `expires_at` | timestamptz | Expiry (10 minutes) |
| `consumed_at` | timestamptz | When consumed (NULL = not yet) |

**Constraints:**
- `PRIMARY KEY(environment, toko)` — 1 attempt per shop per environment
- `UNIQUE(state_hash)` — unique state hash
- Row Level Security (RLS) enabled
- Only `service_role` can access

### RPC Functions Created

| Function | Purpose |
|---|---|
| `shopee_begin_auth` | Save state hash + binding hash to `shopee_auth_attempts` |
| `shopee_claim_auth` | Claim attempt (set `consumed_at`) and return data |
| `shopee_save_auth` | Save encrypted token to `shopee_connections` |
| `shopee_lease_refresh` | Lease refresh token (optimistic locking) |
| `shopee_finish_refresh` | Complete refresh token |
| `shopee_block_refresh` | Block refresh on failure |

### How to Run Migrations

Via Lovable Dashboard → Database → SQL Editor:

1. **Run 0051 first** (sandbox):
   - Copy contents of `0051_integrasi_shopee_sandbox.sql`
   - Paste into SQL Editor
   - Click **Run**

---

## Cloudflare Workers Pitfalls (CRITICAL!)

### Pitfall #1: `Illegal Invocation` — `fetch` Context

**Problem:**
```typescript
// WRONG ❌
class ShopeeApi {
  constructor(
    private request: typeof fetch = fetch, // Stored as property
  ) {}
  
  async call() {
    const response = await this.request(url, init); // this = ShopeeApi instance
    // ❌ Cloudflare Workers rejects: "Illegal invocation"
  }
}
```

**Cause:**
In Cloudflare Workers (V8 runtime), native functions like `fetch()` **must** be called with `this = globalThis`. When stored as a class property and called via `this.request()`, `this` becomes the class instance → rejected by runtime.

**Solution:**
```typescript
// CORRECT ✅
class ShopeeApi {
  constructor(
    private request: typeof fetch = (url, init) => fetch(url, init),
  ) {}
}
```

---

### Pitfall #2: `Invalid redirect value` — `redirect: "error"`

**Problem:**
```typescript
// WRONG ❌
redirect: "error", // ❌ Cloudflare Workers does not support "error"
```

**Cause:**
Cloudflare Workers only supports `redirect: "follow"` or `redirect: "manual"`.

**Solution:**
```typescript
// CORRECT ✅
redirect: "manual",
```

---

### Pitfall #3: `getCookie` Not Available

**Problem:**
```typescript
// WRONG ❌
const { getCookie } = await import("@tanstack/react-start/server");
const cookie = getCookie("__Host-shopee_authorization");
```

**Solution:**
```typescript
// CORRECT ✅
const cookie = (request.headers.get("cookie") ?? "")
  .split(";")
  .map((c) => c.trim())
  .find((c) => c.startsWith("__Host-shopee_authorization="));
```

---

### Pitfall #4: Authorizing from Shopee Console Doesn't Work

---

## OAuth Flow Step-by-Step

### 1. User Clicks "Connect"

```
User → Clicks "Connect" on Shop A card
  → POST to server function
    → Generate state (64 hex chars)
    → Hash state → state_hash
    → Hash cookie binding → binding_hash
    → Save to shopee_auth_attempts (expires in 10 minutes)
    → Set cookie __Host-shopee_authorization = binding
    → Return authorization URL:
      https://open.shopee.com/auth?
        partner_id=YOUR_PARTNER_ID
        &auth_type=seller
        &redirect_uri=https://your-app.lovable.app/api/public/shopee/callback
        &response_type=code
        &state=abc123...
```

### 2. User Logs in to Shopee

```
Browser → Redirects to Shopee login page
  → User logs in with shop account
  → Shopee redirects to authorization page
```

### 3. User Confirms Authorization

```
User → Clicks "Confirm Authorization"
  → Shopee redirects to callback URL:
    https://your-app.lovable.app/api/public/shopee/callback?
      code=xyz789...
      &main_account_id=YOUR_ACCOUNT_ID
      &state=abc123...
```

### 4. App Processes Callback

```
GET /api/public/shopee/callback?code=...&main_account_id=...&state=...
  → Read cookie __Host-shopee_authorization
  → Hash state → state_hash
  → Hash cookie binding → binding_hash
  → Claim attempt from shopee_auth_attempts
  → Call Shopee API /api/v2/auth/token/get
    → POST with code + main_account_id
    → Get access_token + refresh_token + shop_id_list
  → For each shop_id: call /api/v2/shop/get_shop_info
  → Select shop matching the slot
  → Encrypt token with AES-GCM
  → Save to shopee_connections
  → Redirect to /integrasi-shopee?result=connected
```

### 5. User Sees Result

```
Browser → Redirects to /integrasi-shopee?result=connected
  → UI displays shop card with name, Shop ID, status: Connected
```

---

## Troubleshooting

### Error: `?result=failed&error=unknown`

**Solution:** Check server logs in Lovable Dashboard → Logs.

| Error in Log | Cause | Solution |
|---|---|---|
| `Illegal invocation` | `fetch` wrong `this` | Wrap in arrow function |
| `Invalid redirect value` | `redirect: "error"` | Change to `"manual"` |
| `Configuration incomplete` | Secret missing | Check all 5 secrets |
| `Admin required` | User not Admin | Login as Admin |
| `Authorization superseded` | State mismatch/expired | Try again (10 min expiry) |

### Error: `?result=failed&error=config`

**Solution:** Verify all 5 secrets in Lovable Cloud. Ensure `SHOPEE_ENVIRONMENT` = `production` (not `live`!), and `SHOPEE_LIVE_PARTNER_ID` is a string.

### Error: `?result=failed&error=reauth`

**Solution:** Token expired. Click "Connect" again.

### Error: `?result=failed&error=admin`

**Solution:** Login with Admin account.

### Error: `?result=failed&error=superseded`

**Solution:** Close all tabs, open 1 new tab, click "Connect" again. Complete within 10 minutes.

---

## Deployment Checklist

### Pre-Deployment
- [ ] App created in Shopee Open Platform Console
- [ ] Go Live approved (for production)
- [ ] Redirect URL Domain set in Shopee Console
- [ ] Live Partner ID and Live API Partner Key copied
- [ ] `SHOPEE_TOKEN_ENCRYPTION_KEY` generated (32 bytes base64)

### Lovable Configuration
- [ ] All 5 secrets added in Lovable Cloud
- [ ] Secret format correct (all strings, no quotes)
- [ ] `SHOPEE_ENVIRONMENT` = `production` (not `live`!)
- [ ] `SHOPEE_LIVE_PARTNER_ID` = string (not number)
- [ ] `SHOPEE_LIVE_REDIRECT_URI` = full HTTPS URL

### Database
- [ ] Migration 0051 run
- [ ] Migration 0052 run
- [ ] Tables `shopee_connections` and `shopee_auth_attempts` exist

### Deployment
- [ ] Code pushed to GitHub branch `main`
- [ ] Lovable auto-synced from GitHub
- [ ] Application published from Lovable Editor

### Testing
- [ ] Open Shopee Connection page in app
- [ ] Badge "LIVE" appears (not "SANDBOX")
- [ ] No "Storage not ready" message
- [ ] "Connect" button is clickable
- [ ] Click "Connect" → redirects to Shopee
- [ ] Login → Confirm Authorization
- [ ] Redirects back with `?result=connected`
- [ ] Shop card displays name & Shop ID
- [ ] Repeat for second shop

---

## References

- [Shopee Open Platform - Authorization Guide](https://open.shopee.com/developer-guide/20)
- [Shopee Open Platform - API Guide](https://open.shopee.com/developer-guide/16)
- [Cloudflare Workers - Fetch API](https://developers.cloudflare.com/workers/runtime-apis/fetch/)
- [Cloudflare Workers - Illegal Invocation Errors](https://developers.cloudflare.com/workers/observability/errors/#illegal-invocation-errors)

---

**Last updated:** November 15, 2026  
**Author:** Community contribution (debugged with AI agents: Cline, Lovable AI)  
**Status:** Production-ready ✅

**Problem:**
Authorizing from Shopee Console generates a link **without the `state` parameter**. The app cannot verify the callback.

**Solution:**
**ONLY authorize from the "Connect" button in your app**, NOT from Shopee Console.

2. **Run 0052** (production):
   - Copy contents of `0052_integrasi_shopee_production.sql`
   - Paste into SQL Editor
   - Click **Run**

**Order matters!** 0052 depends on tables created by 0051.
### 5. Authorize Shops

**CRITICAL:** Authorize **ONLY from the "Connect" button in your app**, NOT from Shopee Console!

**Reason:** Shopee Console generates authorization links **without the `state` parameter**, so the app cannot verify the callback.

**Correct flow:**
1. Open your app → Shopee Connection page
2. Click **"Connect"** on a shop card (Shop A / Shop B)
3. App generates `state` (64 hex chars) and saves to database
4. Redirects to Shopee login page
5. Login with shop account
6. Click **"Confirm Authorization"**
7. Shopee callbacks to app with matching `code` + `state`
8. App exchanges `code` for `access_token` and saves to database