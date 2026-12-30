const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'gudang-scrap.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('cartridge', 'komputer', 'mesin', 'ATK', 'lain2')),
    quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity >= 0),
    condition TEXT NOT NULL CHECK(condition IN ('baru', 'bekas')),
    function_status TEXT NOT NULL DEFAULT 'Normal' CHECK(function_status IN ('Normal', 'minus')),
    function_note TEXT DEFAULT '',
    description TEXT DEFAULT '',
    photo1 TEXT,
    photo2 TEXT,
    photo3 TEXT,
    photo4 TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

// Safe migration for existing databases
const existingCols = db.prepare('PRAGMA table_info(items)').all();
if (!existingCols.some((c) => c.name === 'description')) {
  db.exec("ALTER TABLE items ADD COLUMN description TEXT DEFAULT ''");
}
if (!existingCols.some((c) => c.name === 'function_status')) {
  db.exec("ALTER TABLE items ADD COLUMN function_status TEXT NOT NULL DEFAULT 'Normal'");
}
if (!existingCols.some((c) => c.name === 'function_note')) {
  db.exec("ALTER TABLE items ADD COLUMN function_note TEXT DEFAULT ''");
}

const CATEGORIES = ['cartridge', 'komputer', 'mesin', 'ATK', 'lain2'];
const CONDITIONS = ['baru', 'bekas'];
const FUNCTION_STATUSES = ['Normal', 'minus'];

function listItems({ search = '', category = '', condition = '' } = {}) {
  const clauses = [];
  const params = [];

  if (search.trim()) {
    clauses.push('LOWER(name) LIKE ?');
    params.push(`%${search.trim().toLowerCase()}%`);
  }
  if (category && CATEGORIES.includes(category)) {
    clauses.push('category = ?');
    params.push(category);
  }
  if (condition && CONDITIONS.includes(condition)) {
    clauses.push('condition = ?');
    params.push(condition);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const stmt = db.prepare(`SELECT * FROM items ${where} ORDER BY id DESC`);
  return stmt.all(...params);
}

function getItemById(id) {
  return db.prepare('SELECT * FROM items WHERE id = ?').get(id);
}

function createItem({
  name,
  category,
  quantity,
  condition,
  functionStatus = 'Normal',
  functionNote = '',
  description = '',
  photos,
}) {
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO items (name, category, quantity, condition, function_status, function_note, description, photo1, photo2, photo3, photo4, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    name,
    category,
    quantity,
    condition,
    functionStatus,
    functionNote,
    description,
    photos[0] || null,
    photos[1] || null,
    photos[2] || null,
    photos[3] || null,
    now,
    now
  );
  return getItemById(Number(result.lastInsertRowid));
}

function updateItem(
  id,
  {
    name,
    category,
    quantity,
    condition,
    functionStatus = 'Normal',
    functionNote = '',
    description = '',
    photos,
  }
) {
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    UPDATE items
    SET name = ?, category = ?, quantity = ?, condition = ?, function_status = ?, function_note = ?, description = ?,
        photo1 = ?, photo2 = ?, photo3 = ?, photo4 = ?, updated_at = ?
    WHERE id = ?
  `);
  stmt.run(
    name,
    category,
    quantity,
    condition,
    functionStatus,
    functionNote,
    description,
    photos[0] || null,
    photos[1] || null,
    photos[2] || null,
    photos[3] || null,
    now,
    id
  );
  return getItemById(id);
}

function deleteItem(id) {
  const existing = getItemById(id);
  if (!existing) return null;
  db.prepare('DELETE FROM items WHERE id = ?').run(id);
  return existing;
}

function getStats() {
  return db
    .prepare(
      `SELECT
        COUNT(*) AS totalItems,
        COALESCE(SUM(quantity), 0) AS totalQuantity
      FROM items`
    )
    .get();
}

module.exports = {
  CATEGORIES,
  CONDITIONS,
  FUNCTION_STATUSES,
  listItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
  getStats,
};
