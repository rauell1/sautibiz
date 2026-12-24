import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SautiBiz",
    short_name: "SautiBiz",
    description: "Run your shop by speaking.",
    start_url: "/app",
    display: "standalone",
    background_color: "#f3f6f8",
    theme_color: "#ffc61a",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
