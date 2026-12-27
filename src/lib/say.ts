import type { Goods, SetupStep } from "./language/setup";
import { amountOf, amountOfProduct, formatNumber, howMany, unitName } from "./language/units";
import type { Customer } from "./debts";
import type { HistoryEntry, Report } from "./shop";
import type { Lang, Period, Product } from "./types";

/*
 * Every sentence the assistant says. Each one is written to be heard: short,
 * most important fact first, no symbols a speech engine could stumble on.
 */

export function money(cents: number, currency = "KES"): string {
  const sign = cents < 0 ? "-" : "";
  const value = Math.abs(cents) / 100;
  const digits = Number.isInteger(value) ? 0 : 2;
  return `${sign}${currency} ${value.toLocaleString("en-KE", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function list(parts: string[], lang: Lang): string {
  if (parts.length < 2) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} ${lang === "sw" ? "na" : "and"} ${parts[parts.length - 1]}`;
}

const either = (parts: string[], lang: Lang) =>
  parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} ${lang === "sw" ? "au" : "or"} ${parts[parts.length - 1]}`;

const PERIODS: Record<Lang, Record<Period, string>> = {
  en: { today: "today", yesterday: "yesterday", week: "this week", month: "this month" },
  sw: { today: "leo", yesterday: "jana", week: "wiki hii", month: "mwezi huu" },
};

export interface SaleLine {
  product: Product;
  quantity: number;
  totalCents: number;
}

/** `onPhone`: without internet, a change is only kept on the phone. It must not sound saved before the server has it. */
export function speaker(lang: Lang, currency: string, onPhone = false) {
  const kept = lang === "en" ? "Kept on this phone, waiting to be sent." : "Iko kwenye simu hii, inasubiri kutumwa.";
  /** How a change is confirmed: as saved, or as waiting. */
  const done = (saved: string, rest = "") => [onPhone ? kept : saved, rest].filter(Boolean).join(" ");
  const en = lang === "en";
  const m = (cents: number) => money(cents, currency);
  const of = (p: { unit: string; name: string }, quantity: number) => amountOfProduct(quantity, p.unit, p.name, lang);
  const goods = (lines: { product: Product; quantity: number }[]) => list(lines.map((l) => of(l.product, l.quantity)), lang);
  const lowNote = (products: Product[]) => {
    if (!products.length) return "";
    const names = list(products.map((p) => `${p.name}, ${amountOf(p.stock, p.unit, lang)}`), lang);
    return en ? ` Running low: ${names} left.` : ` Zinakaribia kuisha: ${names}.`;
  };
  /** What the debt will come to, or that the name is new, so a misheard name is noticed. */
  const willOwe = (who: string, owed: number | null, more: number) =>
    owed === null
      ? en ? ` ${who} is a new name in your debt book.` : ` ${who} ni jina jipya kwenye daftari lako la madeni.`
      : owed ? (en ? ` ${who} will then owe you ${m(owed + more)}.` : ` ${who} atadaiwa jumla ya ${m(owed + more)}.`) : "";
  const when = (period: Period) => PERIODS[lang][period];

  const entry = (e: HistoryEntry) => {
    const items = list(e.items.map((i) => of(i, Math.abs(i.delta))), lang);
    const who = e.customer ?? (en ? "a customer" : "mteja");
    if (e.kind === "debt") return en ? `the debt of ${m(e.totalCents)} for ${who}` : `deni la ${m(e.totalCents)} la ${who}`;
    if (e.kind === "payment") return en ? `the payment of ${m(e.totalCents)} from ${who}` : `malipo ya ${m(e.totalCents)} kutoka kwa ${who}`;
    if (e.kind === "sale" && e.onCredit) {
      return en ? `the sale of ${items} to ${who} on credit, ${m(e.totalCents)}` : `mauzo ya ${items} kwa ${who} kwa deni, ${m(e.totalCents)}`;
    }
    if (e.kind === "sale") return en ? `the sale of ${items}, ${m(e.totalCents)}` : `mauzo ya ${items}, ${m(e.totalCents)}`;
    if (e.kind === "restock") return en ? `the stock you added, ${items}` : `bidhaa ulizoongeza, ${items}`;
    if (e.kind === "adjustment") return en ? `the stock correction for ${e.items[0]?.name}` : `marekebisho ya hisa ya ${e.items[0]?.name}`;
    return en
      ? `the expense of ${m(e.totalCents)}${e.note ? ` for ${e.note}` : ""}`
      : `matumizi ya ${m(e.totalCents)}${e.note ? ` ya ${e.note}` : ""}`;
  };

  return {
    // Questions before saving
    askSale: (lines: SaleLine[], total: number) =>
      en
        ? `You sold ${goods(lines)}. The total is ${m(total)}. Shall I save it?`
        : `Umeuza ${goods(lines)}. Jumla ni ${m(total)}. Nihifadhi?`,
    /** The same question for the voice. The owner waits for it to end before answering, so it leaves out what the screen shows. */
    askSaleAloud: (lines: SaleLine[], total: number) => {
      // Part of one needs its unit: "1.5 litres of Cooking oil".
      const short = list(lines.map(({ product: p, quantity: n }) =>
        !Number.isInteger(n) ? of(p, n) : en ? `${formatNumber(n)} ${p.name}` : `${p.name} ${formatNumber(n)}`), lang);
      return `${short}, ${m(total)}. ${en ? "Save it?" : "Nihifadhi?"}`;
    },
    askCredit: (lines: SaleLine[], total: number, who: string, owed: number | null) =>
      (en
        ? `${who} takes ${goods(lines)} on credit. The total is ${m(total)}.`
        : `${who} anachukua ${goods(lines)} kwa deni. Jumla ni ${m(total)}.`) + willOwe(who, owed, total) + (en ? " Shall I save it?" : " Nihifadhi?"),
    askDebt: (who: string, amount: number, owed: number | null) =>
      (en ? `Write down that ${who} owes you ${m(amount)}.` : `Niandike kwamba ${who} anadaiwa ${m(amount)}.`) +
      willOwe(who, owed, amount) + (en ? " Shall I save it?" : " Nihifadhi?"),
    askPayment: (who: string, amount: number, left: number) =>
      en
        ? `${who} paid ${m(amount)}. ${left ? `That leaves a debt of ${m(left)}.` : "That clears the whole debt."} Shall I save it?`
        : `${who} amelipa ${m(amount)}. ${left ? `Deni litakalobaki ni ${m(left)}.` : "Deni lote litakuwa limelipwa."} Nihifadhi?`,
    askStock: (lines: { product: Product; quantity: number }[]) =>
      en ? `Add ${goods(lines)} to your stock. Shall I save it?` : `Niongeze ${goods(lines)} kwenye hisa yako. Nihifadhi?`,
    askSetStock: (p: Product, quantity: number) =>
      en
        ? `Change ${p.name} stock from ${amountOf(p.stock, p.unit, lang)} to ${amountOf(quantity, p.unit, lang)}. Shall I save it?`
        : `Nibadilishe hisa ya ${p.name} kutoka ${amountOf(p.stock, p.unit, lang)} hadi ${amountOf(quantity, p.unit, lang)}. Nihifadhi?`,
    askExpense: (amount: number, note: string) =>
      en
        ? `You spent ${m(amount)}${note ? ` on ${note}` : ""}. Shall I save it?`
        : `Umetumia ${m(amount)}${note ? ` kwa ${note}` : ""}. Nihifadhi?`,
    askPrice: (p: Product, price: number) =>
      en
        ? `Change the price of ${p.name} from ${m(p.priceCents)} to ${m(price)}. Shall I save it?`
        : `Nibadilishe bei ya ${p.name} kutoka ${m(p.priceCents)} hadi ${m(price)}. Nihifadhi?`,
    askProduct: (name: string, unit: string, price: number, stock: number) =>
      en
        ? `Add a new product: ${name}, ${m(price)} per ${unitName(unit, lang)}, with ${amountOf(stock, unit, lang)} in stock. Shall I save it?`
        : `Niongeze bidhaa mpya: ${name}, ${m(price)} kwa ${unitName(unit, lang)}, hisa ${amountOf(stock, unit, lang)}. Nihifadhi?`,
    askUndo: (e: HistoryEntry) => (en ? `Undo ${entry(e)}. Shall I go ahead?` : `Nitengue ${entry(e)}. Niendelee?`),
    askSend: (customer: string, body: string, draft: string, waiting: number) =>
      en
        ? `${waiting === 1 ? "You have 1 message waiting." : `You have ${waiting} messages waiting.`} ${customer} wrote: "${body}" My suggested reply is: "${draft}" Shall I send it?`
        : `${waiting === 1 ? "Una ujumbe 1 unaosubiri." : `Una jumbe ${waiting} zinazosubiri.`} ${customer} ameandika: "${body}" Jibu ninalopendekeza ni: "${draft}" Nitume?`,
    askWhich: (heard: string, names: string[]) =>
      en ? `Which ${heard} do you mean: ${either(names, lang)}?` : `Unamaanisha ${heard} ipi: ${either(names, lang)}?`,
    askWhichCustomer: (heard: string, names: string[]) =>
      en ? `Which ${heard} do you mean: ${either(names, lang)}?` : `Unamaanisha ${heard} yupi: ${either(names, lang)}?`,
    askQuantity: (p: Product) =>
      `${howMany(p.unit, p.name, lang)}?`,

    // Setting up the shop, one short question at a time
    askSetup: (step: SetupStep, draft: Partial<Goods>, first: boolean) => {
      const { name = "", unit } = draft;
      if (step === "name") {
        if (!first) return en ? "What else do you sell?" : "Unauza nini kingine?";
        return en ? "What do you sell? You can name one product, or several." : "Unauza nini? Unaweza kutaja bidhaa moja, au kadhaa.";
      }
      if (step === "price") {
        if (unit) return en ? `How much is one ${unitName(unit, lang)} of ${name}?` : `${name} ni shilingi ngapi kwa ${unitName(unit, lang)}?`;
        return en
          ? `How much is ${name}? For example, 160 shillings per packet.`
          : `${name} ni bei gani? Kwa mfano, shilingi 160 kwa pakiti.`;
      }
      if (!unit) return en ? `How many do you have of ${name}? For example, 20 packets.` : `Una ${name} kiasi gani? Kwa mfano, pakiti 20.`;
      const question = howMany(unit, name, lang);
      return en ? `${question} do you have now?` : `Una ${question[0]!.toLowerCase()}${question.slice(1)} sasa?`;
    },
    setupUnclear: () => (en ? "I did not catch that. " : "Sijaelewa. "),
    setupStart: () => (en ? "Let us set up your shop. " : "Tuandae duka lako. "),
    setupSkipped: () => (en ? "Skipped. " : "Nimeiruka. "),
    setupNotSaved: () => (en ? "I did not save it. " : "Sijaihifadhi. "),
    setupHas: (name: string) => (en ? `You already have ${name}. ` : `Tayari una ${name}. `),
    setupDone: (count: number) =>
      !count
        ? en ? 'Nothing was added. When you are ready, say "Set up my shop".' : 'Hakuna kilichoongezwa. Ukiwa tayari, sema "Niandalie duka".'
        : en
          ? `Your shop is ready, with ${count} ${count === 1 ? "product" : "products"}. When you sell something, just tell me.`
          : `Duka lako liko tayari. Idadi ya bidhaa ni ${count}. Ukiuza kitu, niambie tu.`,
    finished: () => (en ? "Finished" : "Nimemaliza"),
    skip: () => (en ? "Skip" : "Ruka"),

    // Saved
    savedSale: (lines: SaleLine[], total: number, low: Product[]) =>
      (en
        ? `${done("Your sale has been recorded.")} You sold ${goods(lines)} for ${m(total)}.`
        : `${done("Mauzo yamehifadhiwa.")} Umeuza ${goods(lines)} kwa ${m(total)}.`) + lowNote(low),
    savedCredit: (lines: SaleLine[], who: string, owed: number, low: Product[]) =>
      (en
        ? `${done("Your sale has been recorded.")} ${who} took ${goods(lines)} on credit, and now owes you ${m(owed)}.`
        : `${done("Mauzo yamehifadhiwa.")} ${who} amechukua ${goods(lines)} kwa deni, na sasa anadaiwa ${m(owed)}.`) + lowNote(low),
    savedDebt: (who: string, owed: number) =>
      en ? `${done("Saved.")} ${who} now owes you ${m(owed)}.` : `${done("Imehifadhiwa.")} Sasa ${who} anadaiwa ${m(owed)}.`,
    savedPayment: (who: string, left: number) =>
      left
        ? en ? `${done("Payment saved.")} ${who} still owes you ${m(left)}.` : `${done("Malipo yamehifadhiwa.")} ${who} bado anadaiwa ${m(left)}.`
        : en ? `${done("Payment saved.")} ${who} owes you nothing now.` : `${done("Malipo yamehifadhiwa.")} ${who} hana deni tena.`,
    savedStock: (lines: { product: Product; quantity: number }[]) =>
      en
        ? `${done("Stock updated.")} You now have ${goods(lines.map((l) => ({ ...l, quantity: l.product.stock })))}.`
        : `${done("Hisa imesasishwa.")} Sasa una ${goods(lines.map((l) => ({ ...l, quantity: l.product.stock })))}.`,
    savedExpense: (amount: number) =>
      onPhone
        ? en ? `${done("")} You spent ${m(amount)}.` : `${done("")} Umetumia ${m(amount)}.`
        : en ? `Expense of ${m(amount)} recorded.` : `Matumizi ya ${m(amount)} yamehifadhiwa.`,
    savedPrice: (p: Product, price: number) =>
      done("", en ? `${p.name} now costs ${m(price)}.` : `Bei ya ${p.name} sasa ni ${m(price)}.`),
    savedProduct: (name: string) =>
      done("", en ? `${name} has been added to your products.` : `${name} imeongezwa kwenye bidhaa zako.`),
    savedUndo: () =>
      onPhone
        ? done("", en ? "You undid that entry." : "Umetengua rekodi hiyo.")
        : en ? "Done. That entry has been undone, and your records are corrected." : "Tayari. Rekodi hiyo imetenguliwa, na kumbukumbu zako zimerekebishwa.",
    sent: (customer: string) => (en ? `Your reply to ${customer} has been sent.` : `Jibu lako kwa ${customer} limetumwa.`),
    alreadySaved: () =>
      onPhone
        ? en ? "I already have that one. I did not add it again." : "Tayari ninayo hiyo. Sijaiongeza tena."
        : (en ? "That was already saved. I did not save it again." : "Hiyo ilishahifadhiwa. Sijaihifadhi tena."),
    cancelled: () => (en ? "Cancelled. Nothing was changed." : "Imeghairiwa. Hakuna kilichobadilika."),
    keptMessage: () => (en ? "I did not send it. The message is still waiting." : "Sijatuma. Ujumbe bado unasubiri."),

    // Answers
    today: (r: Pick<Report, "saleCount" | "salesCents" | "low" | "stock">, waiting: number) => {
      const sold = !r.saleCount
        ? en ? "You have not recorded a sale today." : "Hujarekodi mauzo leo."
        : en
          ? `You have sold ${m(r.salesCents)} today, from ${r.saleCount} ${r.saleCount === 1 ? "sale" : "sales"}.`
          : `Umeuza ${m(r.salesCents)} leo. Idadi ya mauzo ni ${r.saleCount}.`;
      const low = lowNote(r.low) || (r.stock.length ? (en ? " Nothing is running low." : " Hakuna bidhaa inayokaribia kuisha.") : "");
      const messages = !waiting
        ? en ? " No customers are waiting." : " Hakuna mteja anayesubiri."
        : en
          ? ` ${waiting} ${waiting === 1 ? "customer is" : "customers are"} waiting for an answer.`
          : waiting === 1 ? " Mteja 1 anasubiri jibu." : ` Wateja ${waiting} wanasubiri jibu.`;
      return sold + low + messages;
    },
    stock: (p: Product) =>
      p.stock <= 0
        ? en ? `You have no ${p.name} left.` : `Huna ${p.name} iliyobaki.`
        : en
          ? `You have ${of(p, p.stock)} remaining.${p.stock <= p.lowStockAt ? " That is low. Consider restocking." : ""}`
          : `Una ${of(p, p.stock)}.${p.stock <= p.lowStockAt ? " Hisa ni ndogo. Fikiria kuongeza." : ""}`,
    debt: (c: Customer) =>
      c.owedCents
        ? en ? `${c.name} owes you ${m(c.owedCents)}.` : `${c.name} anadaiwa ${m(c.owedCents)}.`
        : en ? `${c.name} owes you nothing.` : `${c.name} hana deni.`,
    debts: (customers: Customer[]) => {
      const owing = customers.filter((c) => c.owedCents > 0);
      if (!owing.length) return en ? "Nobody owes you money." : "Hakuna mteja anayedaiwa.";
      const first = owing.slice(0, 5).map((c) => `${c.name}, ${m(c.owedCents)}`);
      const more = owing.length - first.length;
      if (more) first.push(en ? `${more} more on the Debts page` : `wengine ${more} kwenye ukurasa wa Madeni`);
      const total = m(owing.reduce((sum, c) => sum + c.owedCents, 0));
      return en ? `Customers owe you ${total}: ${list(first, lang)}.` : `Wateja wanadaiwa ${total}: ${list(first, lang)}.`;
    },
    owed: (total: number) =>
      total ? (en ? `Customers owe you ${m(total)} in total.` : `Wateja wanadaiwa jumla ya ${m(total)}.`) : "",
    price: (p: Product) =>
      en ? `${p.name} costs ${m(p.priceCents)} per ${unitName(p.unit, lang)}.` : `Bei ya ${p.name} ni ${m(p.priceCents)} kwa ${unitName(p.unit, lang)}.`,
    low: (products: Product[]) =>
      !products.length
        ? en ? "Nothing is running low. Your stock looks good." : "Hakuna bidhaa inayokaribia kuisha. Hisa yako iko sawa."
        : en
          ? `You need to restock: ${list(products.map((p) => `${p.name}, ${amountOf(p.stock, p.unit, lang)} left`), lang)}.`
          : `Unahitaji kuongeza: ${list(products.map((p) => `${p.name}, zimebaki ${amountOf(p.stock, p.unit, lang)}`), lang)}.`,
    sales: (r: Report) => {
      const missing = r.missingCost.length
        ? en
          ? ` The real profit is lower, because no buying cost is recorded for ${list(r.missingCost, lang)}.`
          : ` Faida halisi ni ndogo zaidi, kwa sababu hakuna bei ya kununua ya ${list(r.missingCost, lang)}.`
        : "";
      const profit = !r.salesCents && !r.expensesCents
        ? ""
        : r.profitCents < 0
          ? en ? ` Your estimated loss is ${m(-r.profitCents)}.` : ` Hasara inakadiriwa kuwa ${m(-r.profitCents)}.`
          : en ? ` Your estimated profit is ${m(r.profitCents)}.` : ` Faida inakadiriwa kuwa ${m(r.profitCents)}.`;
      return (
        (en
          ? `Your total recorded sales ${when(r.period)} are ${m(r.salesCents)}, from ${r.saleCount} ${r.saleCount === 1 ? "sale" : "sales"}. Your recorded expenses are ${m(r.expensesCents)}.`
          : `Mauzo yako ${when(r.period)} ni ${m(r.salesCents)}. Idadi ya mauzo ni ${r.saleCount}. Matumizi yako ni ${m(r.expensesCents)}.`) + profit + missing
      );
    },
    best: (r: Report) =>
      !r.best.length
        ? en ? `No sales are recorded ${when(r.period)}.` : `Hakuna mauzo yaliyorekodiwa ${when(r.period)}.`
        : en
          ? `Your best sellers ${when(r.period)} are ${list(r.best.slice(0, 3).map((b) => `${b.name}, ${m(b.totalCents)}`), lang)}.`
          : `Bidhaa zilizouzwa zaidi ${when(r.period)} ni ${list(r.best.slice(0, 3).map((b) => `${b.name}, ${m(b.totalCents)}`), lang)}.`,
    inventory: (r: Report) =>
      r.stock.length
        ? (en ? "Current stock: " : "Hisa ya sasa: ") + `${list(r.stock.map((p) => `${p.name}, ${amountOf(p.stock, p.unit, lang)}`), lang)}.`
        : "",
    help: () =>
      en
        ? 'You can say: "I sold two packets of sugar." "Add ten loaves of bread." "I spent 200 shillings on transport." "How much have I sold today?" "How many eggs are left?" "What is running low?" "Mary took two packets of sugar on credit." "Who owes me money?" "Read my messages." "Give me my report." To correct a mistake, say "Undo".'
        : 'Unaweza kusema: "Nimeuza pakiti mbili za sukari." "Ongeza mikate kumi." "Nimetumia shilingi mia mbili kwa usafiri." "Nimeuza kiasi gani leo?" "Nina mayai ngapi?" "Bidhaa gani zinaisha?" "Mary amechukua pakiti mbili za sukari kwa deni." "Nani ana deni?" "Soma ujumbe." "Nipe ripoti." Kurekebisha kosa, sema "Tengua".',

    // Problems
    unknown: () =>
      en
        ? 'I did not understand, so nothing was changed. Try "I sold two sugar", or say "Help" to hear what I can do.'
        : 'Sijaelewa, kwa hivyo hakuna kilichobadilika. Jaribu "Nimeuza sukari mbili", au sema "Msaada" kusikia ninachoweza kufanya.',
    pastDate: () =>
      en
        ? "I can only record what happens today, so nothing was saved."
        : "Ninaweza kurekodi ya leo pekee, kwa hivyo hakuna kilichohifadhiwa.",
    noProduct: (heard: string) =>
      en
        ? `I could not find "${heard}" in your products, so nothing was changed. To add it, say "Add product ${heard} at 100 shillings".`
        : `Sijapata "${heard}" kwenye bidhaa zako, kwa hivyo hakuna kilichobadilika. Kuiongeza, sema "Ongeza bidhaa ${heard} kwa shilingi mia moja".`,
    notEnough: (p: Product) =>
      en
        ? `You only have ${of(p, p.stock)} in stock, so nothing was saved. If the count is wrong, say "Set ${p.name} stock to", then the right number.`
        : `Una ${of(p, p.stock)} pekee, kwa hivyo hakuna kilichohifadhiwa. Kama hesabu si sahihi, sema "Weka hisa ya ${p.name} iwe", kisha nambari sahihi.`,
    noCustomer: (who: string) =>
      en ? `I have no debt under the name ${who}, so nothing was changed.` : `Sina deni lolote kwa jina ${who}, kwa hivyo hakuna kilichobadilika.`,
    paidTooMuch: (who: string, owed: number) =>
      en ? `${who} owes you only ${m(owed)}, so nothing was saved.` : `${who} anadaiwa ${m(owed)} pekee, kwa hivyo hakuna kilichohifadhiwa.`,
    alreadyPaid: () => (en ? "I cannot undo that, because it has already been paid for." : "Siwezi kutengua hiyo, kwa sababu tayari imelipwa."),
    cannotUndo: (p: Product) =>
      en
        ? `I cannot undo that, because some of the ${p.name} has already been sold.`
        : `Siwezi kutengua hiyo, kwa sababu baadhi ya ${p.name} imeshauzwa.`,
    badNumber: () => (en ? "That number does not look right, so nothing was changed. Please say it again." : "Nambari hiyo si sahihi, kwa hivyo hakuna kilichobadilika. Tafadhali rudia."),
    productExists: (name: string) => (en ? `You already have a product called ${name}.` : `Tayari una bidhaa inayoitwa ${name}.`),
    nothingToUndo: () => (en ? "There is nothing to undo." : "Hakuna cha kutengua."),
    nothingWaiting: () => (en ? "Nothing is waiting for an answer." : "Hakuna kinachosubiri jibu."),
    noMessages: () => (en ? "You have no customer messages waiting." : "Huna ujumbe wa wateja unaosubiri."),
    changed: () => (en ? "That entry has changed since, so nothing was saved. Please say it again." : "Rekodi hiyo imebadilika, kwa hivyo hakuna kilichohifadhiwa. Tafadhali sema tena."),
    sendFailed: () => (en ? "The reply could not be sent. The message is still waiting. Please try again." : "Jibu halikutumwa. Ujumbe bado unasubiri. Tafadhali jaribu tena."),
    failed: () => (en ? "Something went wrong, and nothing was changed. Please try again." : "Hitilafu imetokea, na hakuna kilichobadilika. Tafadhali jaribu tena."),
    // After working offline
    syncShort: (names: string[]) =>
      en
        ? `More ${list(names, lang)} was sold than your records had. The sale is saved. Please count what is left, then tell me, for example, "I have 5 ${names[0]} left".`
        : `Umeuza ${list(names, lang)} zaidi ya iliyokuwa kwenye kumbukumbu. Mauzo yamehifadhiwa. Tafadhali hesabu zilizobaki, kisha urekebishe hisa.`,
    syncOverpaid: (who: string, paid: number, owed: number) =>
      en
        ? `${who} paid ${m(paid)}, but owed only ${m(owed)} by then. The debt is now cleared. Please check with ${who}.`
        : `${who} alilipa ${m(paid)}, lakini alikuwa anadaiwa ${m(owed)} tu. Deni sasa limelipwa. Tafadhali hakikisha na ${who}.`,
    syncRenamed: (name: string, saved: string) =>
      en
        ? `Your shop already had ${name}, so the one you added offline is saved as ${saved}.`
        : `Duka lako tayari lilikuwa na ${name}, kwa hivyo uliyoongeza bila intaneti imehifadhiwa kama ${saved}.`,
    needsInternet: () => (en ? "Customer messages need the internet. Ask me again when you are connected." : "Ujumbe wa wateja unahitaji intaneti. Niulize tena ukiwa umeunganishwa."),
    undoAbout: () => (en ? "You undid an entry." : "Ulitengua rekodi."),
    syncGone: () => (en ? "It was not saved, because it is no longer in your shop." : "Haikuhifadhiwa, kwa sababu haipo tena dukani."),
    syncFailed: () => (en ? "It could not be saved." : "Haikuweza kuhifadhiwa."),
    dropped: () => (en ? "I did not save the earlier request. " : "Sijahifadhi ombi la awali. "),
    stillWaiting: () => (en ? " Your earlier request is still waiting. Shall I save it?" : " Ombi lako la awali bado linasubiri. Nihifadhi?"),
  };
}

export type Speaker = ReturnType<typeof speaker>;
