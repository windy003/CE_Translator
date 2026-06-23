# GitHub README 翻译 (DeepSeek)

一个 Chrome 扩展,像「沉浸式翻译」一样把 GitHub 上的 README / Markdown 文档从英文翻译成中文,**双语对照**显示在原文下方。翻译使用 [DeepSeek](https://platform.deepseek.com/) API,API Key 由你自己填写。

## 功能

- 在 GitHub 仓库主页、`.md` 文件预览、Issue 等含 Markdown 的页面工作
- 双语对照:译文以绿色文字插在每段原文下方,不破坏原文
- 段落级翻译,自动跳过代码块、命令、URL、纯中文内容
- 右下角悬浮按钮:一键翻译 / 显示 / 隐藏译文
- 可选「打开页面自动翻译」
- 批量 + 并发请求,翻译较快、省 token

## 安装(开发者模式加载)

1. 打开 Chrome,地址栏输入 `chrome://extensions/`
2. 打开右上角的 **开发者模式**
3. 点击 **加载已解压的扩展程序**,选择本文件夹 `github-readme-translator`
4. 安装后在工具栏点击插件图标,填入你的 **DeepSeek API Key**,点击「保存设置」

> 获取 API Key:https://platform.deepseek.com/api_keys

## 使用

- 打开任意 GitHub 仓库页面,点击右下角的 **「翻译 README」** 按钮即可
- 也可以点插件图标 → **「翻译当前页面」**
- 翻译完成后,按钮变为 **显示译文 / 隐藏译文** 的开关
- 快捷键 **Alt + A**:开/关翻译(未翻译时开始翻译,已翻译时切换显示/隐藏)

## 设置项

| 设置 | 说明 |
| --- | --- |
| DeepSeek API Key | 必填,保存在本地浏览器(`chrome.storage.sync`) |
| 模型 | `deepseek-chat`(推荐)或 `deepseek-reasoner` |
| 目标语言 | 默认「中文(简体)」,可改成其它语言 |
| 自动翻译 | 打开 GitHub 页面时自动开始翻译 |

## 隐私

- API Key 仅保存在你的浏览器本地,只用于向 `api.deepseek.com` 发送请求
- 扩展不会把数据发送到 DeepSeek 之外的任何服务器

## 说明 / 注意

- 翻译会消耗你 DeepSeek 账户的 token(按量计费),长文档请留意用量
- GitHub 使用 Turbo 做页面切换,切换仓库后需要再次点击按钮(或开启自动翻译)
- 如果点「翻译当前页面」提示无法连接页面,刷新一次再试

## 目录结构

```
github-readme-translator/
├── manifest.json     # 扩展清单 (MV3)
├── background.js     # Service Worker,调用 DeepSeek API
├── content.js        # 采集段落、插入译文、悬浮按钮
├── styles.css        # 译文与按钮样式
├── popup.html        # 设置界面
├── popup.js          # 设置逻辑 / 触发翻译
└── README.md
```
