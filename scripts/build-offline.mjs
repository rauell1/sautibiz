/*
 * Builds the shop that the Android app opens without internet, from the same
 * source as the website: public/offline and public/app-worker.js. Runs before every build.
 */
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "public", "offline");
const standIn = (name) => path.join(root, "src", "offline", "stand-ins", name);
const hash = (data) => createHash("sha256").update(data).digest("hex").slice(0, 10);

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const folder = path.join(root, "supabase", "migrations");
const migrations = await Promise.all((await readdir(folder)).filter((f) => f.endsWith(".sql")).sort().map((f) => readFile(path.join(folder, f), "utf8")));

const pglite = {};
for (const [key, file] of Object.entries({ wasm: "pglite.wasm", initdb: "initdb.wasm", data: "pglite.data" })) {
  const data = await readFile(path.join(root, "node_modules", "@electric-sql", "pglite", "dist", file));
  const name = file.replace(".", `-${hash(data)}.`);
  await writeFile(path.join(out, name), data);
  pglite[key] = `/offline/${name}`;
}

/** Width and height from the header of a WebP file, which next/image reads for us on the website. */
function sizeOf(data) {
  const kind = data.toString("latin1", 12, 16);
  if (kind === "VP8X") return [data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1];
  if (kind === "VP8L") {
    const bits = data.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  return [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff];
}

const standIns = {
  name: "stand-ins",
  setup(b) {
    b.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: standIn("navigation.ts") }));
    b.onResolve({ filter: /^next\/link$/ }, () => ({ path: standIn("link.tsx") }));
    // These two talk to services on the internet.
    b.onResolve({ filter: /^(\.|@\/lib)\/(ai|messages)$/ }, (args) => ({ path: standIn(`${args.path.split("/").pop()}.ts`) }));
    // PGlite reaches for these only when it runs on Node.js.
    b.onResolve({ filter: /^(node:.*|fs|path|url|module|crypto|util)(\/.*)?$/ }, (args) => ({ path: args.path, namespace: "node" }));
    b.onLoad({ filter: /.*/, namespace: "node" }, () => ({ contents: "module.exports = {}", loader: "js" }));
    b.onLoad({ filter: /\.webp$/ }, async (args) => {
      const data = await readFile(args.path);
      const name = `${path.basename(args.path, ".webp")}-${hash(data)}.webp`;
      await writeFile(path.join(out, name), data);
      const [width, height] = sizeOf(data);
      return { contents: JSON.stringify({ src: `/offline/${name}`, width, height }), loader: "json" };
    });
    // Pictures named in the style sheet are copied as they are.
    b.onResolve({ filter: /\.webp$/ }, async (args) => {
      if (args.kind !== "url-token") return undefined;
      const data = await readFile(path.resolve(args.resolveDir, args.path));
      const name = `${path.basename(args.path, ".webp")}-${hash(data)}.webp`;
      await writeFile(path.join(out, name), data);
      return { path: `/offline/${name}`, external: true };
    });
  },
};

const result = await build({
  absWorkingDir: root,
  entryPoints: ["src/offline/main.tsx"],
  outdir: out,
  publicPath: "/offline/",
  entryNames: "[name]-[hash]",
  assetNames: "[name]-[hash]",
  bundle: true, minify: true, metafile: true, format: "esm", platform: "browser",
  // Chrome 95 is the oldest WebView that runs the database.
  target: ["chrome95"],
  jsx: "automatic",
  loader: { ".woff2": "file", ".woff": "empty" },
  define: { "process.env.NODE_ENV": '"production"', MIGRATIONS: JSON.stringify(migrations), PGLITE: JSON.stringify(pglite) },
  plugins: [standIns],
  logLevel: "warning",
});

const [script, style] = [".js", ".css"].map((ext) => Object.keys(result.metafile.outputs).find((f) => /main-/.test(f) && f.endsWith(ext)).split("/").pop());
const page = `<!doctype html>
<html lang="en" data-offline>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0f6e63">
<title>SautiBiz</title>
<link rel="stylesheet" href="/offline/${style}">
</head>
<body><div id="root"></div><script type="module" src="/offline/${script}"></script></body>
</html>
`;
await writeFile(path.join(out, "index.html"), page);

const files = (await readdir(out)).filter((f) => f !== "index.html").sort();
await build({
  absWorkingDir: root,
  entryPoints: ["src/offline/worker.js"],
  outfile: path.join(root, "public", "app-worker.js"),
  bundle: true, minify: true, target: ["chrome95"],
  define: { FILES: JSON.stringify(files.map((f) => `/offline/${f}`)), VERSION: JSON.stringify(hash(files.join() + page)) },
});
console.log(`The shop for use without internet: ${files.length} files`);
