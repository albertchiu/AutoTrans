const IGNORED_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'VIDEO', 'AUDIO', 'CANVAS', 'SVG', 'MATH', 'CODE', 'PRE', 'TEXTAREA', 'INPUT', 'BUTTON', 'SELECT']);

// 相容層：支援 Chrome 和 Firefox
const ext = typeof browser !== 'undefined' ? browser : chrome;

function isVisibleNode(node) {
  if (!node || node.nodeType !== Node.TEXT_NODE) return false;
  const parent = node.parentElement;
  if (!parent || IGNORED_TAGS.has(parent.tagName)) return false;
  const text = node.textContent.trim();
  return text.length > 0;
}

function collectTextNodes(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return isVisibleNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    }
  }, false);

  const nodes = [];
  let current = walker.nextNode();
  while (current) {
    nodes.push(current);
    current = walker.nextNode();
  }
  return nodes;
}

function chunkItems(items, maxChars = 2200) {
  const chunks = [];
  let current = [];
  let count = 0;

  for (const item of items) {
    const length = item.text.length;
    if (count + length > maxChars && current.length > 0) {
      chunks.push(current);
      current = [];
      count = 0;
    }

    if (length > maxChars && current.length === 0) {
      chunks.push([item]);
      continue;
    }

    current.push(item);
    count += length;
  }

  if (current.length > 0) chunks.push(current);
  return chunks;
}

function buildPayload(nodes) {
  return nodes.map((node, index) => ({
    id: index,
    text: node.textContent.trim()
  }));
}

function applyTranslations(nodes, translations) {
  for (const item of translations) {
    const node = nodes[item.id];
    if (node && item.text) {
      node.textContent = item.text;
      node.parentElement?.setAttribute('data-autotrans-translated', 'true');
    }
  }
}

async function translateChunk(chunk) {
  try {
    const result = await ext.runtime.sendMessage({
      type: 'translatePage',
      items: chunk
    });
    return result;
  } catch (error) {
    return { error: error.message };
  }
}

async function translateChunksConcurrently(chunks, nodes, concurrency = 4) {
  let translatedCount = 0;
  const results = [];

  // 使用 Promise.allSettled 並限制並發數
  async function processChunk(chunk, startIndex) {
    const response = await translateChunk(chunk);
    if (response?.translations) {
      // 調整 id 以反映正確位置
      const adjustedTranslations = response.translations.map(t => ({
        id: startIndex + t.id,
        text: t.text
      }));
      applyTranslations(nodes, adjustedTranslations);
      translatedCount += response.translations.length;
      return { success: true };
    }
    return { success: false, error: response?.error || '翻譯失敗' };
  }

  // 批次處理
  const batchResults = [];
  for (let i = 0; i < chunks.length; i += concurrency) {
    const batch = chunks.slice(i, i + concurrency);
    const batchPromises = batch.map((chunk, idx) =>
      processChunk(chunk, i + idx)
    );
    batchResults.push(...await Promise.all(batchPromises));
  }

  const failed = batchResults.filter(r => !r.success);
  if (failed.length > 0) {
    throw new Error(`${failed.length} 個批次翻譯失敗`);
  }

  return translatedCount;
}

async function translatePage() {
  const nodes = collectTextNodes(document.body);
  if (nodes.length === 0) {
    return { success: false, message: '找不到可翻譯文字。' };
  }

  const payloadItems = buildPayload(nodes);
  const chunks = chunkItems(payloadItems, 4000); // 增加每批大小
  const translatedCount = await translateChunksConcurrently(chunks, nodes, 4); // 增加並發數

  return { success: true, translatedCount };
}

let lastMouseX = 0;
let lastMouseY = 0;

document.addEventListener('contextmenu', e => {
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
});

function removeSelectionOverlay() {
  const existing = document.getElementById('autotrans-selection-overlay');
  if (existing) {
    existing.remove();
  }
}

function showSelectionOverlay(translation) {
  removeSelectionOverlay();

  const overlay = document.createElement('div');
  overlay.id = 'autotrans-selection-overlay';
  overlay.style.position = 'fixed';
  overlay.style.maxWidth = '320px';
  overlay.style.zIndex = '2147483647';
  overlay.style.padding = '12px 14px';
  overlay.style.borderRadius = '12px';
  overlay.style.background = 'rgba(32, 33, 36, 0.45)';
  overlay.style.backdropFilter = 'blur(12px)';
  overlay.style.webkitBackdropFilter = 'blur(12px)';
  overlay.style.color = '#fff';
  overlay.style.boxShadow = '0 4px 20px rgba(0,0,0,0.18)';
  overlay.style.fontSize = '14px';
  overlay.style.lineHeight = '1.5';
  overlay.style.whiteSpace = 'pre-wrap';
  overlay.style.wordBreak = 'break-word';
  overlay.style.maxHeight = '240px';
  overlay.style.overflow = 'auto';
  overlay.style.cursor = 'pointer';
  overlay.textContent = translation;

  overlay.style.left = `${lastMouseX + 12}px`;
  overlay.style.top = `${lastMouseY + 12}px`;

  overlay.addEventListener('click', removeSelectionOverlay);
  document.body.appendChild(overlay);

  const rect = overlay.getBoundingClientRect();
  if (rect.right > window.innerWidth - 12) {
    overlay.style.left = `${Math.max(12, lastMouseX - rect.width - 12)}px`;
  }
  if (rect.bottom > window.innerHeight - 12) {
    overlay.style.top = `${Math.max(12, lastMouseY - rect.height - 12)}px`;
  }

  window.setTimeout(removeSelectionOverlay, 9000);
}

ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'requestTranslate') {
    translatePage().then(sendResponse).catch(error => {
      sendResponse({ success: false, message: error?.message || '翻譯執行時發生錯誤。' });
    });
    return true;
  }

  if (message?.type === 'displaySelectionTranslation') {
    showSelectionOverlay(message.translation || '翻譯結果為空。');
    sendResponse({ success: true });
    return true;
  }
});
