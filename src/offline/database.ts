import { PGlite } from "@electric-sql/pglite";
import type { Database } from "@/lib/db";

/** Filled in by scripts/build-offline.mjs. */
declare const MIGRATIONS: string[];
declare const PGLITE: { wasm: string; initdb: string; data: string };

/** A new database in memory, built the same way as the one on the server. */
export async function openDatabase(): Promise<Database> {
  const load = async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} is missing`);
    return response;
  };
  const compile = async (url: string) => WebAssembly.compile(await (await load(url)).arrayBuffer());
  const [pgliteWasmModule, initdbWasmModule, fsBundle] = await Promise.all([
    compile(PGLITE.wasm), compile(PGLITE.initdb), load(PGLITE.data).then((r) => r.blob()),
  ]);
  const lite = await PGlite.create({ pgliteWasmModule, initdbWasmModule, fsBundle });
  for (const sql of MIGRATIONS) await lite.exec(sql);
  type Rows = <T>(sql: string, params?: unknown[]) => Promise<T[]>;
  const query: Rows = async <T>(sql: string, params: unknown[] = []) => (await lite.query<T>(sql, params)).rows;
  return {
    query,
    transaction: (work) => lite.transaction((tx) => work({ query: async <T>(sql: string, params: unknown[] = []) => (await tx.query<T>(sql, params)).rows })) as never,
    script: async (sql) => { await lite.exec(sql); },
    close: () => lite.close(),
  };
}
