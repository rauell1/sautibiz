"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { Icon } from "./icon";

/** Shows at once that a tap worked, while the next page is on its way. */
function Pending() {
  const { pending } = useLinkStatus();
  return <span className="pending" data-on={pending || undefined} aria-hidden="true" />;
}

export interface NavItem { href: string; text: string; icon: ComponentProps<typeof Icon>["name"]; count?: number; countText?: string }

export function NavLink({ href, text, icon, count, countText }: NavItem) {
  const path = usePathname();
  return (
    <Link href={href} aria-current={path === href ? "page" : undefined}>
      <Icon name={icon} />
      <span>{text}</span>
      {!!count && <span className="count">{count}<span className="sr"> {countText}</span></span>}
      <Pending />
    </Link>
  );
}

export function Nav({ label, items }: { label: string; items: NavItem[] }) {
  return <nav aria-label={label} className="menu">{items.map((item) => <NavLink key={item.href} {...item} />)}</nav>;
}
