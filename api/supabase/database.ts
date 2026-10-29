export function createDatabase(sql: any) {
  function statement(query: string, args: unknown[] = []) {
    let index = 0;
    let text = query.replace(/\?/g, () => `$${++index}`);
    text = text.replace(/INSERT OR IGNORE INTO/gi, "INSERT INTO");
    if (/INSERT OR IGNORE INTO/i.test(query)) text += " ON CONFLICT DO NOTHING";
    text = text.replace(/LIMIT -1 OFFSET/g, "OFFSET");
    text = text.replace(/SET count=count\+1/g, "SET count=rate_limits.count+1");
    const execute = async (connection = sql) => {
      const result = await connection.unsafe(text, args);
      return { results: [...result], meta: { changes: result.count ?? result.length } };
    };
    return { query: text, args, bind: (...values: unknown[]) => statement(query, values),
      first: async () => (await execute()).results[0] ?? null,
      all: () => execute(), run: () => execute() };
  }
  return { prepare: (query: string) => statement(query),
    batch: (statements: any[]) => sql.begin(async (tx: any) => {
      const result = [];
      for (const s of statements) { const rows = await tx.unsafe(s.query, s.args); result.push({ results: [...rows], meta: { changes: rows.count ?? rows.length } }); }
      return result;
    }) };
}
