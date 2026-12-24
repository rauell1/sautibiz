import { mkdir, readFile, readdir } from "node:fs/promises";
import path from "node:path";

export type Row = Record<string, unknown>;
export interface Queryable {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
}
export interface Database extends Queryable {
  /** Runs `work` in one transaction. Everything is rolled back if it throws. */
  transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T>;
  /** Runs a script that holds several statements. */
  script(sql: string): Promise<void>;
  close(): Promise<void>;
}

async function openPostgres(url: string): Promise<Database> {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: url, max: 5 });
  pool.on("error", (error) => console.error("Idle database connection failed:", error.message));
  return {
    query: async <T>(sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows as T[],
    async transaction(work) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query("begin");
        const result = await work({
          query: async <T>(sql: string, params: unknown[] = []) => (await client.query(sql, params)).rows as T[],
        });
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback").catch((e: Error) => { broken = e; });
        throw error;
      } finally {
        client.release(broken);
      }
    },
    script: async (sql) => { await pool.query(sql); },
    close: () => pool.end(),
  };
}

/** Embedded PostgreSQL, so the app runs with no database to set up. */
export async function openEmbedded(directory?: string): Promise<Database> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (directory) await mkdir(directory, { recursive: true });
  const lite = await PGlite.create(directory);
  return {
    query: async <T>(sql: string, params: unknown[] = []) => (await lite.query<T>(sql, params)).rows,
    transaction: (work) =>
      lite.transaction((tx) =>
        work({ query: async <T>(sql: string, params: unknown[] = []) => (await tx.query<T>(sql, params)).rows }),
      ),
    script: async (sql) => { await lite.exec(sql); },
    close: () => lite.close(),
  };
}

/** Applies every file in supabase/migrations that this database has not seen. */
export async function migrate(db: Database): Promise<string[]> {
  const folder = path.join(process.cwd(), "supabase", "migrations");
  await db.script(
    "create table if not exists app_migrations (name text primary key, applied_at timestamptz not null default now()); alter table app_migrations enable row level security;",
  );
  const seen = new Set((await db.query<{ name: string }>("select name from app_migrations")).map((r) => r.name));
  const files = (await readdir(folder)).filter((f) => f.endsWith(".sql") && !seen.has(f)).sort();
  for (const file of files) {
    const sql = await readFile(path.join(folder, file), "utf8");
    await db.script(`begin;\n${sql}\ninsert into app_migrations (name) values ('${file.replace(/'/g, "''")}');\ncommit;`);
  }
  return files;
}

// Kept on globalThis so hot reloading in development does not open the folder twice.
const holder = globalThis as unknown as { sautibizDb?: Promise<Database> };

interface Hosted {
  env: { HYPERDRIVE?: { connectionString: string } };
  ctx: object;
}
const perRequest = new WeakMap<object, Promise<Database>>();

/** The current Cloudflare request, or undefined when running on Node.js. OpenNext keeps it under this symbol. */
function cloudflareRequest(): Hosted | undefined {
  return (globalThis as Record<symbol, unknown>)[Symbol.for("__cloudflare-context__")] as Hosted | undefined;
}

export function getDb(): Promise<Database> {
  const request = cloudflareRequest();
  if (request) {
    // Workers may not reuse a socket opened by another request. Hyperdrive keeps the real connections warm.
    let db = perRequest.get(request.ctx);
    if (!db) {
      const url = request.env.HYPERDRIVE?.connectionString ?? process.env.DATABASE_URL;
      if (!url) return Promise.reject(new Error("No database. Add a HYPERDRIVE binding or set DATABASE_URL."));
      db = openPostgres(url);
      perRequest.set(request.ctx, db);
    }
    return db;
  }
  holder.sautibizDb ??= connect().catch((error) => {
    holder.sautibizDb = undefined;
    throw error;
  });
  return holder.sautibizDb;
}

async function connect(): Promise<Database> {
  const url = process.env.DATABASE_URL;
  if (url) return openPostgres(url);
  if (process.env.VERCEL) {
    throw new Error("DATABASE_URL is not set. Hosted deployments need a PostgreSQL connection string.");
  }
  const db = await openEmbedded(process.env.DATA_DIR ?? path.join(process.cwd(), ".data", "pg"));
  await migrate(db);
  return db;
}

export { openPostgres };
