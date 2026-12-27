import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/questions", "/android", "/about", "/privacy", "/contact", "/signup", "/login", "/reset"].flatMap((path) => {
    const languages = { en: `${SITE_URL}${path}`, sw: `${SITE_URL}${path}?lang=sw` };
    return Object.values(languages).map((url) => ({ url, alternates: { languages } }));
  });
}
