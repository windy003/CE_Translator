// popup.js —— 读取/保存设置,并触发当前页面翻译

const DEFAULTS = {
  apiKey: "",
  model: "deepseek-chat",
  targetLang: "中文(简体)",
  fontFamily: "inherit",
  fontWeight: "normal",
  fontSize: 14,
  lineHeight: 1.6,
  letterSpacing: 0,
  autoTranslate: false
};

const $ = (id) => document.getElementById(id);

function clampFontSize(v) {
  let n = parseInt(v, 10);
  if (isNaN(n)) n = DEFAULTS.fontSize;
  return Math.min(40, Math.max(8, n));
}

function clampNum(v, min, max, fallback) {
  let n = parseFloat(v);
  if (isNaN(n)) n = fallback;
  return Math.min(max, Math.max(min, n));
}

function load() {
  chrome.storage.sync.get(DEFAULTS, (items) => {
    $("apiKey").value = items.apiKey;
    $("model").value = items.model;
    $("targetLang").value = items.targetLang;
    $("fontFamily").value = items.fontFamily;
    $("fontWeight").value = items.fontWeight;
    $("fontSize").value = items.fontSize;
    $("lineHeight").value = items.lineHeight;
    $("letterSpacing").value = items.letterSpacing;
    $("autoTranslate").checked = items.autoTranslate;
  });
}

function setStatus(text, ok) {
  const s = $("status");
  s.textContent = text;
  s.className = ok ? "ok" : "err";
}

function save() {
  const settings = {
    apiKey: $("apiKey").value.trim(),
    model: $("model").value,
    targetLang: $("targetLang").value.trim() || "中文(简体)",
    fontFamily: $("fontFamily").value,
    fontWeight: $("fontWeight").value,
    fontSize: clampFontSize($("fontSize").value),
    lineHeight: clampNum($("lineHeight").value, 1, 4, DEFAULTS.lineHeight),
    letterSpacing: clampNum($("letterSpacing").value, -2, 10, DEFAULTS.letterSpacing),
    autoTranslate: $("autoTranslate").checked
  };
  chrome.storage.sync.set(settings, () => {
    setStatus("已保存 ✓", true);
    setTimeout(() => setStatus("", true), 1500);
  });
}

function translateNow() {
  if (!$("apiKey").value.trim()) {
    setStatus("请先填写并保存 API Key", false);
    return;
  }
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (!tab || !/^https:\/\/github\.com\//.test(tab.url || "")) {
      setStatus("请在 github.com 页面上使用", false);
      return;
    }
    chrome.tabs.sendMessage(tab.id, { type: "TRIGGER_TRANSLATE" }, (resp) => {
      if (chrome.runtime.lastError) {
        setStatus("无法连接页面,请刷新后重试", false);
      } else {
        setStatus("已开始翻译,请查看页面", true);
        window.close();
      }
    });
  });
}

$("save").addEventListener("click", save);
$("translateNow").addEventListener("click", translateNow);
document.addEventListener("DOMContentLoaded", load);
