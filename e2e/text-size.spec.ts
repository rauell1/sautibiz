import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoSidewaysScrolling, openPracticeShop } from "./helpers";

/* The Android app passes on the phone's own text size. This is a small, low cost phone, less the bars of Android. */
test.use({ viewport: { width: 360, height: 584 } });

/** Texts that are cut off, or that lie over another text or outside the screen. */
const broken = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  const seen: { text: string; box: DOMRect; fixed: boolean; element: Element }[] = [];
  for (const element of document.querySelectorAll("body *")) {
    if (element.closest(".sr, .skip, svg, script") || !(element as HTMLElement).checkVisibility()) continue;
    const text = [...element.childNodes].filter((n) => n.nodeType === 3 && n.textContent!.trim());
    if (!text.length) continue;
    const range = document.createRange();
    // Without the words inside it that only screen readers get.
    range.setStartBefore(text[0]!);
    range.setEndAfter(text.at(-1)!);
    const box = range.getBoundingClientRect();
    const name = text.map((n) => n.textContent!.trim()).join(" ").slice(0, 30);
    if (box.left < -1 || box.right > innerWidth + 1) out.push(`outside the screen: ${name}`);
    const button = element.closest("button, a");
    if (button) {
      // Tight lines leave the box of the letters a little taller than the letters.
      const slack = parseFloat(getComputedStyle(element).fontSize) * 0.15 + 1;
      const around = button.getBoundingClientRect();
      if (getComputedStyle(button).display !== "inline" && (box.top < around.top - slack || box.bottom > around.bottom + slack || box.left < around.left - 2 || box.right > around.right + 2)) out.push(`cut off: ${name}`);
    }
    if (element.closest(".menu a, .top-links a")) seen.push({ text: name, box, fixed: false, element });
  }
  seen.forEach((a, i) => seen.slice(i + 1).forEach((b) => {
    if (a.box.left < b.box.right - 1 && b.box.left < a.box.right - 1 && a.box.top < b.box.bottom - 6 && b.box.top < a.box.bottom - 6) out.push(`on top of each other: ${a.text}, ${b.text}`);
  }));
  const speak = document.querySelector(".app .speak")?.getBoundingClientRect();
  if (speak && (speak.top < 0 || speak.bottom > innerHeight + 1 || speak.height > innerHeight * 0.4)) out.push(`yellow button ${Math.round(speak.top)} to ${Math.round(speak.bottom)}`);
  return out;
});

for (const [scale, lang] of [[1.3, "en"], [2, "en"], [2, "sw"]] as const) {
  test(`nothing is cut off at ${scale * 100}% text: ${lang}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript((s) => { (window as any).SautiBizTextScale = s; }, scale);
    await openPracticeShop(page, lang);
    // As large as the phone asks for, compared with the usual 18 pixels.
    expect(await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize))).toBeCloseTo(18 * scale, 0);
    const say = lang === "en" ? "sold 3 sugar" : "nimeuza sukari 3";
    await page.locator("#typed").fill(say);
    await page.keyboard.press("Enter");
    await expect(page.locator(".answers button")).toHaveCount(2);
    for (const path of ["", "/stock", "/debts", "/reports", "/messages", "/history", "/settings"]) {
      if (path) await page.goto(`/app${path}`);
      await expect(page.locator("main")).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`${path.slice(1) || "talk"}.png`) });
      expect.soft(await broken(page), path || "/").toEqual([]);
      const wide = await page.evaluate(() => [...document.querySelectorAll("main *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest(".sr, .scroll")).map((e) => `${e.tagName}.${e.className}`).slice(0, 5));
      expect.soft(wide, `too wide on ${path || "/"}`).toEqual([]);
      await expectNoSidewaysScrolling(page);
    }
    await page.goto("/app");
    await expectAccessible(page);
  });
}

test("the size chosen in Settings still counts when it is larger", async ({ page }) => {
  await page.addInitScript(() => { (window as any).SautiBizTextScale = 1.15; });
  await openPracticeShop(page);
  const size = () => page.evaluate(() => Math.round(parseFloat(getComputedStyle(document.documentElement).fontSize)));
  expect(await size()).toBe(21);
  await page.evaluate(() => { document.documentElement.dataset.size = "largest"; });
  await expect.poll(size).toBe(30);
  await page.evaluate(() => { document.documentElement.dataset.size = "normal"; });
  await expect.poll(size).toBe(21);
});
