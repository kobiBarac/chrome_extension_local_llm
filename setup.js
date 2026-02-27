// LocalMind Setup Page Script
const OLLAMA_URL = 'http://localhost:11434';

// Recommended models with metadata
const RECOMMENDED_MODELS = [
  {
    name: 'llama3.2:3b',
    displayName: 'Llama 3.2 3B',
    tag: 'recommended',
    tagLabel: '⭐ Recommended',
    desc: 'Best balance of speed and quality. Great for emails, summaries, and general tasks.',
    size: '~2.0 GB',
    pullName: 'llama3.2:3b',
  },
  {
    name: 'phi4-mini',
    displayName: 'Phi-4 Mini 3.8B',
    tag: 'fast',
    tagLabel: '⚡ Fast',
    desc: 'Microsoft\'s efficient model with 128K context. Perfect for long documents.',
    size: '~2.5 GB',
    pullName: 'phi4-mini',
  },
  {
    name: 'mistral:7b',
    displayName: 'Mistral 7B',
    tag: 'powerful',
    tagLabel: '🔥 Powerful',
    desc: 'Higher quality responses. Best for complex writing and analysis tasks.',
    size: '~4.1 GB',
    pullName: 'mistral:7b',
  },
  {
    name: 'qwen2.5:3b',
    displayName: 'Qwen 2.5 3B',
    tag: 'fast',
    tagLabel: '🌐 Multilingual',
    desc: 'Excellent multilingual support and 128K context window.',
    size: '~2.0 GB',
    pullName: 'qwen2.5:3b',
  },
  {
    name: 'gemma3:4b',
    displayName: 'Gemma 3 4B',
    tag: 'fast',
    tagLabel: '🚀 Fast',
    desc: 'Google\'s efficient model. Good at instruction following.',
    size: '~2.5 GB',
    pullName: 'gemma3:4b',
  },
  {
    name: 'llama3.1:8b',
    displayName: 'Llama 3.1 8B',
    tag: 'powerful',
    tagLabel: '💪 Most Capable',
    desc: 'Best quality under 8B. Excellent for complex tasks. Needs 8GB+ RAM.',
    size: '~4.7 GB',
    pullName: 'llama3.1:8b',
  },
];

let installedModels = new Set();
let activePullController = null;
let currentPlatform = 'mac';

async function init() {
  detectPlatform();
  setupTabs();
  setupCopyButtons();
  await checkStatus();

  document.getElementById('retryBtn').addEventListener('click', checkStatus);
  document.getElementById('openChatBtn')?.addEventListener('click', () => {
    window.close();
  });
  document.getElementById('cancelPullBtn')?.addEventListener('click', cancelPull);
}

function detectPlatform() {
  const ua = navigator.userAgent;
  if (ua.includes('Mac')) currentPlatform = 'mac';
  else if (ua.includes('Win')) currentPlatform = 'windows';
  else currentPlatform = 'linux';

  // Activate correct tab
  const tabs = document.querySelectorAll('.tab-btn');
  tabs.forEach(t => {
    if (t.dataset.tab === currentPlatform) {
      t.classList.add('active');
    } else {
      t.classList.remove('active');
    }
  });

  // Show correct tab content
  document.querySelectorAll('.tab-content').forEach(tc => tc.classList.add('hidden'));
  const tabEl = document.getElementById(`tab-${currentPlatform}`);
  if (tabEl) tabEl.classList.remove('hidden');
  const corsEl = document.getElementById(`cors-${currentPlatform}`);
  if (corsEl) corsEl.classList.remove('hidden');
}

function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      currentPlatform = btn.dataset.tab;

      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      // Toggle platform tabs
      ['mac', 'linux', 'windows'].forEach(p => {
        const el = document.getElementById(`tab-${p}`);
        const corsEl = document.getElementById(`cors-${p}`);
        if (el) el.classList.toggle('hidden', p !== currentPlatform);
        if (corsEl) corsEl.classList.toggle('hidden', p !== currentPlatform);
      });
    });
  });
}

function setupCopyButtons() {
  document.querySelectorAll('.copy-btn[data-copy]').forEach(btn => {
    btn.addEventListener('click', () => {
      navigator.clipboard.writeText(btn.dataset.copy);
      const orig = btn.textContent;
      btn.textContent = 'Copied!';
      btn.classList.add('copied');
      setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove('copied');
      }, 2000);
    });
  });

  // Copy pull command button
  document.getElementById('copyPullCmd')?.addEventListener('click', () => {
    const cmd = document.getElementById('pullCmd').textContent;
    navigator.clipboard.writeText(cmd);
  });
}

async function checkStatus() {
  const banner = document.getElementById('statusBanner');
  const statusIcon = document.getElementById('statusIcon');
  const statusTitle = document.getElementById('statusTitle');
  const statusDesc = document.getElementById('statusDesc');
  const retryBtn = document.getElementById('retryBtn');

  statusIcon.textContent = '⏳';
  statusTitle.textContent = 'Checking Ollama status...';
  statusDesc.textContent = 'Connecting to localhost:11434';
  banner.className = 'status-banner';
  retryBtn.style.display = 'none';

  try {
    const resp = await fetch(`${OLLAMA_URL}/api/tags`, {
      signal: AbortSignal.timeout(4000),
    });

    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

    const data = await resp.json();
    const models = data.models || [];
    installedModels = new Set(models.map(m => m.name));

    statusIcon.textContent = '✅';
    statusTitle.textContent = `Ollama is running — ${models.length} model${models.length !== 1 ? 's' : ''} installed`;
    statusDesc.textContent = 'Connected to localhost:11434 successfully.';
    banner.className = 'status-banner success';

    // Mark step 1 as done
    document.getElementById('step1Num').classList.add('done');
    document.getElementById('step1Num').textContent = '✓';

    if (models.length > 0) {
      document.getElementById('step2Num').classList.add('done');
      document.getElementById('step2Num').textContent = '✓';
    }

    renderModelGrid(models);
    updateVerifyStatus(true, models.length > 0, models[0]?.name);
  } catch (e) {
    statusIcon.textContent = '❌';
    statusTitle.textContent = 'Ollama not detected';
    statusDesc.textContent = 'Make sure Ollama is installed and running. Follow Step 1 below.';
    banner.className = 'status-banner error';
    retryBtn.style.display = 'inline-flex';

    renderModelGrid([]);
    updateVerifyStatus(false, false);
  }
}

function renderModelGrid(installedList) {
  const grid = document.getElementById('modelGrid');
  grid.innerHTML = '';

  RECOMMENDED_MODELS.forEach(model => {
    const isInstalled = installedModels.has(model.name) ||
      installedModels.has(model.name.split(':')[0]);

    const card = document.createElement('div');
    card.className = `model-card ${isInstalled ? 'installed' : ''}`;

    card.innerHTML = `
      <div class="model-card-header">
        <span class="model-name">${model.displayName}</span>
        <span class="model-badge-tag tag-${isInstalled ? 'installed' : model.tag}">
          ${isInstalled ? '✓ Installed' : model.tagLabel}
        </span>
      </div>
      <div class="model-desc">${model.desc}</div>
      <div class="model-size">Size: ${model.size}</div>
      <button class="install-btn ${isInstalled ? 'installed' : ''}" data-model="${model.pullName}">
        ${isInstalled ? '✓ Installed' : '⬇ Install'}
      </button>
    `;

    const btn = card.querySelector('.install-btn');
    if (!isInstalled) {
      btn.addEventListener('click', () => installModel(model.pullName, model.displayName));
    }

    grid.appendChild(card);

    // Update pull command
    if (!installedList.length && RECOMMENDED_MODELS.indexOf(model) === 0) {
      document.getElementById('pullCmd').textContent = `ollama pull ${model.pullName}`;
    }
  });
}

async function installModel(modelName, displayName) {
  const progress = document.getElementById('pullProgress');
  const progressBar = document.getElementById('progressBar');
  const progressDetails = document.getElementById('progressDetails');
  const pullModelName = document.getElementById('pullModelName');

  progress.style.display = 'flex';
  pullModelName.textContent = `Downloading ${displayName}...`;
  progressBar.style.width = '0%';
  progressDetails.textContent = 'Starting download...';

  activePullController = new AbortController();

  try {
    const resp = await fetch(`${OLLAMA_URL}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: modelName, stream: true }),
      signal: activePullController.signal,
    });

    if (!resp.ok) {
      throw new Error(`Failed to start download: HTTP ${resp.status}`);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const lines = decoder.decode(value, { stream: true }).split('\n').filter(l => l.trim());

      for (const line of lines) {
        try {
          const data = JSON.parse(line);

          if (data.total && data.completed) {
            const pct = Math.round((data.completed / data.total) * 100);
            progressBar.style.width = `${pct}%`;
            const mb = (data.completed / 1024 / 1024).toFixed(0);
            const totalMb = (data.total / 1024 / 1024).toFixed(0);
            progressDetails.textContent = `${data.status} — ${mb} MB / ${totalMb} MB (${pct}%)`;
          } else if (data.status) {
            progressDetails.textContent = data.status;
            if (data.status.includes('100%') || data.status === 'success') {
              progressBar.style.width = '100%';
            }
          }

          if (data.status === 'success') {
            pullModelName.textContent = `✓ ${displayName} installed successfully!`;
            setTimeout(() => {
              progress.style.display = 'none';
              checkStatus();
            }, 2000);
            return;
          }
        } catch {
          // Skip malformed lines
        }
      }
    }

    // Completed
    pullModelName.textContent = `✓ ${displayName} installed!`;
    progressBar.style.width = '100%';
    setTimeout(() => {
      progress.style.display = 'none';
      checkStatus();
    }, 2000);

  } catch (err) {
    if (err.name === 'AbortError') {
      progressDetails.textContent = 'Download cancelled.';
    } else {
      progressDetails.textContent = `Error: ${err.message}`;
    }
    setTimeout(() => { progress.style.display = 'none'; }, 3000);
  } finally {
    activePullController = null;
  }
}

function cancelPull() {
  activePullController?.abort();
}

function updateVerifyStatus(ollamaOk, modelOk, modelName) {
  const vOllama = document.getElementById('v-ollama');
  const vModel = document.getElementById('v-model');
  const vModelText = document.getElementById('v-model-text');
  const readyActions = document.getElementById('readyActions');
  const step3Num = document.getElementById('step3Num');

  vOllama.className = `verify-item ${ollamaOk ? 'ok' : 'fail'}`;
  vModel.className = `verify-item ${modelOk ? 'ok' : 'fail'}`;

  if (modelName) {
    vModelText.textContent = `Model installed: ${modelName}`;
  }

  if (ollamaOk && modelOk) {
    readyActions.style.display = 'flex';
    step3Num.classList.add('done');
    step3Num.textContent = '✓';
  } else {
    readyActions.style.display = 'none';
  }
}

// Start
init();
