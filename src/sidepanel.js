const translateBtn   = document.getElementById('translateBtn');
const openOptionsBtn = document.getElementById('openOptionsBtn');
const statusEl       = document.getElementById('status');

// 相容層：支援 Chrome 和 Firefox
const ext = typeof browser !== 'undefined' ? browser : chrome;

// ---- 雙 textbox 翻譯 ----
const sourceText   = document.getElementById('sourceText');
const targetText   = document.getElementById('targetText');
const transTextBtn = document.getElementById('transTextBtn');
const swapBtn      = document.getElementById('swapBtn');
const srcLangEl    = document.getElementById('srcLang');
const tgtLangEl    = document.getElementById('tgtLang');

// direction: 'en-zh' = 英文→繁體中文，'zh-en' = 中文→英文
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

  try {
    const response = await ext.runtime.sendMessage({
      type: 'translateText',
      text,
      targetLanguage: TARGET_LANGS[direction]
    });
    transTextBtn.disabled = false;
    transTextBtn.textContent = '翻譯';
    if (response?.error) {
      targetText.value = `錯誤：${response.error}`;
      return;
    }
    targetText.value = response?.translation || '（無翻譯結果）';
  } catch (error) {
    transTextBtn.disabled = false;
    transTextBtn.textContent = '翻譯';
    targetText.value = `錯誤：${error.message}`;
  }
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

  // 側邊面板需要取得目前分頁的 ID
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

// 初始化語言標籤
updateLangBar();
