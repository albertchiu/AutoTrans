// 相容層：支援 Chrome 和 Firefox
const ext = typeof browser !== 'undefined' ? browser : chrome;

const DEFAULT_SETTINGS = {
  endpoint: '',
  apiKey: '',
  targetLanguage: 'Chinese',
  model: 'openai/gpt-oss-120b',
  debugMode: false
};

// Debug log 儲存
let debugLogs = [];
const MAX_DEBUG_LOGS = 50;

function addDebugLog(type, message, data = null) {
  const timestamp = new Date().toLocaleTimeString('zh-TW');
  const log = { timestamp, type, message, data };
  debugLogs.push(log);
  if (debugLogs.length > MAX_DEBUG_LOGS) {
    debugLogs.shift();
  }
  console.log(`[AutoTrans ${type}] ${message}`, data || '');
}

// Firefox 需要 'contextMenus' 權限才會有此 API
const hasContextMenus = typeof ext.contextMenus !== 'undefined';

function createContextMenu() {
  if (!hasContextMenus) return;
  ext.contextMenus.create({
    id: 'translate-selection',
    title: 'Translate selection',
    contexts: ['selection']
  });
}

ext.runtime.onInstalled.addListener(() => {
  ext.storage.sync.get(Object.keys(DEFAULT_SETTINGS), items => {
    const missing = {};
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (items[key] === undefined) missing[key] = DEFAULT_SETTINGS[key];
    }
    if (Object.keys(missing).length > 0) {
      ext.storage.sync.set(missing);
    }
  });

  if (hasContextMenus) {
    ext.contextMenus.removeAll(() => {
      createContextMenu();
    });
  }
});

function buildRequestBody(items, settings) {
  const itemData = items.map(item => ({ id: item.id, text: item.text }));
  const prompt = `你是翻譯助理。請將以下文字翻譯成 ${settings.targetLanguage}，保留文字內容的原始結構。只回傳純 JSON 陣列，不要額外的說明文字、Markdown 標記或 code fence，每個項目包含 id 與 text。例如：[{"id":0,"text":"翻譯後文字"}]。\n\n輸入：${JSON.stringify(itemData)}`;

  return {
    model: settings.model,
    messages: [
      { role: 'system', content: '你是專業翻譯助手，回傳純 JSON 格式結果，僅包含 id 與 text。' },
      { role: 'user', content: prompt }
    ],
    temperature: 0.2
  };
}

function stripJsonFromResponse(rawText) {
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced) {
    return fenced[1].trim();
  }
  return rawText.trim();
}

function getStoredSettings() {
  return new Promise(resolve => {
    ext.storage.sync.get(Object.keys(DEFAULT_SETTINGS), items => {
      resolve(items);
    });
  });
}

async function translateItems(items) {
  const settings = await getStoredSettings();
  const config = {
    endpoint: settings.endpoint || DEFAULT_SETTINGS.endpoint,
    apiKey: settings.apiKey || DEFAULT_SETTINGS.apiKey,
    targetLanguage: settings.targetLanguage || DEFAULT_SETTINGS.targetLanguage,
    model: settings.model || DEFAULT_SETTINGS.model
  };

  if (!config.endpoint || !config.apiKey) {
    throw new Error('請先在設定頁填寫 API endpoint 與 API key。');
  }

  const body = buildRequestBody(items, config);

  if (settings.debugMode) {
    addDebugLog('REQUEST', `翻譯批次 (${items.length} 項目)`, { endpoint: config.endpoint, model: config.model });
  }

  const startTime = Date.now();
  const response = await fetch(config.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${config.apiKey}`
    },
    body: JSON.stringify(body)
  });
  const duration = Date.now() - startTime;

  if (settings.debugMode) {
    addDebugLog('RESPONSE', `API 回應 ${response.status} (${duration}ms)`, { status: response.status });
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API 呼叫失敗：${response.status} ${response.statusText} - ${errorText}`);
  }

  const data = await response.json();
  if (!data?.choices?.[0]?.message?.content) {
    throw new Error('API 回傳格式不正確，請確認 endpoint 是否為 OpenAI-compatible。');
  }

  const rawContent = data.choices[0].message.content;
  const content = stripJsonFromResponse(rawContent);
  try {
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed)) {
      throw new Error('API 回傳內容不是 JSON 陣列。');
    }
    if (settings.debugMode) {
      addDebugLog('SUCCESS', `翻譯完成 ${parsed.length} 項目，耗時 ${duration}ms`);
    }
    return parsed;
  } catch (error) {
    throw new Error(`解析翻譯結果失敗：${error.message}`);
  }
}

async function translateTextDirect(text, targetLanguage) {
  const settings = await getStoredSettings();
  const config = {
    endpoint: settings.endpoint || DEFAULT_SETTINGS.endpoint,
    apiKey: settings.apiKey || DEFAULT_SETTINGS.apiKey,
    model: settings.model || DEFAULT_SETTINGS.model
  };

  if (!config.endpoint || !config.apiKey) {
    throw new Error('請先在設定頁填寫 API endpoint 與 API key。');
  }

  const body = {
    model: config.model,
    messages: [
      { role: 'system', content: '你是專業翻譯助手，只回傳翻譯結果，不要任何額外說明或標點符號以外的文字。' },
      { role: 'user', content: `請將以下文字翻譯成 ${targetLanguage}：\n${text}` }
    ],
    temperature: 0.2
  };

  const response = await fetch(config.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${config.apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API 呼叫失敗：${response.status} ${response.statusText} - ${errorText}`);
  }

  const data = await response.json();
  if (!data?.choices?.[0]?.message?.content) {
    throw new Error('API 回傳格式不正確，請確認 endpoint 是否為 OpenAI-compatible。');
  }

  return data.choices[0].message.content.trim();
}

ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'translatePage') {
    translateItems(message.items)
      .then(translations => sendResponse({ translations }))
      .catch(error => sendResponse({ error: error.message }));
    return true;
  }

  if (message?.type === 'translateText') {
    translateTextDirect(message.text, message.targetLanguage)
      .then(translation => sendResponse({ translation }))
      .catch(error => sendResponse({ error: error.message }));
    return true;
  }

  if (message?.type === 'getDebugLogs') {
    sendResponse({ logs: debugLogs });
    return true;
  }

  if (message?.type === 'clearDebugLogs') {
    debugLogs = [];
    sendResponse({ success: true });
    return true;
  }

  return false;
});

if (hasContextMenus) {
  ext.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== 'translate-selection' || !info.selectionText || !tab?.id) {
      return;
    }

    translateItems([{ id: 0, text: info.selectionText }])
      .then(translations => {
        const translation = translations?.[0]?.text || '';
        ext.tabs.sendMessage(tab.id, {
          type: 'displaySelectionTranslation',
          translation,
          original: info.selectionText
        });
      })
      .catch(error => {
        ext.tabs.sendMessage(tab.id, {
          type: 'displaySelectionTranslation',
          translation: `翻譯失敗：${error.message}`,
          original: info.selectionText
        });
      });
  });
}

// 處理瀏覽器圖示點擊 - 開啟/關閉 side panel
ext.browserAction.onClicked.addListener(async (tab) => {
  // 檢查是否有開啟的 side panel
  try {
    // Firefox 使用 sidebar API
    if (typeof ext.sidebar !== 'undefined') {
      // 切換 side panel
      await ext.sidebar.open('autotrans', { tabId: tab.id });
    } else {
      // 對於不支援 side panel 的瀏覽器，開啟 popup
      // 這會由瀏覽器預設行為處理
    }
  } catch (error) {
    console.log('Side panel 操作失敗:', error);
  }
});
