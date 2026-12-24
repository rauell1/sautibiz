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
        speak(u: any) { w.spoken.push(u.text); setTimeout(() => u.onend?.(), 5); },
        cancel() {}, addEventListener() {}, removeEventListener() {},
      },
    });
  });
}

export async function openPracticeShop(page: Page, button = "Try a practice shop") {
  await page.goto("/");
  await page.getByRole("button", { name: button }).click();
  await page.waitForURL("**/app");
}

export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual([]);
}
