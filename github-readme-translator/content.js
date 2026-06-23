// content.js —— 在 GitHub 的 README / Markdown 区域,采集英文段落、调用后台翻译、双语对照插入译文

(function () {
  "use strict";

  const STATE = {
    translating: false,
    translated: false
  };

  // 需要翻译的块级元素(在 markdown-body 内查找)
  const BLOCK_SELECTOR = "p, li, h1, h2, h3, h4, h5, h6, blockquote, td, th, summary, dt, dd";
  // 这些标签的译文以「子节点」形式追加在内部,其余以「兄弟节点」插在后面
  const APPEND_INSIDE = new Set(["LI", "TD", "TH", "DT", "DD", "SUMMARY"]);

  const BATCH_SIZE = 18;       // 每个 API 请求包含的段落数
  const CONCURRENCY = 3;       // 并发请求数

  // ---------- 工具函数 ----------

  function findMarkdownRoots() {
    // README 容器以及 issue/wiki/普通 .md 预览
    return Array.from(document.querySelectorAll("article.markdown-body, .markdown-body"));
  }

  // 判断元素是否值得翻译
  function isTranslatable(el) {
    if (el.dataset.dsTrDone === "1") return false;          // 已处理
    if (el.closest("pre, code")) return false;              // 代码块跳过
    if (el.querySelector(BLOCK_SELECTOR)) return false;     // 只取叶子块,避免重复
    const text = (el.textContent || "").trim();
    if (text.length < 2) return false;
    // 至少包含英文字母才翻译(纯符号 / 纯数字 / 纯中文跳过)
    if (!/[A-Za-z]/.test(text)) return false;
    // 已经主要是中文的也跳过
    const cjk = (text.match(/[一-鿿]/g) || []).length;
    if (cjk > 0 && cjk / text.length > 0.5) return false;
    return true;
  }

  function collectElements() {
    const roots = findMarkdownRoots();
    const result = [];
    const seen = new Set();
    for (const root of roots) {
      root.querySelectorAll(BLOCK_SELECTOR).forEach((el) => {
        if (seen.has(el)) return;
        if (isTranslatable(el)) {
          seen.add(el);
          result.push(el);
        }
      });
    }
    return result;
  }

  // 字间距只作用于中文:非中文(英文/代码/URL/数字)片段单独包一层 .ds-latin 还原间距
  const CJK_RE = /[㐀-鿿豈-﫿぀-ヿ]/; // 中日韩表意文字 + 假名
  function appendBilingualText(container, text) {
    const parts = text.split(/([㐀-鿿豈-﫿぀-ヿ]+)/);
    for (const part of parts) {
      if (!part) continue;
      if (CJK_RE.test(part)) {
        container.appendChild(document.createTextNode(part)); // 中文:继承字间距
      } else {
        const span = document.createElement("span");
        span.className = "ds-latin";                          // 非中文:字间距还原为 normal
        span.textContent = part;
        container.appendChild(span);
      }
    }
  }

  function insertTranslation(el, text) {
    if (!text) return;
    const node = document.createElement("div");
    node.className = "ds-translation";
    appendBilingualText(node, text);
    if (APPEND_INSIDE.has(el.tagName)) {
      el.appendChild(node);
    } else {
      el.insertAdjacentElement("afterend", node);
    }
    el.dataset.dsTrDone = "1";
  }

  function sendBatch(segments) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: "TRANSLATE_BATCH", segments }, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
        } else {
          resolve(resp || { ok: false, error: "无响应" });
        }
      });
    });
  }

  // 简单的并发池
  async function runPool(tasks, limit, onProgress) {
    let index = 0;
    let done = 0;
    const results = new Array(tasks.length);
    async function worker() {
      while (index < tasks.length) {
        const cur = index++;
        results[cur] = await tasks[cur]();
        done++;
        if (onProgress) onProgress(done, tasks.length);
      }
    }
    const workers = [];
    for (let i = 0; i < Math.min(limit, tasks.length); i++) workers.push(worker());
    await Promise.all(workers);
    return results;
  }

  // ---------- 主流程 ----------

  async function translatePage() {
    if (STATE.translating) return;
    const elements = collectElements();
    if (elements.length === 0) {
      setButton("未找到可翻译内容", false);
      hideButtonLater(1500);
      return;
    }

    STATE.translating = true;
    setButton("翻译中… 0%", true);

    // 切分批次
    const batches = [];
    for (let i = 0; i < elements.length; i += BATCH_SIZE) {
      batches.push(elements.slice(i, i + BATCH_SIZE));
    }

    let hadError = null;

    const tasks = batches.map((batch) => async () => {
      const segments = batch.map((el) => el.textContent.trim());
      const resp = await sendBatch(segments);
      if (resp.ok && Array.isArray(resp.translations)) {
        batch.forEach((el, i) => insertTranslation(el, resp.translations[i]));
      } else {
        hadError = resp.error || "翻译失败";
      }
    });

    await runPool(tasks, CONCURRENCY, (done, total) => {
      const pct = Math.round((done / total) * 100);
      setButton(`翻译中… ${pct}%`, true);
    });

    STATE.translating = false;
    STATE.translated = true;

    if (hadError) {
      setButton("出错:" + hadError.slice(0, 40), false);
      hideButtonLater(4000);
    } else {
      updateButton();      // 文案更新为「隐藏译文」
      hideButtonLater(1200); // 完成后短暂提示再隐藏
    }
  }

  function toggleTranslations() {
    document.body.classList.toggle("ds-hide-translations");
    updateButton();
  }

  // 按钮点击 / 快捷键共用:未翻译则开始翻译,已翻译则切换显示/隐藏(即“开/关翻译”)
  function handleToggle() {
    if (STATE.translating) return;
    if (!STATE.translated) {
      translatePage();
    } else {
      toggleTranslations();   // 更新文案为「显示译文 / 隐藏译文」
      showButton();           // 快捷键切换时短暂显示状态
      hideButtonLater(1500);
    }
  }

  // ---------- 悬浮按钮 ----------

  let btn, btnText, hideTimer;

  function ensureButton() {
    if (btn) return;
    btn = document.createElement("div");
    btn.id = "ds-translate-btn";
    btnText = document.createElement("span");
    btnText.textContent = "翻译 README";
    btn.appendChild(btnText);
    btn.addEventListener("click", handleToggle);
    document.body.appendChild(btn);
  }

  // 显示按钮(并取消待执行的隐藏)
  function showButton() {
    if (!btn) return;
    clearTimeout(hideTimer);
    btn.classList.add("ds-visible");
  }

  // 立即隐藏
  function hideButton() {
    clearTimeout(hideTimer);
    if (btn) btn.classList.remove("ds-visible");
  }

  // 延迟隐藏(用于翻译完成 / 切换状态后的短暂提示)
  function hideButtonLater(delay) {
    if (!btn) return;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => btn.classList.remove("ds-visible"), delay);
  }

  function setButton(text, busy) {
    if (!btnText) return;
    btnText.textContent = text;
    btn.classList.toggle("ds-busy", !!busy);
    showButton(); // 任何状态更新都让按钮可见
  }

  function updateButton() {
    if (!btn) return;
    btn.classList.remove("ds-busy");
    if (!STATE.translated) {
      btnText.textContent = "翻译 README";
    } else {
      const hidden = document.body.classList.contains("ds-hide-translations");
      btnText.textContent = hidden ? "显示译文" : "隐藏译文";
    }
  }

  // 仅当页面存在 markdown 内容时挂载按钮(默认隐藏,不强制显示)
  function maybeShowButton() {
    if (findMarkdownRoots().length > 0) {
      ensureButton();
      updateButton();
    }
  }

  // ---------- 与 popup / 自动翻译 ----------

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === "TRIGGER_TRANSLATE") {
      maybeShowButton();
      translatePage();
      sendResponse({ ok: true });
    }
    return true;
  });

  // 快捷键 Alt+A:开/关翻译
  document.addEventListener("keydown", (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === "a" || e.key === "A")) {
      // 避免在输入框中误触发
      const t = e.target;
      const tag = t && t.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (t && t.isContentEditable)) return;
      if (findMarkdownRoots().length === 0) return;
      e.preventDefault();
      maybeShowButton();
      handleToggle();
    }
  });

  // 把译文样式(字号 / 行间距 / 字间距)应用到 CSS 变量
  function applyStyleSettings(items) {
    const root = document.documentElement.style;
    if (items.fontFamily != null) {
      root.setProperty("--ds-translation-font-family", items.fontFamily || "inherit");
    }
    if (items.fontWeight != null) {
      root.setProperty("--ds-translation-font-weight", items.fontWeight || "normal");
    }
    if (items.fontSize != null && !isNaN(parseInt(items.fontSize, 10))) {
      root.setProperty("--ds-translation-font-size", parseInt(items.fontSize, 10) + "px");
    }
    if (items.lineHeight != null && !isNaN(parseFloat(items.lineHeight))) {
      root.setProperty("--ds-translation-line-height", String(parseFloat(items.lineHeight)));
    }
    if (items.letterSpacing != null && !isNaN(parseFloat(items.letterSpacing))) {
      root.setProperty("--ds-translation-letter-spacing", parseFloat(items.letterSpacing) + "px");
    }
  }

  // 设置变化时即时生效(无需刷新)
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    const items = {};
    for (const key of ["fontFamily", "fontWeight", "fontSize", "lineHeight", "letterSpacing"]) {
      if (changes[key]) items[key] = changes[key].newValue;
    }
    applyStyleSettings(items);
  });

  function init() {
    maybeShowButton();
    chrome.storage.sync.get(
      { autoTranslate: false, fontFamily: "inherit", fontWeight: "normal", fontSize: 14, lineHeight: 1.6, letterSpacing: 0 },
      (items) => {
        applyStyleSettings(items);
        if (items.autoTranslate && findMarkdownRoots().length > 0) {
          translatePage();
        }
      }
    );
  }

  // GitHub 使用 Turbo(类 PJAX)做页面切换,监听导航事件以重新挂载
  document.addEventListener("turbo:load", () => {
    STATE.translated = false;
    STATE.translating = false;
    setTimeout(init, 300);
  });
  document.addEventListener("pjax:end", () => {
    STATE.translated = false;
    setTimeout(init, 300);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
