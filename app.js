const BACKEND_URL = 'http://127.0.0.1:3000/api';

const chatInput = document.querySelector('.chat-input');
const sendBtn = document.querySelector('.send-btn');
const chatBox = document.querySelector('.ai-chat-box');
const summaryBtn = document.querySelector('.ai-features .ai-btn:nth-child(1)');
const flashcardBtn = document.querySelector('.ai-features .ai-btn:nth-child(2)');
const editorContent = document.querySelector('.note-viewer p');
const noteTitleEl = document.getElementById('note-title');
const saveNoteBtn = document.getElementById('save-note-btn');
const notesListEl = document.getElementById('notes-list');
let currentNoteId = null;

function getNoteContent() {
    return editorContent.textContent.trim();
}

function appendMessage(sender, text) {
    const msgDiv = document.createElement('div');
    msgDiv.classList.add('chat-message', sender);
    msgDiv.textContent = text;
    chatBox.appendChild(msgDiv);
    chatBox.scrollTop = chatBox.scrollHeight;
}

async function handleChatSubmit() {
    const message = chatInput.value.trim();
    if (!message) return;

    appendMessage('user', message);
    chatInput.value = '';

    try {
        const response = await fetch(`${BACKEND_URL}/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message, content: getNoteContent() }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Chat request failed.');
        appendMessage('ai', data.reply || 'No reply received.');
    } catch (err) {
        appendMessage('ai', `❌ ${err.message || 'Couldn\'t connect to backend server. Run: node server.mjs'}`);
    }
}

summaryBtn.addEventListener('click', async () => {
    const content = getNoteContent();
    if (!content || content === 'Upload a file to see content here...') {
        editorContent.textContent = '⚠️ Upload a note first, then generate a summary.';
        return;
    }

    editorContent.textContent = '🔄 Generating summary...';
    try {
        const res = await fetch(`${BACKEND_URL}/summary`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Summary request failed.');
        editorContent.innerHTML = `<strong>${data.summary}</strong>`;
    } catch (err) {
        editorContent.textContent = `❌ ${err.message || 'Failed to fetch summary from server.'}`;
    }
});

flashcardBtn.addEventListener('click', async () => {
    const content = getNoteContent();
    if (!content || content === 'Upload a file to see content here...') {
        editorContent.textContent = '⚠️ Upload a note first, then extract flashcards.';
        return;
    }

    editorContent.textContent = '🔄 Extracting key flashcards...';
    try {
        const res = await fetch(`${BACKEND_URL}/flashcards`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Flashcard request failed.');

        let htmlCards = '<h3>💡 Generated Flashcards</h3><br>';
        data.flashcards.forEach(card => {
            htmlCards += `<p><strong>Q:</strong> ${card.q}<br><strong>A:</strong> ${card.a}</p><br>`;
        });
        editorContent.innerHTML = htmlCards;
    } catch (err) {
        editorContent.textContent = `❌ ${err.message || 'Failed to load flashcards.'}`;
    }
});

sendBtn.addEventListener('click', handleChatSubmit);
chatInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') handleChatSubmit(); });
// File Upload Logic
const uploadZone = document.querySelector('.upload-zone');
const fileSelector = document.getElementById('file-selector');
// Trigger hidden file picker when the upload box is clicked
uploadZone.addEventListener('click', () => {
    fileSelector.click();
});

// Handle file selection
// Handle file selection
fileSelector.addEventListener('change', (event) => {
    const selectedFile = event.target.files[0];
    if (!selectedFile) return;

    // Update the note viewer title with your uploaded file name
    noteTitleEl.textContent = selectedFile.name;
    editorContent.textContent = "⌛ Reading file contents...";

    // Read file if it's a plain text file (.txt)
    if (selectedFile.type === "text/plain" || selectedFile.name.endsWith('.txt')) {
        const reader = new FileReader();
        reader.onload = (e) => {
            // Put the text into your editor workspace dynamically!
            editorContent.textContent = e.target.result;
        };
        reader.readAsText(selectedFile);
    } else {
        // Fallback placeholder message for PDFs/Word docs if no parsing backend is added yet
        editorContent.innerHTML = `⭐ <strong>${selectedFile.name} uploaded successfully!</strong><br><br>Ready for AI Analysis. Click 'Generate Summary' or 'Extract Flashcards' to begin!`;
    }

    currentNoteId = null; // uploading a new file starts a fresh (unsaved) note
});

// ---------- Notes: save / list / load ----------
async function saveCurrentNote() {
    const title = noteTitleEl.textContent.trim() || 'Untitled Note';
    const content = editorContent.textContent.trim();

    try {
        let res;
        if (currentNoteId) {
            res = await fetch(`${BACKEND_URL}/notes/${currentNoteId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, content }),
            });
        } else {
            res = await fetch(`${BACKEND_URL}/notes`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, content }),
            });
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save note.');

        currentNoteId = data.note.id;
        saveNoteBtn.textContent = '✅ Saved';
        setTimeout(() => (saveNoteBtn.textContent = '💾 Save Note'), 1500);
        loadNotesList();
    } catch (err) {
        saveNoteBtn.textContent = '❌ Save failed';
        setTimeout(() => (saveNoteBtn.textContent = '💾 Save Note'), 2000);
        console.error(err);
    }
}

async function loadNotesList() {
    try {
        const res = await fetch(`${BACKEND_URL}/notes`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load notes.');

        notesListEl.innerHTML = '';
        data.notes.forEach((note) => {
            const li = document.createElement('li');
            li.className = 'nav-item';
            const a = document.createElement('a');
            a.href = '#';
            a.textContent = note.title;
            a.addEventListener('click', (e) => {
                e.preventDefault();
                loadNote(note.id);
            });
            li.appendChild(a);
            notesListEl.appendChild(li);
        });
    } catch (err) {
        console.error('Could not load notes list:', err);
    }
}

async function loadNote(id) {
    try {
        const res = await fetch(`${BACKEND_URL}/notes/${id}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load note.');

        currentNoteId = data.note.id;
        noteTitleEl.textContent = data.note.title;
        editorContent.textContent = data.note.content;
    } catch (err) {
        console.error(err);
    }
}

saveNoteBtn.addEventListener('click', saveCurrentNote);
document.getElementById('nav-my-notes').addEventListener('click', (e) => {
    e.preventDefault();
    loadNotesList();
});

// Load the saved notes list on startup
loadNotesList();