import "@fontsource/atkinson-hyperlegible-next/latin-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-700.css";
import "@fontsource/atkinson-hyperlegible-next/latin-800.css";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import "@/app/globals.css";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Notices, tellPhone, UpdateNote } from "@/components/app-link";
import { AssistantProvider, useAssistant } from "@/components/assistant";
import { Awning } from "@/components/awning";
import { ConfirmButton } from "@/components/forms";
import { GoodsList } from "@/components/goods-list";
import { HistoryList } from "@/components/history-list";
import { Logo } from "@/components/logo";
import { Nav, NavLink } from "@/components/nav";
import { tell } from "@/components/phone";
import { AskButton, Dock, Talk } from "@/components/talk";
import { Today } from "@/components/today";
import { listCustomers, totalOwed, type Customer } from "@/lib/debts";
import { money } from "@/lib/say";
import { getReport, getWeekSales, listHistory, ShopError, type DaySales, type HistoryEntry, type Report } from "@/lib/shop";
import { fill, ui, type UiText } from "@/lib/ui";
import { openDatabase } from "./database";
import { sendQueue } from "./send";
import { openOfflineShop, type OfflineShop } from "./shop";
import { onRefresh, usePathname } from "./stand-ins/navigation";
import { fitTextSize } from "@/components/text-size";
import { addToQueue, queueOf, savedShop } from "./store";

/** The shop on the phone. The service worker shows it on every /app address while there is no internet. */

const CHECK_EVERY = 10_000;

interface View {
  report: Report; week: DaySales[]; customers: Customer[]; entries: HistoryEntry[];
  /** Ids of changes that still have to be sent. */
  waiting: string[];
}

async function look({ db, business }: OfflineShop): Promise<View> {
  return {
    report: await getReport(db, business, "today"),
    week: await getWeekSales(db, business),
    customers: await listCustomers(db, business.id),
    entries: await listHistory(db, business.id, { limit: 100 }),
    waiting: (await queueOf(business.id)).map((c) => c.id),
  };
}

/** True when our own server answers, and quickly enough to be worth going back to. */
const reachable = () =>
  fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(4000) }).then((r) => r.ok, () => false);

/** Goes back to the live shop once it answers and the owner is not in the middle of something. */
function BackOnline({ shop, t }: { shop: string; t: UiText }) {
  const { state, turns } = useAssistant();
  const [sent, setSent] = useState<number | null>(null);
  const free = useRef(true);
  free.current = state === "idle" && !turns[0]?.reply.expectsAnswer;
  useEffect(() => {
    let over = false;
    let checking = false;
    const check = async () => {
      if (over || checking) return;
      checking = true;
      try {
        if (!(await reachable())) return;
        const count = await sendQueue(shop);
        if (count) setSent(count);
        const typing = document.activeElement instanceof HTMLInputElement && document.activeElement.value;
        if (!over && free.current && !typing) window.location.reload();
      } finally {
        checking = false;
      }
    };
    const timer = setInterval(check, CHECK_EVERY);
    window.addEventListener("online", check);
    return () => {
      over = true;
      clearInterval(timer);
      window.removeEventListener("online", check);
    };
  }, [shop]);
  return <p role="status" className="sr">{sent ? fill(t.sentCount, { count: String(sent) }) : ""}</p>;
}

function Stock({ t, shop, view }: { t: UiText; shop: OfflineShop; view: View }) {
  const products = view.report.stock;
  return (
    <div className="stack">
      <div className="page-top">
        <h1>{t.stock}</h1>
        <div className="adders"><AskButton text={t.setupAsk} className="primary" byVoice>{t.addBySpeaking}</AskButton></div>
      </div>
      <p>{products.length ? t.offlineEdit : t.noProducts}</p>
      <GoodsList t={t} business={shop.business} products={products} />
    </div>
  );
}

function Debts({ t, shop, view }: { t: UiText; shop: OfflineShop; view: View }) {
  const owing = view.customers.filter((c) => c.owedCents > 0);
  const { currency } = shop.business;
  return (
    <div className="stack">
      <div className="page-top">
        <h1>{t.debts}</h1>
        <div className="adders"><AskButton text={t.debtsAsk} className="primary">{t.hearDebts}</AskButton></div>
      </div>
      <dl className="figures"><div><dt>{t.owedTotal}</dt><dd>{money(totalOwed(view.customers), currency)}</dd></div></dl>
      {!owing.length && <p>{t.noDebts}</p>}
      <ul className="lines debts">
        {owing.map((c) => (
          <li key={c.id}>
            <div className="owing"><h2>{c.name}</h2><p className="amount">{money(c.owedCents, currency)}</p></div>
            {/* The assistant reads the whole debt back before it takes it off. */}
            <AskButton text={fill(t.paidBy, { name: c.name })}>{fill(t.paidBy, { name: c.name })}</AskButton>
          </li>
        ))}
      </ul>
    </div>
  );
}

function History({ t, shop, view, reload }: { t: UiText; shop: OfflineShop; view: View; reload: () => void }) {
  const [message, setMessage] = useState("");
  const undo = async (id: string) => {
    try {
      await shop.undo(id);
      setMessage(`${t.undone}. ${t.waitingToSend}.`);
    } catch (error) {
      const code = error instanceof ShopError ? error.code : "";
      setMessage(code === "not_enough_stock" ? t.cannotUndo : code === "already_paid" ? t.alreadyPaid : t.failed);
    }
    reload();
  };
  return (
    <div className="stack">
      <h1>{t.history}</h1>
      <p role="status" className={message ? "" : "sr"}>{message}</p>
      <HistoryList
        t={t} business={shop.business} entries={view.entries} unsent={new Set(view.waiting)}
        undo={(id, about) => (
          <form onSubmit={(event) => { event.preventDefault(); void undo(id); }}>
            <ConfirmButton ask={t.undoAsk} label={`${t.undo}: ${about}`}>{t.undo}</ConfirmButton>
          </form>
        )}
      />
    </div>
  );
}

function App({ shop, savedAt, first }: { shop: OfflineShop; savedAt: number; first: View }) {
  const { business } = shop;
  const { language } = business.settings;
  const t = ui(language);
  const path = usePathname();
  const [view, setView] = useState(first);
  const reload = useCallback(() => {
    void look(shop).then(async (next) => {
      setView(next);
      await tellPhone({ business } as Parameters<typeof tellPhone>[0], next.report.stock);
    });
  }, [business, shop]);
  useEffect(() => {
    tell({ type: "open", language, shop: business.id });
    reload();
    return onRefresh(reload);
  }, [business.id, language, reload]);

  const pages: Record<string, [string, ReactNode]> = {
    "/app/stock": [t.stock, <Stock key="stock" t={t} shop={shop} view={view} />],
    "/app/debts": [t.debts, <Debts key="debts" t={t} shop={shop} view={view} />],
    "/app/history": [t.history, <History key="history" t={t} shop={shop} view={view} reload={reload} />],
  };
  const page = pages[path];
  useEffect(() => { document.title = page ? `${page[0]} | SautiBiz` : "SautiBiz"; }, [page]);
  const elsewhere = !page && path !== "/app";
  const time = new Intl.DateTimeFormat(language === "sw" ? "sw-KE" : "en-KE", { timeZone: business.timezone, hour: "numeric", minute: "2-digit" });
  const today = <Today t={t} business={business} report={view.report} week={view.week} owed={totalOwed(view.customers)} />;
  return (
    <AssistantProvider t={t} settings={business.settings} backend={shop.ask}>
      <a className="skip" href="#main">{t.skip}</a>
      <div className="app">
        <header className="bar">
          <div className="inner">
            <p className="brand"><Logo />{business.name}</p>
            <Nav
              label={t.nav}
              items={[
                { href: "/app", text: t.talk, icon: "talk" },
                { href: "/app/stock", text: t.stock, icon: "stock" },
                { href: "/app/debts", text: t.debts, icon: "debts" },
                { href: "/app/history", text: t.history, icon: "history" },
              ]}
            />
            <div className="top-links"><NavLink href="/app/settings" text={t.settings} icon="settings" /></div>
          </div>
          <Awning />
          <div className="notice" role="status">
            <p>
              <strong>{t.noInternetTitle}.</strong> {fill(t.asOf, { time: time.format(savedAt) })} {fill(t.toSend, { count: String(view.waiting.length) })}{view.waiting.length > 0 && `. ${t.toSendHow}`}
            </p>
          </div>
          <Notices t={t} shop={business.id} version={0} />
          <UpdateNote t={t} />
          <BackOnline shop={business.id} t={t} />
        </header>
        <Dock />
        <main id="main" tabIndex={-1} className="wrap">
          {elsewhere ? (
            <div className="stack">
              <h1>{path === "/app/settings" ? t.settings : path === "/app/reports" ? t.reports : path === "/app/messages" ? t.messages : t.noInternetTitle}</h1>
              <p className="note">{t.offlineMissing}</p>
              <button type="button" className="primary" onClick={() => window.location.reload()}>{t.tryAgain}</button>
            </div>
          ) : page?.[1] ?? <Talk greeting={fill(t.greeting, { name: business.ownerName })} today={today} isNew={!view.report.stock.length} />}
        </main>
      </div>
    </AssistantProvider>
  );
}

/** Shown when there is nothing to open yet, or the copy is broken. */
function Closed({ text, retry }: { text: string; retry: string }) {
  return (
    <main id="main" className="wrap narrow stack">
      <h1>SautiBiz</h1>
      <p role="alert">{text}</p>
      <button type="button" className="primary" onClick={() => window.location.reload()}>{retry}</button>
    </main>
  );
}

async function start() {
  const page = document.documentElement;
  fitTextSize();
  page.setAttribute("data-offline", "");
  const root = createRoot(document.getElementById("root")!);
  const saved = await savedShop().catch(() => undefined);
  const language = saved?.snapshot.business.settings.language ?? (navigator.language.startsWith("sw") ? "sw" : "en");
  const t = ui(language);
  page.lang = language;
  if (!saved) {
    root.render(<Closed text={language === "en" ? `${t.offlineNever} ${ui("sw").offlineNever}` : t.offlineNever} retry={t.tryAgain} />);
    return;
  }
  const { business } = saved.snapshot;
  page.dataset.theme = business.settings.theme;
  page.dataset.size = business.settings.textSize;
  root.render(<main className="wrap narrow stack"><h1>{business.name}</h1><p role="status">{t.startingOffline}</p></main>);
  try {
    const shop = await openOfflineShop(await openDatabase(), saved, await queueOf(business.id), (changes) => addToQueue(business.id, changes));
    root.render(<App shop={shop} savedAt={saved.savedAt} first={await look(shop)} />);
  } catch (error) {
    console.error("The copy of the shop could not be opened:", error);
    root.render(<Closed text={t.offlineFailed} retry={t.tryAgain} />);
  }
}

void start();
