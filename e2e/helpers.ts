import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Replaces the browser's speech features with ones a test can control. */
export async function fakeSpeech(page: Page) {
  await page.addInitScript(() => {
    const w = window as any;
    w.spoken = [];
    w.listening = 0;
    class Fake {
      onresult: any; onend: any; onerror: any;
      start() { w.listening += 1; w.active = this; }
      stop() { this.onend?.(); }
      abort() {}
    }
    w.SpeechRecognition = w.webkitSpeechRecognition = Fake;
    w.hear = (text: string) => {
      w.active.onresult({ results: [Object.assign([{ transcript: text }], { isFinal: true })] });
      w.active.onend();
    };
    w.SpeechSynthesisUtterance = class { constructor(public text: string) {} };
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        getVoices: () => [{ lang: "en-KE" }, { lang: "sw-KE" }],
        speak(u: any) { 
          w.spoken.push(u.text);
          // A test can hold the voice in the middle of a sentence, and let it finish later.
          w.finishSpeaking = () => u.onend?.();
          if (!w.holdVoice) setTimeout(w.finishSpeaking, 5);
        },
        cancel() { w.cancelled = (w.cancelled ?? 0) + 1; }, addEventListener() {}, removeEventListener() {},
      },
    });
  });
}

export async function openPracticeShop(page: Page, lang: "en" | "sw" = "en") {
  await page.goto(lang === "sw" ? "/?lang=sw" : "/");
  await page.getByRole("button", { name: lang === "sw" ? "Jaribu duka la mfano" : "Try a practice shop" }).first().click();
  await page.waitForURL("**/app");
}

export async function expectAccessible(page: Page) {
  // While a page refreshes after a change, its title is missing for a moment.
  await expect(page).toHaveTitle(/./);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual([]);
}

/** Compares with the page's own width: on a phone, the window's width grows along with whatever is too wide. */
export async function expectNoSidewaysScrolling(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return { scrollWidth, clientWidth };
  });
  expect(scrollWidth, `sideways scrolling on ${page.url()}`).toBeLessThanOrEqual(clientWidth);
}
