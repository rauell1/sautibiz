import { migrate, openPostgres } from "../src/lib/db";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("Set DATABASE_URL first. The embedded database migrates itself and does not need this script.");
    process.exit(1);
  }
  const db = await openPostgres(url);
  try {
    const applied = await migrate(db);
    console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Nothing to apply. The database is up to date.");
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
