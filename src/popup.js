const translateBtn   = document.getElementById('translateBtn');
const openOptionsBtn = document.getElementById('openOptionsBtn');
const closeBtn       = document.getElementById('closeBtn');
const statusEl       = document.getElementById('status');

// 相容層：支援 Chrome 和 Firefox
const ext = typeof browser !== 'undefined' ? browser : chrome;

// Debug log 元素
const debugSection = document.getElementById('debugSection');
const debugLogsEl = document.getElementById('debugLogs');
const clearDebugBtn = document.getElementById('clearDebugBtn');
const toggleDebugBtn = document.getElementById('toggleDebugBtn');

// ---- 雙 textbox 翻譯 ----
const sourceText   = document.getElementById('sourceText');
const targetText   = document.getElementById('targetText');
const transTextBtn = document.getElementById('transTextBtn');
const swapBtn      = document.getElementById('swapBtn');
const srcLangEl    = document.getElementById('srcLang');
const tgtLangEl    = document.getElementById('tgtLang');

// direction: 'en-zh' = 英文→繁體中文, 'zh-en' = 中文→英文
let direction = 'en-zh';

const LANG_NAMES = { 'zh-en': ['中文', '英文'], 'en-zh': ['英文', '繁體中文'] };
const TARGET_LANGS = { 'zh-en': 'English', 'en-zh': 'Traditional Chinese' };

function updateLangBar() {
  const [src, tgt] = LANG_NAMES[direction];
  srcLangEl.textContent = src;
  tgtLangEl.textContent = tgt;
}

swapBtn.addEventListener('click', () => {
  direction = direction === 'zh-en' ? 'en-zh' : 'zh-en';
  updateLangBar();
  // 交換兩個 textarea 的內容
  const tmp = sourceText.value;
  sourceText.value = targetText.value;
  targetText.value = tmp;
});

transTextBtn.addEventListener('click', async () => {
  const text = sourceText.value.trim();
  if (!text) return;

  transTextBtn.disabled = true;
  transTextBtn.textContent = '翻譯中...';
  targetText.value = '';

  ext.runtime.sendMessage(
    { type: 'translateText', text, targetLanguage: TARGET_LANGS[direction] },
    response => {
      transTextBtn.disabled = false;
      transTextBtn.textContent = '翻譯';
      if (ext.runtime.lastError) {
        targetText.value = `錯誤：${ext.runtime.lastError.message}`;
        return;
      }
      if (response?.error) {
        targetText.value = `錯誤：${response.error}`;
        return;
      }
      targetText.value = response?.translation || '（無翻譯結果）';
    }
  );
});

// 支援 Ctrl/Cmd+Enter 快速翻譯
sourceText.addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    transTextBtn.click();
  }
});

// ---- 整頁翻譯 ----
function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.style.color = isError ? '#c00' : '#333';
}

translateBtn.addEventListener('click', async () => {
  setStatus('正在翻譯頁面，請稍候...');

  const [tab] = await ext.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    setStatus('無法取得目前分頁。', true);
    return;
  }

  try {
    const response = await ext.tabs.sendMessage(tab.id, { type: 'requestTranslate' });
    if (response.success) {
      setStatus(`已翻譯 ${response.translatedCount || '全部'} 個段落。`);
    } else {
      setStatus(response.message || '翻譯失敗。', true);
    }
  } catch (error) {
    setStatus(`訊息傳遞錯誤：${error.message || '未收到回應，請確認本頁是否允許內容腳本執行。'}`, true);
  }
});

openOptionsBtn.addEventListener('click', () => {
  ext.runtime.openOptionsPage(() => {
    if (ext.runtime.lastError) {
      ext.tabs.create({ url: ext.runtime.getURL('src/options.html') });
    }
  });
});

// 關閉按鈕
closeBtn.addEventListener('click', () => {
  window.close();
});

// Debug log 功能
function renderDebugLogs(logs) {
  if (!logs || logs.length === 0) {
    debugLogsEl.innerHTML = '<div class="debug-log">無記錄</div>';
    return;
  }
  debugLogsEl.innerHTML = logs.map(log => `
    <div class="debug-log type-${log.type}">
      <span class="time">[${log.timestamp}]</span>
      <span class="type">${log.type}:</span>
      ${log.message}
    </div>
  `).reverse().join('');
}

async function loadDebugLogs() {
  try {
    const response = await ext.runtime.sendMessage({ type: 'getDebugLogs' });
    renderDebugLogs(response?.logs || []);
  } catch (error) {
    console.error('Failed to load debug logs:', error);
  }
}

clearDebugBtn.addEventListener('click', async () => {
  await ext.runtime.sendMessage({ type: 'clearDebugLogs' });
  renderDebugLogs([]);
});

toggleDebugBtn.addEventListener('click', () => {
  if (debugSection.classList.contains('show')) {
    debugSection.classList.remove('show');
    toggleDebugBtn.textContent = '顯示 Debug Log';
  } else {
    debugSection.classList.add('show');
    toggleDebugBtn.textContent = '隱藏';
    loadDebugLogs();
  }
});

// 載入時檢查 debug mode 設定
ext.storage.sync.get(['debugMode'], items => {
  if (items.debugMode) {
    debugSection.classList.add('show');
    toggleDebugBtn.textContent = '隱藏';
    loadDebugLogs();
    // 每 2 秒更新一次 log
    setInterval(loadDebugLogs, 2000);
  }
});

// 初始化語言標籤
updateLangBar();
