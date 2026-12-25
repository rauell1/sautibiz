"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

/** The links before signing in. On a phone they open from a Menu button; every link is also at the foot of the page. */
export function PublicNav({ label, menu, links }: { label: string; menu: string; links: { href: string; text: string }[] }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  return (
    <nav aria-label={label} className="site-links" onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
      <button type="button" className="plain" aria-expanded={open} aria-controls="site-links" onClick={() => setOpen(!open)}>{menu}</button>
      <ul id="site-links" data-open={open || undefined}>
        {links.map(({ href, text }) => (
          <li key={href}><Link href={href} aria-current={!href.includes("#") && href.split("?")[0] === path ? "page" : undefined} onClick={() => setOpen(false)}>{text}</Link></li>
        ))}
      </ul>
    </nav>
  );
}
