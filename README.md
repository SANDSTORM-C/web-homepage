# Android 隐私实践笔记

`overdose.cmd.page` 的静态主页，收录 13 章 Android 隐私实践笔记。

## 页面内容

- **项目概要**：背景、适用对象、运行环境、参考工具与阅读目录。
- **适用边界**：整理自原文的「可以预防」与「无法解决」。
- **域名声明**：在页面顶部与正文说明域名来源与用途。
- **实践笔记**：完整正文、表格、命令与移动端目录。

> 本站域名 overdose.cmd.page 由 AI 因选择困难随机选定，仅用作页面访问地址，与任何药物使用或违法行为无关。

## 本地预览

```sh
python -m http.server 8000
```

页面为纯静态 HTML / CSS / JavaScript，不依赖外部字体或构建步骤；支持桌面、平板、手机、键盘阅读与 `prefers-reduced-motion`。

## 文件

- `index.html`：项目概要、适用边界与域名声明
- `notes.html`：笔记全文
- `site.css`：排版与响应式样式
- `theme-dark.css`：深色阅读主题
- `site.js`：代码复制、阅读进度、章节目录
- `og.png`：1200 × 630 分享卡片
- `favicon.png`：站点图标，同时用于页眉、页脚与分享卡片
- `ui-*.png`：界面图标
- `CNAME`：自定义域名，供 GitHub Pages 使用

## 图标来源

界面图标取自 [Limbus Company Wiki · Category:Icon Images](https://limbuscompany.wiki.gg/wiki/Category:Icon_Images)（`Hint_1`、`Coin`、`Guard`、`Lock`，以及 `LcbSinWrath` / `Lust` / `Sloth` / `Gluttony` / `Gloom`）。相关权利归原权利人所有。
