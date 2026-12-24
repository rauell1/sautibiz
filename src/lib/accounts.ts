import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Database, Queryable, Row } from "./db";
import { seedDemo } from "./demo";
import { defaultSettings, type Business, type Lang, type Settings } from "./types";

const scrypt = promisify(scryptCallback) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
export const SESSION_DAYS = 30;
const DEMO_HOURS = 24;
const TRIES_BEFORE_PAUSE = 8;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await scrypt(password, salt, 64)).toString("hex")}`;
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  return timingSafeEqual(await scrypt(password, Buffer.from(salt, "hex"), expected.length), expected);
}

/** An email or phone number, written one way. 0712 345 678 and +254712345678 are the same login. */
export function normalizeLogin(input: string): string {
  const text = input.trim().toLowerCase();
  if (text.includes("@")) return text;
  const digits = text.replace(/\D/g, "");
  return digits.length === 10 && digits.startsWith("0") ? `254${digits.slice(1)}` : digits;
}

const toBusiness = (r: Row): Business => ({
  id: r.id as string,
  name: r.name as string,
  ownerName: r.owner_name as string,
  isDemo: r.is_demo as boolean,
  currency: r.currency as string,
  timezone: r.timezone as string,
  settings: { ...defaultSettings, ...(r.settings as Partial<Settings>) },
});

export async function signUp(
  db: Queryable,
  input: { shop: string; owner: string; login: string; password: string; settings: Partial<Settings> },
): Promise<Business | "taken"> {
  const rows = await db.query(
    `insert into businesses (name, owner_name, login, password_hash, settings) values ($1, $2, $3, $4, $5::jsonb)
     on conflict (login) do nothing returning *`,
    [input.shop, input.owner, normalizeLogin(input.login), await hashPassword(input.password), JSON.stringify(input.settings)],
  );
  return rows[0] ? toBusiness(rows[0]) : "taken";
}

/** Matches no password. Has the same shape as a real hash, so checking it takes as long. */
const DECOY_HASH = `${"00".repeat(16)}:${"00".repeat(64)}`;

export async function logIn(db: Queryable, login: string, password: string): Promise<Business | "wrong" | "paused"> {
  const [row] = await db.query("select *, locked_until > now() as paused from businesses where login = $1 and not is_demo", [
    normalizeLogin(login),
  ]);
  if (!row) {
    // Takes as long as a real check, so timing does not reveal which logins exist.
    await passwordMatches(password, DECOY_HASH);
    return "wrong";
  }
  if (row.paused) return "paused";
  if (!(await passwordMatches(password, row.password_hash as string))) {
    await db.query(
      `update businesses set failed_logins = case when failed_logins + 1 >= $2 then 0 else failed_logins + 1 end,
         locked_until = case when failed_logins + 1 >= $2 then now() + interval '5 minutes' else locked_until end
       where id = $1`,
      [row.id, TRIES_BEFORE_PAUSE],
    );
    return "wrong";
  }
  await db.query("update businesses set failed_logins = 0, locked_until = null where id = $1", [row.id]);
  return toBusiness(row);
}

/** A private practice shop with sample goods. Each visitor gets their own, and it is deleted after a day. */
export async function openDemo(db: Database, language: Lang): Promise<Business> {
  await db.query(`delete from businesses where is_demo and created_at < now() - interval '${DEMO_HOURS} hours'`);
  return db.transaction(async (tx) => {
    const [row] = await tx.query(
      `insert into businesses (name, owner_name, login, password_hash, is_demo, settings)
       values ($1, 'Amina', $2, '', true, $3::jsonb) returning *`,
      [language === "sw" ? "Duka la Amina" : "Amina's Shop", `demo-${randomBytes(12).toString("hex")}`, JSON.stringify({ language })],
    );
    const business = toBusiness(row!);
    await seedDemo(tx, business);
    return business;
  });
}

export async function startSession(db: Queryable, businessId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.query("delete from sessions where expires_at < now()");
  await db.query(
    `insert into sessions (token_hash, business_id, expires_at) values ($1, $2, now() + interval '${SESSION_DAYS} days')`,
    [hashToken(token), businessId],
  );
  return token;
}

export async function businessForToken(db: Queryable, token: string): Promise<Business | null> {
  const [row] = await db.query(
    "select b.* from sessions s join businesses b on b.id = s.business_id where s.token_hash = $1 and s.expires_at > now()",
    [hashToken(token)],
  );
  return row ? toBusiness(row) : null;
}

export async function endSession(db: Queryable, token: string): Promise<void> {
  await db.query("delete from sessions where token_hash = $1", [hashToken(token)]);
}

export async function businessByLogin(db: Queryable, login: string): Promise<Business | null> {
  const [row] = await db.query("select * from businesses where login = $1 and not is_demo", [normalizeLogin(login)]);
  return row ? toBusiness(row) : null;
}

export async function saveSettings(db: Queryable, businessId: string, settings: Settings): Promise<void> {
  await db.query("update businesses set settings = $2::jsonb where id = $1", [businessId, JSON.stringify(settings)]);
}
