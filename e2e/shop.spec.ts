import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, fakeSpeech, openPracticeShop } from "./helpers";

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

test("works in Kiswahili from the first page", async ({ page }) => {
  await fakeSpeech(page);
  await openPracticeShop(page, "Jaribu kwa Kiswahili");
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
  await expect(page.getByRole("link", { name: /^Running low/ })).toContainText("Milk and Soap");
  await page.getByRole("button", { name: "Hear how today is going" }).click();
  await expect(page.getByRole("region", { name: "Reply" })).toContainText("2 customers are waiting for an answer.");
  await page.getByRole("link", { name: /^Customers waiting/ }).click();
  await page.waitForURL("**/app/messages");
});

test("the pages before sign in work in Kiswahili", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Kiswahili", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Endesha duka lako kwa kuongea.");
  await expectAccessible(page);
  await page.getByRole("link", { name: "Fungua duka lako" }).click();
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

test("private pages and the assistant need a signed-in owner", async ({ page, request }) => {
  await page.goto("/app/reports");
  await expect(page).toHaveURL(/\/login$/);
  expect((await request.post("/api/assistant", { data: { text: "report" } })).status()).toBe(401);
  expect((await request.post("/api/whatsapp/webhook", { data: {} })).status()).toBe(503);
});

for (const [theme, size] of [["Light", "Normal"], ["Dark", "Large"], ["Highest contrast", "Largest"]] as const) {
  test(`every page meets WCAG 2.2 AA checks: ${theme}, ${size} text`, async ({ page }) => {
    await page.goto("/");
    await expectAccessible(page);
    await page.goto("/login");
    await expectAccessible(page);
    await openPracticeShop(page);
    await page.goto("/app/settings");
    await page.getByRole("group", { name: "Text size" }).getByLabel(size, { exact: true }).check();
    await page.getByLabel(theme, { exact: true }).check();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();
    for (const path of ["", "/stock", "/reports", "/messages", "/history", "/settings"]) {
      await page.goto(`/app${path}`);
      for (const summary of (await page.locator("summary").all()).slice(0, 2)) await summary.click();
      await expectAccessible(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `sideways scrolling on /app${path}`).toBeLessThanOrEqual(0);
    }
  });
}
