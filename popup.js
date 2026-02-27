// LocalMind Popup Script
// Handles chat UI, Ollama API communication, and state management

const OLLAMA_DEFAULT_URL = 'http://localhost:11434';
const STORAGE_KEYS = {
  MESSAGES: 'chat_messages',
  MODEL: 'selected_model',
  OLLAMA_URL: 'ollama_url',
  SYSTEM_PROMPT: 'system_prompt',
};

const DEFAULT_SYSTEM_PROMPT = `You are a helpful AI assistant. You help users with tasks like writing emails, summarizing text, improving writing, translating, and general questions. Be concise, clear, and professional in your responses.`;

// State
let state = {
  messages: [],
  model: '',
  ollamaUrl: OLLAMA_DEFAULT_URL,
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  isStreaming: false,
  abortController: null,
};

// DOM Elements
const els = {
  messages: document.getElementById('messages'),
  welcome: document.getElementById('welcome'),
  userInput: document.getElementById('userInput'),
  sendBtn: document.getElementById('sendBtn'),
  modelSelect: document.getElementById('modelSelect'),
  statusBar: document.getElementById('statusBar'),
  statusIndicator: document.getElementById('statusIndicator'),
  statusText: document.getElementById('statusText'),
  setupNotice: document.getElementById('setupNotice'),
  setupBtn: document.getElementById('setupBtn'),
  newChatBtn: document.getElementById('newChatBtn'),
  settingsBtn: document.getElementById('settingsBtn'),
  charCount: document.getElementById('charCount'),
  modelBadge: document.getElementById('modelBadge'),
};

// ===== Initialization =====
async function init() {
  await loadSettings();
  await loadMessages();
  setupEventListeners();
  await checkOllamaStatus();
  autoResizeTextarea();
}

async function loadSettings() {
  const stored = await chrome.storage.local.get([
    STORAGE_KEYS.MODEL,
    STORAGE_KEYS.OLLAMA_URL,
    STORAGE_KEYS.SYSTEM_PROMPT,
  ]);
  if (stored[STORAGE_KEYS.OLLAMA_URL]) state.ollamaUrl = stored[STORAGE_KEYS.OLLAMA_URL];
  if (stored[STORAGE_KEYS.MODEL]) state.model = stored[STORAGE_KEYS.MODEL];
  if (stored[STORAGE_KEYS.SYSTEM_PROMPT]) state.systemPrompt = stored[STORAGE_KEYS.SYSTEM_PROMPT];
}

async function loadMessages() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.MESSAGES);
  if (stored[STORAGE_KEYS.MESSAGES]?.length > 0) {
    state.messages = stored[STORAGE_KEYS.MESSAGES];
    renderAllMessages();
    hideWelcome();
  }
}

async function saveMessages() {
  // Keep last 100 messages to avoid storage limits
  const trimmed = state.messages.slice(-100);
  await chrome.storage.local.set({ [STORAGE_KEYS.MESSAGES]: trimmed });
}

// ===== Ollama API =====
async function checkOllamaStatus() {
  setStatus('loading', 'Connecting to Ollama...');
  try {
    const resp = await fetch(`${state.ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(3000) });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const models = data.models || [];
    populateModelSelector(models);
    setStatus('connected', `Connected — ${models.length} model${models.length !== 1 ? 's' : ''} available`);
    els.setupNotice.style.display = 'none';
  } catch (e) {
    setStatus('disconnected', 'Ollama not running — click setup');
    els.setupNotice.style.display = 'flex';
    populateModelSelector([]);
  }
}

function populateModelSelector(models) {
  els.modelSelect.innerHTML = '';

  if (models.length === 0) {
    els.modelSelect.innerHTML = '<option value="">No models found</option>';
    els.modelBadge.textContent = 'No model';
    return;
  }

  models.forEach(m => {
    const opt = document.createElement('option');
    opt.value = m.name;
    opt.textContent = m.name.replace(':latest', '');
    if (m.name === state.model || (!state.model && models.indexOf(m) === 0)) {
      opt.selected = true;
    }
    els.modelSelect.appendChild(opt);
  });

  // Set model to first if not stored
  if (!state.model || !models.find(m => m.name === state.model)) {
    state.model = models[0]?.name || '';
  }
  updateModelBadge();
}

function updateModelBadge() {
  const name = els.modelSelect.value || state.model;
  els.modelBadge.textContent = name ? name.replace(':latest', '') : 'No model';
}

async function sendMessage(content) {
  if (!content.trim() || state.isStreaming) return;

  const model = els.modelSelect.value || state.model;
  if (!model) {
    showError('No model selected. Please install a model first.');
    return;
  }

  // Add user message
  const userMsg = { role: 'user', content: content.trim(), ts: Date.now() };
  state.messages.push(userMsg);
  appendMessage(userMsg);
  hideWelcome();

  // Clear input
  els.userInput.value = '';
  els.userInput.style.height = 'auto';
  updateCharCount();
  setSendEnabled(false);

  // Show typing indicator
  const typingEl = showTypingIndicator();

  // Prepare messages for API (include system prompt)
  const apiMessages = [
    { role: 'system', content: state.systemPrompt },
    ...state.messages.map(m => ({ role: m.role, content: m.content })),
  ];

  // Start streaming
  state.isStreaming = true;
  state.abortController = new AbortController();
  setSendBtnStop();

  let aiContent = '';
  let aiMsgEl = null;

  try {
    const response = await fetch(`${state.ollamaUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: apiMessages,
        stream: true,
        options: {
          temperature: 0.7,
          num_predict: 2048,
        },
      }),
      signal: state.abortController.signal,
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`API error ${response.status}: ${errText}`);
    }

    // Remove typing indicator, create AI bubble
    typingEl.remove();
    const aiMsg = { role: 'assistant', content: '', ts: Date.now() };
    state.messages.push(aiMsg);
    aiMsgEl = appendMessage(aiMsg, true);

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n').filter(l => l.trim());

      for (const line of lines) {
        try {
          const data = JSON.parse(line);
          if (data.message?.content) {
            aiContent += data.message.content;
            // Update last message in state
            state.messages[state.messages.length - 1].content = aiContent;
            updateMessageBubble(aiMsgEl, aiContent);
            scrollToBottom();
          }
          if (data.done) break;
        } catch {
          // Skip malformed JSON lines
        }
      }
    }

    await saveMessages();
  } catch (err) {
    typingEl?.remove();
    if (err.name === 'AbortError') {
      // User stopped — keep partial response
      if (aiContent && aiMsgEl) {
        state.messages[state.messages.length - 1].content = aiContent + ' *(stopped)*';
        await saveMessages();
      } else if (!aiContent) {
        // Remove empty AI message if stopped before any content
        state.messages.pop();
      }
    } else {
      if (aiMsgEl) aiMsgEl.remove();
      if (state.messages[state.messages.length - 1]?.role === 'assistant') {
        state.messages.pop();
      }
      showError(`Error: ${err.message}`);
      console.error('Ollama API error:', err);
    }
  } finally {
    state.isStreaming = false;
    state.abortController = null;
    setSendBtnSend();
    updateSendButtonState();
  }
}

// ===== Rendering =====
function renderAllMessages() {
  // Clear existing messages except welcome
  const msgEls = els.messages.querySelectorAll('.message');
  msgEls.forEach(el => el.remove());

  state.messages.forEach(msg => appendMessage(msg));
  scrollToBottom();
}

function appendMessage(msg, isStreaming = false) {
  const wrapper = document.createElement('div');
  wrapper.className = `message ${msg.role}`;

  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.textContent = msg.role === 'user' ? '👤' : '🤖';

  const content = document.createElement('div');
  content.style.maxWidth = '80%';
  content.style.minWidth = '0';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  if (msg.role === 'assistant') {
    bubble.innerHTML = renderMarkdown(msg.content);
  } else {
    bubble.textContent = msg.content;
  }

  const meta = document.createElement('div');
  meta.className = 'message-meta';
  meta.textContent = formatTime(msg.ts);

  // Copy button for AI messages
  if (msg.role === 'assistant') {
    const actions = document.createElement('div');
    actions.className = 'message-actions';

    const copyBtn = document.createElement('button');
    copyBtn.className = 'msg-action-btn';
    copyBtn.textContent = '📋 Copy';
    copyBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(msg.content);
      copyBtn.textContent = '✓ Copied';
      setTimeout(() => { copyBtn.textContent = '📋 Copy'; }, 2000);
    });

    actions.appendChild(copyBtn);
    content.appendChild(bubble);
    content.appendChild(meta);
    content.appendChild(actions);
  } else {
    content.appendChild(bubble);
    content.appendChild(meta);
  }

  wrapper.appendChild(avatar);
  wrapper.appendChild(content);
  els.messages.appendChild(wrapper);
  scrollToBottom();

  return wrapper;
}

function updateMessageBubble(msgEl, content) {
  if (!msgEl) return;
  const bubble = msgEl.querySelector('.bubble');
  if (bubble) {
    bubble.innerHTML = renderMarkdown(content);
  }
}

function showTypingIndicator() {
  const wrapper = document.createElement('div');
  wrapper.className = 'message ai';
  wrapper.id = 'typing-indicator';

  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.textContent = '🤖';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  const dots = document.createElement('div');
  dots.className = 'typing-indicator';
  for (let i = 0; i < 3; i++) {
    const dot = document.createElement('div');
    dot.className = 'typing-dot';
    dots.appendChild(dot);
  }

  bubble.appendChild(dots);
  wrapper.appendChild(avatar);
  wrapper.appendChild(bubble);
  els.messages.appendChild(wrapper);
  scrollToBottom();

  return wrapper;
}

function showError(message) {
  const wrapper = document.createElement('div');
  wrapper.className = 'message error';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = message;

  wrapper.appendChild(bubble);
  els.messages.appendChild(wrapper);
  scrollToBottom();
}

function hideWelcome() {
  if (els.welcome) els.welcome.style.display = 'none';
}

function showWelcome() {
  if (els.welcome) els.welcome.style.display = 'flex';
}

function scrollToBottom() {
  requestAnimationFrame(() => {
    els.messages.scrollTop = els.messages.scrollHeight;
  });
}

// ===== Markdown Renderer (lightweight) =====
function renderMarkdown(text) {
  if (!text) return '';

  let html = escapeHtml(text);

  // Code blocks
  html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    return `<pre><code class="lang-${lang}">${code.trim()}</code></pre>`;
  });

  // Inline code
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Bold
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/__([^_]+)__/g, '<strong>$1</strong>');

  // Italic
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  html = html.replace(/_([^_]+)_/g, '<em>$1</em>');

  // Unordered lists
  html = html.replace(/^[•\-\*] (.+)$/gm, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');

  // Ordered lists
  html = html.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');

  // Headers
  html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
  html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
  html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');

  // Paragraphs (double newlines)
  html = html.replace(/\n\n/g, '</p><p>');

  // Line breaks
  html = html.replace(/\n/g, '<br>');

  return `<p>${html}</p>`;
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ===== UI State =====
function setStatus(type, text) {
  els.statusIndicator.className = `status-indicator ${type}`;
  els.statusText.textContent = text;
}

function setSendEnabled(enabled) {
  els.sendBtn.disabled = !enabled;
}

function setSendBtnStop() {
  els.sendBtn.classList.add('stop');
  els.sendBtn.title = 'Stop generating';
  els.sendBtn.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <rect x="4" y="4" width="16" height="16" rx="2"/>
    </svg>`;
  els.sendBtn.disabled = false;
}

function setSendBtnSend() {
  els.sendBtn.classList.remove('stop');
  els.sendBtn.title = 'Send message';
  els.sendBtn.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
      <path d="M22 2L11 13M22 2L15 22 11 13 2 9l20-7z"/>
    </svg>`;
}

function updateSendButtonState() {
  if (!state.isStreaming) {
    els.sendBtn.disabled = !els.userInput.value.trim();
  }
}

function updateCharCount() {
  const len = els.userInput.value.length;
  els.charCount.textContent = `${len} / 32000`;
  els.charCount.style.color = len > 28000 ? 'var(--danger)' : 'var(--text-muted)';
}

function autoResizeTextarea() {
  els.userInput.style.height = 'auto';
  const newHeight = Math.min(els.userInput.scrollHeight, 120);
  els.userInput.style.height = `${newHeight}px`;
}

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ===== Event Listeners =====
function setupEventListeners() {
  // Send message
  els.sendBtn.addEventListener('click', () => {
    if (state.isStreaming) {
      state.abortController?.abort();
    } else {
      sendMessage(els.userInput.value);
    }
  });

  // Keyboard shortcuts
  els.userInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!state.isStreaming && els.userInput.value.trim()) {
        sendMessage(els.userInput.value);
      }
    }
  });

  // Auto-resize textarea
  els.userInput.addEventListener('input', () => {
    autoResizeTextarea();
    updateCharCount();
    updateSendButtonState();
  });

  // Model selection
  els.modelSelect.addEventListener('change', () => {
    state.model = els.modelSelect.value;
    chrome.storage.local.set({ [STORAGE_KEYS.MODEL]: state.model });
    updateModelBadge();
  });

  // New chat
  els.newChatBtn.addEventListener('click', clearChat);

  // Settings
  els.settingsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // Setup button
  els.setupBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('setup.html') });
  });

  // Quick prompts
  document.querySelectorAll('.quick-prompt').forEach(btn => {
    btn.addEventListener('click', () => {
      const prompt = btn.dataset.prompt;
      els.userInput.value = prompt;
      els.userInput.focus();
      // Position cursor at end
      els.userInput.setSelectionRange(prompt.length, prompt.length);
      autoResizeTextarea();
      updateCharCount();
      updateSendButtonState();
    });
  });

  // Listen for messages from background (context menu)
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'INSERT_TEXT') {
      els.userInput.value = msg.text;
      els.userInput.focus();
      autoResizeTextarea();
      updateCharCount();
      updateSendButtonState();
    }
    if (msg.type === 'OLLAMA_SETTINGS_CHANGED') {
      loadSettings().then(() => checkOllamaStatus());
    }
  });
}

async function clearChat() {
  if (state.isStreaming) {
    state.abortController?.abort();
  }
  state.messages = [];
  await saveMessages();

  // Remove all message elements
  const msgEls = els.messages.querySelectorAll('.message');
  msgEls.forEach(el => el.remove());

  showWelcome();
}

// ===== Check for pending context menu text =====
async function checkPendingText() {
  try {
    const resp = await chrome.runtime.sendMessage({ type: 'GET_PENDING_TEXT' });
    if (resp?.text) {
      els.userInput.value = resp.text;
      els.userInput.focus();
      autoResizeTextarea();
      updateCharCount();
      updateSendButtonState();
    }
  } catch {
    // Background may not respond — ignore
  }
}

// ===== Start =====
init().then(() => checkPendingText());
