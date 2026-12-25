import Link from "next/link";
import { AppLink } from "@/components/app-link";
import { AssistantProvider } from "@/components/assistant";
import { Awning } from "@/components/awning";
import { Connection } from "@/components/connection";
import { LeaveForm } from "@/components/leave-form";
import { Logo } from "@/components/logo";
import { Nav, NavLink } from "@/components/nav";
import { insideApp } from "@/components/public-shell";
import { Dock } from "@/components/talk";
import { getDb } from "@/lib/db";
import { countWaiting } from "@/lib/messages";
import { requireBusiness } from "@/lib/session";
import { ui } from "@/lib/ui";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  const waiting = await countWaiting(await getDb(), business.id);
  return (
    <AssistantProvider t={t} settings={business.settings}>
    <div className="app">
      <header className="bar">
        <div className="inner">
          <p className="brand"><Logo />{business.name}</p>
          <Nav
            label={t.nav}
            slow={t.slow}
            items={[
              { href: "/app", text: t.talk, icon: "talk" },
              { href: "/app/stock", text: t.stock, icon: "stock" },
              { href: "/app/debts", text: t.debts, icon: "debts" },
              { href: "/app/reports", text: t.reports, icon: "reports" },
              { href: "/app/messages", text: t.messages, icon: "messages", count: waiting, countText: t.waitingCount },
              { href: "/app/history", text: t.history, icon: "history" },
            ]}
          />
          <div className="top-links"><NavLink href="/app/settings" text={t.settings} icon="settings" slow={t.slow} /></div>
        </div>
        <Awning />
        {/* The app keeps working without internet, so this would not be true there. */}
        {!(await insideApp()) && <Connection text={t.offlineBar} />}
        {business.isDemo && (
          <div className="notice practice">
            <p>{t.demoNote}</p>
            <div className="row">
              <Link className="button" href={business.settings.language === "sw" ? "/signup?lang=sw" : "/signup"}>{t.demoCta}</Link>
              <LeaveForm text={t.demoLeave} />
            </div>
          </div>
        )}
        {!business.isDemo && !business.hasRecovery && <div className="notice"><p>{t.recoveryNote} <Link href="/app/settings#recovery">{t.recoveryMake}</Link></p></div>}
        <AppLink t={t} shop={business.id} language={business.settings.language} stamp={Date.now()} />
      </header>
      <Dock />
      <main id="main" tabIndex={-1} className="wrap">{children}</main>
    </div>
    </AssistantProvider>
  );
}
