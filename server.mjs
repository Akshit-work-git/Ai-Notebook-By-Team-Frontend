import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createNote, listNotes, getNoteById, updateNote, deleteNote } from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;
const app = express();

app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '2mb' }));

// ---------- Local AI (no external API) ----------
function summarizeText(content) {
  const text = content.trim();
  if (!text) return 'No content to summarize.';

  const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
  const words = text.split(/\s+/).filter(Boolean);
  const opening = sentences.slice(0, 2).join(' ').trim();
  const keyTerms = [...new Set(
    words
      .map((w) => w.replace(/[^a-zA-Z0-9]/g, ''))
      .filter((w) => w.length > 4)
      .slice(0, 8),
  )];

  return [
    `This note has ${words.length} words across ${sentences.length} sentence(s).`,
    '',
    opening,
    '',
    keyTerms.length ? `Key topics: ${keyTerms.join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function buildFlashcards(content) {
  const lines = content
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 15);

  const source = lines.length ? lines : (content.match(/[^.!?]+[.!?]+/g) || [content]);

  return source.slice(0, 5).map((chunk, index) => {
    const topic = chunk.split(/\s+/).slice(0, 5).join(' ');
    return {
      q: `What does the note say about "${topic}${chunk.split(/\s+/).length > 5 ? '...' : ''}"?`,
      a: chunk.trim(),
    };
  });
}

function localChatReply(message, noteContent = '') {
  const lower = message.toLowerCase().trim();
  const hasNote = noteContent.trim().length > 0;

  if (/^(hi|hello|hey)\b/.test(lower)) {
    return 'Hello! I run fully on your computer — no API key needed. Upload a note, then try Summary, Flashcards, or ask me about your notes.';
  }

  if (lower.includes('summary') && hasNote) {
    return summarizeText(noteContent);
  }

  if ((lower.includes('flashcard') || lower.includes('quiz')) && hasNote) {
    const cards = buildFlashcards(noteContent);
    return cards.map((c, i) => `${i + 1}. Q: ${c.q}\n   A: ${c.a}`).join('\n\n');
  }

  if (hasNote && (lower.includes('note') || lower.includes('explain') || lower.includes('about'))) {
    return `Here is a quick read of your note:\n\n${summarizeText(noteContent)}`;
  }

  if (lower.includes('help')) {
    return 'Try these:\n• Upload a .txt file\n• Click "Generate Summary"\n• Click "Extract Flashcards"\n• Ask: "summarize my note" or "make flashcards"';
  }

  return hasNote
    ? `You asked: "${message}"\n\nQuick take from your note:\n${summarizeText(noteContent)}`
    : `You asked: "${message}"\n\nUpload a note first, then I can summarize it, build flashcards, or answer questions about it.`;
}

// ---------- Health check ----------
app.get('/api/test', (req, res) => {
  res.json({ message: 'Backend is connected!' });
});

// ---------- AI routes (local) ----------
app.post('/api/chat', (req, res) => {
  try {
    const message = req.body?.message;
    const content = req.body?.content || '';

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Expected a string "message" in the request body.' });
    }

    const reply = localChatReply(message, typeof content === 'string' ? content : '');
    res.json({ reply });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ error: error.message || 'Chat failed.' });
  }
});

app.post('/api/summary', (req, res) => {
  try {
    const { content } = req.body ?? {};
    if (!content || typeof content !== 'string') {
      return res.status(400).json({ error: 'Expected note "content" in the request body.' });
    }

    res.json({ summary: summarizeText(content) });
  } catch (error) {
    console.error('Summary error:', error);
    res.status(500).json({ error: error.message || 'Failed to generate summary.' });
  }
});

app.post('/api/flashcards', (req, res) => {
  try {
    const { content } = req.body ?? {};
    if (!content || typeof content !== 'string') {
      return res.status(400).json({ error: 'Expected note "content" in the request body.' });
    }

    res.json({ flashcards: buildFlashcards(content) });
  } catch (error) {
    console.error('Flashcards error:', error);
    res.status(500).json({ error: error.message || 'Failed to generate flashcards.' });
  }
});

// ---------- Notes database routes ----------
app.get('/api/notes', (req, res) => {
  try {
    res.json({ notes: listNotes() });
  } catch (error) {
    console.error('List notes error:', error);
    res.status(500).json({ error: 'Failed to list notes.' });
  }
});

app.get('/api/notes/:id', (req, res) => {
  try {
    const note = getNoteById(Number(req.params.id));
    if (!note) return res.status(404).json({ error: 'Note not found.' });
    res.json({ note });
  } catch (error) {
    console.error('Get note error:', error);
    res.status(500).json({ error: 'Failed to fetch note.' });
  }
});

app.post('/api/notes', (req, res) => {
  try {
    const { title, content } = req.body ?? {};
    if (!title || typeof title !== 'string') {
      return res.status(400).json({ error: 'Expected a string "title".' });
    }
    const note = createNote(title, content || '');
    res.status(201).json({ note });
  } catch (error) {
    console.error('Create note error:', error);
    res.status(500).json({ error: 'Failed to save note.' });
  }
});

app.put('/api/notes/:id', (req, res) => {
  try {
    const { title, content } = req.body ?? {};
    const existing = getNoteById(Number(req.params.id));
    if (!existing) return res.status(404).json({ error: 'Note not found.' });
    const note = updateNote(Number(req.params.id), title ?? existing.title, content ?? existing.content);
    res.json({ note });
  } catch (error) {
    console.error('Update note error:', error);
    res.status(500).json({ error: 'Failed to update note.' });
  }
});

app.delete('/api/notes/:id', (req, res) => {
  try {
    const deleted = deleteNote(Number(req.params.id));
    if (!deleted) return res.status(404).json({ error: 'Note not found.' });
    res.status(204).end();
  } catch (error) {
    console.error('Delete note error:', error);
    res.status(500).json({ error: 'Failed to delete note.' });
  }
});

// ---------- Static frontend ----------
app.use(express.static(__dirname));
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`✅ Server running at http://127.0.0.1:${PORT} (no API key required)`);
});
