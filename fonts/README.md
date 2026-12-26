# 本地字体

三个 WOFF2 文件均采用 SIL Open Font License 1.1。网页从本站加载，不向字体服务发起请求。更新字体时请同时核对对应授权。

- Geist 和 Geist Mono 使用 Fontsource 的拉丁可变字重版本（100–900）。分别从 [geist 6.0.0](https://registry.npmjs.org/@fontsource-variable/geist/-/geist-6.0.0.tgz) 与 [geist-mono 6.0.0](https://registry.npmjs.org/@fontsource-variable/geist-mono/-/geist-mono-6.0.0.tgz) 取出 `package/files/<名称>-latin-wght-normal.woff2`，保存为 `<名称>-latin.woff2`。两个包的 `package/LICENSE` 相同，见 [OFL-Geist.txt](OFL-Geist.txt)。
- Noto Sans SC Light（300）使用 Google Fonts 的标题字形子集，授权原文来自 [google/fonts](https://github.com/google/fonts/blob/main/ofl/notosanssc/OFL.txt)，见 [OFL-NotoSansSC.txt](OFL-NotoSansSC.txt)。更新下方字表，用现代浏览器的 User-Agent 请求样式表，将其中 `src` 指向的 WOFF2 保存为 `noto-sans-sc-light.woff2`。

```sh
curl -fsSLG -A 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' \
  --data-urlencode 'family=Noto Sans SC:wght@300' \
  --data-urlencode 'text=与他作入关其具准到制南回围备字实层工序建引录形找持指搜操支有果查检概没法滚用界的目相私笔索结络网置范要览议记设语读践输边适阅限隐项顺预' \
  https://fonts.googleapis.com/css2
```
