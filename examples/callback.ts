// Example: OAuth Callback Handler with Cloudflare Workers Fixes
// This file shows how to properly handle Shopee OAuth callbacks

import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/shopee/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let result = "failed";
        let errorCode = "";
        
        try {
          // Test config first
          const { configFromEnv } = await import("./shopee-api.server");
          const config = configFromEnv(process.env);
          console.log("[Shopee Callback] Config loaded:", { 
            environment: config.environment, 
            partnerId: config.partnerId 
          });
          
          const { shopeeRuntime } = await import("./shopee-runtime.server");
          const runtime = shopeeRuntime();
          console.log("[Shopee Callback] Runtime created");
          
          // FIX #3: Read cookie manually from headers
          // WRONG ❌: const { getCookie } = await import("@tanstack/react-start/server");
          //           const cookie = getCookie("__Host-shopee_authorization");
          //
          // CORRECT ✅: Parse cookie from request headers
          const cookie = (request.headers.get("cookie") ?? "")
            .split(";")
            .map((c) => c.trim())
            .find((c) => c.startsWith("__Host-shopee_authorization="));
          
          const binding = cookie 
            ? decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1)) 
            : "";
          
          await runtime.service.callback(
            new URL(request.url).searchParams,
            binding,
          );
          
          result = "connected";
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          console.error("[Shopee Callback] Error:", msg);
          
          // Map error message to code (don't expose sensitive info)
          if (msg.includes("configuration") || msg.includes("incomplete")) {
            errorCode = "config";
          } else if (msg.includes("re-authorize") || msg.includes("reconnect")) {
            errorCode = "reauth";
          } else if (msg.includes("Admin required")) {
            errorCode = "admin";
          } else if (msg.includes("superseded")) {
            errorCode = "superseded";
          } else if (msg.includes("select shop")) {
            errorCode = "slot";
          } else {
            errorCode = "unknown";
          }
        }
        
        return new Response(null, {
          status: 303,
          headers: {
            Location: `/integrasi-shopee?result=${result}${errorCode ? `&error=${errorCode}` : ""}`,
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
          },
        });
      },
    },
  },
});