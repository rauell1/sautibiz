/**
 * Inside the Android app, makes the text at least as large as the phone's own text setting, up to twice the
 * usual size, and picks the layout made for that size. Runs before the page is drawn and is sent as text,
 * so it uses nothing from outside itself.
 */
export function fitTextSize(): void {
  const scale = Math.min(2, Number((window as unknown as { SautiBizTextScale?: number }).SautiBizTextScale) || 1);
  if (scale <= 1) return;
  const page = document.documentElement;
  const sizes: Record<string, number> = { normal: 112.5, large: 143.75, largest: 187.5 };
  const watch = new MutationObserver(fit);
  function fit() {
    // The size the owner chose in Settings, which stays the smallest.
    const size = Math.max(sizes[page.dataset.size || "normal"] || 112.5, 112.5 * scale);
    watch.disconnect();
    page.style.fontSize = size + "%";
    page.dataset.size = size >= 165 ? "largest" : size >= 128 ? "large" : "normal";
    watch.observe(page, { attributes: true, attributeFilter: ["data-size"] });
  }
  fit();
}

export const textSizeScript = "(" + fitTextSize.toString() + ")()";
