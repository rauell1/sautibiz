import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { describe as describeRelease, versionCode } from "../scripts/release.mjs";

it("numbers versions so that a newer one is always higher", () => {
  const order = ["0.1.0", "0.1.1", "0.9.9", "0.10.0", "0.99.99", "1.0.0", "1.2.3", "10.0.0"].map(versionCode);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(versionCode("1.2.3")).toBe(10203);
  for (const bad of ["1.2", "1.100.0", "1.0.0-beta.1", "v1.0.0"]) expect(() => versionCode(bad)).toThrow();
});

it("the version of the website can also be the version of the app", () => {
  expect(versionCode(JSON.parse(readFileSync("package.json", "utf8")).version)).toBeGreaterThan(0);
});

it("describes the exact file of that version", () => {
  expect(describeRelease("1.2.3", "a/b", Buffer.from("app"))).toEqual({
    version: "1.2.3", versionCode: 10203, url: "https://github.com/a/b/releases/download/v1.2.3/sautibiz.apk",
    sha256: "a172cedcae47474b615c54d510a5d84a8dea3032e958587430b413538be3f333",
  });
});
