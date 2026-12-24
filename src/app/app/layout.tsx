import Link from "next/link";
import { signOutAction } from "../actions";
import { Nav } from "@/components/nav";
import { requireBusiness } from "@/lib/session";
import { ui } from "@/lib/ui";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  return (
    <>
      <header className="bar">
        <div className="inner">
          <div className="row between">
            <p className="brand">{business.name}</p>
            <form action={signOutAction}><button>{t.signOut}</button></form>
          </div>
          <Nav
            label={t.nav}
            items={[
              { href: "/app", text: t.talk },
              { href: "/app/stock", text: t.stock },
              { href: "/app/reports", text: t.reports },
              { href: "/app/messages", text: t.messages },
              { href: "/app/history", text: t.history },
              { href: "/app/settings", text: t.settings },
            ]}
          />
        </div>
        {business.isDemo && <div className="notice"><p>{t.demoNote} <Link href="/signup">{t.demoCta}</Link></p></div>}
      </header>
      <main id="main" tabIndex={-1} className="wrap">{children}</main>
    </>
  );
}
