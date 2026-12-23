import { connect, migrate } from "../lib/database.mjs";

const client = connect();
if (!client) {
  console.error("No database. Connect a Turso database to this project first.");
  process.exit(1);
}
const applied = await migrate(
  client,
  new URL("../../drizzle/", import.meta.url),
);
console.log(
  applied.length ? `Applied ${applied.join(", ")}` : "Database is up to date",
);
client.close();
