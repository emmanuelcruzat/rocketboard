const path = require("path");
const Database = require("better-sqlite3");

const db = new Database(path.join(__dirname, "..", "launches.db"));

db.exec(`
  CREATE TABLE IF NOT EXISTS launches (
    id TEXT PRIMARY KEY,
    net TEXT NOT NULL,
    data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT
  );
  CREATE TABLE IF NOT EXISTS subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    created_at TEXT NOT NULL
  );
`);

const upsertStmt = db.prepare(`
  INSERT INTO launches (id, net, data) VALUES (@id, @net, @data)
  ON CONFLICT(id) DO UPDATE SET net = excluded.net, data = excluded.data
`);

function upsertLaunches(launches) {
  const insertMany = db.transaction((rows) => {
    for (const l of rows) {
      upsertStmt.run({ id: l.id, net: l.net, data: JSON.stringify(l) });
    }
  });
  insertMany(launches);
}

function getUpcomingLaunches() {
  const rows = db
    .prepare(`SELECT data FROM launches WHERE net > ? ORDER BY net ASC`)
    .all(new Date().toISOString());
  return rows.map((r) => JSON.parse(r.data));
}

function getMeta(key) {
  const row = db.prepare(`SELECT value FROM meta WHERE key = ?`).get(key);
  return row ? row.value : null;
}

function setMeta(key, value) {
  db.prepare(
    `INSERT INTO meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(key, value);
}

function addSubscriber(email) {
  try {
    db.prepare(
      `INSERT INTO subscribers (email, created_at) VALUES (?, ?)`,
    ).run(email, new Date().toISOString());
    return { ok: true };
  } catch (err) {
    if (err.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return { ok: true, alreadySubscribed: true };
    }
    throw err;
  }
}

module.exports = {
  upsertLaunches,
  getUpcomingLaunches,
  getMeta,
  setMeta,
  addSubscriber,
};
