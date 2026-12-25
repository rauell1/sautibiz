import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SautiBiz",
    short_name: "SautiBiz",
    description: "Run your shop by speaking, in English or Kiswahili.",
    categories: ["business", "finance"],
    start_url: "/app",
    display: "standalone",
    background_color: "#0f6e63",
    theme_color: "#0f6e63",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
