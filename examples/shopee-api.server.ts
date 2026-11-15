// Example: Shopee API Client with Cloudflare Workers Fixes
// This file shows the CRITICAL fixes needed for Cloudflare Workers compatibility

import type { Database } from "@/integrations/supabase/types";

// ============================================
// FIX #1: Wrap fetch in arrow function
// ============================================
// WRONG ❌: private request: typeof fetch = fetch
// This causes "Illegal invocation: function called with incorrect `this` reference"
//
// CORRECT ✅: Wrap in arrow function to preserve globalThis context

export class ShopeeApi {
  constructor(
    private config: ShopeeConfig,
    // FIX #1: Arrow function preserves globalThis context
    private request: typeof fetch = (url, init) => fetch(url, init),
    private now: () => number = Date.now,
  ) {}

  private async call(
    path: string,
    body?: Record<string, unknown>,
    token = "",
    shopId?: number,
  ): Promise<Record<string, unknown>> {
    try {
      const timestamp = Math.floor(this.now() / 1000);
      const u = new URL(
        path,
        this.config.environment === "production"
          ? "https://partner.shopeemobile.com"
          : "https://openplatform.sandbox.test-stable.shopee.sg",
      );
      u.search = new URLSearchParams({
        partner_id: String(this.config.partnerId),
        timestamp: String(timestamp),
        sign: await signature(this.config, path, timestamp, token, shopId),
      }).toString();
      
      if (token) {
        u.searchParams.set("access_token", token);
        u.searchParams.set("shop_id", String(shopId));
      }
      
      const init: RequestInit = {
        method: body ? "POST" : "GET",
        // FIX #2: Use "manual" instead of "error"
        // Cloudflare Workers only supports "follow" or "manual"
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
      };
      
      if (body) {
        init.headers = { "Content-Type": "application/json" };
        init.body = JSON.stringify({ partner_id: this.config.partnerId, ...body });
      }
      
      const response = await this.request(u.href, init);
      
      if (!response.ok) {
        const status = response.status;
        const text = await response.text().catch(() => "");
        console.error("[ShopeeApi.call] HTTP error:", { path, status, body: text.slice(0, 500) });
        throw new Error("Shopee API request failed");
      }
      
      const data: unknown = await response.json();
      
      if (!isObject(data) || data["error"]) {
        const errCode = data && typeof data === "object" 
          ? String((data as Record<string, unknown>)["error"] ?? "") 
          : "";
        const errMsg = data && typeof data === "object" 
          ? String((data as Record<string, unknown>)["message"] ?? "") 
          : "";
        console.error("[ShopeeApi.call] API error:", { 
          path, 
          error: errCode, 
          message: errMsg.slice(0, 200) 
        });
        throw new Error("Shopee API returned error");
      }
      
      // Shopee v2 business APIs wrap payloads in `response`; auth APIs use the root.
      const inner = data["response"];
      return isObject(inner) ? { ...data, ...inner } : data;
    } catch (e) {
      if (e instanceof Error && e.message.includes("Shopee API")) throw e;
      console.error("[ShopeeApi.call] Unexpected:", e instanceof Error ? e.message.slice(0, 200) : String(e));
      throw new Error("Shopee API request failed");
    }
  }

  // ... rest of API methods (exchange, refresh, shop, etc.)
}

// Helper functions
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 10000;
}

// Type definitions
export interface ShopeeConfig {
  environment: "sandbox" | "production";
  partnerId: number;
  partnerKey: string;
  redirectUri: string;
  encryptionKey: Uint8Array<ArrayBuffer>;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface TokenResult extends TokenPair {
  expiresIn: number;
}

export interface ShopIdentity {
  shopId: number;
  name: string;
  authorizationExpiresAt: string | null;
}

// Signature generation (simplified)
async function signature(
  config: ShopeeConfig,
  path: string,
  timestamp: number,
  accessToken = "",
  shopId?: number,
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(config.partnerKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const input = `${config.partnerId}${path}${timestamp}${accessToken}${shopId ?? ""}`;
  return Array.from(
    new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(input))),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}