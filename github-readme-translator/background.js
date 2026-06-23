// background.js —— Service Worker,负责调用 DeepSeek API(放在后台可避免内容脚本的跨域限制)

const API_URL = "https://api.deepseek.com/chat/completions";

// 接收来自 content.js 的翻译请求
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "TRANSLATE_BATCH") {
    translateBatch(message.segments)
      .then((translations) => sendResponse({ ok: true, translations }))
      .catch((err) => sendResponse({ ok: false, error: String(err && err.message || err) }));
    // 返回 true 以保持 sendResponse 异步可用
    return true;
  }
});

async function getSettings() {
  const def = { apiKey: "", model: "deepseek-chat", targetLang: "中文(简体)" };
  return new Promise((resolve) => {
    chrome.storage.sync.get(def, (items) => resolve(items));
  });
}

// 把一批英文段落翻译成中文。segments 为字符串数组,返回同样长度、同样顺序的中文数组。
async function translateBatch(segments) {
  const { apiKey, model, targetLang } = await getSettings();
  if (!apiKey) {
    throw new Error("未设置 DeepSeek API Key,请点击插件图标在弹窗中填写。");
  }

  const systemPrompt =
    `你是一名专业的技术文档翻译。请把用户提供的 JSON 中 segments 数组里的每一段英文,翻译成${targetLang}。\n` +
    `要求:\n` +
    `1. 保持原意,语言自然、符合技术文档习惯;\n` +
    `2. 代码、命令、变量名、URL、产品名、专有名词等保持原样不翻译;\n` +
    `3. 不要翻译已经是中文的内容,原样返回;\n` +
    `4. 严格按输入顺序、相同数量返回结果;\n` +
    `5. 只返回 JSON 对象,格式为 {"translations": ["译文1", "译文2", ...]},不要包含任何额外说明或 markdown 代码块。`;

  const body = {
    model: model || "deepseek-chat",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: JSON.stringify({ segments }) }
    ],
    temperature: 1.3,
    stream: false,
    response_format: { type: "json_object" }
  };

  const resp = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`DeepSeek API 请求失败 (HTTP ${resp.status}): ${text.slice(0, 300)}`);
  }

  const data = await resp.json();
  const content = data?.choices?.[0]?.message?.content || "";

  let parsed;
  try {
    parsed = JSON.parse(stripCodeFence(content));
  } catch (e) {
    throw new Error("无法解析 DeepSeek 返回的 JSON: " + content.slice(0, 300));
  }

  let translations = parsed.translations || parsed.segments || parsed.result;
  if (!Array.isArray(translations)) {
    throw new Error("DeepSeek 返回结果格式不正确。");
  }

  // 数量对齐,防御性处理
  if (translations.length !== segments.length) {
    const fixed = segments.map((_, i) => (translations[i] != null ? String(translations[i]) : ""));
    return fixed;
  }
  return translations.map((t) => (t == null ? "" : String(t)));
}

// 去掉可能存在的 ```json ... ``` 代码块包裹
function stripCodeFence(text) {
  const t = text.trim();
  const m = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return m ? m[1] : t;
}
