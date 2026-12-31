import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new DatabaseSync(path.join(__dirname, 'notes.db'));

db.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    filename TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    note_id INTEGER,
    role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS uploads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    original_name TEXT NOT NULL,
    stored_name TEXT NOT NULL,
    mime_type TEXT,
    size_bytes INTEGER,
    extracted_text TEXT,
    note_id INTEGER,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_chat_note ON chat_messages(note_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
`);

function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn('notes', 'user_id', 'INTEGER');
ensureColumn('notes', 'filename', 'TEXT');
ensureColumn('notes', 'upload_id', 'INTEGER');
ensureColumn('uploads', 'user_id', 'INTEGER');
ensureColumn('uploads', 'extracted_text', 'TEXT');
ensureColumn('chat_messages', 'user_id', 'INTEGER');

db.exec('CREATE INDEX IF NOT EXISTS idx_notes_user_updated ON notes(user_id, updated_at DESC)');

function publicUser(user) {
  if (!user) return null;
  return { id: user.id, name: user.name, email: user.email };
}

export function createUser(name, email, password) {
  const passwordHash = bcrypt.hashSync(password, 10);
  const stmt = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)');
  const result = stmt.run(name.trim(), email.trim().toLowerCase(), passwordHash);
  return getUserById(Number(result.lastInsertRowid));
}

export function getUserByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
}

export function getUserById(id) {
  return db.prepare('SELECT id, name, email, created_at FROM users WHERE id = ?').get(id);
}

export function verifyPassword(userRow, password) {
  return bcrypt.compareSync(password, userRow.password_hash);
}

export function createSession(userId) {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
    token,
    userId,
    expiresAt
  );
  return { token, expiresAt };
}

export function getUserBySessionToken(token) {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return publicUser(row);
}

export function deleteSession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function createNote(userId, title, content, extra = {}) {
  const stmt = db.prepare(
    `INSERT INTO notes (user_id, title, content, filename, upload_id)
     VALUES (?, ?, ?, ?, ?)`
  );
  const result = stmt.run(
    userId,
    title,
    content || '',
    extra.filename ?? title,
    extra.uploadId ?? null
  );
  return getNoteForUser(userId, Number(result.lastInsertRowid));
}

export function listNotes(userId, search = '') {
  const q = search.trim();
  if (!q) {
    return db
      .prepare(
        `SELECT id, title, filename, updated_at, created_at,
                substr(content, 1, 160) AS preview
         FROM notes WHERE user_id = ? ORDER BY updated_at DESC`
      )
      .all(userId);
  }
  const pattern = `%${q.replace(/[%_]/g, '')}%`;
  return db
    .prepare(
      `SELECT id, title, filename, updated_at, created_at,
              substr(content, 1, 160) AS preview
       FROM notes
       WHERE user_id = ? AND (title LIKE ? OR content LIKE ? OR filename LIKE ?)
       ORDER BY updated_at DESC`
    )
    .all(userId, pattern, pattern, pattern);
}

export function getNoteForUser(userId, id) {
  return db.prepare('SELECT * FROM notes WHERE id = ? AND user_id = ?').get(id, userId);
}

export function updateNote(userId, id, title, content, extra = {}) {
  const existing = getNoteForUser(userId, id);
  if (!existing) return null;
  const nextUpload =
    extra.uploadId !== undefined && extra.uploadId !== null ? extra.uploadId : existing.upload_id;
  const filename = extra.filename ?? existing.filename;
  db.prepare(
    `UPDATE notes
     SET title = ?, content = ?, filename = ?, upload_id = ?, updated_at = datetime('now')
     WHERE id = ? AND user_id = ?`
  ).run(title, content, filename, nextUpload ?? null, id, userId);
  return getNoteForUser(userId, id);
}

export function deleteNote(userId, id) {
  const stmt = db.prepare('DELETE FROM notes WHERE id = ? AND user_id = ?');
  return stmt.run(id, userId).changes > 0;
}

export function addChatMessage(userId, noteId, role, content) {
  const stmt = db.prepare(
    'INSERT INTO chat_messages (user_id, note_id, role, content) VALUES (?, ?, ?, ?)'
  );
  const result = stmt.run(userId, noteId ?? null, role, content);
  return db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(result.lastInsertRowid);
}

export function listChatMessages(userId, noteId) {
  if (noteId) {
    return db
      .prepare(
        `SELECT id, role, content, created_at FROM chat_messages
         WHERE user_id = ? AND note_id = ? ORDER BY created_at ASC, id ASC`
      )
      .all(userId, noteId);
  }
  return db
    .prepare(
      `SELECT id, role, content, created_at FROM chat_messages
       WHERE user_id = ? AND note_id IS NULL ORDER BY created_at ASC, id ASC`
    )
    .all(userId);
}

export function createUpload(userId, originalName, storedName, mimeType, sizeBytes, extractedText) {
  const stmt = db.prepare(
    `INSERT INTO uploads (user_id, original_name, stored_name, mime_type, size_bytes, extracted_text)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const result = stmt.run(
    userId,
    originalName,
    storedName,
    mimeType ?? null,
    sizeBytes ?? 0,
    extractedText ?? ''
  );
  return db.prepare('SELECT * FROM uploads WHERE id = ?').get(result.lastInsertRowid);
}

export function linkUploadToNote(userId, uploadId, noteId) {
  db.prepare('UPDATE uploads SET note_id = ? WHERE id = ? AND user_id = ?').run(
    noteId,
    uploadId,
    userId
  );
  db.prepare('UPDATE notes SET upload_id = ? WHERE id = ? AND user_id = ?').run(
    uploadId,
    noteId,
    userId
  );
}

export function getUploadForUser(userId, id) {
  return db.prepare('SELECT * FROM uploads WHERE id = ? AND user_id = ?').get(id, userId);
}
