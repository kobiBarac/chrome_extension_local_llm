// LocalMind Background Service Worker
// Handles context menus, notifications, and inter-component messaging

const CONTEXT_MENU_ID = 'localmind-send';
const STORAGE_KEYS = {
  CONTEXT_MENU: 'context_menu_enabled',
  OLLAMA_URL: 'ollama_url',
};

// ===== Initialization =====
// Register event listeners at top level (required for MV3 service workers)
chrome.runtime.onInstalled.addListener(onInstalled);
chrome.contextMenus.onClicked.addListener(onContextMenuClicked);
chrome.runtime.onMessage.addListener(onMessage);
chrome.storage.onChanged.addListener(onStorageChanged);

async function onInstalled(details) {
  // Open setup page on first install
  if (details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('setup.html') });
  }

  await setupContextMenu();
}

// ===== Context Menu =====
async function setupContextMenu() {
  const settings = await chrome.storage.local.get(STORAGE_KEYS.CONTEXT_MENU);
  const enabled = settings[STORAGE_KEYS.CONTEXT_MENU] !== false; // default true

  // Remove existing menus first
  await chrome.contextMenus.removeAll();

  if (enabled) {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Send to LocalMind',
      contexts: ['selection'],
    });

    chrome.contextMenus.create({
      id: 'localmind-summarize',
      title: 'Summarize with LocalMind',
      contexts: ['selection'],
    });

    chrome.contextMenus.create({
      id: 'localmind-improve',
      title: 'Improve writing with LocalMind',
      contexts: ['selection'],
    });

    chrome.contextMenus.create({
      id: 'localmind-email',
      title: 'Draft email response with LocalMind',
      contexts: ['selection'],
    });
  }
}

async function onContextMenuClicked(info, tab) {
  const selectedText = info.selectionText || '';

  let promptText = selectedText;

  switch (info.menuItemId) {
    case 'localmind-summarize':
      promptText = `Summarize the following text in 3-5 concise bullet points:\n\n${selectedText}`;
      break;
    case 'localmind-improve':
      promptText = `Improve the writing and clarity of this text while maintaining the original meaning:\n\n${selectedText}`;
      break;
    case 'localmind-email':
      promptText = `Draft a professional email response to this:\n\n${selectedText}`;
      break;
    case CONTEXT_MENU_ID:
    default:
      promptText = selectedText;
      break;
  }

  // Open the popup with the selected text
  // We can't directly open the popup, so we store the text and notify
  await chrome.storage.local.set({ 'pending_context_text': promptText });

  // Try to send message to popup if it's open
  try {
    const views = chrome.extension.getViews({ type: 'popup' });
    if (views.length > 0) {
      chrome.runtime.sendMessage({ type: 'INSERT_TEXT', text: promptText });
    }
  } catch {
    // Popup not open — text is stored in storage for when popup opens
  }

  // Show a notification
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon48.png',
    title: 'LocalMind',
    message: 'Text ready! Click the LocalMind icon to continue.',
  });
}

// ===== Message Handler =====
function onMessage(message, sender, sendResponse) {
  switch (message.type) {
    case 'SETTINGS_CHANGED':
      setupContextMenu();
      sendResponse({ ok: true });
      break;

    case 'GET_PENDING_TEXT':
      chrome.storage.local.get('pending_context_text', (data) => {
        const text = data.pending_context_text || '';
        if (text) {
          chrome.storage.local.remove('pending_context_text');
        }
        sendResponse({ text });
      });
      return true; // Keep channel open for async response

    case 'CHECK_OLLAMA':
      checkOllamaConnection().then(result => sendResponse(result));
      return true;

    default:
      break;
  }
}

// ===== Storage Change Handler =====
function onStorageChanged(changes) {
  if (changes[STORAGE_KEYS.CONTEXT_MENU]) {
    setupContextMenu();
  }
}

// ===== Ollama Health Check =====
async function checkOllamaConnection() {
  const settings = await chrome.storage.local.get(STORAGE_KEYS.OLLAMA_URL);
  const url = settings[STORAGE_KEYS.OLLAMA_URL] || 'http://localhost:11434';

  try {
    const resp = await fetch(`${url}/api/tags`, {
      signal: AbortSignal.timeout(3000),
    });
    const data = await resp.json();
    return {
      connected: true,
      models: data.models || [],
      url,
    };
  } catch {
    return { connected: false, models: [], url };
  }
}
