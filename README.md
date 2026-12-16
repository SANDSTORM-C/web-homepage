# 沙暴-C · 项目主页

`overdose.cmd.page` 的静态主页源码，用于说明沙暴-C 的公开项目与 [Android 隐私实践笔记](https://github.com/SANDSTORM-C/android-privacy)。

## 页面内容

- **公开说明**：关于公开《Android 隐私实践笔记》的说明、阅读入口与适用范围。
- **01 项目概要**：项目背景、适用对象、运行环境、参考工具与笔记目录摘要。
- **02 适用边界**：整理自原文的「可以预防」与「无法解决」。
- **03 域名声明**：在页面顶部、正文及页脚说明域名来源与用途。

> 本站域名 overdose.cmd.page 由 AI 因选择困难随机选定，仅用作本项目主页地址，与任何药物使用或违法行为无关。

## 本地预览

```sh
python -m http.server 8000
```

页面为纯静态 HTML / CSS，不含脚本、外部字体或构建步骤；已适配桌面、平板与手机，并支持 `prefers-reduced-motion`。

## 文件

- `index.html`：页面结构、样式与无障碍入口
- `og.png`：1200 × 630 的分享卡片
- `favicon.png`：用户提供的透明背景 PNG 站点图标（256 × 256），同时用于页眉、页脚与分享卡片
- `ui-*.png`：界面图标（提示、金币徽章、盾牌、锁与目录标记）
- `CNAME`：自定义域名，供 GitHub Pages 使用

## 图标来源

界面图标取自 [Limbus Company Wiki · Category:Icon Images](https://limbuscompany.wiki.gg/wiki/Category:Icon_Images)（`Hint_1`、`Coin`、`Guard`、`Lock`，以及 `LcbSinWrath` / `Lust` / `Sloth` / `Gluttony` / `Gloom`）。相关权利归原权利人所有；本站为独立项目主页。
