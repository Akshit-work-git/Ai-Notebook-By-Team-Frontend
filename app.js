document.addEventListener('DOMContentLoaded', () => {
    let currentNoteId = null;

    // DOM Elements
    const fileSelector = document.getElementById('file-selector');
    const uploadZone = document.getElementById('upload-zone');
    const noteTitle = document.getElementById('note-title');
    const noteContent = document.getElementById('note-content');
    const notesList = document.getElementById('notes-list');
    const summaryBtn = document.getElementById('summary-btn');
    const flashcardBtn = document.getElementById('flashcard-btn');
    const aiOutput = document.getElementById('ai-output');
    const chatBox = document.getElementById('chat-box');
    const chatInput = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');
    const deleteNoteBtn = document.getElementById('delete-note-btn');

    // Auth Elements
    const authOverlay = document.getElementById('auth-overlay');
    const authForm = document.getElementById('auth-form');
    const authNameInput = document.getElementById('auth-name');
    const authEmailInput = document.getElementById('auth-email');
    const authSubmitBtn = document.getElementById('auth-submit');
    const tabLogin = document.getElementById('tab-login');
    const tabSignup = document.getElementById('tab-signup');
    const userNameLabel = document.getElementById('user-name-label');
    const logoutBtn = document.getElementById('logout-btn');

    let isSignupMode = false;

    // Session Check
    const savedUser = localStorage.getItem('ai_notebook_user');
    if (savedUser) {
        userNameLabel.innerText = savedUser;
        if (authOverlay) authOverlay.hidden = true;
    } else {
        if (authOverlay) authOverlay.hidden = false;
    }

    if (tabLogin && tabSignup) {
        tabLogin.addEventListener('click', () => {
            isSignupMode = false;
            tabLogin.classList.add('active');
            tabSignup.classList.remove('active');
            authNameInput.hidden = true;
            authNameInput.removeAttribute('required');
            authSubmitBtn.innerText = "Login";
        });

        tabSignup.addEventListener('click', () => {
            isSignupMode = true;
            tabSignup.classList.add('active');
            tabLogin.classList.remove('active');
            authNameInput.hidden = false;
            authNameInput.setAttribute('required', 'true');
            authSubmitBtn.innerText = "Sign Up";
        });
    }

    if (authForm) {
        authForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const email = authEmailInput.value.trim();
            const name = isSignupMode ? authNameInput.value.trim() : email.split('@')[0];
            if (!email) return;

            localStorage.setItem('ai_notebook_user', name);
            userNameLabel.innerText = name;
            authOverlay.hidden = true;
            authForm.reset();
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            localStorage.removeItem('ai_notebook_user');
            userNameLabel.innerText = "Guest";
            authOverlay.hidden = false;
        });
    }

    // File Upload Handler
    if (uploadZone && fileSelector) {
        uploadZone.addEventListener('click', () => fileSelector.click());

        fileSelector.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const formData = new FormData();
            formData.append('file', file);

            aiOutput.hidden = false;
            aiOutput.innerText = "⏳ Uploading and extracting text...";

            try {
                const response = await fetch('/api/upload', {
                    method: 'POST',
                    body: formData
                });
                const data = await response.json();

                if (response.ok) {
                    currentNoteId = data.note.id;
                    noteTitle.innerText = data.note.title;
                    noteContent.innerText = data.note.content;
                    aiOutput.hidden = true;
                    loadNotesList();
                } else {
                    alert(data.error || "Upload failed.");
                    aiOutput.hidden = true;
                }
            } catch (err) {
                console.error('Upload error:', err);
                aiOutput.innerText = "Error connecting to server for upload.";
            }
        });
    }

    // Load Notes List
    async function loadNotesList() {
        try {
            const res = await fetch('/api/notes');
            const notes = await res.json();
            notesList.innerHTML = '';

            notes.forEach(note => {
                const li = document.createElement('li');
                li.className = 'nav-item';
                li.innerHTML = `<a href="#">📄 ${note.title}</a>`;
                li.addEventListener('click', (e) => {
                    e.preventDefault();
                    currentNoteId = note.id;
                    noteTitle.innerText = note.title;
                    noteContent.innerText = note.content;
                    aiOutput.hidden = true;
                });
                notesList.appendChild(li);
            });
        } catch (err) {
            console.error('Failed to load notes:', err);
        }
    }

    // Summary Generator
    if (summaryBtn) {
        summaryBtn.addEventListener('click', async () => {
            const text = noteContent.innerText;
            if (!text || text.includes("Upload a file")) {
                alert("Please load or upload a note first!");
                return;
            }

            aiOutput.hidden = false;
            aiOutput.innerText = "⏳ Generating summary...";

            try {
                const res = await fetch('/api/summarize', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text })
                });
                const data = await res.json();
                aiOutput.innerText = data.summary || "No summary returned.";
            } catch (err) {
                aiOutput.innerText = "Error generating summary.";
            }
        });
    }

    // Flashcard Extractor
    if (flashcardBtn) {
        flashcardBtn.addEventListener('click', async () => {
            const text = noteContent.innerText;
            if (!text || text.includes("Upload a file")) {
                alert("Please load or upload a note first!");
                return;
            }

            aiOutput.hidden = false;
            aiOutput.innerHTML = "⏳ Extracting flashcards...";

            try {
                const res = await fetch('/api/flashcards', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text })
                });
                const data = await res.json();
                
                aiOutput.innerHTML = '';
                if (data.flashcards) {
                    data.flashcards.forEach(fc => {
                        const card = document.createElement('div');
                        card.className = 'flashcard';
                        card.innerHTML = `<strong>Q: ${fc.question}</strong><br>A: ${fc.answer}`;
                        aiOutput.appendChild(card);
                    });
                }
            } catch (err) {
                aiOutput.innerText = "Error extracting flashcards.";
            }
        });
    }

    // AI Chatbot Handler
    async function sendChat() {
        const query = chatInput.value.trim();
        if (!query) return;

        chatBox.innerHTML += `<div class="chat-message user">${query}</div>`;
        chatInput.value = '';
        chatBox.scrollTop = chatBox.scrollHeight;

        try {
            const res = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    prompt: query, 
                    context: noteContent.innerText 
                })
            });
            const data = await res.json();
            chatBox.innerHTML += `<div class="chat-message ai">${data.reply}</div>`;
            chatBox.scrollTop = chatBox.scrollHeight;
        } catch (err) {
            chatBox.innerHTML += `<div class="chat-message ai">Error connecting to AI chat.</div>`;
        }
    }

    if (sendBtn && chatInput) {
        sendBtn.addEventListener('click', sendChat);
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') sendChat();
        });
    }

    // Delete Note Handler
    if (deleteNoteBtn) {
        deleteNoteBtn.addEventListener('click', async () => {
            if (!currentNoteId) {
                alert("No note selected to delete.");
                return;
            }

            try {
                await fetch(`/api/notes/${currentNoteId}`, { method: 'DELETE' });
                noteTitle.innerText = "Untitled Note.txt";
                noteContent.innerText = "Upload a file to see content here...";
                currentNoteId = null;
                aiOutput.hidden = true;
                loadNotesList();
            } catch (err) {
                console.error("Delete failed:", err);
            }
        });
    }

    loadNotesList();
});