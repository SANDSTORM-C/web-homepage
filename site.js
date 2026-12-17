/* Monochrome interface: dot-matrix tiles, search, copy, reading aids. */
(() => {
  const root = document.documentElement;
  const motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const reducedMotion = () => Boolean(motionQuery && motionQuery.matches);

  // The head adds .is-arriving before first paint; release it after the page has painted once.
  if (root.classList.contains("is-arriving")) {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => root.classList.remove("is-arriving"));
    });
  }
  window.addEventListener("pageshow", (event) => {
    root.classList.remove("is-leaving");
    if (event.persisted) root.classList.remove("is-arriving");
  });

  /* ---------- Dot-matrix displays ---------- */
  const GLYPHS = {
    "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
    "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
    ".": ["0", "0", "0", "0", "0", "0", "1"],
  };

  const screens = Array.from(document.querySelectorAll(".dot-screen"));

  const drawScreen = (canvas) => {
    const text = canvas.dataset.dots || "";
    const chars = Array.from(text).filter((ch) => GLYPHS[ch]);
    if (!chars.length) return;
    const box = canvas.getBoundingClientRect();
    const w = Math.floor(box.width);
    const h = Math.floor(box.height);
    if (w < 20 || h < 20) return;
    const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // A decimal point is only one LED column wide. Digits are 5 × 7.
    const gap = 1;
    const widths = chars.map((ch) => GLYPHS[ch][0].length);
    const columns = widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
    const margin = 2;
    const cell = Math.min((w - margin * 2) / columns, (h - margin * 2) / 7);
    const startX = (w - cell * columns) / 2;
    const startY = (h - cell * 7) / 2;
    const paper = Boolean(canvas.closest(".widget-paper"));
    const lit = paper ? "#080808" : "#f2f2f2";
    const off = paper ? "#bcbcbc" : "#2a2a2a";

    let x = 0;
    chars.forEach((ch, index) => {
      const glyph = GLYPHS[ch];
      glyph.forEach((row, rowIndex) => {
        Array.from(row).forEach((state, colIndex) => {
          const cx = startX + (x + colIndex + 0.5) * cell;
          const cy = startY + (rowIndex + 0.5) * cell;
          const on = state === "1";
          ctx.beginPath();
          ctx.arc(cx, cy, cell * (on ? 0.285 : 0.09), 0, Math.PI * 2);
          ctx.fillStyle = on ? lit : off;
          ctx.fill();
        });
      });
      x += widths[index] + gap;
    });
  };

  if (screens.length) {
    const paint = () => screens.forEach(drawScreen);
    let paintQueued = false;
    const queuePaint = () => {
      if (paintQueued) return;
      paintQueued = true;
      window.requestAnimationFrame(() => {
        paintQueued = false;
        paint();
      });
    };
    window.addEventListener("resize", queuePaint, { passive: true });
    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(queuePaint);
      screens.forEach((canvas) => observer.observe(canvas));
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queuePaint);
    paint();
  }

  /* ---------- Search: chapter and subsection titles only, offline ---------- */
  const dialog = document.getElementById("search-dialog");
  if (dialog && typeof dialog.showModal === "function") {
    const input = dialog.querySelector("#search-input");
    const results = dialog.querySelector("#search-results");
    const meta = dialog.querySelector("#search-meta");
    const index = Array.isArray(window.PRIVACY_SEARCH_INDEX) ? window.PRIVACY_SEARCH_INDEX : [];
    const isNotes = Boolean(document.querySelector(".notes-page"));
    const maxResults = 16;
    const originalMeta = meta ? meta.textContent : "";

    const normalize = (value) => String(value).normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

    const clearResults = () => {
      while (results && results.firstChild) results.removeChild(results.firstChild);
    };

    const render = () => {
      if (!input || !results) return;
      const query = normalize(input.value);
      clearResults();
      if (!query) {
        if (meta) meta.textContent = originalMeta;
        return;
      }
      const terms = query.split(" ").filter(Boolean);
      const matches = index.filter((item) => {
        const haystack = normalize(`${item.no} ${item.title} ${item.context}`);
        return terms.every((term) => haystack.includes(term));
      });
      const shown = matches.slice(0, maxResults);
      if (meta) meta.textContent = matches.length ? `找到 ${matches.length} 个标题` : "没有匹配的章节或小节标题";
      if (!matches.length) {
        const empty = document.createElement("div");
        empty.className = "search-empty";
        const title = document.createElement("strong");
        title.textContent = "未找到匹配";
        const hint = document.createElement("span");
        hint.textContent = "试试工具名、章节名或关键词，例如 Shizuku、OTA、网络、回滚。";
        empty.append(title, hint);
        results.append(empty);
        return;
      }

      // Chapters first, then the subsection matches in reading order.
      const chapterHits = shown.filter((item) => item.type === "chapter");
      const partHits = shown.filter((item) => item.type === "part");
      const addGroup = (items, label, prefix = "") => {
        if (!items.length) return;
        const heading = document.createElement("p");
        heading.className = "search-group";
        heading.textContent = label;
        results.append(heading);
        items.forEach((item) => {
          const link = document.createElement("a");
          link.className = "search-result";
          link.href = `${isNotes ? "" : "notes.html"}#${item.id}`;
          const number = document.createElement("span");
          number.className = "result-no";
          number.textContent = `${prefix}${item.no}`;
          const copy = document.createElement("span");
          const title = document.createElement("span");
          title.className = "result-title";
          title.textContent = item.title;
          copy.append(title);
          if (item.context) {
            const context = document.createElement("span");
            context.className = "result-context";
            context.textContent = item.context;
            copy.append(context);
          }
          const arrow = document.createElement("span");
          arrow.className = "result-arrow";
          arrow.setAttribute("aria-hidden", "true");
          arrow.textContent = "↗";
          link.append(number, copy, arrow);
          link.addEventListener("click", () => dialog.close());
          results.append(link);
        });
      };
      addGroup(chapterHits, "CHAPTERS", "CH. ");
      addGroup(partHits, "SECTIONS");
      if (matches.length > shown.length) {
        const note = document.createElement("p");
        note.className = "search-meta";
        note.textContent = `仅显示前 ${shown.length} 项，请输入更具体的关键词。`;
        results.append(note);
      }
    };

    const open = () => {
      if (!dialog.open) dialog.showModal();
      const start = () => {
        render();
        if (input) input.focus();
      };
      if (typeof window.requestAnimationFrame === "function") window.requestAnimationFrame(start);
      else start();
    };
    document.querySelectorAll("[data-search-open]").forEach((button) => button.addEventListener("click", open));
    dialog.querySelectorAll("[data-search-close]").forEach((button) => button.addEventListener("click", () => dialog.close()));
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    if (input) input.addEventListener("input", render);
  }

  /* ---------- Donation shortcuts for the upstream tool projects ---------- */
  const supportDialog = document.getElementById("support-dialog");
  if (supportDialog && typeof supportDialog.showModal === "function") {
    const openSupport = () => {
      if (supportDialog.open) return;
      supportDialog.showModal();
      const closeButton = supportDialog.querySelector("[data-support-close]");
      if (closeButton) closeButton.focus();
    };
    document.querySelectorAll("[data-support-open]").forEach((button) => {
      button.addEventListener("click", openSupport);
    });
    supportDialog.querySelectorAll("[data-support-close]").forEach((button) => {
      button.addEventListener("click", () => supportDialog.close());
    });
    supportDialog.addEventListener("click", (event) => {
      if (event.target === supportDialog) supportDialog.close();
    });
  }

  /* ---------- Copy button, with a non-secure fallback ---------- */
  document.querySelectorAll(".code-shell").forEach((shell) => {
    const code = shell.querySelector("pre.code-block code");
    const button = shell.querySelector(".copy-button");
    if (!code || !button) return;
    let resetTimer = 0;
    button.addEventListener("click", async () => {
      const text = code.innerText.replace(/\n$/, "");
      let copied = false;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
          copied = true;
        }
      } catch (error) {
        copied = false;
      }
      if (!copied) {
        try {
          const helper = document.createElement("textarea");
          helper.value = text;
          helper.setAttribute("readonly", "");
          helper.style.position = "fixed";
          helper.style.opacity = "0";
          document.body.appendChild(helper);
          helper.select();
          copied = document.execCommand("copy");
          helper.remove();
        } catch (error) {
          copied = false;
        }
      }
      button.textContent = copied ? "已复制" : "复制失败";
      button.classList.toggle("is-copied", copied);
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        button.textContent = "复制";
        button.classList.remove("is-copied");
      }, 1800);
    });
  });

  /* ---------- Page transitions and consistent in-page scrolling ---------- */
  const transitionLabel = document.querySelector(".transition-label");
  const canonicalPath = (pathname) => pathname.replace(/\/index\.html$/, "/");
  let leaving = false;

  const scrollToDestination = (url) => {
    const id = url.hash ? decodeURIComponent(url.hash.slice(1)) : "";
    const target = id ? document.getElementById(id) : null;
    if (url.href !== window.location.href) window.history.pushState({}, "", url.href);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (!id) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest ? event.target.closest("a[href]") : null;
    if (!link || link.hasAttribute("download")) return;
    if (link.target && link.target.toLowerCase() !== "_self") return;

    let url;
    try {
      url = new URL(link.href, window.location.href);
    } catch (error) {
      return;
    }
    if (url.origin !== window.location.origin || reducedMotion()) return;

    const samePage = canonicalPath(url.pathname) === canonicalPath(window.location.pathname)
      && url.search === window.location.search;
    if (samePage) {
      event.preventDefault();
      scrollToDestination(url);
      return;
    }

    event.preventDefault();
    if (leaving) return;
    leaving = true;
    if (transitionLabel) {
      transitionLabel.textContent = canonicalPath(url.pathname).endsWith("/notes.html") ? "打开笔记" : "返回概览";
    }
    root.classList.add("is-leaving");
    window.setTimeout(() => window.location.assign(url.href), 320);
  });

  /* ---------- Bottom navigation: scroll-spy and in-page tab destinations ---------- */
  const tabbar = document.querySelector(".tabbar");
  if (tabbar) {
    const isHome = document.body.classList.contains("home-page");
    const homeTabs = Array.from(tabbar.querySelectorAll('.tab[href^="index.html"]'));
    const tabForHash = new Map(homeTabs.map((link) => [
      new URL(link.getAttribute("href"), window.location.href).hash,
      link,
    ]));
    const setActiveTab = (link) => {
      homeTabs.forEach((tab) => {
        const active = tab === link;
        tab.classList.toggle("is-active", active);
        if (active) tab.setAttribute("aria-current", "page");
        else tab.removeAttribute("aria-current");
      });
    };
    if (isHome) {
      // Tools sit between overview and scope and belong to the overview tab.
      const spySections = ["overview", "scope", "domain"].map((id) => ({
        element: document.getElementById(id),
        link: id === "overview" ? tabForHash.get("") : tabForHash.get(`#${id}`),
      })).filter((section) => section.element && section.link);
      let spyQueued = false;
      const syncSpy = () => {
        spyQueued = false;
        if (!spySections.length) return;
        const probe = Math.min(320, window.innerHeight * 0.42);
        let current = spySections[0];
        spySections.forEach((section) => {
          if (section.element.getBoundingClientRect().top <= probe) current = section;
        });
        const scrollable = root.scrollHeight - window.innerHeight;
        if (scrollable > 0 && window.scrollY >= scrollable - 2) current = spySections[spySections.length - 1];
        setActiveTab(current.link);
      };
      const scheduleSpy = () => {
        if (spyQueued) return;
        spyQueued = true;
        window.requestAnimationFrame(syncSpy);
      };
      window.addEventListener("scroll", scheduleSpy, { passive: true });
      window.addEventListener("resize", scheduleSpy);
      window.addEventListener("hashchange", scheduleSpy);
      window.addEventListener("pageshow", scheduleSpy);
      window.addEventListener("load", scheduleSpy, { once: true });
      syncSpy();
    }
  }

  /* ---------- Chapter progress and active directory entry ---------- */
  const chapters = Array.from(document.querySelectorAll(".note-chapter"));
  if (!chapters.length) return;
  const progress = document.querySelector(".reading-progress i");
  const chapterLinks = Array.from(document.querySelectorAll('.toc a[href^="#section-"]'));
  const mobileToc = document.querySelector(".toc-mobile");
  if (mobileToc) {
    mobileToc.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => { mobileToc.open = false; });
    });
  }

  let scheduled = false;
  const update = () => {
    scheduled = false;
    const scrollable = root.scrollHeight - window.innerHeight;
    if (progress) {
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 1;
      progress.style.transform = `scaleX(${ratio})`;
    }
    const readingLine = Math.max(140, window.innerHeight * 0.28);
    let current = chapters[0].querySelector("h2").id;
    chapters.forEach((chapter) => {
      const heading = chapter.querySelector("h2");
      if (heading && heading.getBoundingClientRect().top <= readingLine) current = heading.id;
    });
    chapterLinks.forEach((link) => {
      const active = link.getAttribute("href") === `#${current}`;
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  };
  const schedule = () => {
    if (!scheduled) {
      scheduled = true;
      window.requestAnimationFrame(update);
    }
  };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  update();
})();
