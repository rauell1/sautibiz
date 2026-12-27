import { spawn, type ChildProcess } from "node:child_process";
import { rm } from "node:fs/promises";
import { createServer, type Socket } from "node:net";
import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoSidewaysScrolling } from "./helpers";

/*
 * Uses a server of its own and really stops it, because a browser that only
 * pretends to be offline can still let the service worker through.
 */
const PORT = 3101;
const SITE = `http://localhost:${PORT}`;
const DATA = ".data/e2e-offline";
let server: ChildProcess | undefined;

async function startServer() {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    env: { ...process.env, DATA_DIR: DATA, INSECURE_COOKIES: "true", DATABASE_URL: "", ANTHROPIC_API_KEY: "" }, stdio: "ignore",
  });
  await expect.poll(() => fetch(`${SITE}/api/health`).then((r) => r.ok, () => false), { timeout: 40_000 }).toBe(true);
}
async function stopServer() {
  const old = server;
  server = undefined;
  if (!old) return;
  const over = new Promise((resolve) => old.once("exit", resolve));
  old.kill();
  await over;
}

test.describe.configure({ mode: "serial", timeout: 120_000 });
test.beforeAll(async () => {
  test.setTimeout(60_000);
  await rm(DATA, { recursive: true, force: true });
  await startServer();
});
test.afterAll(stopServer);

/** Stands in for the Android app: keeps what the page tells it, and lets a test speak. */
async function fakePhone(page: Page, screenReader = false) {
  await page.addInitScript((screenReader) => {
    const w = window as any;
    w.screenReader = screenReader;
    w.told = [];
    w.SautiBizPhone = {
      onmessage: null,
      postMessage(text: string) {
        const m = JSON.parse(text);
        w.told.push(m);
        const answer = (reply: object) => setTimeout(() => w.SautiBizPhone.onmessage?.({ data: JSON.stringify(reply) }), 5);
        if (m.type === "open") answer({ type: "app", version: "9.9.9", voices: { en: true, sw: false }, canAddButton: true, update: null, screenReader: w.screenReader });
        if (m.type === "speak") answer({ type: "spoken", id: m.id });
      },
    };
    w.hear = (...guesses: string[]) => {
      const { id } = w.told.findLast((m: any) => m.type === "listen");
      w.SautiBizPhone.onmessage({ data: JSON.stringify({ type: "heard", id, guesses }) });
    };
  }, screenReader);
}
const told = (page: Page, type: string) => page.evaluate((t) => (window as any).told.filter((m: any) => m.type === t), type);
const reply = (page: Page) => page.getByRole("region", { name: "Reply" });
const say = async (page: Page, text: string) => {
  await page.getByLabel("Or type it").fill(text);
  await page.keyboard.press("Enter");
};
/** Both workers are in place: the one every browser gets, and the one with the shop. Neither removed the other's copy. */
const ready = (page: Page) => expect.poll(() => page.evaluate(async () => {
  const active = (await navigator.serviceWorker.getRegistrations()).filter((r) => r.active).map((r) => new URL(r.scope).pathname).sort();
  return [active, (await caches.keys()).map((name) => name.split("-")[0]).sort()];
}), { timeout: 30_000 }).toEqual([["/", "/app"], ["offline", "shop"]]);

async function openShop(page: Page, screenReader = false) {
  await fakePhone(page, screenReader);
  await page.goto(`${SITE}/`);
  await page.getByRole("button", { name: "Try a practice shop" }).first().click();
  await page.waitForURL("**/app");
  await ready(page);
  await expect.poll(async () => (await told(page, "low")).length).toBeGreaterThan(0);
}

test("sells without internet, and sends it once when the internet is back", async ({ page }) => {
  await openShop(page);
  await stopServer();

  // The sentence that finds the connection gone is not lost: it continues in the shop on the phone.
  await say(page, "sold 3 sugar and 2 cooking oil");
  await expect(reply(page)).toContainText("The total is KES 1,120. Shall I save it?", { timeout: 30_000 });
  await expect(page.getByText("No internet.")).toBeVisible();
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(reply(page)).toContainText("Kept on this phone, waiting to be sent. You sold");
  await expect(page.getByText("Waiting to send: 1")).toBeVisible();
  await expect(page.getByText("KES 5,620").first()).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScrolling(page);

  // By voice: the guess that names the shop's own goods wins, and the app is told to work offline.
  await page.getByRole("button", { name: "Press and speak" }).click();
  expect((await told(page, "listen")).at(-1)).toMatchObject({ offline: true, hints: expect.arrayContaining(["Sugar"]) });
  await page.evaluate(() => (window as any).hear("Mary took two packets of shoulder on credit", "Mary took two packets of sugar on credit"));
  await expect(reply(page)).toContainText("Mary takes 2 packets of Sugar on credit");
  await page.evaluate(() => (window as any).hear("yes"));
  await expect(page.getByText("Waiting to send: 2")).toBeVisible();

  const menu = page.getByRole("navigation", { name: "Main menu" });
  for (const [name, text] of [["Stock", "15 packets"], ["Debts", "Mary"], ["History", "Waiting to send"]] as const) {
    await menu.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.getByText(text).first()).toBeVisible();
    await expectAccessible(page);
    await expectNoSidewaysScrolling(page);
  }
  // Closed and opened again without internet: everything is still there.
  await page.reload();
  await expect(page.getByText("Waiting to send: 2")).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await told(page, "queue")).at(-1)?.changes.length).toBe(2);

  await startServer();
  await expect(page.getByText("No internet.")).toBeHidden({ timeout: 40_000 });
  await expect(page.getByRole("heading", { level: 3, name: "Sale on credit KES 320" })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 3, name: "Sale KES 1,120" })).toHaveCount(1);
  await expect.poll(async () => (await told(page, "queue")).at(-1)?.changes.length).toBe(0);
});

test("a yes that was lost with the connection is saved once", async ({ page }) => {
  await openShop(page);
  await say(page, "sold 3 sugar");
  await expect(reply(page)).toContainText("Shall I save it?");
  // The server saves it, but its answer never arrives.
  await page.route("**/api/assistant", async (route) => {
    await route.fetch().catch(() => {});
    await route.abort();
  });
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(reply(page)).toContainText("I cannot tell whether that was saved");
  await page.unroute("**/api/assistant");
  await expect.poll(async () => (await told(page, "queue")).at(-1)?.changes.length).toBe(0);
  await page.getByRole("navigation", { name: "Main menu" }).getByRole("link", { name: "History" }).click();
  await expect(page.getByRole("heading", { level: 3, name: "Sale KES 480" })).toHaveCount(1);
});

test("tells the owner to count when an offline sale was more than the stock", async ({ page }) => {
  await openShop(page);
  await stopServer();
  await page.reload();
  await expect(page.getByText("No internet.")).toBeVisible({ timeout: 30_000 });
  await say(page, "sold 20 sugar");
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(page.getByText("Waiting to send: 1. Open SautiBiz when you have internet to send them.")).toBeVisible();
  await startServer();
  // Meanwhile somebody else sells from the same shelf.
  const sold = await page.request.post(`${SITE}/api/assistant`, { data: { text: "sold 5 sugar" } });
  await page.request.post(`${SITE}/api/assistant`, { data: { text: "yes", actionId: (await sold.json()).confirmId } });
  await expect(page.getByText("More Sugar was sold than your records had")).toBeVisible({ timeout: 40_000 });
  await expectAccessible(page);
  await page.getByRole("button", { name: "I have checked" }).click();
  await page.getByRole("navigation", { name: "Main menu" }).getByRole("link", { name: "Stock" }).click();
  await expect(page.getByText("Please count")).toBeVisible();
});

test("signing out removes the copy of the shop", async ({ page }) => {
  await openShop(page);
  await page.goto(`${SITE}/app/settings`);
  await expect(page.getByText("Version 9.9.9")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your duka is listening." })).toBeVisible();
  await expect.poll(async () => (await told(page, "closed")).length).toBe(1);
  await stopServer();
  await page.goto(`${SITE}/app`);
  await expect(page.getByRole("alert").filter({ hasText: "Connect to the internet once" })).toBeVisible({ timeout: 30_000 });
  await expectAccessible(page);
  await startServer();
});

test("an ordinary browser keeps no copy", async ({ page }) => {
  await page.goto(`${SITE}/`);
  await page.getByRole("button", { name: "Try a practice shop" }).first().click();
  await page.waitForURL("**/app");
  await expect(page.getByLabel("Or type it")).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  expect(await page.evaluate(async () => (await caches.keys()).filter((name) => !name.startsWith("offline-")))).toEqual([]);
  expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
});

test("stays quiet while TalkBack reads, with and without internet", async ({ page }) => {
  await openShop(page, true);
  const checkQuiet = async (total: string) => {
    await page.getByRole("button", { name: "Press and speak" }).click();
    const listens = (await told(page, "listen")).length;
    await page.evaluate(() => (window as any).hear("sold two sugar"));
    await expect(reply(page)).toContainText(total);
    // TalkBack reads the reply from here. The microphone waits for a press, or it would hear TalkBack.
    await expect(reply(page).locator("[aria-live=polite]")).toContainText(total);
    await page.waitForTimeout(500);
    expect(await told(page, "speak")).toEqual([]);
    expect((await told(page, "listen")).length).toBe(listens);
    await page.getByRole("button", { name: "No", exact: true }).click();
    await expect(reply(page)).toContainText("Cancelled");
  };
  await checkQuiet("KES 320");
  await stopServer();
  await page.reload();
  await expect(page.getByText("No internet.")).toBeVisible({ timeout: 30_000 });
  await checkQuiet("KES 320");
  await startServer();
});

test("every tap does something when the internet is gone, or does not answer", async ({ page }) => {
  await openShop(page);
  await page.goto(`${SITE}/app/settings`);
  await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  await stopServer();
  // The page stays, with what was chosen, and says what it does not know.
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("I cannot tell whether that was saved")).toBeVisible();
  await page.locator(".menu").getByRole("link", { name: "Stock" }).click();
  await expect(page.getByText("No internet.")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expectAccessible(page);

  await startServer();
  await page.goto(`${SITE}/app`);
  await expect(page.getByRole("link", { name: "Reports" })).toBeVisible();
  await stopServer();
  // Takes the call, and never says anything: a phone with a signal but hardly any internet.
  const open = new Set<Socket>();
  const silent = createServer((socket) => { open.add(socket.on("error", () => {})); });
  await new Promise<void>((resolve) => silent.listen(PORT, resolve));
  await page.locator(".menu").getByRole("link", { name: "Stock" }).click();
  await expect(page.getByText("The internet is slow.")).toBeVisible({ timeout: 5_000 });
  await expect(page.getByText("No internet.")).toBeVisible({ timeout: 12_000 });
  await expect(page.getByRole("heading", { name: "Stock", exact: true })).toBeVisible();
  await new Promise((resolve) => {
    silent.close(resolve);
    for (const socket of open) socket.destroy();
  });
  await startServer();
});
