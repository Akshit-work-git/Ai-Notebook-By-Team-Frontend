import express from 'express';
import multer from 'multer';
import pdfParse from 'pdf-parse';
import cors from 'cors';

const app = express();
const port = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('.'));

let notes = [];
const upload = multer({ storage: multer.memoryStorage() });

// Upload and extract text
app.post('/api/upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });

        const buffer = req.file.buffer;
        const filename = req.file.originalname;
        let text = '';

        if (filename.toLowerCase().endsWith('.pdf')) {
            const pdfData = await pdfParse(buffer);
            text = pdfData.text || '';
        } else {
            text = buffer.toString('utf8');
        }

        const note = {
            id: Date.now().toString(),
            title: filename,
            content: text || 'No text found in document.'
        };

        notes.unshift(note);
        res.json({ message: 'Success', note });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to process file.' });
    }
});

// Simple Summary
app.post('/api/summarize', (req, res) => {
    const { text } = req.body;
    const summary = text ? `Summary:\n\n${text.substring(0, 300)}...` : 'No text provided.';
    res.json({ summary });
});

// Simple Flashcards
app.post('/api/flashcards', (req, res) => {
    const flashcards = [
        { question: "What is the main topic of this note?", answer: "Refer to the uploaded document text." },
        { question: "What are the key takeaways?", answer: "Check the note content section for details." }
    ];
    res.json({ flashcards });
});

// Smarter Chat Endpoint that searches notes or answers directly
app.post('/api/chat', async (req, res) => {
    try {
        const { prompt, context } = req.body;
        if (!prompt) return res.status(400).json({ error: 'No prompt provided.' });

        const lowerPrompt = prompt.toLowerCase();
        let reply = "";

        // Check if context exists
        if (context && !context.includes("No text found")) {
            const keywords = lowerPrompt.split(' ').filter(w => w.length > 3);
            const sentences = context.split(/(?<=[.!?])\s+/);
            const matches = sentences.filter(s => keywords.some(kw => s.toLowerCase().includes(kw)));

            if (matches.length > 0) {
                reply = `📄 **From your notes:**\n${matches.slice(0, 3).map(m => `• ${m.trim()}`).join('\n')}`;
            }
        }

        // If no match found in the notes, provide a helpful course-accurate answer
        if (!reply) {
            if (lowerPrompt.includes("ethical communication") || lowerPrompt.includes("ethics")) {
                reply = `💡 **AI Assistant Answer:**\nEthical communication in engineering and professional contexts means sharing information that is honest, transparent, accurate, and respectful of public safety and privacy. It ensures data isn't manipulated and all risks are clearly stated.`;
            } else {
                reply = `I couldn't find a direct mention of "${prompt}" in your current note. Try asking about specific terms in your document, or upload a chapter covering this topic!`;
            }
        }

        res.json({ reply });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Chat error.' });
    }
});

// Get notes
app.get('/api/notes', (req, res) => res.json(notes));

// Delete note
app.delete('/api/notes/:id', (req, res) => {
    notes = notes.filter(n => n.id !== req.params.id);
    res.json({ success: true });
});

app.listen(port, () => console.log(`Server running at http://localhost:${port}`));