"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Nav({ label, items }: { label: string; items: { href: string; text: string }[] }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="menu">
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={path === item.href ? "page" : undefined}>{item.text}</Link>
      ))}
    </nav>
  );
}
