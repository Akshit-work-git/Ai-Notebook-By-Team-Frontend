import { Router } from 'express';
import {
  createNote,
  listNotes,
  getNoteForUser,
  updateNote,
  deleteNote,
  listChatMessages,
  linkUploadToNote,
} from '../db.mjs';
import { requireAuth } from '../middleware/auth.mjs';

const router = Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    res.json({ notes: listNotes(req.user.id, search) });
  } catch (error) {
    console.error('List notes error:', error);
    res.status(500).json({ error: 'Failed to list notes.' });
  }
});

router.get('/:id/chat', (req, res) => {
  try {
    const note = getNoteForUser(req.user.id, Number(req.params.id));
    if (!note) return res.status(404).json({ error: 'Note not found.' });
    res.json({ messages: listChatMessages(req.user.id, note.id) });
  } catch (error) {
    console.error('List chat error:', error);
    res.status(500).json({ error: 'Failed to load chat history.' });
  }
});

router.get('/:id', (req, res) => {
  try {
    const note = getNoteForUser(req.user.id, Number(req.params.id));
    if (!note) return res.status(404).json({ error: 'Note not found.' });
    res.json({ note });
  } catch (error) {
    console.error('Get note error:', error);
    res.status(500).json({ error: 'Failed to fetch note.' });
  }
});

router.post('/', (req, res) => {
  try {
    const { title, content, uploadId, filename } = req.body ?? {};
    if (!title || typeof title !== 'string') {
      return res.status(400).json({ error: 'Expected a string "title".' });
    }
    const note = createNote(req.user.id, title, content || '', {
      uploadId: uploadId ?? null,
      filename: filename || title,
    });
    if (uploadId) linkUploadToNote(req.user.id, Number(uploadId), note.id);
    res.status(201).json({ note });
  } catch (error) {
    console.error('Create note error:', error);
    res.status(500).json({ error: 'Failed to save note.' });
  }
});

router.put('/:id', (req, res) => {
  try {
    const { title, content, uploadId, filename } = req.body ?? {};
    const existing = getNoteForUser(req.user.id, Number(req.params.id));
    if (!existing) return res.status(404).json({ error: 'Note not found.' });
    const note = updateNote(req.user.id, Number(req.params.id), title ?? existing.title, content ?? existing.content, {
      uploadId: uploadId !== undefined ? uploadId : existing.upload_id,
      filename: filename ?? existing.filename,
    });
    if (uploadId) linkUploadToNote(req.user.id, Number(uploadId), note.id);
    res.json({ note });
  } catch (error) {
    console.error('Update note error:', error);
    res.status(500).json({ error: 'Failed to update note.' });
  }
});

router.delete('/:id', (req, res) => {
  try {
    const deleted = deleteNote(req.user.id, Number(req.params.id));
    if (!deleted) return res.status(404).json({ error: 'Note not found.' });
    res.status(204).end();
  } catch (error) {
    console.error('Delete note error:', error);
    res.status(500).json({ error: 'Failed to delete note.' });
  }
});

export default router;
