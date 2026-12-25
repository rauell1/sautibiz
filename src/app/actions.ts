"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  changePassword, checkPassword, deleteShop, logIn, makeRecoveryCode, normalizeLogin, openDemo, resetPassword, saveSettings, signUp,
} from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { customerNamed, forgetCustomer, recordDebt, recordPayment } from "@/lib/debts";
import { UNITS } from "@/lib/language/units";
import { dismissMessage, receiveMessage, sendReply } from "@/lib/messages";
import { requireBusiness, signIn, signOut } from "@/lib/session";
import { archiveProduct, createProduct, ShopError, updateProduct, voidTransaction } from "@/lib/shop";
import type { Lang, Settings } from "@/lib/types";
import { fill, front, ui } from "@/lib/ui";

export interface FormState {
  message?: string;
  ok?: boolean;
  errors?: Record<string, string>;
  /** What was typed, so a mistake does not empty the form. */
  values?: Record<string, string>;
}

const SECRETS = ["password", "current", "next", "code"];
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const typed = (form: FormData) =>
  Object.fromEntries([...form].filter(([key, value]) => !SECRETS.includes(key) && !key.startsWith("$") && typeof value === "string")) as Record<string, string>;

export async function demoAction(form: FormData): Promise<void> {
  const business = await openDemo(await getDb(), form.get("language") === "sw" ? "sw" : "en");
  await signIn(business.id);
  redirect("/app");
}

export async function signUpAction(_: FormState, form: FormData): Promise<FormState> {
  const [shop, owner, login, password] = ["shop", "owner", "login", "password"].map((k) => text(form, k)) as [string, string, string, string];
  const language: Lang = form.get("language") === "sw" ? "sw" : "en";
  const t = front(language);
  const errors: Record<string, string> = {};
  if (!shop || shop.length > 80) errors.shop = t.shopError;
  if (!owner || owner.length > 80) errors.owner = t.ownerError;
  if (!validLogin(login)) errors.login = t.loginError;
  if (!validPassword(password)) errors.password = t.passwordError;
  if (Object.keys(errors).length) return { errors, values: typed(form) };
  const business = await signUp(await getDb(), {
    shop, owner, login, password,
    settings: { language, speak: form.get("screenReader") !== "on" },
  });
  if (business === "taken") {
    return { errors: { login: t.taken }, values: typed(form) };
  }
  await signIn(business.id);
  redirect("/app");
}

const validPassword = (password: string) => password.length >= 8 && password.length <= 200;

function validLogin(login: string): boolean {
  return login.includes("@") ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login) && login.length <= 200 : /^\d{9,15}$/.test(normalizeLogin(login));
}

export async function logInAction(_: FormState, form: FormData): Promise<FormState> {
  const t = front(form.get("language") === "sw" ? "sw" : "en");
  const result = await logIn(await getDb(), text(form, "login"), text(form, "password").slice(0, 200));
  if (result === "paused") return { message: t.paused, values: typed(form) };
  if (result === "wrong") return { message: t.wrong, values: typed(form) };
  await signIn(result.id);
  redirect("/app");
}

export async function resetAction(_: FormState, form: FormData): Promise<FormState> {
  const t = front(form.get("language") === "sw" ? "sw" : "en");
  const password = text(form, "password");
  if (!validPassword(password)) return { errors: { password: t.passwordError }, values: typed(form) };
  const result = await resetPassword(await getDb(), text(form, "login"), text(form, "code").slice(0, 200), password);
  if (result === "paused") return { message: t.paused, values: typed(form) };
  if (result === "wrong") return { message: t.wrongCode, values: typed(form) };
  await signIn(result.id);
  redirect("/app");
}

export async function recoveryAction(_: FormState, form: FormData): Promise<FormState> {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  const db = await getDb();
  if (!(await checkPassword(db, business.id, text(form, "password")))) return { errors: { password: t.wrongPassword } };
  const code = await makeRecoveryCode(db, business.id);
  revalidatePath("/app", "layout");
  return { ok: true, message: fill(t.recoveryReady, { code }) };
}

export async function passwordAction(_: FormState, form: FormData): Promise<FormState> {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  const next = text(form, "next");
  if (!validPassword(next)) return { errors: { next: front(business.settings.language).passwordError } };
  if (!(await changePassword(await getDb(), business.id, text(form, "current"), next))) return { errors: { current: t.wrongPassword } };
  // Every device was signed out, so this one is signed in again.
  await signIn(business.id);
  return { ok: true, message: t.passwordChanged };
}

export async function deleteShopAction(_: FormState, form: FormData): Promise<FormState> {
  const { id, settings } = await requireBusiness();
  if (!(await deleteShop(await getDb(), id, text(form, "password")))) {
    return { errors: { password: ui(settings.language).wrongPassword } };
  }
  await signOut();
  redirect(settings.language === "sw" ? "/?lang=sw" : "/");
}

export async function signOutAction(): Promise<void> {
  const { settings } = await requireBusiness();
  await signOut();
  redirect(settings.language === "sw" ? "/?lang=sw" : "/");
}

export async function saveProductAction(_: FormState, form: FormData): Promise<FormState> {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  const errors: Record<string, string> = {};
  const number = (key: string, label: string, max: number, optional = false): number | null => {
    const raw = text(form, key).replace(/,/g, "");
    if (!raw && optional) return null;
    const value = Number(raw);
    if (!raw || !Number.isFinite(value) || value < 0 || value > max) errors[key] = fill(t.badNumber, { field: label.toLowerCase() });
    return value;
  };
  const name = text(form, "name");
  if (!name || name.length > 80) errors.name = fill(t.required, { field: t.name.toLowerCase() });
  const price = number("price", t.price, 100_000_000);
  const cost = number("cost", t.cost, 100_000_000, true);
  const stock = number("stock", t.inStock, 1_000_000);
  const lowStockAt = number("lowStockAt", t.lowAt, 1_000_000);
  if (Object.keys(errors).length) return { errors, values: typed(form) };

  const unit = text(form, "unit");
  const product = {
    name,
    aliases: [...new Set(text(form, "aliases").split(",").map((a) => a.trim().toLowerCase().slice(0, 80)).filter(Boolean))].slice(0, 20),
    unit: unit in UNITS ? unit : "piece",
    priceCents: Math.round(price! * 100),
    costCents: cost === null ? null : Math.round(cost * 100),
    stock: Math.round(stock! * 1000) / 1000,
    lowStockAt: Math.round(lowStockAt! * 1000) / 1000,
  };
  const id = text(form, "id");
  const db = await getDb();
  try {
    if (id) await updateProduct(db, business.id, id, product);
    else await createProduct(db, business.id, product);
  } catch (error) {
    if (error instanceof ShopError && error.code === "name_taken") return { errors: { name: t.nameTaken }, values: typed(form) };
    console.error("Saving a product failed:", error);
    return { message: t.failed, values: typed(form) };
  }
  revalidatePath("/app", "layout");
  return { ok: true, message: `${name}: ${t.saved}` };
}

export async function removeProductAction(form: FormData): Promise<void> {
  const business = await requireBusiness();
  await archiveProduct(await getDb(), business.id, text(form, "id"));
  revalidatePath("/app", "layout");
}

/** An amount of money that was typed, in cents, or null when it is not a usable amount. */
function readAmount(form: FormData): number | null {
  const amount = Number(text(form, "amount").replace(/,/g, "") || NaN);
  const cents = Math.round(amount * 100);
  return cents >= 1 && amount <= 100_000_000 ? cents : null;
}

export async function debtAction(_: FormState, form: FormData): Promise<FormState> {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  const errors: Record<string, string> = {};
  const customer = text(form, "customer").replace(/\s+/g, " ");
  const amount = readAmount(form);
  if (!customer || customer.length > 80) errors.customer = fill(t.required, { field: t.customer.toLowerCase() });
  if (amount === null) errors.amount = fill(t.badNumber, { field: t.amount.toLowerCase() });
  if (Object.keys(errors).length) return { errors, values: typed(form) };
  await (await getDb()).transaction(async (tx) =>
    recordDebt(tx, business.id, await customerNamed(tx, business.id, customer), amount!, text(form, "note").slice(0, 200)));
  revalidatePath("/app", "layout");
  return { ok: true, message: `${customer}: ${t.saved}` };
}

export async function paymentAction(_: FormState, form: FormData): Promise<FormState> {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  const amount = readAmount(form);
  if (amount === null) return { errors: { amount: fill(t.badNumber, { field: t.amountPaid.toLowerCase() }) }, values: typed(form) };
  try {
    await (await getDb()).transaction((tx) => recordPayment(tx, business.id, text(form, "id"), amount));
  } catch (error) {
    if (error instanceof ShopError && error.code === "paid_too_much") return { errors: { amount: t.paidTooMuch }, values: typed(form) };
    console.error("Saving a payment failed:", error);
    return { message: t.failed, values: typed(form) };
  }
  revalidatePath("/app", "layout");
  return { ok: true, message: t.saved };
}

export async function forgetCustomerAction(form: FormData): Promise<void> {
  const business = await requireBusiness();
  try {
    await (await getDb()).transaction((tx) => forgetCustomer(tx, business.id, text(form, "id")));
  } catch (error) {
    // Somebody took goods on credit in the meantime. The page then shows the debt.
    if (!(error instanceof ShopError)) throw error;
  }
  revalidatePath("/app", "layout");
}

export async function undoAction(_: FormState, form: FormData): Promise<FormState> {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  try {
    await (await getDb()).transaction((tx) => voidTransaction(tx, business.id, text(form, "id")));
  } catch (error) {
    if (!(error instanceof ShopError)) console.error("Undo failed:", error);
    const code = error instanceof ShopError ? error.code : "";
    return { message: code === "not_enough_stock" ? t.cannotUndo : code === "already_paid" ? t.alreadyPaid : t.failed };
  }
  revalidatePath("/app", "layout");
  return { ok: true, message: t.undone };
}

export async function replyAction(_: FormState, form: FormData): Promise<FormState> {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  const db = await getDb();
  if (form.get("do") === "dismiss") {
    await dismissMessage(db, business.id, text(form, "id"));
  } else {
    const reply = text(form, "reply").slice(0, 2000);
    if (!reply) return { errors: { reply: fill(t.required, { field: t.replied.toLowerCase() }) } };
    if ((await sendReply(db, business.id, text(form, "id"), reply)) === "failed") return { message: t.sendFailed, values: { reply } };
  }
  revalidatePath("/app", "layout");
  return { ok: true };
}

export async function practiceAction(_: FormState, form: FormData): Promise<FormState> {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  const body = text(form, "body");
  if (!body) return { errors: { body: fill(t.required, { field: t.practiceField.toLowerCase() }) } };
  await receiveMessage(await getDb(), business, { channel: "practice", name: t.practice, phone: "", body });
  revalidatePath("/app", "layout");
  return { ok: true, message: t.saved };
}

export async function settingsAction(_: FormState, form: FormData): Promise<FormState> {
  const business = await requireBusiness();
  const pick = <T extends string>(key: string, allowed: readonly T[], fallback: T): T =>
    allowed.includes(form.get(key) as T) ? (form.get(key) as T) : fallback;
  const on = (key: string) => form.get(key) === "on";
  const settings: Settings = {
    language: pick("language", ["en", "sw"], "en"),
    speak: on("speak"),
    rate: Number(pick("rate", ["0.75", "1", "1.25", "1.6"], "1")),
    handsFree: on("handsFree"),
    textSize: pick("textSize", ["normal", "large", "largest"], "normal"),
    theme: pick("theme", ["light", "dark", "contrast"], "light"),
    confirm: on("confirm"),
    autoReply: on("autoReply"),
  };
  await saveSettings(await getDb(), business.id, settings);
  revalidatePath("/", "layout");
  return { ok: true, message: ui(settings.language).saved };
}
