"use server"

import { pool } from '@/lib/db';
import { randomUUID } from 'crypto';
import fs from 'fs/promises';
import path from 'path';

const STORAGE_DIR = path.join(process.cwd(), 'storage');
const CHATS_FILE = path.join(STORAGE_DIR, 'chats.json');

// ─── Local JSON Store Helpers ───────────────────────────────────────────────

async function ensureStorage() {
  try {
    await fs.mkdir(STORAGE_DIR, { recursive: true });
  } catch (err) {
    // Ignore if exists
  }
}

async function readLocalStore(): Promise<{
  conversations: ConversationItem[];
  messages: MessageItem[];
}> {
  await ensureStorage();
  try {
    const data = await fs.readFile(CHATS_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    return { conversations: [], messages: [] };
  }
}

async function writeLocalStore(data: {
  conversations: ConversationItem[];
  messages: MessageItem[];
}) {
  await ensureStorage();
  await fs.writeFile(CHATS_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
const GROQ_MODEL = "llama-3.3-70b-versatile"

// ─── Types ───────────────────────────────────────────────────────────────────

export type ConversationItem = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

export type MessageItem = {
  id: number;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Generate a short title from a prompt (max 6 words, title-cased). */
function generateTitle(prompt: string): string {
  const words = prompt.trim().split(/\s+/).slice(0, 6);
  return words
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

// ─── Conversation Actions ─────────────────────────────────────────────────────

/** Create a new conversation. If firstPrompt given, generate a title from it. */
export async function createConversation(firstPrompt?: string) {
  const id = randomUUID();
  const title = firstPrompt ? generateTitle(firstPrompt) : 'New Chat';
  try {
    await pool.execute(
      `INSERT INTO conversations (id, title) VALUES (?, ?)`,
      [id, title]
    );
    return { id, title };
  } catch (error) {
    console.warn('DB unavailable, using local file storage:', error);
    
    const store = await readLocalStore();
    const now = new Date().toISOString();
    store.conversations.unshift({ id, title, created_at: now, updated_at: now });
    await writeLocalStore(store);
    
    return { id, title };
  }
}

/** Update the title of a conversation (e.g. after the first message). */
export async function updateConversationTitle(conversationId: string, title: string) {
  try {
    await pool.execute(
      `UPDATE conversations SET title = ? WHERE id = ?`,
      [title, conversationId]
    );
    return { success: true };
  } catch (error) {
    console.warn('DB unavailable, updating title in local file:', error);
    const store = await readLocalStore();
    const conv = store.conversations.find(c => c.id === conversationId);
    if (conv) {
      conv.title = title;
      conv.updated_at = new Date().toISOString();
      await writeLocalStore(store);
    }
    return { success: true }; // Return success even if only saved to file
  }
}

/** Fetch all conversations ordered newest first. */
export async function getConversations() {
  try {
    const [rows] = await pool.execute(
      `SELECT id, title, created_at, updated_at FROM conversations ORDER BY updated_at DESC`
    );
    return { conversations: rows as ConversationItem[] };
  } catch (error) {
    console.warn('DB unavailable, fetching conversations from local file:', error);
    const store = await readLocalStore();
    // Sort by updated_at DESC
    const sorted = [...store.conversations].sort((a, b) => 
      new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    );
    return { conversations: sorted };
  }
}

/** Fetch all messages for a given conversation, ordered oldest first. */
export async function getMessages(conversationId: string) {
  try {
    const [rows] = await pool.execute(
      `SELECT id, conversation_id, role, content, timestamp
       FROM messages
       WHERE conversation_id = ?
       ORDER BY timestamp ASC`,
      [conversationId]
    );
    return { messages: rows as MessageItem[] };
  } catch (error) {
    console.warn('DB unavailable, fetching messages from local file:', error);
    const store = await readLocalStore();
    const filtered = store.messages.filter(m => m.conversation_id === conversationId);
    return { messages: filtered };
  }
}

/** Save a single message to the DB. */
export async function saveMessage(
  conversationId: string,
  role: 'user' | 'assistant',
  content: string
) {
  const now = new Date().toISOString();
  try {
    await pool.execute(
      `INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)`,
      [conversationId, role, content]
    );
    await pool.execute(
      `UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [conversationId]
    );
    return { success: true };
  } catch (error) {
    console.warn('DB unavailable, saving message to local file:', error);
    const store = await readLocalStore();
    const newMessage: MessageItem = {
      id: Date.now() + Math.floor(Math.random() * 1000), // Fake ID
      conversation_id: conversationId,
      role,
      content,
      timestamp: now,
    };
    store.messages.push(newMessage);
    
    // Update conversation timestamp
    const conv = store.conversations.find(c => c.id === conversationId);
    if (conv) {
      conv.updated_at = now;
    }
    
    await writeLocalStore(store);
    return { success: true };
  }
}

// ─── Code Generation ──────────────────────────────────────────────────────────

export async function generateCode(
  prompt: string,
  type: "react" | "html",
  mode: "full" | "section" = "section",
  conversationId?: string | null,
  isFirstMessage?: boolean,
  codebase?: { filename: string; content: string }[]
) {
  if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
    return { error: "Please provide a valid prompt" }
  }

  // Validate API Key
  if (!process.env.GROQ_API_KEY) {
    console.error("GROQ_API_KEY is not defined in environment variables.");
    return { error: "API configuration error. Please check your .env.local file." };
  }

  try {
    let finalPrompt = "";

    if (mode === "full") {
      finalPrompt = (type === "react")
        ? `Act as a senior React engineer with 20+ years of experience.
Generate a HIGH-END, aesthetic, professional UI for ${prompt}.

DESIGN STYLE:
- Minimal, modern, premium (inspired by Apple / Stripe / Notion)
- Soft, cohesive color palette (avoid random bright colors)
- Generous whitespace and clean spacing
- Balanced layout (not cramped, not empty)
- Clear typography hierarchy (h1: 3rem, h2: 2rem, p: 1rem)
- Base font size: 16px. Hero title: 48-64px.

LAYOUT STRUCTURE:
- Clean sticky navbar
- Strong hero section (headline + subtext + CTA)
- 2–4 structured content sections (e.g. features, testimonials)
- Centered containers with max-width: 1200px.
- Call-to-action section
- Footer

NAVIGATION RULE (CRITICAL):
- DO NOT use <a href="/..."> or any real links for internal navigation.
- All navigation MUST stay inside the UI using state-based rendering.
- Use React.useState for page switching (e.g., const [page, setPage] = React.useState('home')).
- Use onClick handlers to switch state and conditionally render sections.
- Always override previous navigation patterns if they violate these rules.
- DO NOT use routing libraries.

TECHNICAL REQUIREMENTS:
- Your main component must be named App and written as "function App() { ... }".
- Use plain inline style objects only.
- Use flexbox or grid properly for consistent padding and margins.
- Responsive Design: Layout must be mobile-friendly and look perfect on all screen sizes.
- Ensure all elements use box-sizing: border-box.
- Buttons must look modern (rounded, well-spaced).
- Cards should have subtle shadows or borders.
- No "Lorem Ipsum" or repeated/meaningless text.
- No imports, no export default, no external CSS.
- Prefix your response with a <thought> block explaining your planning, design decisions, and architectural approach.
- Return ONLY the component code AFTER the <thought> block. NO explanations, NO markdown code blocks.
- Example:
  <thought>Plan: Hero with gradient, 3-feature grid...</thought>
  function App() { ... }`
        : `Act as a senior frontend engineer with 20+ years of experience.
Generate a HIGH-END, aesthetic, professional HTML/CSS webpage for ${prompt}.

DESIGN STYLE:
- Minimal, modern, premium (inspired by Apple / Stripe / Notion)
- Soft, cohesive color palette (avoid random bright colors)
- Generous whitespace and clean spacing
- Balanced layout (not cramped, not empty)
- Clear typography hierarchy (h1: 3rem, h2: 2rem, p: 1rem)
- Base font size: 16px. Hero title: 48-64px.

LAYOUT STRUCTURE:
- Clean sticky navbar
- Strong hero section (headline + subtext + CTA)
- 2–4 structured content sections (e.g. features, testimonials)
- Centered containers with max-width: 1200px.
- Call-to-action section
- Footer

NAVIGATION RULE (CRITICAL):
- DO NOT use real links (<a href="/...">) for internal navigation.
- Use <button> or <span> with onclick handlers to switch views.
- Show/hide sections using JavaScript and display: none / block.
- Always override previous navigation patterns if they violate these rules.

TECHNICAL REQUIREMENTS:
- Output must be a valid, standalone HTML document starting with <!DOCTYPE html>.
- Include <html>, <head>, and <body> tags.
- Use a single <style> tag in the head for all CSS.
- Use semantic HTML5 elements.
- Clean spacing, professional alignment, and clear visual hierarchy.
- Return ONLY the code AFTER the <thought> block. NO explanations, NO markdown code blocks.`;
    } else {
      // mode === "section"
      finalPrompt = (type === "react")
        ? `Act as a senior React engineer. Generate a modular, reusable UI SECTION for ${prompt}.
Requirements:
- Provide ONLY the functional component inside function App() { ... }.
- Professional, clean design.
- Use React.useState for internal state/navigation.
- NAVIGATION RULE: DO NOT use real links (<a href>).
- Use inline styles only.
- No imports, no export default.
- Prefix your response with a <thought> block explaining your planning.
- Return ONLY the component code AFTER the <thought> block. NO explanations, NO markdown code blocks.`
        : `Act as a senior frontend engineer. Generate a reusable UI SECTION in HTML/CSS for ${prompt}.
Requirements:
- Provide ONLY the HTML for the section.
- Include context-specific CSS inside a <style> tag.
- NAVIGATION RULE: DO NOT use real links (<a href>).
- Design must be professional, clean, and modern.
- Prefix your response with a <thought> block explaining your planning.
- Return ONLY the HTML/CSS code AFTER the <thought> block. NO explanations, NO markdown code blocks.`;
    }

    // Save user message to DB
    if (conversationId) {
      try {
        await saveMessage(conversationId, 'user', prompt);
        // Only update title on the first message of the conversation
        if (isFirstMessage) {
          await updateConversationTitle(conversationId, generateTitle(prompt));
        }
      } catch (dbError) {
        console.warn("Database error (saving user message):", dbError);
      }
    }

    // Prepare message history
    let historyMessages: { role: 'user' | 'assistant' | 'system'; content: string }[] = [];
    
    if (conversationId && !isFirstMessage) {
      try {
        const { messages: dbMessages } = await getMessages(conversationId);
        // Map DB messages to API format, limiting to last 20 messages for context (most recent)
        historyMessages = dbMessages.slice(-20).map(m => ({
          role: m.role as 'user' | 'assistant',
          content: m.content
        }));
      } catch (dbError) {
        console.warn("Database error (fetching history):", dbError);
      }
    }

    // Include Codebase Context if provided
    let contextPrompt = finalPrompt;
    if (codebase && codebase.length > 0) {
      const codebaseContext = codebase
        .map(f => `--- ${f.filename} ---\n${f.content}`)
        .join('\n\n');
      
      const modificationPrompt = `Act as a senior software engineer. You are provided with an existing codebase and asked to modify it based on a user request.
REQUIREMENTS:
- Modify the existing code ONLY where necessary.
- Return the UPDATED versions of the files that need changes.
- Ensure the code remains clean, consistent, and matches the existing style.
- NAVIGATION RULE: DO NOT use real links (<a href>). Use state-based navigation for React (React.useState) or onclick show/hide for HTML. Always override previous navigation patterns if they violate rules.
- Output ONLY the updated code. NO explanations. NO markdown.
- Do NOT rewrite everything if a small change suffices.
- If multiple files need changes, provide them clearly separated by filenames.

Codebase context:
${codebaseContext}

User Request: ${prompt}`;

      contextPrompt = modificationPrompt;
    }

    const apiMessages = [
      ...historyMessages,
      { role: "user", content: contextPrompt }
    ];

    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.GROQ_API_KEY || ''}`,
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: apiMessages,
        temperature: type === "react" ? 0.3 : 0.2,
        top_p: 0.95,
        max_tokens: 4096,
      }),
    })

    if (!response.ok) {
      const errBody = await response.text();
      console.error(`Groq API Error (${response.status}):`, errBody);
      return { error: `Groq request failed with status ${response.status}. Please check your API key.` };
    }

    const data = await response.json()
    let rawResponse = data.choices?.[0]?.message?.content?.trim() || ""

    // Extract thinking process
    let thinkingProcess = "";
    const thoughtMatch = rawResponse.match(/<thought>([\s\S]*?)<\/thought>/);
    if (thoughtMatch) {
      thinkingProcess = thoughtMatch[1].trim();
      rawResponse = rawResponse.replace(/<thought>[\s\S]*?<\/thought>/, "").trim();
    }

    let generatedCode = rawResponse;

    // Clean output strictly
    generatedCode = generatedCode
      .replace(/```(jsx?|tsx?|html|css)?/gi, "")
      .replace(/```/g, "")
      .replace(/^import\s+.*;$/gm, "")
      .replace(/^export\s+default\s+.*;$/gm, "")
      .trim()

    if (!generatedCode) {
      console.error("Groq API returned empty content.");
      return { error: "No code was generated. Please try again." }
    }

    // Save assistant message to DB
    if (conversationId) {
      try {
        // Store thinking process inside the content with a delimiter for now
        const savedContent = thinkingProcess 
          ? `[THOUGHT]${thinkingProcess}[/THOUGHT]\n${generatedCode}`
          : generatedCode;
        await saveMessage(conversationId, 'assistant', savedContent);
      } catch (dbError) {
        console.warn("Database error (saving assistant message):", dbError);
      }
    }

    return { code: generatedCode, thinkingProcess, title: generateTitle(prompt) }

  } catch (error) {
    console.error("Unexpected error in generateCode:", error)
    return {
      error: "An unexpected error occurred during code generation.",
    }
  }
}

// ─── Legacy ───────────────────────────────────────────────────────────────────

/** @deprecated Use getConversations() instead. Kept for backwards compat. */
export async function getChatHistory(userId?: number) {
  try {
    const [rows] = await pool.execute(`
      SELECT id, prompt as title, UNIX_TIMESTAMP(created_at) * 1000 as timestamp 
      FROM generated_code 
      ${userId ? 'WHERE user_id = ?' : ''}
      ORDER BY created_at DESC
    `, userId ? [userId] : []);

    return { history: rows as any[] }
  } catch (error) {
    console.warn("DB unavailable, fetching history from local file fallback:", error)
    const store = await readLocalStore();
    const history = store.conversations.map(c => ({
      id: c.id,
      title: c.title,
      timestamp: new Date(c.created_at).getTime()
    }));
    return { history }
  }
}
