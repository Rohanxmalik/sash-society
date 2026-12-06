// The header holding the visitor's address depends on the host's edge, and it
// must be one the edge replaces, never one a visitor can set themselves:
// - cf-connecting-ip on Render, whose Cloudflare edge replaces any value sent.
//   Render passes X-Real-IP and X-Forwarded-For through from the visitor.
// - x-real-ip on Railway, set with CLIENT_IP_HEADER only after testing that its
//   edge replaces it (docs/MOVE-TO-RAILWAY.md).
export const CLIENT_IP_HEADERS = ["cf-connecting-ip", "x-real-ip"] as const;
export type ClientIpHeader = (typeof CLIENT_IP_HEADERS)[number];

// Read directly rather than through getEnv, so rate limits work in code that
// runs before the environment is parsed. parseEnv refuses any other value at boot.
export const clientIpHeader = (): ClientIpHeader =>
  process.env.CLIENT_IP_HEADER === "x-real-ip" ? "x-real-ip" : "cf-connecting-ip";

export const clientAddress = (requestHeaders: Headers) =>
  requestHeaders.get(clientIpHeader()) ?? "unknown";
