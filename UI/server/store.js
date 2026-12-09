// Game storage. Each game is one row holding its JSON document.

// In-memory store (tests).
export function memoryStore() {
  const games = new Map()
  return {
    get: (code) => (games.has(code) ? structuredClone(games.get(code)) : null),
    put: (game) => { games.set(game.code, structuredClone(game)) },
  }
}

// SQLite store using Node's built-in node:sqlite (Node >= 22.13).
export async function sqliteStore(path) {
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS games (
      code       TEXT PRIMARY KEY,
      status     TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      doc        TEXT NOT NULL
    );
  `)
  const getStmt = db.prepare('SELECT doc FROM games WHERE code = ?')
  const putStmt = db.prepare(`
    INSERT INTO games (code, status, updated_at, doc) VALUES (?, ?, ?, ?)
    ON CONFLICT(code) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at, doc = excluded.doc
  `)
  return {
    get: (code) => {
      const row = getStmt.get(code)
      return row ? JSON.parse(row.doc) : null
    },
    put: (game) => { putStmt.run(game.code, game.status, game.updatedAt, JSON.stringify(game)) },
    close: () => db.close(),
  }
}
