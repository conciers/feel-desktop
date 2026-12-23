import { randomBytes } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { createClient } from "@libsql/client";

/** The database the Turso integration connected to the project. */
export function connect(env = process.env) {
  // a connection name in Vercel becomes a prefix, like FEEL_TURSO_DATABASE_URL
  const name = Object.keys(env).find(
    (key) => key.endsWith("TURSO_DATABASE_URL") && env[key],
  );
  if (!name) return null;
  const prefix = name.slice(0, -"TURSO_DATABASE_URL".length);
  return createClient({
    url: env[name],
    authToken: env[`${prefix}TURSO_AUTH_TOKEN`],
  });
}

const plain = (result, row) =>
  Object.fromEntries(result.columns.map((name, i) => [name, row[i]]));
const summary = (result) => ({
  success: true,
  results: result.rows.map((row) => plain(result, row)),
  meta: {
    changes: result.rowsAffected,
    last_row_id: Number(result.lastInsertRowid ?? 0),
  },
});

/** The part of Cloudflare's D1 api the worker uses, on top of libSQL. */
export function d1(client) {
  return {
    prepare(sql) {
      const statement = {
        query: { sql, args: [] },
        bind(...args) {
          statement.query = { sql, args };
          return statement;
        },
        first: async () => (await statement.run()).results[0] ?? null,
        all: () => statement.run(),
        run: async () => summary(await client.execute(statement.query)),
      };
      return statement;
    },
    // one transaction, like D1
    batch: async (statements) =>
      (
        await client.batch(
          statements.map((statement) => statement.query),
          "write",
        )
      ).map(summary),
  };
}

/** Applies the files in drizzle/ that this database has not seen yet. */
export async function migrate(client, folder) {
  await client.execute(
    "CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)",
  );
  const seen = new Set(
    (await client.execute("SELECT name FROM schema_migrations")).rows.map(
      (row) => row.name,
    ),
  );
  const files = (await readdir(folder)).filter((name) => name.endsWith(".sql"));
  const applied = [];
  for (const name of files.sort()) {
    if (seen.has(name)) continue;
    const sql = await readFile(new URL(name, folder), "utf8");
    await client.batch(
      [
        ...sql
          .split("--> statement-breakpoint")
          .map((part) => part.trim())
          .filter(Boolean),
        {
          sql: "INSERT INTO schema_migrations(name,applied_at) VALUES(?,?)",
          args: [name, new Date().toISOString()],
        },
      ],
      "write",
    );
    applied.push(name);
  }
  // made here once and kept with the accounts. without it no password works.
  await client.execute({
    sql: "INSERT INTO config(key,value) VALUES('password_pepper',?) ON CONFLICT(key) DO NOTHING",
    args: [randomBytes(48).toString("hex")],
  });
  // deleting an account relies on this to delete everything that belongs to it
  const keys = await client.execute("PRAGMA foreign_keys");
  if (Number(keys.rows[0]?.[0]) !== 1)
    throw new Error("This database does not enforce foreign keys.");
  return applied;
}

export async function readPepper(client) {
  const found = await client.execute(
    "SELECT value FROM config WHERE key='password_pepper'",
  );
  return found.rows[0]?.value;
}
