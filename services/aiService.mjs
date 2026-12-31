function sentencesOf(text) {
  return text.match(/[^.!?\n]+[.!?]?/g)?.map((s) => s.trim()).filter((s) => s.length > 8) || [text.trim()];
}

export function generateSummary(content) {
  const text = content.trim();
  if (!text) return 'No content to summarize.';

  const sentences = sentencesOf(text);
  const words = text.split(/\s+/).filter(Boolean);
  const counts = new Map();
  for (const word of words) {
    const clean = word.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (clean.length < 5) continue;
    counts.set(clean, (counts.get(clean) || 0) + 1);
  }
  const keyTerms = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([w]) => w);

  const bullets = sentences.slice(0, 6).map((s) => `• ${s}`);
  return [
    `Summary (${words.length} words, ${sentences.length} key lines)`,
    '',
    ...bullets,
    '',
    keyTerms.length ? `Key topics: ${keyTerms.join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function generateFlashcards(content) {
  const lines = content
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 20);

  const source = lines.length ? lines : sentencesOf(content);
  return source.slice(0, 8).map((chunk) => {
    const topic = chunk.split(/\s+/).slice(0, 6).join(' ');
    return {
      q: `What does the note say about "${topic}${chunk.split(/\s+/).length > 6 ? '...' : ''}"?`,
      a: chunk.trim(),
    };
  });
}

function relevantPassages(message, noteContent) {
  const words = message
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9]/g, ''))
    .filter((w) => w.length > 3);
  const sentences = sentencesOf(noteContent);
  if (!words.length) return sentences.slice(0, 3);
  return sentences
    .map((s) => {
      const sl = s.toLowerCase();
      const score = words.filter((w) => sl.includes(w)).length;
      return { s, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.s);
}

export function chatReply(message, noteContent = '') {
  const lower = message.toLowerCase().trim();
  const note = noteContent.trim();
  const hasNote = note.length > 0 && note !== 'Upload a file to see content here...';

  if (/^(hi|hello|hey)\b/.test(lower)) {
    return hasNote
      ? 'Hi! Ask anything about the open note, or use Summary and Flashcards on the left.'
      : 'Hi! Upload a TXT, PDF, DOC, or DOCX file, then ask me about it.';
  }

  if (lower.includes('help')) {
    return 'Upload a file, save it, then click Generate Summary, Extract Flashcards, or ask a question about the note.';
  }

  if (!hasNote) {
    return 'Open or upload a note first. I use that text as context for answers.';
  }

  if (lower.includes('summary') || lower.includes('summarize')) {
    return generateSummary(note);
  }

  if (lower.includes('flashcard') || lower.includes('quiz')) {
    const cards = generateFlashcards(note);
    return cards.map((c, i) => `${i + 1}. Q: ${c.q}\n   A: ${c.a}`).join('\n\n');
  }

  const hits = relevantPassages(message, note);
  if (hits.length) {
    return `From your note:\n\n${hits.map((h) => `• ${h}`).join('\n\n')}`;
  }

  return `I could not find a direct match for "${message}". Here is a short overview of the open note:\n\n${generateSummary(note)}`;
}
