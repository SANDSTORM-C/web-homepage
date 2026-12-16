# Android 隐私实践笔记

`overdose.cmd.page` 的静态主页，收录 13 章 Android 隐私实践笔记。

## 页面内容

- **项目概要**：背景、适用对象、运行环境、参考工具与阅读目录。
- **适用边界**：整理自原文的「可以预防」与「无法解决」。
- **域名声明**：在页面顶部与正文说明域名来源与用途。
- **实践笔记**：完整正文、表格、命令、移动端目录与校对记录。
- **工具索引**：首页与笔记页列出原文提到的 Shizuku、Canta、InstallerX Revived、Dhizuku 的官方仓库。

> 本站域名 overdose.cmd.page 由 AI 因选择困难随机选定，仅用作页面访问地址，与任何药物使用或违法行为无关。

## 本地预览

```sh
python -m http.server 8000
```

页面为纯静态 HTML / CSS / JavaScript，不依赖外部字体或构建步骤；支持桌面、平板、手机、键盘阅读与 `prefers-reduced-motion`。

## 校对与时效

最近一次资料核对：**2026-12-16**。首页与笔记页均显示核对日期；涉及工具版本、系统行为与采集端点的内容属于时效信息，更新后应重新核对。

- 修正 InstallerX Revived 与 Dhizuku 的失效仓库链接。
- 将 Shizuku 的 ADB 启动命令更新到 v13.6.0 发布说明，并标注正式版发布日期。
- 将 InstallerX Revived 部署说明更新到 26.09：在线/离线版本合并、不再自动锁定默认安装器、Android 8.0/8.1 支持截止。
- 将拦截验证从 `ping` 改为 TCP 连接测试与代理日志核对，说明 TUN 接口存在不等于全量接管。
- 为广告 ID 设置路径、OTA 占位做法、第三方拆解结论与采集域名补充适用范围、来源或时效提示。

工具版本与日期取自各项目的 GitHub Releases。资料可能再次过时，具体操作以本机实测与上游最新说明为准。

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
