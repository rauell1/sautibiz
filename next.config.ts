import type { NextConfig } from "next";

// Set by `npm run cf:build`. PGlite is large and cannot run on Workers, so that build leaves it out.
const forCloudflare = process.env.BUILD_TARGET === "cloudflare";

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
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default config;
