# Skill: Shopee OAuth Integration for Lovable + Cloudflare Workers

## Description
This skill helps developers integrate Lovable apps (TanStack Start + Cloudflare Workers) with Shopee Open Platform via OAuth 2.0. Contains complete guide, troubleshooting, and solutions for Cloudflare Workers-specific pitfalls.

## When to Use
- User wants to integrate Shopee OAuth into a Lovable app
- User encounters `Illegal invocation` or `Invalid redirect value` errors in Cloudflare Workers
- User needs to setup secrets, run database migrations, or troubleshoot OAuth flow
- User is confused why authorizing from Shopee Console doesn't work

## Reference Files
- `docs/shopee-integration-guide.md` — Full documentation
- `src/lib/shopee-api.server.ts` — API client with Cloudflare Workers fixes
- `src/lib/shopee.server.ts` — OAuth flow business logic
- `src/routes/api/public/shopee/callback.ts` — Callback handler
- `drizzle/migrations/0051_integrasi_shopee_sandbox.sql` — Database migration
- `drizzle/migrations/0052_integrasi_shopee_production.sql` — Production migration

## Quick Start

### 1. Setup on Shopee Open Platform
1. Create app at https://open.shopee.com/console/app
2. Select category: "Seller In House System"
3. Copy Live Partner ID and Live API Partner Key
4. Set Redirect URL Domain: `your-app.lovable.app`
5. Submit Go Live application

### 2. Configure in Lovable
Add 5 secrets via Lovable AI chat or dashboard:
```
SHOPEE_ENVIRONMENT = production
SHOPEE_LIVE_PARTNER_ID = your_partner_id (string, NOT number!)
SHOPEE_LIVE_PARTNER_KEY = [from Shopee Console]
SHOPEE_LIVE_REDIRECT_URI = https://your-app.lovable.app/api/public/shopee/callback
SHOPEE_TOKEN_ENCRYPTION_KEY = [generate: node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"]
```

### 3. Run Database Migrations
In Lovable Dashboard → Database → SQL Editor:
1. Run `0051_integrasi_shopee_sandbox.sql`
2. Run `0052_integrasi_shopee_production.sql`

### 4. Deploy & Test
1. Push code to GitHub branch `main`
2. Publish from Lovable Editor
3. Open Shopee Connection page in app
4. Click "Connect" on shop card (NOT from Shopee Console!)
5. Login to Shopee → Confirm Authorization
6. Should succeed!

## Cloudflare Workers Pitfalls (CRITICAL!)

### Pitfall #1: Illegal Invocation — fetch Context
**Problem:** `fetch` called with wrong `this` in Cloudflare Workers
**Solution:** Wrap in arrow function
```typescript
// WRONG ❌
private request: typeof fetch = fetch

// CORRECT ✅
private request: typeof fetch = (url, init) => fetch(url, init)
```

### Pitfall #2: Invalid redirect value
**Problem:** `redirect: "error"` not supported in Cloudflare Workers
**Solution:** Change to `redirect: "manual"`
```typescript
// WRONG ❌
redirect: "error"

// CORRECT ✅
redirect: "manual"
```

### Pitfall #3: getCookie Not Available
**Problem:** `getCookie` from TanStack doesn't work in Cloudflare Workers
**Solution:** Read cookie manually from headers
```typescript
// WRONG ❌
const { getCookie } = await import("@tanstack/react-start/server");
const cookie = getCookie("__Host-shopee_authorization");

// CORRECT ✅
const cookie = (request.headers.get("cookie") ?? "")
  .split(";")
  .map((c) => c.trim())
  .find((c) => c.startsWith("__Host-shopee_authorization="));
```

### Pitfall #4: Authorizing from Shopee Console Doesn't Work
**Problem:** Shopee Console generates link without `state` parameter
**Solution:** ONLY authorize from "Connect" button in app

## Troubleshooting

### Error: `?result=failed&error=unknown`
Check server logs in Lovable Dashboard → Logs. Search for:
- `[ShopeeApi.call] HTTP error:` — Error from Shopee API
- `[ShopeeApi.call] API error:` — Error response from Shopee
- `[ShopeeService.callback]` — OAuth flow status
- `Illegal invocation` — Still has fetch context issue
- `Invalid redirect value` — Still has redirect setting issue

### Error: `?result=failed&error=config`
Secrets missing or invalid. Check all 5 secrets in Lovable Cloud.

### Error: `?result=failed&error=reauth`
Token expired. Click "Connect" again.

### Error: `?result=failed&error=admin`
User is not Admin. Login with Admin account.

## Debugging Checklist
1. ✅ Check secrets are correct (all strings, no quotes)
2. ✅ Check database migrations ran
3. ✅ Check code is pushed and published
4. ✅ Check server logs for error details
5. ✅ Ensure authorize from app, NOT from Shopee Console
6. ✅ Ensure `fetch` is wrapped in arrow function
7. ✅ Ensure `redirect: "manual"` (not "error")

## External References
- [Shopee OAuth Guide](https://open.shopee.com/developer-guide/20)
- [Shopee API Guide](https://open.shopee.com/developer-guide/16)
- [Cloudflare Workers Fetch API](https://developers.cloudflare.com/workers/runtime-apis/fetch/)
- [Cloudflare Workers Errors](https://developers.cloudflare.com/workers/observability/errors/#illegal-invocation-errors)

## Version History
- **2026-11-15:** Initial skill creation after intensive debugging
  - Fix `Illegal invocation` error (commit `32cd20b`)
  - Fix `Invalid redirect value` error (commit `647139f`)
  - Add detailed logging for debugging
  - Create comprehensive documentation

## Author
Community contribution (debugged with AI agents: Cline, Lovable AI)

## License
Free to use and modify. Share and improve!