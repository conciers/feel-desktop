import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
export function createDatabase(filename = ":memory:") {
  const sqlite = new DatabaseSync(filename);
  sqlite.exec(
    "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;",
  );
  const exists = sqlite
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='users'",
    )
    .get();
  if (!exists)
    sqlite.exec(
      readFileSync(
        new URL("../drizzle/0000_feel.sql", import.meta.url),
        "utf8",
      ),
    );
  if (
    !sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='oauth_states'",
      )
      .get()
  )
    sqlite.exec(
      readFileSync(
        new URL("../drizzle/0001_discord.sql", import.meta.url),
        "utf8",
      ),
    );
  if (
    !sqlite
      .prepare("PRAGMA table_info(sessions)")
      .all()
      .some((c) => c.name === "location")
  )
    sqlite.exec(
      readFileSync(
        new URL("../drizzle/0002_customization.sql", import.meta.url),
        "utf8",
      ),
    );
  if (
    !sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='config'",
      )
      .get()
  )
    sqlite.exec(
      readFileSync(
        new URL("../drizzle/0003_backend_config.sql", import.meta.url),
        "utf8",
      ),
    );
  if (
    !sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='connect_devices'",
      )
      .get()
  )
    sqlite.exec(
      readFileSync(
        new URL("../drizzle/0004_connect.sql", import.meta.url),
        "utf8",
      ),
    );
  sqlite.exec(readFileSync(new URL("../drizzle/0005_social.sql", import.meta.url), "utf8"));
  sqlite.exec(readFileSync(new URL("../drizzle/0006_direct_messages.sql", import.meta.url), "utf8").replace("CREATE TABLE direct_messages", "CREATE TABLE IF NOT EXISTS direct_messages").replace("CREATE INDEX direct_messages_pair", "CREATE INDEX IF NOT EXISTS direct_messages_pair").replace("CREATE TRIGGER direct_messages_keep_35", "CREATE TRIGGER IF NOT EXISTS direct_messages_keep_35"));
  if (
    !sqlite
      .prepare(
        "SELECT name FROM pragma_table_info('connect_devices') WHERE name='watched_at'",
      )
      .get()
  )
    sqlite.exec(
      readFileSync(
        new URL("../drizzle/0007_connect_watch.sql", import.meta.url),
        "utf8",
      ),
    );
  const db = {
    prepare(query) {
      const statement = sqlite.prepare(query);
      let args = [];
      return {
        bind(...values) {
          args = values;
          return this;
        },
        first() {
          return statement.get(...args) ?? null;
        },
        all() {
          return { results: statement.all(...args) };
        },
        run() {
          const result = statement.run(...args);
          return {
            success: true,
            meta: {
              changes: Number(result.changes),
              last_row_id: Number(result.lastInsertRowid),
            },
          };
        },
      };
    },
    batch(statements) {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map((statement) => statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
    close() {
      sqlite.close();
    },
  };
  return db;
}
