# AI Notebook — Backend Setup

## What changed
- `server.js` and the old `server.mjs` are replaced by **one file**: `server.mjs`.
- Added `db.mjs` — a SQLite database (built into Node, no install needed) that stores your notes so "My Notes" actually works.
- Removed the hardcoded API key from the code. **That key was exposed in your uploaded file — revoke it at https://aistudio.google.com/apikey and generate a new one.**
- Fixed a duplicated block in `index.html` and wired up a "Save Note" button + notes list in the sidebar.

## Setup (run these in your project folder)

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Add your API key**
   ```bash
   cp .env.example .env
   ```
   Open `.env` and paste your real Gemini API key after `GEMINI_API_KEY=`.

3. **Start the server**
   ```bash
   npm start
   ```
   You should see: `✅ Server running at http://localhost:3000`

4. Open **http://localhost:3000** in your browser.

## Requirements
- Node.js **22.5 or newer** (you need this for the built-in `node:sqlite` module). Check with `node --version`. If you're on an older version, tell me and I'll switch the database to `better-sqlite3` instead.

## API routes
| Method | Route | What it does |
|---|---|---|
| POST | `/api/chat` | Send `{ message }`, get an AI reply |
| POST | `/api/summary` | Send `{ content }`, get a summary |
| POST | `/api/flashcards` | Send `{ content }`, get flashcards |
| GET | `/api/notes` | List all saved notes |
| POST | `/api/notes` | Save `{ title, content }` as a new note |
| GET | `/api/notes/:id` | Get one note |
| PUT | `/api/notes/:id` | Update a note |
| DELETE | `/api/notes/:id` | Delete a note |

## If something breaks
- **"Missing GEMINI_API_KEY"** → you skipped step 2, or the key wasn't pasted correctly into `.env`.
- **Port already in use** → change `PORT=3000` in `.env` to something else, like `3001`.
- **Notes not saving** → check the terminal running the server for an error; it'll print details.
