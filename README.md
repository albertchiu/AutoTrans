# AutoTrans — 全頁翻譯瀏覽器擴充套件

> 基於 OpenAI 相容 LLM API 的全頁網頁翻譯工具，支援 Firefox 與 Chrome。

---

## 目錄

- [功能特色](#功能特色)
- [技術架構](#技術架構)
- [專案結構](#專案結構)
- [安裝方式](#安裝方式)
- [設定說明](#設定說明)
- [使用方式](#使用方式)
- [技術細節](#技術細節)
- [開發說明](#開發說明)

---

## 功能特色

- **全頁翻譯**：一鍵翻譯目前網頁所有可見文字，原地替換顯示
- **文字翻譯**：雙文字框介面，直接輸入文字進行翻譯（支援 Ctrl+Enter / Cmd+Enter 快速翻譯）
- **選取翻譯**（Firefox）：右鍵選單「Translate selection」，於游標旁浮動顯示翻譯結果
- **側邊欄介面**（Firefox Sidebar）：可常駐於視窗側邊操作
- **彈出視窗介面**（Popup）：點擊工具列圖示使用
- **多語言目標**：支援繁體中文、英文、日文、韓文、西班牙文等目標語言
- **可自訂 LLM 端點**：相容任何 OpenAI 格式的 API 服務
- **除錯模式**：可記錄所有 API 請求與回應，方便排查問題

---

## 技術架構

| 項目 | 內容 |
|------|------|
| 語言 | Vanilla JavaScript（無框架、無外部依賴） |
| 擴充套件規範 | Manifest V2（相容 Firefox 及 Chrome） |
| API 格式 | OpenAI Chat Completions 相容格式 |
| 預設模型 | `openai/gpt-oss-120b` |
| 預設端點 | `http://llm.example.com.tw/v1/chat/completions` |
| 並行請求數 | 最多 4 個並行翻譯請求 |
| 每批字元上限 | 約 2200–4000 字元 |

---

## 專案結構

```
AutoTrans/
├── manifest.json          # 擴充套件清單（Manifest V2）
└── src/
    ├── background.js      # 背景服務腳本：API 呼叫、訊息路由、除錯日誌
    ├── content_script.js  # 內容腳本：收集 DOM 文字、套用翻譯結果
    ├── popup.html         # 彈出視窗 UI
    ├── popup.js           # 彈出視窗邏輯：文字翻譯、全頁翻譯、除錯檢視
    ├── sidepanel.html     # 側邊欄 UI
    ├── sidepanel.js       # 側邊欄邏輯
    ├── options.html       # 設定頁面 UI
    └── options.js         # 設定頁面邏輯：儲存 API 金鑰、端點、語言偏好
```

### 模組職責

| 檔案 | 職責 |
|------|------|
| `background.js` | 管理 API 端點設定、批次翻譯請求、選取翻譯的右鍵選單、除錯日誌（最多 50 筆） |
| `content_script.js` | 遍歷 DOM 收集可見文字節點、分批送翻譯、將結果回寫至 DOM、顯示選取翻譯浮動框 |
| `popup.js` | 雙文字框翻譯介面、全頁翻譯按鈕、語言方向切換（中↔英）、除錯日誌顯示 |
| `sidepanel.js` | 同 popup.js，針對側邊欄版面最佳化 |
| `options.js` | 讀寫瀏覽器 storage.sync，儲存使用者自訂設定 |

---

## 安裝方式

### Firefox

1. 開啟 Firefox，在網址列輸入 `about:debugging#/runtime/this-firefox`
2. 點擊「**載入暫時性附加元件**」(Load Temporary Add-on)
3. 選取專案目錄中的 `manifest.json`
4. 擴充套件將出現於工具列

> **注意**：暫時載入的擴充套件在重新啟動 Firefox 後會消失，需重新載入。如要永久安裝請透過 Firefox Add-ons 商店發布。

### Chrome / Chromium

1. 開啟 Chrome，在網址列輸入 `chrome://extensions/`
2. 啟用右上角的「**開發人員模式**」(Developer mode)
3. 點擊「**載入未封裝項目**」(Load unpacked)
4. 選取 AutoTrans 專案根目錄
5. 擴充套件將出現於工具列

---

## 設定說明

首次安裝後，點擊工具列上的 AutoTrans 圖示，再按「設定 API」按鈕，進入設定頁面：

| 設定項目 | 說明 | 預設值 |
|----------|------|--------|
| API 端點 (Endpoint) | OpenAI 相容的 Chat Completions URL | `http://llm.example.com.tw/v1/chat/completions` |
| API 金鑰 (API Key) | Bearer Token 驗證金鑰 | （內建預設值） |
| 目標語言 | 翻譯目標語言 | Chinese（繁體中文） |
| 模型名稱 | 指定使用的模型 | `openai/gpt-oss-120b` |
| 除錯模式 | 記錄所有 API 互動日誌 | 關閉 |

設定完成後點擊「**儲存設定**」。設定儲存於瀏覽器 `storage.sync`，在同一瀏覽器帳號的裝置間同步。

---

## 使用方式

### 全頁翻譯

1. 瀏覽至任意網頁
2. 點擊工具列上的 AutoTrans 圖示（或開啟側邊欄）
3. 點擊「**翻譯整頁**」按鈕
4. 等待翻譯完成，頁面文字將被原地替換為目標語言

> 翻譯過的元素會標記 `data-autotrans-translated="true"` 屬性，避免重複翻譯。

### 文字翻譯

1. 在左側文字框輸入要翻譯的文字
2. 點擊「**翻譯**」按鈕，或按 **Ctrl+Enter**（Mac 為 **Cmd+Enter**）
3. 右側文字框顯示翻譯結果
4. 點擊「**↔**」可切換語言方向（中文 ↔ 英文）

### 選取文字翻譯（Firefox）

1. 在網頁上選取任意文字
2. 按右鍵，點擊選單中的「**Translate selection**」
3. 翻譯結果以浮動框顯示於游標附近（自動避開視窗邊緣）

### 除錯日誌

1. 於設定頁面開啟「除錯模式」
2. 在彈出視窗中展開除錯區塊，可查看最近 50 筆 API 請求/回應記錄

---

## 技術細節

### 全頁翻譯流程

```
使用者點擊「翻譯整頁」
    │
    ▼
popup/sidepanel.js ──訊息──▶ background.js（取得目前 Tab ID）
    │
    ▼
content_script.js
    ├─ 遍歷 DOM，收集可見文字節點
    │   └─ 排除 <script>、<style>、<code>、<pre> 等標籤
    ├─ 將文字分批（每批 ≤ 2200–4000 字元）
    └─ 最多 4 個並行請求送至 background.js
         │
         ▼
    background.js
         ├─ 建立 OpenAI Chat Completions 請求（temperature: 0.2）
         ├─ 解析回應 JSON（自動去除 Markdown code fence）
         └─ 回傳翻譯結果（含原始 ID 對應）
         │
         ▼
content_script.js 將翻譯結果回寫至 DOM 節點
```

### API 請求格式

```json
POST {endpoint}
Authorization: Bearer {apiKey}
Content-Type: application/json

{
  "model": "openai/gpt-oss-120b",
  "messages": [
    { "role": "system", "content": "你是一個翻譯引擎..." },
    { "role": "user",   "content": "..." }
  ],
  "temperature": 0.2
}
```

### 瀏覽器相容層

程式碼使用以下模式同時支援 Firefox 與 Chrome：

```javascript
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;
```

### 預設設定

```javascript
const DEFAULT_SETTINGS = {
  endpoint: 'http://llm.example.com.tw/v1/chat/completions',
  apiKey: '...',
  targetLanguage: 'Chinese',
  model: 'openai/gpt-oss-120b',
  debugMode: false
};
```

---

## 開發說明

### 需求

- 無需 Node.js 或任何建置工具
- 直接以瀏覽器載入未封裝擴充套件即可開發

### 修改後重新載入

**Firefox：**
- 至 `about:debugging#/runtime/this-firefox`，點擊擴充套件旁的「**重新載入**」

**Chrome：**
- 至 `chrome://extensions/`，點擊擴充套件旁的重新載入按鈕（或按 Ctrl+R）

### 主要擴充套件權限

| 權限 | 用途 |
|------|------|
| `storage` | 儲存使用者設定（endpoint、apiKey、language 等） |
| `activeTab` | 取得目前作用中分頁資訊 |
| `tabs` | 向內容腳本傳送訊息 |
| `contextMenus` | 建立右鍵選單（選取翻譯） |
| `<all_urls>` | 在任意網頁注入內容腳本 |

### 新增目標語言

在 `src/options.html` 的 `<select id="targetLanguage">` 中新增 `<option>` 即可。翻譯提示詞由 `background.js` 動態組合，會自動包含新語言名稱。