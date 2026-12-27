"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentProps } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icon";

/** Shows at once that a tap worked, while the next page is on its way. */
function Pending({ slow }: { slow?: string }) {
  const { pending } = useLinkStatus();
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!pending) return setLate(false);
    const timer = setTimeout(() => setLate(true), 2_500);
    return () => clearTimeout(timer);
  }, [pending]);
  return (
    <>
      <span className="pending" data-on={pending || undefined} aria-hidden="true" />
      {/* Outside the link, or it would become part of the link's name. */}
      {late && slow && createPortal(<p role="alert" className="slow">{slow}</p>, document.body)}
    </>
  );
}

export interface NavItem { href: string; text: string; icon: ComponentProps<typeof Icon>["name"]; count?: number; countText?: string; /** Said when the page takes long to open. */ slow?: string }

export function NavLink({ href, text, icon, count, countText, slow }: NavItem) {
  const path = usePathname();
  return (
    <Link href={href} aria-current={path === href ? "page" : undefined}>
      <Icon name={icon} />
      <span>{text}</span>
      {!!count && <span className="count">{count}<span className="sr"> {countText}</span></span>}
      <Pending slow={slow} />
    </Link>
  );
}

export function Nav({ label, items, slow }: { label: string; items: NavItem[]; slow?: string }) {
  return <nav aria-label={label} className="menu">{items.map((item) => <NavLink key={item.href} slow={slow} {...item} />)}</nav>;
}
