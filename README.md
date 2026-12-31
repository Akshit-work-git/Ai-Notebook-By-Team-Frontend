# AI Notebook

Full-stack study notebook: login, per-user notes in SQLite, file upload, and local AI (summary, flashcards, chat).

## Run

```bash
npm install
npm start
```

Open **http://127.0.0.1:3000**

Create an account, then upload TXT / PDF / DOC / DOCX. Notes are stored in `notes.db` for that user only.

## Features

- Sign up / login with hashed passwords and session tokens
- Upload extracts text and saves a note linked to your user
- My Notes list + search
- Save and delete notes
- Generate Summary, Extract Flashcards, and streamed chat with the open note as context
