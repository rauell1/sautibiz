import type { NextConfig } from "next";

// Set by `npm run cf:build`. PGlite is large and cannot run on Workers, so that build leaves it out.
const forCloudflare = process.env.BUILD_TARGET === "cloudflare";

// Pages load nothing from other websites. Next.js starts each page with small scripts of its own inside the page.
const policy = (scripts = "") => [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${scripts}${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  // PGlite ships a WebAssembly build that must be loaded from node_modules.
  serverExternalPackages: forCloudflare ? ["pg"] : ["@electric-sql/pglite", "pg"],
  turbopack: forCloudflare ? { resolveAlias: { "@electric-sql/pglite": "./src/lib/no-embedded.ts" } } : {},
  poweredByHeader: false,
  // Stops `next dev` from writing an AGENTS.md file into the repository.
  agentRules: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: policy() },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" },
        ],
      },
      // The shop on the phone runs its own database, which is WebAssembly.
      { source: "/offline/:path*", headers: [{ key: "Content-Security-Policy", value: policy(" 'wasm-unsafe-eval'") }] },
      { source: "/app-worker.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default config;
