import { createHash, randomBytes, randomInt, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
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
  hasRecovery: Boolean(r.recovery_hash),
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

/** Checks a password or a recovery code. Wrong tries of both count towards the same pause. */
async function checkSecret(
  db: Queryable, login: string, secret: string, column: "password_hash" | "recovery_hash",
): Promise<Row | "wrong" | "paused"> {
  const [row] = await db.query("select *, locked_until > now() as paused from businesses where login = $1 and not is_demo", [
    normalizeLogin(login),
  ]);
  if (!row) {
    // Takes as long as a real check, so timing does not reveal which logins exist.
    await passwordMatches(secret, DECOY_HASH);
    return "wrong";
  }
  if (row.paused) return "paused";
  const stored = row[column] as string | null;
  if (!(await passwordMatches(secret, stored ?? DECOY_HASH)) || !stored) {
    await db.query(
      `update businesses set failed_logins = case when failed_logins + 1 >= $2 then 0 else failed_logins + 1 end,
         locked_until = case when failed_logins + 1 >= $2 then now() + interval '5 minutes' else locked_until end
       where id = $1`,
      [row.id, TRIES_BEFORE_PAUSE],
    );
    return "wrong";
  }
  await db.query("update businesses set failed_logins = 0, locked_until = null where id = $1", [row.id]);
  return row;
}

export async function logIn(db: Queryable, login: string, password: string): Promise<Business | "wrong" | "paused"> {
  const row = await checkSecret(db, login, password, "password_hash");
  return typeof row === "string" ? row : toBusiness(row);
}

const digitsOf = (code: string) => code.replace(/\D/g, "");

/** Makes a new code of twelve digits, which are easy to write down, dictate and hear. The old one stops working. */
export async function makeRecoveryCode(db: Queryable, businessId: string): Promise<string> {
  const code = Array.from({ length: 12 }, () => randomInt(10)).join("");
  await db.query("update businesses set recovery_hash = $2 where id = $1", [businessId, await hashPassword(code)]);
  return code.replace(/(\d{4})(?=\d)/g, "$1 ");
}

/** Sets a new password with a recovery code. The code works once, and every device is signed out. */
export async function resetPassword(db: Database, login: string, code: string, password: string): Promise<Business | "wrong" | "paused"> {
  const row = await checkSecret(db, login, digitsOf(code), "recovery_hash");
  if (typeof row === "string") return row;
  const hash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const [saved] = await tx.query(
      "update businesses set password_hash = $2, recovery_hash = null where id = $1 and recovery_hash = $3 returning *",
      [row.id, hash, row.recovery_hash],
    );
    if (!saved) return "wrong";
    await tx.query("delete from sessions where business_id = $1", [row.id]);
    return toBusiness(saved);
  });
}

export async function checkPassword(db: Queryable, businessId: string, password: string): Promise<boolean> {
  const [row] = await db.query("select password_hash from businesses where id = $1 and not is_demo", [businessId]);
  return Boolean(row) && passwordMatches(password.slice(0, 200), row!.password_hash as string);
}

/** Changes the password and signs out every device. */
export async function changePassword(db: Queryable, businessId: string, current: string, next: string): Promise<boolean> {
  if (!(await checkPassword(db, businessId, current))) return false;
  await db.query("update businesses set password_hash = $2 where id = $1", [businessId, await hashPassword(next)]);
  await db.query("delete from sessions where business_id = $1", [businessId]);
  return true;
}

/** Deletes a shop with everything in it. There is no way back. */
export async function deleteShop(db: Queryable, businessId: string, password: string): Promise<boolean> {
  if (!(await checkPassword(db, businessId, password))) return false;
  await db.query("delete from businesses where id = $1", [businessId]);
  return true;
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
