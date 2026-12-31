import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import WordExtractor from 'word-extractor';
import { createUpload, createNote, linkUploadToNote } from '../db.mjs';
import { requireAuth } from '../middleware/auth.mjs';

const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.join(__dirname, '..', 'uploads');
const wordExtractor = new WordExtractor();
const ALLOWED = ['.txt', '.pdf', '.doc', '.docx'];

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safe}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED.includes(ext)) cb(null, true);
    else cb(new Error('Allowed types: .txt, .pdf, .doc, .docx'));
  },
});

const router = Router();
router.use(requireAuth);

async function extractText(filePath, originalName, mimeType) {
  const ext = path.extname(originalName).toLowerCase();

  if (ext === '.txt' || mimeType === 'text/plain') {
    return fs.readFileSync(filePath, 'utf-8');
  }

  if (ext === '.pdf') {
    const buffer = fs.readFileSync(filePath);
    const data = await pdfParse(buffer);
    const text = (data.text || '').trim();
    if (!text) {
      return 'This PDF has no readable text (it may be scanned images only). Try a text-based PDF or paste notes manually.';
    }
    return text;
  }

  if (ext === '.doc' || ext === '.docx') {
    const doc = await wordExtractor.extract(filePath);
    const text = (doc.getBody() || '').trim();
    if (!text) {
      return 'Could not read text from this Word file. Try saving as .docx or paste your notes here.';
    }
    return text;
  }

  return '';
}

router.post('/', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Choose a file to upload.' });
    }

    const text = await extractText(req.file.path, req.file.originalname, req.file.mimetype);
    const record = createUpload(
      req.user.id,
      req.file.originalname,
      req.file.filename,
      req.file.mimetype,
      req.file.size,
      text
    );

    const note = createNote(req.user.id, req.file.originalname, text, {
      filename: req.file.originalname,
      uploadId: record.id,
    });
    linkUploadToNote(req.user.id, record.id, note.id);

    res.status(201).json({
      uploadId: record.id,
      fileName: req.file.originalname,
      content: text,
      storedAs: req.file.filename,
      note,
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: error.message || 'Upload failed.' });
  }
});

export default router;
