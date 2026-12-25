# Android 隐私实践笔记

[`privacy.localhost.cc`](https://privacy.localhost.cc/) 的静态主页，收录 13 章 Android 隐私实践笔记。

## 页面内容

- **项目概要**：背景、适用对象、运行环境、参考工具与阅读目录。
- **适用边界**：整理自原文的「可以预防」与「无法解决」。
- **实践笔记**：完整正文、表格、命令、移动端目录与校对记录。
- **工具索引**：首页与笔记页列出原文提到的 Shizuku、Canta、InstallerX Revived、Dhizuku 的官方仓库。

## 本地预览

```sh
python -m http.server 8000
```

页面为纯静态 HTML / CSS / JavaScript，不依赖外部字体或构建步骤；支持桌面、平板、手机、键盘阅读与 `prefers-reduced-motion`。

## 阅读与键盘操作

- 首页可直接跳到 13 章中的任一章。手机阅读时，顶部目录会显示当前章节，点开即可切换章节。
- 按 `/` 打开搜索，用上下方向键选择结果，按 Enter 打开，按 Esc 关闭。输入框中按 Enter 直接打开首条可见结果。
- 桌面与手机共用本地索引。分享搜索链接时，地址会包含搜索词。

## 校对与时效

最近一次资料核对：**2026-12-16**。首页与笔记页均显示核对日期；涉及工具版本、系统行为与采集端点的内容属于时效信息，更新后应重新核对。

- 修正 InstallerX Revived 与 Dhizuku 的失效仓库链接。
- 将 Shizuku 的 ADB 启动命令更新到 v13.6.0 发布说明，并标注正式版发布日期。
- 将 InstallerX Revived 部署说明更新到 26.09：在线/离线版本合并、不再自动锁定默认安装器、Android 8.0/8.1 支持截止。
- 将拦截验证从 `ping` 改为 TCP 连接测试与代理日志核对，说明 TUN 接口存在不等于全量接管。
- 为广告 ID 设置路径、OTA 占位做法、第三方拆解结论与采集域名补充适用范围、来源或时效提示。

工具版本与日期取自各项目的 GitHub Releases。资料可能再次过时，具体操作以本机实测与上游最新说明为准。

## 文件

- `index.html`：笔记目录、项目概要、工具索引与适用边界
- `notes.html`：笔记全文
- `app.css`：纯黑界面、点阵组件、阅读排版与响应式样式
- `site.js`：点阵数字、本地全文搜索、代码复制、阅读进度、过渡动效与章节目录
- `search-index.js`：由笔记正文、提示与校对记录生成的离线全文搜索索引
- `scripts/search-lexicon.json`：搜索用同义词与问题意图表，只参与本地匹配，不在页面展示
- `scripts/build_search_index.py`：从渲染后的笔记与词表重建搜索索引
- `fingerprint.svg`：首页的静态点阵指纹插图
- `og.png`：1200 × 630 分享卡片
- `favicon.png`：浏览器标签页图标
- `robots.txt`：欢迎所有爬虫抓取，不设禁止路径或抓取延迟，并指向站点地图
- `sitemap.xml`：首页与笔记全文两个规范地址
- `CNAME`：GitHub Pages 自定义域名 `privacy.localhost.cc`
- `bd179d5874cd37318bd1c5ea966947d2.txt`：IndexNow 公开验证文件
- `scripts/indexnow.mjs`：向 IndexNow 提交首页与笔记页；`.github/workflows/indexnow.yml` 会在相关内容推送到 `main` 后自动执行

## 搜索与 IndexNow

两个页面都声明了 `index, follow` 与规范链接，允许搜索引擎展示大图预览与完整摘要。`robots.txt` 对 `*` 全部放行，没有禁止规则或 `Crawl-delay`。

站内搜索完全在浏览器本地运行，离线索引共 56 条：13 章正文、38 个小节、开篇提醒、文末校对、首页的适用说明、风险边界，以及工具捐款入口。支持单词、工具名、命令、近义说法与自然语言问题，会对常见问法做同义扩展和意图排序，但不会编造笔记没有覆盖的内容；结果给出相关片段并高亮命中的词。搜索词表只参与本地匹配，不会出现在页面可见文案中。搜索框打开时，查询写入 `?q=`，可以直接分享查询链接。关闭搜索或打开结果后移除当前地址中的查询参数。修改页面、词表或索引脚本后运行 `python scripts/build_search_index.py` 重建索引。

推送包含页面、站点地图或 robots 规则的改动后，GitHub Actions 会等待新的 IndexNow 验证文件上线，再向 `api.indexnow.org` 提交两个规范地址。也可以本地先检查请求内容：

```sh
node scripts/indexnow.mjs --dry-run
```

## 搜索引擎关键词策略

面向搜索引擎的关键词写进标题、摘要、正文和结构化数据，**不在界面上增加关键词标签或隐藏关键词段落**。同一含义统一成「国产手机」「国产定制 Android」「免 root」这几种自然说法，避免机械堆砌。

- **首页**：主词「国产手机隐私指南」，覆盖「免 root 卸载预装」「安卓去广告」「关闭系统更新」「Shizuku 教程」「Canta 教程」「输入法隐私」等主题词。标题控制在 29 个字符，摘要先写目标用户、能解决的问题，再写工具名、风险边界与回滚。
- **笔记全文页**：主词「国产手机隐私实践笔记」，用 Shizuku、Canta、InstallerX Revived、Dhizuku、OTA、网络层与回滚承接工具词和长尾问题。标题与摘要强调全文规模、具体操作与命令，避免与首页争同一个标题。
- **已有正文**：13 章标题、38 个小节标题、工具名、命令、适用边界与时效说明已经是关键词载体；不为了关键词密度改写正文或伪造未经验证的功能。
- **隐藏的机器可读语义**：两个页面均有 `WebSite`、`WebPage`、`Organization` 与面包屑；笔记页另有 `TechArticle`、`keywords`、`about`、`mentions`（四个工具项目）、图片与更新时间。`article:tag` 只出现在页面源码的 Open Graph 元数据里，不渲染为可见标签。
- **元关键词**：不使用 `<meta name="keywords">`。Google 与 Bing 已不把它作为排名依据，结构化数据里的 `keywords` 也只用于说明主题。

标题和摘要需要跟随内容更新；不要用与正文不符的标题、隐藏文字或批量生成低质页面。真正决定排名的还包括搜索引擎是否已收录、站点外部链接与主题权威度：发布后应在 Google Search Console 与 Bing Webmaster Tools 验证站点、提交 `sitemap.xml`，并持续通过 IndexNow 通知内容更新。`robots.txt` 与规范链接已就绪，无需重复添加。
