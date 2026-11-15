# Shopee OAuth Integration for Lovable + Cloudflare Workers

> A complete guide and reference implementation for integrating Shopee Open Platform OAuth 2.0 with Lovable apps running on Cloudflare Workers.

## 🎯 What This Repo Contains

This repository provides:

1. **Complete Integration Guide** (`docs/shopee-integration-guide.md`)
   - Step-by-step setup on Shopee Open Platform
   - Lovable Cloud configuration
   - Database migrations (Supabase/PostgreSQL)
   - OAuth flow architecture
   - Deployment checklist

2. **Cloudflare Workers Pitfalls** (CRITICAL!)
   - `Illegal invocation` error — `fetch` context fix
   - `Invalid redirect value` — `redirect: "error"` not supported
   - `getCookie` not available — manual cookie parsing
   - Shopee Console authorization doesn't work — must use app button

3. **AI Agent Skill** (`.agents/skills/shopee-integration/`)
   - Quick reference for AI coding assistants
   - Troubleshooting guide
   - Code snippets for common fixes

4. **Example Code** (`examples/`)
   - Minimal working examples of critical fixes
   - API client with Cloudflare Workers compatibility
   - Callback handler with proper error handling

## 🚀 Quick Start

### For Developers

1. Read the [Integration Guide](docs/shopee-integration-guide.md)
2. Follow the setup steps for Shopee Open Platform
3. Configure secrets in Lovable Cloud
4. Run database migrations
5. Deploy and test

### For AI Agents

Load the skill from `.agents/skills/shopee-integration/README.md` to get:
- Quick start guide
- Common pitfalls and solutions
- Troubleshooting checklist

## ⚠️ Critical: Cloudflare Workers Fixes

If you're deploying on Cloudflare Workers (like Lovable does), you **MUST** apply these fixes:

### Fix #1: Wrap `fetch` in Arrow Function
```typescript
// WRONG ❌
private request: typeof fetch = fetch

// CORRECT ✅
private request: typeof fetch = (url, init) => fetch(url, init)
```

### Fix #2: Use `redirect: "manual"`
```typescript
// WRONG ❌
redirect: "error"

// CORRECT ✅
redirect: "manual"
```

### Fix #3: Read Cookies Manually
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

See [examples/](examples/) for complete working code.

## 📚 Documentation

- [Full Integration Guide](docs/shopee-integration-guide.md)
- [AI Agent Skill](.agents/skills/shopee-integration/README.md)
- [Example Code](examples/)

## 🤝 Contributing

Found a bug? Have a better solution? Open an issue or submit a PR!

## 📄 License

MIT License — free to use, modify, and distribute.

## 🙏 Acknowledgments

This guide was created through intensive debugging of a production integration. Special thanks to the developers who documented every pitfall along the way.

---

**Last updated:** November 15, 2026  
**Status:** Production-ready ✅