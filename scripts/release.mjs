// Used by .github/workflows/release.yml. The website and the Android app share the version in package.json.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** The same sum as in android/app/build.gradle.kts and Rules.kt. */
export function versionCode(version) {
  const match = /^(\d+)\.(\d{1,2})\.(\d{1,2})$/.exec(version);
  if (!match) throw new Error(`"${version}" cannot be used. Use three numbers, such as 1.4.0, the last two below 100.`);
  const [major, minor, patch] = match.slice(1).map(Number);
  return major * 10_000 + minor * 100 + patch;
}

/** update.json, which the app reads to find out about a new version. */
export function describe(version, repository, apk) {
  return {
    version,
    versionCode: versionCode(version),
    url: `https://github.com/${repository}/releases/download/v${version}/sautibiz.apk`,
    sha256: createHash("sha256").update(apk).digest("hex"),
  };
}

async function main([task, value, repository]) {
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  if (task === "check") {
    versionCode(version);
    if (value !== `v${version}`) throw new Error(`The tag is ${value}, but package.json says ${version}. "npm version" sets both.`);
  } else if (task === "describe") {
    console.log(JSON.stringify(describe(version, repository, readFileSync(value))));
  } else if (task === "live") {
    const site = process.env.SITE_URL || "https://sautibiz.rauell.workers.dev";
    let seen;
    for (let i = 0; i < 20; i++) {
      seen = await fetch(`${site}/api/health`, { cache: "no-store" }).then((r) => r.json(), (error) => ({ error: error.message }));
      if (seen.ok && `v${seen.version}` === value) return console.log(`${site} is ${value}`);
      await new Promise((resolve) => setTimeout(resolve, 6000));
    }
    throw new Error(`${site} is not ${value}: ${JSON.stringify(seen)}`);
  } else throw new Error("Use check, describe or live.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exit(1); });
}
