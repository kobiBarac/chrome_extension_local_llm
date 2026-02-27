# LocalMind — Local AI Chrome Extension

A ChatGPT-like Chrome extension for chatting with locally running AI models via [Ollama](https://ollama.com). Your conversations stay **100% on your machine** — no data ever leaves your computer.

## Features

- **ChatGPT-like chat UI** with streaming responses
- **Context menu integration** — right-click selected text → "Send to LocalMind"
- **Quick prompts** for emails, summaries, writing improvement, translation
- **Model manager** — download and switch models from within the extension
- **Settings page** with custom system prompts and model configuration
- **Dark mode support** (follows system preference)
- **Manifest V3** compliant

## Quick Start

### 1. Install Ollama

```bash
# macOS (via Homebrew)
brew install ollama && brew services start ollama

# Linux
curl -fsSL https://ollama.com/install.sh | sh

# Windows: Download from https://ollama.com/download/windows
```

Or use the automated setup script:
```bash
bash scripts/install-ollama.sh
```

### 2. Enable CORS for Chrome Extensions

Chrome extensions require Ollama to allow cross-origin requests:

**macOS:**
```bash
launchctl setenv OLLAMA_ORIGINS "chrome-extension://*"
# Then restart Ollama from the menu bar
```

**Linux (systemd):**
```bash
sudo systemctl edit ollama
# Add:
# [Service]
# Environment="OLLAMA_ORIGINS=chrome-extension://*"
sudo systemctl daemon-reload && sudo systemctl restart ollama
```

**Windows:** Set `OLLAMA_ORIGINS=chrome-extension://*` as a System Environment Variable, then restart Ollama.

### 3. Download a Model

```bash
# Recommended — great balance of speed and quality (2 GB)
ollama pull llama3.2:3b

# Faster — Microsoft's model with 128K context (2.5 GB)
ollama pull phi4-mini

# More powerful (4 GB, needs 8GB RAM)
ollama pull mistral:7b

# Best multilingual support (2 GB)
ollama pull qwen2.5:3b
```

### 4. Install the Extension

1. Open Chrome → `chrome://extensions/`
2. Enable **Developer Mode** (top right)
3. Click **Load Unpacked** → select this folder
4. Click the LocalMind icon in your toolbar

## Recommended Models by Task

| Task | Recommended Model | Why |
|------|-------------------|-----|
| Email writing | `llama3.2:3b` or `phi4-mini` | Fast, precise, great at professional writing |
| Summarization | `qwen2.5:7b` or `phi4-mini` | Excellent at condensing long text (128K context) |
| General assistant | `llama3.2:3b` | Best balance of speed and quality for everyday tasks |
| Complex analysis | `mistral:7b` or `llama3.1:8b` | Higher quality reasoning for complex tasks |
| Code assistance | `qwen2.5-coder:3b` or `codellama:7b` | Specialized for programming tasks |
| Multilingual | `qwen2.5:3b` | Best multilingual support |

## Architecture

```
chrome_extension_local_llm/
├── manifest.json         # Chrome Extension Manifest V3
├── popup.html/css/js     # Main chat interface
├── setup.html/css/js     # Onboarding & model installation page
├── options.html/css/js   # Settings page
├── background.js         # Service worker (context menus, messaging)
├── content.js            # Content script (text selection)
├── icons/                # Extension icons (16, 32, 48, 128px)
├── generate_icons.py     # Icon generation script
└── scripts/
    └── install-ollama.sh # Automated Ollama setup script
```

### How Streaming Works

Streaming is handled **directly in the popup** (not through the service worker) to avoid the 30-second MV3 service worker termination timeout. The popup uses `fetch()` with `stream: true` against the Ollama `/api/chat` endpoint.

### CORS

The extension uses `host_permissions` for `http://localhost/*` which grants the background service worker network access. The popup also fetches directly from localhost. Users must set `OLLAMA_ORIGINS=chrome-extension://*` to allow Ollama to accept these requests.

## Why Ollama?

- **Simple REST API** at `localhost:11434` — works perfectly with Chrome extensions
- **Streaming support** via chunked transfer encoding
- **Huge model library** — 1000s of models available with `ollama pull <name>`
- **Runs as a background service** — always available when your computer is on
- **OpenAI-compatible API** — easy to integrate and extend
- **Free and open source**

### What about BitNet?

Microsoft's BitNet (1-bit quantization, ~0.4 GB) is extremely efficient but **does not yet have Ollama support** (as of 2026). It requires the separate `bitnet.cpp` framework. For now, `llama3.2:3b` offers an excellent balance of small size (~2 GB) and quality. BitNet support will be added when Ollama implements it.

## Privacy

All AI inference runs locally on your machine. No API keys, no cloud services, no data collection. Your conversations are stored locally in Chrome's extension storage.
