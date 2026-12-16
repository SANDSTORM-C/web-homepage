# 沙暴-C · 项目主页

`overdose.cmd.page` 的静态主页源码，用于介绍沙暴-C 的公开项目与 [Android 隐私实践笔记](https://github.com/SANDSTORM-C/android-privacy)。

## 页面内容

- **01 当前项目**：Android 隐私笔记摘要与目录。
- **02 笔记边界**：整理自原文的「可以预防」与「无法解决」
- **03 域名说明**：在页面顶部、正文和页脚显眼说明域名来源

> 本站域名 overdose.cmd.page 由 AI 因选择困难随机挑选，仅作本项目主页地址使用；与任何药物使用或违法行为无关。


```sh
python -m http.server 8000
```

## 文件

- `index.html`：页面结构、样式与交互
- `og.png`：1200 × 630 的分享卡片
- `favicon.png`：站点图标（透明背景的 256 × 256 PNG），同时用于页眉、页脚品牌标识和分享卡片。
- `CNAME`：自定义域名，供 GitHub Pages 使用
