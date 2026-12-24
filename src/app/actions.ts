"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logIn, normalizeLogin, openDemo, saveSettings, signUp } from "@/lib/accounts";
import { getDb } from "@/lib/db";
import { UNITS } from "@/lib/language/units";
import { dismissMessage, receiveMessage, sendReply } from "@/lib/messages";
import { requireBusiness, signIn, signOut } from "@/lib/session";
import { archiveProduct, createProduct, ShopError, updateProduct, voidTransaction } from "@/lib/shop";
import type { Lang, Settings } from "@/lib/types";
import { fill, ui } from "@/lib/ui";

export interface FormState {
  message?: string;
  ok?: boolean;
  errors?: Record<string, string>;
  /** What was typed, so a mistake does not empty the form. */
  values?: Record<string, string>;
}

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const typed = (form: FormData) =>
  Object.fromEntries([...form].filter(([key, value]) => key !== "password" && !key.startsWith("$") && typeof value === "string")) as Record<string, string>;

export async function demoAction(form: FormData): Promise<void> {
  const business = await openDemo(await getDb(), form.get("language") === "sw" ? "sw" : "en");
  await signIn(business.id);
  redirect("/app");
}

export async function signUpAction(_: FormState, form: FormData): Promise<FormState> {
  const [shop, owner, login, password] = ["shop", "owner", "login", "password"].map((k) => text(form, k)) as [string, string, string, string];
  const errors: Record<string, string> = {};
  if (!shop || shop.length > 80) errors.shop = "Enter your shop's name, up to 80 letters.";
  if (!owner || owner.length > 80) errors.owner = "Enter your name, up to 80 letters.";
  if (!validLogin(login)) errors.login = "Enter a phone number like 0712 345 678, or an email address.";
  if (password.length < 8 || password.length > 200) errors.password = "Use at least 8 characters. Three or four words work well.";
  if (Object.keys(errors).length) return { errors, values: typed(form) };
  const language: Lang = form.get("language") === "sw" ? "sw" : "en";
  const business = await signUp(await getDb(), {
    shop, owner, login, password,
    settings: { language, speak: form.get("screenReader") !== "on" },
  });
  if (business === "taken") {
    return { errors: { login: "This phone number or email already has a shop. Sign in instead." }, values: typed(form) };
  }
  await signIn(business.id);
  redirect("/app/stock");
}

function validLogin(login: string): boolean {
  return login.includes("@") ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login) && login.length <= 200 : /^\d{9,15}$/.test(normalizeLogin(login));
}

export async function logInAction(_: FormState, form: FormData): Promise<FormState> {
  const result = await logIn(await getDb(), text(form, "login"), text(form, "password").slice(0, 200));
  if (result === "paused") return { message: "Too many wrong passwords. Wait five minutes, then try again.", values: typed(form) };
  if (result === "wrong") return { message: "That login and password do not match. Check both and try again.", values: typed(form) };
  await signIn(result.id);
  redirect("/app");
}

export async function signOutAction(): Promise<void> {
  await signOut();
  redirect("/");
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

export async function undoAction(_: FormState, form: FormData): Promise<FormState> {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  try {
    await (await getDb()).transaction((tx) => voidTransaction(tx, business.id, text(form, "id")));
  } catch (error) {
    if (!(error instanceof ShopError)) console.error("Undo failed:", error);
    return { message: error instanceof ShopError && error.code === "not_enough_stock" ? t.cannotUndo : t.failed };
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
  revalidatePath("/app/messages");
  return { ok: true };
}

export async function practiceAction(_: FormState, form: FormData): Promise<FormState> {
  const business = await requireBusiness();
  const t = ui(business.settings.language);
  const body = text(form, "body");
  if (!body) return { errors: { body: fill(t.required, { field: t.practiceField.toLowerCase() }) } };
  await receiveMessage(await getDb(), business, { channel: "practice", name: t.practice, phone: "", body });
  revalidatePath("/app/messages");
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
