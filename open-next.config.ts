import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Shop pages are always rendered fresh, so the only cached pages are the ones made at build time.
export default defineCloudflareConfig({ incrementalCache: staticAssetsIncrementalCache });
