const endpointInput = document.getElementById('endpoint');
const apiKeyInput = document.getElementById('apiKey');
const targetLanguageInput = document.getElementById('targetLanguage');
const modelInput = document.getElementById('model');
const debugModeInput = document.getElementById('debugMode');
const saveBtn = document.getElementById('saveBtn');

// 相容層：支援 Chrome 和 Firefox
const ext = typeof browser !== 'undefined' ? browser : chrome;

function loadSettings() {
  ext.storage.sync.get(['endpoint', 'apiKey', 'targetLanguage', 'model', 'debugMode'], items => {
    endpointInput.value = items.endpoint || '';
    apiKeyInput.value = items.apiKey || '';
    targetLanguageInput.value = items.targetLanguage || 'Chinese';
    modelInput.value = items.model || 'openai/gpt-oss-120b';
    debugModeInput.checked = items.debugMode || false;
  });
}

function saveSettings() {
  ext.storage.sync.set({
    endpoint: endpointInput.value.trim(),
    apiKey: apiKeyInput.value.trim(),
    targetLanguage: targetLanguageInput.value,
    model: modelInput.value.trim() || 'openai/gpt-oss-120b',
    debugMode: debugModeInput.checked
  }, () => {
    saveBtn.textContent = '已儲存';
    setTimeout(() => { saveBtn.textContent = '儲存設定'; }, 1500);
  });
}

saveBtn.addEventListener('click', saveSettings);
window.addEventListener('DOMContentLoaded', loadSettings);
