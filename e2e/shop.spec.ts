import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoSidewaysScrolling, fakeSpeech, openPracticeShop } from "./helpers";

const hear = (page: Page, text: string) => page.evaluate((t) => (window as any).hear(t), text);
const listening = (page: Page) => page.evaluate(() => (window as any).listening);

test("records a sale by voice, including the spoken yes", async ({ page }) => {
  await fakeSpeech(page);
  await openPracticeShop(page);
  const reply = page.getByRole("region", { name: "Reply" });
  await page.getByRole("button", { name: "Press and speak" }).click();
  await hear(page, "I have sold three packets of sugar and two litres of cooking oil");
  await expect(reply).toContainText("The total is KES 1,120. Shall I save it?");
  // The app listens for the answer without another press.
  await expect.poll(() => listening(page)).toBe(2);
  await hear(page, "yes");
  await expect(reply).toContainText("Your sale has been recorded.");
  expect((await page.evaluate(() => (window as any).spoken)).join(" ")).toContain("Your sale has been recorded.");

  await page.getByRole("button", { name: "How much have I sold today?" }).click();
  await expect(reply).toContainText("KES 5,620");
  await page.getByLabel("Or type it").fill("How many packets of sugar do I have remaining?");
  await page.keyboard.press("Enter");
  await expect(reply).toContainText("You have 17 packets of Sugar remaining.");
});

test("says it will listen after a question, and lets the owner answer sooner", async ({ page }) => {
  await fakeSpeech(page);
  await openPracticeShop(page);
  await page.evaluate(() => { (window as any).holdVoice = true; });
  const reply = page.getByRole("region", { name: "Reply" });
  const yellow = page.getByRole("button", { name: "Press and speak" });
  const wait = page.getByText("Wait, I will listen when I finish speaking.");
  const finish = () => page.evaluate(() => (window as any).finishSpeaking());

  await yellow.click();
  await hear(page, "sold two sugar");
  // The screen has the whole question, the voice a shorter one.
  await expect(reply).toContainText("You sold 2 packets of Sugar. The total is KES 320. Shall I save it?");
  expect((await page.evaluate(() => (window as any).spoken)).slice(-2).join(" ")).toBe("2 Sugar, KES 320. Save it?");
  await expect(wait).toBeVisible();
  expect(await listening(page)).toBe(1);
  await expectAccessible(page);

  // Left alone, it listens once the voice is done.
  await finish();
  await expect.poll(() => listening(page)).toBe(2);
  await expect(wait).toBeHidden();
  await hear(page, "no");
  await expect(reply).toContainText("Nothing was changed");
  await expect(wait).toBeHidden();
  await finish();

  // The yellow button cuts the question short.
  await yellow.click();
  await hear(page, "sold two sugar");
  await expect(wait).toBeVisible();
  const before = await page.evaluate(() => [(window as any).listening, (window as any).cancelled]);
  await yellow.click();
  await expect(wait).toBeHidden();
  expect(await listening(page)).toBe(before[0] + 1);
  expect(await page.evaluate(() => (window as any).cancelled)).toBeGreaterThan(before[1]);
  // The voice that was cut short must not start listening a second time.
  await finish();
  expect(await listening(page)).toBe(before[0] + 1);
  await hear(page, "yes");
  await expect(reply).toContainText("Your sale has been recorded.");

  // Asked to say it again, it reads everything that is on the screen.
  await page.getByLabel("Or type it").fill("sold two sugar");
  await page.keyboard.press("Enter");
  await expect(reply).toContainText("Shall I save it?");
  await expect(wait).toBeHidden();
  await finish();
  await page.getByRole("button", { name: "Say it again" }).click();
  await expect.poll(() => page.evaluate(() => (window as any).spoken.slice(-3).join(" ")))
    .toBe("You sold 2 packets of Sugar. The total is KES 320. Shall I save it?");
});

test("works in Kiswahili from the first page", async ({ page }) => {
  await fakeSpeech(page);
  await openPracticeShop(page, "sw");
  await expect(page.locator("html")).toHaveAttribute("lang", "sw");
  await page.getByRole("button", { name: "Bonyeza uongee" }).click();
  await hear(page, "nimeuza pakiti tatu za sukari");
  await page.getByRole("button", { name: "Ndiyo" }).click();
  await expect(page.getByRole("region", { name: "Jibu" })).toContainText("Mauzo yamehifadhiwa.");
  await expectAccessible(page);
});

test("on a phone, the answer buttons and the menu are in reach without scrolling", async ({ page }) => {
  await openPracticeShop(page);
  const menu = page.getByRole("navigation", { name: "Main menu" });
  await expect(menu.getByRole("link", { name: "Messages 2 waiting" })).toBeVisible();
  await page.getByLabel("Or type it").fill("sold 3 sugar and 2 cooking oil");
  await page.keyboard.press("Enter");
  const yes = page.getByRole("button", { name: "Yes", exact: true });
  await expect(yes).toBeVisible();
  // Compared without Playwright's own scrolling, which would hide the problem.
  await expect.poll(async () => {
    const [button, speak, bar] = [await yes.boundingBox(), await page.getByRole("button", { name: "Press and speak" }).boundingBox(), await menu.boundingBox()];
    return button!.y >= 0 && button!.y + button!.height <= speak!.y && speak!.y + speak!.height <= bar!.y + 1;
  }).toBe(true);
  await expect(page.getByLabel("Or type it")).toBeFocused();
});

test("a new owner sets up the shop by speaking", async ({ page }) => {
  await fakeSpeech(page);
  await page.goto("/signup");
  await page.getByLabel("Shop name").fill("Njeri Shop");
  await page.getByLabel("Your name").fill("Njeri");
  await page.getByLabel("Phone number or email").fill(`${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("three plain words");
  await page.getByRole("button", { name: "Create shop" }).click();
  await page.waitForURL("**/app");
  await expectAccessible(page);
  const reply = page.getByRole("region", { name: "Reply" });
  await page.getByRole("button", { name: "Set up by speaking" }).click();
  // One press starts it. After that the app listens for each answer by itself.
  const turns: [string, string][] = [
    ["What do you sell?", "sugar and bread"],
    ["How much is Sugar?", "160 shillings per packet"],
    ["How many packets of Sugar", "twenty"],
    ["Shall I save it?", "yes"],
    ["How much is Bread?", "skip"],
    ["What else do you sell?", "finished"],
  ];
  for (const [index, [question, said]] of turns.entries()) {
    await expect(reply).toContainText(question);
    await expect.poll(() => listening(page)).toBe(index + 1);
    await hear(page, said);
  }
  await expect(reply).toContainText("Your shop is ready, with 1 product.");
});

test("the yellow button works on other pages, and the page updates", async ({ page }) => {
  await fakeSpeech(page);
  await openPracticeShop(page);
  const speak = page.getByRole("button", { name: "Press and speak" });
  const end = async () => { const box = await speak.boundingBox(); return Math.round(box!.y + box!.height); };
  const onTalk = await end();
  await page.getByRole("link", { name: "Stock", exact: true }).click();
  await page.waitForURL("**/app/stock");
  await expect.poll(end).toBe(onTalk);
  await expect(speak).toHaveCSS("background-color", "rgb(255, 198, 26)");

  const soap = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Soap" }) });
  await expect(soap).toContainText("3 bars");
  await soap.getByRole("button", { name: /^Sold ?: Soap$/ }).click();
  const dock = page.getByRole("region", { name: "Talk to your shop" });
  await expect(dock).toContainText("How many bars of Soap?");
  await expectAccessible(page);
  await dock.getByRole("button", { name: "1", exact: true }).click();
  await dock.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(dock).toContainText("Your sale has been recorded.");
  await expect(soap).toContainText("2 bars");
  await page.keyboard.press("Escape");
  await expect(dock.getByRole("button", { name: "Close" })).toHaveCount(0);
  await expect(speak).toBeFocused();

  await speak.click();
  await hear(page, "What is running low?");
  await expect(dock).toContainText("You need to restock");
  // The conversation goes along to the Talk page.
  await page.getByRole("link", { name: "Talk", exact: true }).click();
  await expect(page.getByRole("region", { name: "Reply" })).toContainText("You need to restock");
});

test("the day at a glance leads to each page and can be heard", async ({ page }) => {
  await openPracticeShop(page);
  await expect(page.getByRole("link", { name: /^Sold today/ })).toContainText("KES 4,500");
  const today = page.getByRole("region", { name: "Today" });
  await expect(today.getByRole("listitem").filter({ hasText: "Soap" })).toContainText("3 bars");
  // Seven days, the last of them today, each with its amount as text.
  const days = today.getByRole("list", { name: "The last 7 days" }).getByRole("listitem");
  await expect(days).toHaveCount(7);
  await expect(days.last()).toHaveText(/^Today: KES 4,500$/);
  await page.getByRole("button", { name: "Hear how today is going" }).click();
  await expect(page.getByRole("region", { name: "Reply" })).toContainText("2 customers are waiting for an answer.");
  await page.getByRole("link", { name: /^Customers waiting/ }).click();
  await page.waitForURL("**/app/messages");
});

test("the speak button on the first page works without a shop", async ({ page }) => {
  await fakeSpeech(page);
  const calls: string[] = [];
  page.on("request", (request) => { if (request.method() === "POST") calls.push(request.url()); });
  await page.goto("/");
  await page.getByRole("button", { name: "Press and speak" }).click();
  await hear(page, "I sold three packets of sugar");
  const trial = page.getByRole("region", { name: "Your trial" });
  await expect(trial).toContainText("The total is KES 480. Shall I save it?");
  // It listens for the answer without another press, as in the app.
  await expect.poll(() => listening(page)).toBe(2);
  await expectAccessible(page);
  await trial.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(trial).toContainText("In your own shop, this is now saved.");
  await trial.getByLabel("Or type it").fill("How many packets of sugar are left?");
  await page.keyboard.press("Enter");
  await expect(trial).toContainText("You have 17 packets of Sugar remaining.");
  expect(calls).toEqual([]);
});

test("a returning owner can sign in from the first page without opening the menu", async ({ page }) => {
  await page.goto("/?lang=sw");
  const signIn = page.getByRole("main").getByRole("link", { name: "Ingia" });
  await expect(signIn).toBeInViewport({ ratio: 1 });
  await signIn.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ingia kwenye duka lako");
});

test("the public pages can be reached from the menu, found and shared", async ({ page, request }) => {
  await page.goto("/?lang=sw");
  await page.getByRole("button", { name: "Menyu" }).click();
  await page.getByRole("link", { name: "Maswali" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Maswali yanayoulizwa");
  await expect(page).toHaveTitle("Maswali yanayoulizwa | SautiBiz");
  await page.getByRole("link", { name: "Faragha" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Faragha");
  await page.getByRole("link", { name: "Mawasiliano" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mawasiliano");
  const email = page.getByRole("main").getByRole("link");
  await expect(email).toHaveAttribute("href", `mailto:${await email.innerText()}`);
  const picture = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect((await request.get(new URL(picture!).pathname)).headers()["content-type"]).toBe("image/png");
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/privacy?lang=sw");
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /app");
  for (const icon of (await (await request.get("/manifest.webmanifest")).json()).icons) expect((await request.get(icon.src)).ok()).toBe(true);
  expect((await page.goto("/nothing-here"))!.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page does not exist");
  await expectAccessible(page);
});

test("the highest contrast colours use plain drawings in place of 3D pictures", async ({ page }) => {
  await openPracticeShop(page);
  const mic = page.getByRole("button", { name: "Press and speak" }).locator(".mic");
  await expect(mic.locator("img")).toBeVisible();
  // The picture really loaded.
  expect(await mic.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.evaluate(() => { document.documentElement.dataset.theme = "contrast"; });
  await expect(mic.locator("img")).toBeHidden();
  await expect(mic.locator("svg")).toBeVisible();
});

test("the pages before sign in work in Kiswahili", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Kiswahili", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Duka lako linasikiliza.");
  await expectAccessible(page);
  await page.getByRole("link", { name: "Fungua duka lako" }).first().click();
  await page.getByRole("button", { name: "Fungua duka" }).click();
  await expect(page.getByText("Weka jina la duka lako")).toBeVisible();
  await expect(page.getByLabel("Kiswahili")).toBeChecked();
  await expectAccessible(page);
  await page.getByRole("link", { name: "Ingia" }).last().click();
  await expect(page.getByRole("heading", { name: "Ingia kwenye duka lako" })).toBeVisible();
});

test("a new owner signs up, adds a product and undoes a sale", async ({ page }) => {
  await page.goto("/signup");
  await page.getByRole("button", { name: "Create shop" }).click();
  await expect(page.getByLabel("Shop name")).toBeFocused();
  await expectAccessible(page);
  await page.getByLabel("Shop name").fill("Otieno Traders");
  await page.getByLabel("Your name").fill("Otieno");
  await page.getByLabel("Phone number or email").fill(`07${String(Date.now()).slice(-8)}`);
  await page.getByLabel("Password").fill("three plain words");
  await page.getByLabel("I use a screen reader").check();
  await page.getByRole("button", { name: "Create shop" }).click();
  await page.waitForURL("**/app");
  await expect(page.getByRole("heading", { name: "Set up your shop" })).toBeVisible();
  await page.getByRole("link", { name: "Type the products instead" }).click();
  await page.getByLabel("Product name").fill("Soap");
  await page.getByLabel("Selling price").fill("abc");
  await page.getByLabel("In stock").fill("10");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Enter selling price as a number")).toBeVisible();
  await expect(page.getByLabel("Product name")).toHaveValue("Soap");
  await page.getByLabel("Selling price").fill("50");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Soap" })).toBeVisible();

  await page.getByRole("link", { name: "Talk", exact: true }).click();
  // Replies are announced to the screen reader instead of being spoken twice.
  await expect(page.locator(".reply")).toHaveAttribute("aria-live", "polite");
  await page.getByLabel("Or type it").fill("sold 2 soap");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(page.locator(".reply")).toContainText("recorded");
  await page.getByRole("link", { name: "History" }).click();
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: /^Undo: Sale/ }).click();
  await expect(page.getByText("Undone", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Stock", exact: true }).click();
  await expect(page.getByText("10 pieces")).toBeVisible();
});

test("answers customers and follows the automatic reply setting", async ({ page }) => {
  await openPracticeShop(page);
  await page.getByRole("link", { name: /^Messages/ }).click();
  await page.getByRole("button", { name: "Send reply" }).first().click();
  await expect(page.getByText(/^You replied: Hello! Yes, we have Cooking oil/)).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("Answer routine customer questions for me").check();
  await page.getByLabel("Highest contrast").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "contrast");
  await expect(page.getByLabel("Highest contrast")).toBeChecked();
  await page.getByRole("link", { name: /^Messages/ }).click();
  await page.getByLabel("Customer's question").fill("How much is rice?");
  await page.getByRole("button", { name: "Receive this message" }).click();
  await expect(page.getByText(/^Answered automatically: .*Rice at KES 180/)).toBeVisible();
});

test("writes down a debt by voice and takes a payment by touch", async ({ page }) => {
  await fakeSpeech(page);
  await openPracticeShop(page);
  await page.getByRole("link", { name: "Debts", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Mama Njeri", "Otieno"]);
  await page.getByRole("button", { name: "Press and speak" }).click();
  await hear(page, "Mary took two packets of sugar on credit");
  const dock = page.getByRole("region", { name: "Talk to your shop" });
  await expect(dock).toContainText("Mary is a new name in your debt book.");
  await expect.poll(() => listening(page)).toBe(2);
  await hear(page, "yes");
  const mary = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Mary", exact: true }) });
  await expect(mary).toContainText("KES 320");
  await page.keyboard.press("Escape");
  await mary.getByText("Mary has paid").click();
  await mary.getByLabel("Amount paid").fill("400");
  await mary.getByRole("button", { name: "Save payment" }).click();
  await expect(mary).toContainText("This is more than the customer owes.");
  await expectAccessible(page);
  await mary.getByLabel("Amount paid").fill("120");
  await mary.getByRole("button", { name: "Save payment" }).click();
  await expect(mary).toContainText("KES 200");
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByRole("heading", { name: "Debt paid KES 120" })).toBeVisible();
  await expect(page.getByText("Mary: Sugar, 2 packets")).toBeVisible();
});

test("an owner gets back in with a recovery code, downloads the records and deletes the shop", async ({ page }) => {
  const login = `07${String(Date.now()).slice(-8)}`;
  await page.goto("/signup");
  await page.getByLabel("Shop name").fill("Achieng Shop");
  await page.getByLabel("Your name").fill("Achieng");
  await page.getByLabel("Phone number or email").fill(login);
  await page.getByLabel("Password").fill("three plain words");
  await page.getByRole("button", { name: "Create shop" }).click();
  await page.waitForURL("**/app");
  await page.getByRole("link", { name: "Get a recovery code" }).click();
  const recovery = page.locator("#recovery");
  await recovery.getByLabel("Your password").fill("a wrong guess");
  await recovery.getByRole("button", { name: "Get a recovery code" }).click();
  await expect(recovery).toContainText("That is not your password.");
  await recovery.getByLabel("Your password").fill("three plain words");
  await recovery.getByRole("button", { name: "Get a recovery code" }).click();
  const shown = recovery.getByText(/Your recovery code is/);
  await expect(shown).toBeVisible();
  const code = /\d{4} \d{4} \d{4}/.exec(await shown.innerText())![0];
  await expectAccessible(page);
  await expect(page.getByRole("link", { name: "Get a recovery code" })).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your duka is listening.");

  await page.goto("/login");
  await page.getByRole("link", { name: "Set a new password" }).click();
  // The sign in page has a phone number field as well.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Set a new password");
  await page.getByLabel("Phone number or email").fill(login);
  await page.getByLabel("Recovery code").fill("0000 0000 0000");
  await page.getByLabel("New password").fill("four other plain words");
  await page.getByRole("button", { name: "Save the new password" }).click();
  await expect(page.getByText("That login and recovery code do not match.")).toBeVisible();
  await page.getByLabel("Recovery code").fill(code);
  await page.getByLabel("New password").fill("four other plain words");
  await page.getByRole("button", { name: "Save the new password" }).click();
  await page.waitForURL("**/app");

  await page.goto("/app/settings");
  const download = page.waitForEvent("download");
  await page.getByRole("main").getByRole("link", { name: "History" }).click();
  expect((await download).suggestedFilename()).toBe("sautibiz-history.csv");
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("main").getByLabel("Your password", { exact: true }).last().fill("four other plain words");
  await page.getByRole("button", { name: "Delete this shop" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your duka is listening.");
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login$/);
});

test("installs from the first page, or explains how", async ({ page }) => {
  await fakeSpeech(page);
  await page.goto("/?lang=sw");
  const install = page.locator(".install");
  await expect(install.getByRole("listitem")).toHaveCount(3);
  await install.getByRole("button", { name: "Sikiliza hatua hizi" }).click();
  await expect.poll(() => page.evaluate(() => (window as any).spoken.join(" "))).toContain("Fungua menyu ya Chrome");

  // Chrome makes this offer only to real visitors, so the test makes it. The first one is turned down.
  const offer = (outcome: string) => page.evaluate((o) => {
    window.dispatchEvent(Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: async () => ({ outcome: o }) }));
  }, outcome);
  const button = install.getByRole("button", { name: "Sakinisha SautiBiz" });
  await offer("dismissed");
  await button.click();
  await expect(install.getByRole("listitem")).toHaveCount(3);
  await offer("accepted");
  await button.click();
  await expect(install.getByRole("status")).toHaveText("SautiBiz inawekwa kwenye skrini yako ya mwanzo.");
  await expect(button).toHaveCount(0);
  await expectAccessible(page);
});

test("without internet it says that nothing was saved, and comes back by itself", async ({ page, context }) => {
  await openPracticeShop(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((done) => navigator.serviceWorker.addEventListener("controllerchange", done));
  });
  await context.setOffline(true);
  await expect(page.getByText("No internet. Nothing new can be saved")).toBeVisible();
  await page.getByLabel("Or type it").fill("sold 3 sugar");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Reply" })).toContainText("There is no internet, so nothing was saved.");
  // The picture was fetched while there was still internet.
  await expect.poll(() => page.locator(".reply img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expectAccessible(page);

  await page.getByRole("link", { name: "Stock", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("There is no internet");
  await expect(page.getByRole("heading", { name: "Hakuna intaneti" })).toBeVisible();
  await expectAccessible(page);
  await context.setOffline(false);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Stock");
  await page.goto("/app/history");
  await expect(page.getByText("Sugar, 3 packets")).toHaveCount(0);

  // Even when the phone never says that it is connected again, the page keeps checking.
  await page.goto("/offline.html");
  await page.waitForURL("**/app");
});

test("the way out of the practice shop is on every page", async ({ page }) => {
  await openPracticeShop(page);
  for (const path of ["/stock", ""]) {
    await page.goto(`/app${path}`);
    await expect(page.getByText("Practice shop, not yours.")).toBeInViewport();
    await expect(page.getByRole("button", { name: "Leave", exact: true })).toBeInViewport();
  }
  await page.getByRole("button", { name: "Leave", exact: true }).click();
  await page.waitForURL("**/");
  await expect(page.getByRole("link", { name: "Create your shop" }).first()).toBeVisible();
  await page.goto("/app");
  await expect(page).not.toHaveURL(/app$/);
});

test("private pages and the assistant need a signed-in owner", async ({ page, request }) => {
  await page.goto("/app/reports");
  await expect(page).toHaveURL(/\/login$/);
  expect((await request.post("/api/assistant", { data: { text: "report" } })).status()).toBe(401);
  expect((await request.get("/api/records?what=history")).status()).toBe(401);
  const policy = (await request.get("/")).headers()["content-security-policy"];
  expect(policy).toContain("frame-ancestors 'none'");
  expect((await request.post("/api/whatsapp/webhook", { data: {} })).status()).toBe(503);
});

for (const [theme, size] of [["Light", "Normal"], ["Dark", "Large"], ["Highest contrast", "Largest"]] as const) {
  test(`every page meets WCAG 2.2 AA checks: ${theme}, ${size} text`, async ({ page }) => {
    // Sixteen pages are checked in full, which takes a busy computer more than the usual half minute.
    test.setTimeout(120_000);
    // A small phone, where long words and wide tables show first.
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/");
    await expectAccessible(page);
    for (const path of ["/login", "/reset", "/questions", "/about", "/privacy?lang=sw", "/contact"]) {
      await page.goto(path);
      await expectAccessible(page);
    }
    await openPracticeShop(page);
    await page.goto("/app/settings");
    await page.getByRole("group", { name: "Text size" }).getByLabel(size, { exact: true }).check();
    await page.getByLabel(theme, { exact: true }).check();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();
    for (const path of ["", "/stock", "/debts", "/reports", "/messages", "/history", "/settings"]) {
      await page.goto(`/app${path}`);
      for (const summary of (await page.locator("summary").all()).slice(0, 2)) await summary.click();
      await expectAccessible(page);
      await expectNoSidewaysScrolling(page);
    }
    // The public pages follow the same settings.
    for (const path of ["/about", "/questions"]) {
      await page.goto(path);
      await expectAccessible(page);
      await expectNoSidewaysScrolling(page);
    }
  });
}
