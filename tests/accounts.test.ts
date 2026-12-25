import { afterAll, beforeAll, expect, it } from "vitest";
import {
  businessForToken, changePassword, deleteShop, logIn, makeRecoveryCode, openDemo, resetPassword, startSession,
} from "@/lib/accounts";
import type { Database } from "@/lib/db";
import { customerNamed, recordDebt } from "@/lib/debts";
import { exportRecords } from "@/lib/export";
import { testDb, testShop } from "./helpers";

let db: Database;
beforeAll(async () => { db = await testDb(); });
afterAll(() => db.close());

const loginOf = async (id: string) => (await db.query<{ login: string }>("select login from businesses where id = $1", [id]))[0]!.login;

it("lets an owner back in with a recovery code, once, and signs out every device", async () => {
  const shop = await testShop(db);
  const login = await loginOf(shop.id);
  expect(shop.hasRecovery).toBe(false);
  // A shop without a code cannot be opened by leaving the code empty.
  expect(await resetPassword(db, login, "", "a brand new one")).toBe("wrong");
  const old = await makeRecoveryCode(db, shop.id);
  const code = await makeRecoveryCode(db, shop.id);
  expect(code).toMatch(/^\d{4} \d{4} \d{4}$/);
  const token = await startSession(db, shop.id);
  expect((await businessForToken(db, token))!.hasRecovery).toBe(true);
  expect(await resetPassword(db, login, old, "a brand new one")).toBe("wrong");
  expect(await resetPassword(db, login, code.replaceAll(" ", "-"), "a brand new one")).toMatchObject({ id: shop.id, hasRecovery: false });
  expect(await businessForToken(db, token)).toBeNull();
  expect(await logIn(db, login, "a long password")).toBe("wrong");
  expect(await logIn(db, login, "a brand new one")).toMatchObject({ id: shop.id });
  expect(await resetPassword(db, login, code, "another one")).toBe("wrong");
});

it("pauses after many wrong recovery codes", async () => {
  const shop = await testShop(db);
  const login = await loginOf(shop.id);
  const code = await makeRecoveryCode(db, shop.id);
  for (let i = 0; i < 8; i++) expect(await resetPassword(db, login, "000000000000", "a brand new one")).toBe("wrong");
  expect(await resetPassword(db, login, code, "a brand new one")).toBe("paused");
  expect(await logIn(db, login, "a long password")).toBe("paused");
});

it("changes a password or deletes a shop only with the current password", async () => {
  const [shop, other] = [await testShop(db), await testShop(db)];
  const login = await loginOf(shop.id);
  expect(await changePassword(db, shop.id, "a guess", "a brand new one")).toBe(false);
  expect(await changePassword(db, shop.id, "a long password", "a brand new one")).toBe(true);
  expect(await deleteShop(db, shop.id, "a long password")).toBe(false);
  expect(await deleteShop(db, shop.id, "a brand new one")).toBe(true);
  expect(await logIn(db, login, "a brand new one")).toBe("wrong");
  for (const table of ["products", "sessions", "customers", "transactions", "actions", "messages"]) {
    expect(await db.query(`select 1 from ${table} where business_id = $1`, [shop.id])).toEqual([]);
  }
  expect(await db.query("select 1 from businesses where id = $1", [other.id])).toHaveLength(1);
  const demo = await openDemo(db, "en");
  expect(await deleteShop(db, demo.id, "")).toBe(false);
});

it("exports records that a spreadsheet can open safely", async () => {
  const shop = await testShop(db);
  const id = await customerNamed(db, shop.id, '=HYPERLINK("http://x")');
  await recordDebt(db, shop.id, id, 12050, "bread, milk");
  const history = await exportRecords(db, shop, "history");
  expect(history.startsWith("\uFEFFDate,Entry,")).toBe(true);
  expect(history).toMatch(/\r\n\d{4}-\d{2}-\d{2} \d{2}:\d{2},Debt,"'=HYPERLINK\(""http:\/\/x""\)","bread, milk",120.5,\r\n/);
  expect(await exportRecords(db, shop, "debts")).toContain(",120.5,");
  expect(await exportRecords(db, shop, "stock")).toContain("Sugar,packet,160,");
});
