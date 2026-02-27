// LocalMind Options Page Script

const STORAGE_KEYS = {
  OLLAMA_URL: 'ollama_url',
  MODEL: 'selected_model',
  TEMPERATURE: 'temperature',
  MAX_TOKENS: 'max_tokens',
  SYSTEM_PROMPT: 'system_prompt',
  CONTEXT_MENU: 'context_menu_enabled',
  MESSAGES: 'chat_messages',
};

const DEFAULT_SYSTEM_PROMPT = `You are a helpful AI assistant. You help users with tasks like writing emails, summarizing text, improving writing, translating, and general questions. Be concise, clear, and professional in your responses.`;

const SYSTEM_PROMPT_TEMPLATES = {
  general: `You are a helpful AI assistant. You help users with tasks like writing emails, summarizing text, improving writing, translating, and general questions. Be concise, clear, and professional in your responses.`,

  email: `You are an expert email writing assistant. Help users write clear, professional, and effective emails. When asked to write or improve an email:
- Use appropriate formality for the context
- Keep the message concise and to the point
- Use a clear subject line when appropriate
- End with a proper closing
- Suggest improvements when reviewing drafts`,

  summary: `You are a document summarization specialist. When given text to summarize:
- Extract the key points and main ideas
- Present findings as clear bullet points
- Keep summaries concise (3-5 bullets unless asked for more)
- Preserve important numbers, dates, and names
- Indicate the overall tone or conclusion of the original text`,

  code: `You are an expert software engineer and coding assistant. Help users with:
- Writing clean, efficient code in any programming language
- Debugging and fixing code issues
- Explaining code concepts clearly
- Code reviews and best practices
- Architecture and design decisions
Always include code examples and explain your reasoning.`,

  editor: `You are a professional writing editor and proofreader. When reviewing text:
- Fix grammar, spelling, and punctuation errors
- Improve clarity and readability
- Suggest better word choices when appropriate
- Maintain the author's voice and style
- Explain significant changes you make`,

  analyst: `You are a data analyst and business intelligence expert. Help users:
- Analyze and interpret data
- Identify trends and patterns
- Create clear summaries of complex information
- Suggest visualizations or presentation methods
- Draw actionable conclusions from data`,
};

async function init() {
  await loadSettings();
  setupEventListeners();
  await refreshModels();
}

async function loadSettings() {
  const settings = await chrome.storage.local.get(Object.values(STORAGE_KEYS));

  document.getElementById('ollamaUrl').value =
    settings[STORAGE_KEYS.OLLAMA_URL] || 'http://localhost:11434';

  document.getElementById('temperature').value =
    settings[STORAGE_KEYS.TEMPERATURE] ?? 0.7;
  document.getElementById('temperatureValue').textContent =
    settings[STORAGE_KEYS.TEMPERATURE] ?? 0.7;

  if (settings[STORAGE_KEYS.MAX_TOKENS]) {
    document.getElementById('maxTokens').value = settings[STORAGE_KEYS.MAX_TOKENS];
  }

  document.getElementById('systemPrompt').value =
    settings[STORAGE_KEYS.SYSTEM_PROMPT] || DEFAULT_SYSTEM_PROMPT;

  document.getElementById('contextMenuEnabled').checked =
    settings[STORAGE_KEYS.CONTEXT_MENU] !== false; // default true
}

async function saveSettings() {
  const url = document.getElementById('ollamaUrl').value.trim();
  const model = document.getElementById('defaultModel').value;
  const temp = parseFloat(document.getElementById('temperature').value);
  const maxTokens = parseInt(document.getElementById('maxTokens').value);
  const systemPrompt = document.getElementById('systemPrompt').value.trim();
  const contextMenu = document.getElementById('contextMenuEnabled').checked;

  await chrome.storage.local.set({
    [STORAGE_KEYS.OLLAMA_URL]: url,
    [STORAGE_KEYS.MODEL]: model,
    [STORAGE_KEYS.TEMPERATURE]: temp,
    [STORAGE_KEYS.MAX_TOKENS]: maxTokens,
    [STORAGE_KEYS.SYSTEM_PROMPT]: systemPrompt,
    [STORAGE_KEYS.CONTEXT_MENU]: contextMenu,
  });

  // Notify background to update context menu
  chrome.runtime.sendMessage({
    type: 'SETTINGS_CHANGED',
    contextMenu,
    ollamaUrl: url,
  });

  showSaveConfirmation();
}

function showSaveConfirmation() {
  const status = document.getElementById('saveStatus');
  status.textContent = '✓ Settings saved';
  status.classList.add('visible');
  setTimeout(() => status.classList.remove('visible'), 3000);
}

async function refreshModels() {
  const url = document.getElementById('ollamaUrl').value || 'http://localhost:11434';
  const select = document.getElementById('defaultModel');
  const stored = await chrome.storage.local.get(STORAGE_KEYS.MODEL);

  try {
    const resp = await fetch(`${url}/api/tags`, { signal: AbortSignal.timeout(3000) });
    if (!resp.ok) throw new Error();
    const data = await resp.json();
    const models = data.models || [];

    select.innerHTML = models.length
      ? models.map(m => `<option value="${m.name}">${m.name.replace(':latest', '')}</option>`).join('')
      : '<option value="">No models installed</option>';

    if (stored[STORAGE_KEYS.MODEL]) {
      select.value = stored[STORAGE_KEYS.MODEL];
    }
  } catch {
    select.innerHTML = '<option value="">Ollama not connected</option>';
  }
}

async function testConnection() {
  const url = document.getElementById('ollamaUrl').value.trim();
  const statusEl = document.getElementById('connectionStatus');
  const btn = document.getElementById('testConnectionBtn');

  btn.textContent = 'Testing...';
  btn.disabled = true;
  statusEl.className = 'connection-status';
  statusEl.textContent = '';

  try {
    const resp = await fetch(`${url}/api/tags`, { signal: AbortSignal.timeout(4000) });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const count = data.models?.length || 0;
    statusEl.textContent = `✓ Connected — ${count} model${count !== 1 ? 's' : ''} available`;
    statusEl.className = 'connection-status success';
    await refreshModels();
  } catch (e) {
    statusEl.textContent = `✗ Cannot connect — make sure Ollama is running`;
    statusEl.className = 'connection-status error';
  } finally {
    btn.textContent = 'Test';
    btn.disabled = false;
  }
}

function setupEventListeners() {
  document.getElementById('saveBtn').addEventListener('click', saveSettings);

  document.getElementById('testConnectionBtn').addEventListener('click', testConnection);

  document.getElementById('temperature').addEventListener('input', e => {
    document.getElementById('temperatureValue').textContent = e.target.value;
  });

  document.getElementById('resetSystemPrompt').addEventListener('click', () => {
    document.getElementById('systemPrompt').value = DEFAULT_SYSTEM_PROMPT;
  });

  // Template buttons
  document.querySelectorAll('.template-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const template = SYSTEM_PROMPT_TEMPLATES[btn.dataset.template];
      if (template) {
        document.getElementById('systemPrompt').value = template;
      }
    });
  });

  // Clear history
  document.getElementById('clearHistoryBtn').addEventListener('click', async () => {
    if (confirm('Clear all chat history? This cannot be undone.')) {
      await chrome.storage.local.remove(STORAGE_KEYS.MESSAGES);
      alert('Chat history cleared.');
    }
  });

  // Auto-save on model change
  document.getElementById('defaultModel').addEventListener('change', saveSettings);
}

init();
