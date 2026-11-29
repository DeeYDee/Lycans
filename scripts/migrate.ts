import { openDb } from "./db";

async function main() {
  const { migrate, close } = await openDb();
  await migrate();
  await close();
  console.log("Database is up to date.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
