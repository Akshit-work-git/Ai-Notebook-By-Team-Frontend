import { Router } from 'express';
import { chatReply, generateSummary, generateFlashcards } from '../services/aiService.mjs';
import { addChatMessage, getNoteForUser } from '../db.mjs';
import { requireAuth } from '../middleware/auth.mjs';

const router = Router();
router.use(requireAuth);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

router.post('/chat', async (req, res) => {
  try {
    const message = req.body?.message;
    const content = req.body?.content || '';
    const noteId = req.body?.noteId != null ? Number(req.body.noteId) : null;

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Please type a message.' });
    }

    let noteContent = typeof content === 'string' ? content : '';
    if (noteId) {
      const note = getNoteForUser(req.user.id, noteId);
      if (note && (!noteContent || noteContent === 'Upload a file to see content here...')) {
        noteContent = note.content;
      }
    }

    const reply = chatReply(message, noteContent);
    addChatMessage(req.user.id, noteId && getNoteForUser(req.user.id, noteId) ? noteId : null, 'user', message);
    addChatMessage(req.user.id, noteId && getNoteForUser(req.user.id, noteId) ? noteId : null, 'assistant', reply);

    const wantsStream = req.query.stream === '1' || req.headers.accept?.includes('text/event-stream');
    if (!wantsStream) {
      return res.json({ reply });
    }

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Accel-Buffering', 'no');
    const chunkSize = Math.max(8, Math.ceil(reply.length / 24));
    for (let i = 0; i < reply.length; i += chunkSize) {
      res.write(reply.slice(i, i + chunkSize));
      await sleep(18);
    }
    res.end();
  } catch (error) {
    console.error('Chat error:', error);
    if (!res.headersSent) res.status(500).json({ error: 'Chat failed. Try again.' });
  }
});

router.post('/summary', (req, res) => {
  try {
    const { content } = req.body ?? {};
    if (!content || typeof content !== 'string') {
      return res.status(400).json({ error: 'Add note content first.' });
    }
    res.json({ summary: generateSummary(content) });
  } catch (error) {
    console.error('Summary error:', error);
    res.status(500).json({ error: 'Summary failed. Try again.' });
  }
});

router.post('/flashcards', (req, res) => {
  try {
    const { content } = req.body ?? {};
    if (!content || typeof content !== 'string') {
      return res.status(400).json({ error: 'Add note content first.' });
    }
    res.json({ flashcards: generateFlashcards(content) });
  } catch (error) {
    console.error('Flashcards error:', error);
    res.status(500).json({ error: 'Flashcards failed. Try again.' });
  }
});

export default router;
