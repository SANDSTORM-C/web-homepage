/* Monochrome interface: dot-matrix tiles, search, copy, reading aids. */
(() => {
  const root = document.documentElement;

  // Tab-local state only. Reading and navigation still work if storage is blocked.
  const tabState = {
    read(key) {
      try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
    },
    write(key, value) {
      try {
        if (value === null) sessionStorage.removeItem(key);
        else sessionStorage.setItem(key, JSON.stringify(value));
      } catch { /* Private browsing may disable storage. */ }
    },
  };
  const bookmarkKey = "privacy-notes.position";
  const filterKey = "privacy-notes.category";

  /* ---------- Dot-matrix displays ---------- */
  // One entry per LED. Punctuation has its own single column.
  const GLYPHS = {
    "0": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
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
    "?": ["01110", "10001", "00001", "00010", "00100", "00000", "00100"],
  };

  // Measure once, excluding controls and layout whitespace. Each column represents one chapter.
  const lengths = Array.from(document.querySelectorAll(".note-chapter"), (section) => {
    const copy = section.cloneNode(true);
    copy.querySelectorAll("button, .code-head, .chapter-index, .part-no").forEach((el) => el.remove());
    return copy.textContent.replace(/\s/g, "").length;
  });
  const plot = document.querySelector(".chapter-plot");
  let previewIndex = -1;
  if (plot) {
    const total = (lengths.reduce((sum, n) => sum + n, 0) / 10000).toFixed(2);
    const figure = plot.closest("figure");
    const screen = figure.querySelector(".dot-screen");
    const fallback = figure.querySelector(".fallback");
    const unit = figure.querySelector(".length-unit");
    const label = figure.querySelector(".length-stats .mono-kicker");
    screen.dataset.dots = fallback.textContent = total;
    figure.setAttribute("aria-label", `全文约 ${total} 万字，各章篇幅对比`);
    plot.setAttribute("aria-label", "各章正文字符数，含表格和代码。" +
      lengths.map((n, i) => `第${i + 1} 章 ${n} 字符`).join("，"));

    // Align a keyboard-accessible chapter link with each column of the graph.
    const links = document.createElement("nav");
    links.className = "plot-links";
    links.setAttribute("aria-label", "按篇幅选择章节");
    const caption = figure.querySelector(".plot-caption");
    const defaultText = navigator.maxTouchPoints ? "横滑预览，轻点跳转" : "悬停预览，点击跳转";
    const preview = (index = -1, touch = false) => {
      const link = links.children[index];
      if (touch && link) caption.href = link.hash;
      else caption.removeAttribute("href");
      if (index === previewIndex) return;
      previewIndex = index;
      screen.dataset.dots = fallback.textContent = link ? String(lengths[index]) : total;
      unit.textContent = link ? "字" : "万字";
      label.textContent = link ? "CH " + link.textContent : "TOTAL";
      caption.textContent = link ? link.textContent + " · " + link.dataset.title : defaultText;
      links.querySelector(".previewing")?.classList.remove("previewing");
      link?.classList.add("previewing");
      paint(screen);
      paint(plot);
    };
    let hovered = -1;
    document.querySelectorAll(".note-chapter h2").forEach((heading, i) => {
      const link = document.createElement("a");
      const title = heading.querySelector(".chapter-title").textContent;
      link.href = "#" + heading.id;
      link.textContent = String(i + 1).padStart(2, "0");
      link.dataset.title = title;
      link.setAttribute("aria-label", link.textContent + " " + title + " · " + lengths[i] + " 字");
      link.addEventListener("focus", () => preview(i));
      link.addEventListener("pointerenter", (event) => {
        if (event.pointerType === "touch") return;
        hovered = i;
        preview(i);
      });
      links.append(link);
    });
    links.addEventListener("pointerleave", event => {
      if (event.pointerType === "touch") return;
      hovered = -1;
      preview(Array.from(links.children).indexOf(document.activeElement));
    });
    links.addEventListener("focusout", (event) => {
      if (!links.contains(event.relatedTarget)) preview(hovered);
    });

    // Keep native links for taps. A horizontal scrub leaves a larger target in
    // the caption, while the browser handles vertical scrolling and zooming.
    let touchStart;
    let scrubbing = false;
    links.addEventListener("pointerdown", event => {
      if (!event.isPrimary) return;
      scrubbing = false;
      touchStart = event.pointerType === "touch" ? event : undefined;
    });
    links.addEventListener("pointermove", event => {
      if (event.pointerId !== touchStart?.pointerId) return;
      const dx = Math.abs(event.clientX - touchStart.clientX);
      if (!scrubbing && (dx < 8 || dx <= Math.abs(event.clientY - touchStart.clientY))) return;
      scrubbing = true;
      const { left, width } = links.getBoundingClientRect();
      const column = Math.floor((event.clientX - left) / width * lengths.length);
      const index = Math.max(0, Math.min(lengths.length - 1, column));
      preview(index, true);
    });
    // A native fling can swallow the next tap on the chapter name. Cancel it
    // only once a one-finger horizontal gesture has selected a column.
    links.addEventListener("touchmove", event => {
      if (scrubbing && event.touches.length === 1 && event.cancelable) event.preventDefault();
    }, { passive: false });
    links.addEventListener("pointerup", () => { touchStart = undefined; });
    links.addEventListener("pointercancel", () => {
      touchStart = undefined;
      scrubbing = false;
      preview();
    });
    links.addEventListener("click", event => {
      if (scrubbing && event.detail) event.preventDefault();
    });
    document.addEventListener("pointerdown", event => {
      if (!caption.hasAttribute("href") || links.contains(event.target) || caption.contains(event.target)) return;
      preview();
    });
    figure.querySelector(".plot-scale").hidden = true;
    plot.parentElement.append(links);
    caption.textContent = defaultText;
  }

  // Resizing the search panel (including the on-screen keyboard) preserves the current LED frame.
  let discRows = GLYPHS["?"];
  const paint = (canvas, frame) => {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const style = getComputedStyle(canvas);
    const ink = style.color;
    const off = style.getPropertyValue("--dot-off");
    const red = style.getPropertyValue("--red");
    const plotMode = canvas === plot;
    const disc = canvas.classList.contains("dot-disc");
    const glyphs = Array.isArray(frame) ? frame : Array.from(canvas.dataset.dots || "?", ch => GLYPHS[ch]);
    const cols = plotMode ? lengths.length * 4 - 1 : disc ? 13 :
      glyphs.reduce((sum, glyph) => sum + glyph[0].length + 1, -1);
    const rows = plotMode || disc ? 13 : 7;
    const pitch = Math.min(width / cols, height / rows);
    canvas.classList.toggle("is-painted", pitch >= 3);
    if (pitch < 3) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.scale(canvas.width / width, canvas.height / height);
    const x0 = (width - pitch * cols) / 2;
    const y0 = (height - pitch * rows) / 2;
    const dot = (x, y, color) => {
      ctx.beginPath();
      ctx.arc(x0 + (x + .5) * pitch, y0 + (y + .5) * pitch, pitch * .365, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    };
    if (disc) {
      const empty = canvas.closest(".is-empty");
      for (let y = 0; y < 13; y++) {
        const row = discRows[y - 3] || "";
        const start = (13 - row.length) / 2;
        for (let x = 0; x < 13; x++) {
          if (Math.hypot(x - 6, y - 6) > 6.35) continue;
          const on = empty ? x === 6 && y === 6 : row[x - start] === "1";
          dot(x, y, on ? (empty ? red : ink) : off);
        }
      }
    } else if (plotMode) {
      const max = Math.log1p(Math.max(...lengths) / 100);
      const muted = style.getPropertyValue("--ink-3");
      lengths.forEach((length, i) => {
        const level = Math.round(rows * Math.log1p(length / 100) / max);
        const selected = previewIndex === -1 || previewIndex === i;
        const light = i === lengths.length - 1 ? red : selected ? ink : muted;
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < 3; x++) dot(i * 4 + x, y, y < rows - level ? off : light);
        }
      });
    } else {
      let start = 0;
      for (const glyph of glyphs) {
        glyph.forEach((row, y) => [...row].forEach((state, x) => dot(start + x, y, state === "1" ? ink : off)));
        start += glyph[0].length + 1;
      }
    }
  };
  const displays = document.querySelectorAll(".dot-screen, .dot-disc, .chapter-plot");
  const observer = window.ResizeObserver && new ResizeObserver((entries) => entries.forEach(({target}) => paint(target)));
  displays.forEach((canvas) => {
    paint(canvas);
    if (observer) observer.observe(canvas);
  });
  window.addEventListener("resize", () => displays.forEach(canvas => paint(canvas)), { passive: true });

  // Roll only the changing digits, one row of LEDs at a time on a stationary grid.
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  displays.forEach(canvas => {
    if (!canvas.hasAttribute("data-dots")) return;
    let frame;
    const changes = new MutationObserver(([change]) => {
      const from = change.oldValue;
      const to = canvas.dataset.dots;
      cancelAnimationFrame(frame);
      if (reduced.matches || !canvas.clientWidth || from === to ||
          !/^\d{2}$/.test(from) || !/^\d{2}$/.test(to)) return paint(canvas);
      const movingUp = Number(to) > Number(from);
      const strips = Array.from(to, (ch, i) => {
        const first = GLYPHS[from[i]];
        const last = GLYPHS[ch];
        if (first === last) return first;
        return movingUp ? [...first, "00000", ...last] : [...last, "00000", ...first];
      });
      const start = performance.now();
      let row = 0;
      const tick = now => {
        const next = Math.floor((now - start) / 25);
        if (next >= 8 || reduced.matches || !canvas.clientWidth) return paint(canvas);
        if (next > row) {
          row = next;
          const y = movingUp ? row : 8 - row;
          paint(canvas, strips.map(strip => strip.length === 7 ? strip : strip.slice(y, y + 7)));
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    changes.observe(canvas, { attributes: true, attributeFilter: ["data-dots"], attributeOldValue: true });
  });

  // The dial consumes the same visible list and bookmark as the home page.
  const filters = document.querySelector(".filters");
  if (filters) {
    const list = document.querySelector(".chapter-list");
    const items = Array.from(list.children);
    const toggle = document.querySelector(".parts-toggle");
    const docs = window.PRIVACY_SEARCH_DATA?.docs || [];
    const parts = new Map();
    const chapters = new Map(docs
      .filter(doc => doc.type === "chapter").map(doc => [doc.id, doc.characters]));
    for (const item of items) {
      const link = item.querySelector("a");
      const id = link.hash.slice(1);
      const children = docs.filter(doc => doc.type === "part" && doc.parent === id);
      if (children.length) parts.set(item, children);
      const characters = chapters.get(id);
      if (!characters) continue;
      const size = document.createElement("span");
      size.className = "chapter-size";
      size.textContent = characters.toLocaleString("en-US");
      const unit = document.createElement("small");
      unit.textContent = "字";
      size.append(unit);
      link.querySelector(":scope > svg").replaceWith(size);
    }
    // Keep the links in reading order and build them only on the first expansion.
    function addParts() {
      for (const [item, children] of parts) {
        const group = document.createElement("ol");
        group.className = "chapter-parts";
        for (const part of children) {
          const row = document.createElement("li");
          const link = document.createElement("a");
          link.href = "notes.html#" + part.id;
          const number = document.createElement("span");
          number.className = "mono";
          number.textContent = part.no;
          link.append(number, part.title);
          row.append(link);
          group.append(row);
        }
        item.append(group);
      }
    }
    function syncParts() {
      if (!toggle) return;
      toggle.hidden = !items.some(item => !item.hidden && parts.has(item));
      list.classList.toggle("has-parts", !toggle.hidden && toggle.getAttribute("aria-expanded") === "true");
    }
    toggle?.addEventListener("click", () => {
      if (!list.querySelector(".chapter-parts")) addParts();
      const expanded = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(expanded));
      toggle.querySelector("span").textContent = expanded ? "收起小节" : "展开小节";
      syncParts();
    });
    const count = document.querySelector(".directory .count");
    const buttons = Array.from(filters.querySelectorAll("button"));
    const applyFilter = (group) => {
      if (!buttons.some((el) => el.dataset.filter === group)) group = "all";
      buttons.forEach((el) => el.setAttribute("aria-pressed", el.dataset.filter === group));
      let n = 0;
      items.forEach((el) => {
        el.hidden = group !== "all" && group !== el.dataset.group;
        if (!el.hidden) n++;
      });
      count.textContent = `( ${String(n).padStart(2, "0")} )`;
      syncParts();
    };
    filters.hidden = false;
    filters.addEventListener("click", (event) => {
      const selected = event.target.closest("[data-filter]");
      if (!selected) return;
      const group = selected.dataset.filter;
      applyFilter(group);
      filters.dispatchEvent(new Event("directorychange"));
      tabState.write(filterKey, group === "all" ? null : group);
    });

    const resume = document.querySelector(".resume");
    const showHomeState = () => {
      applyFilter(tabState.read(filterKey));
      const saved = tabState.read(bookmarkKey);
      const doc = window.PRIVACY_SEARCH_DATA?.docs?.find((item) => item.id === saved?.id);
      resume.hidden = !doc || !["chapter", "part"].includes(doc.type);
      resume.dataset.chapter = resume.hidden ? "" : doc.parent || doc.id;
      resume.dataset.progress = Number.isFinite(saved?.progress) ? Math.max(0, Math.min(1, saved.progress)) : 0;
      filters.dispatchEvent(new Event("directorychange"));
      if (resume.hidden) return;
      const link = resume.querySelector("a");
      link.href = "notes.html#resume-" + doc.id;
      const title = doc.no + " · " + doc.title;
      link.title = "继续阅读 " + title;
      resume.querySelector(".resume-title").textContent = title;
    };
    resume.querySelector("button").addEventListener("click", () => {
      tabState.write(bookmarkKey, null);
      resume.hidden = true;
      delete resume.dataset.chapter;
      delete resume.dataset.progress;
      filters.dispatchEvent(new Event("directorychange"));
      document.querySelector(".total").focus({ preventScroll: true });
    });
    showHomeState();
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) showHomeState();
    });
  }

  /* ---------- Search: offline full text, synonyms and question intents ---------- */
  const dialog = document.getElementById("search-dialog");
  if (dialog && typeof dialog.showModal === "function") {
    const input = dialog.querySelector("#search-input");
    const results = dialog.querySelector("#search-results");
    const meta = dialog.querySelector("#search-meta");
    const data = window.PRIVACY_SEARCH_DATA || {};
    const disc = dialog.querySelector(".dot-disc");
    const title = dialog.querySelector("#search-title");
    const content = dialog.querySelector(".search-content");
    // Only the LEDs animate. The actual search results and keyboard targets update immediately.
    let discFrame;
    let finalRows = discRows;
    const finishDisc = () => {
      cancelAnimationFrame(discFrame);
      discRows = finalRows;
      paint(disc);
    };
    const showDisc = (value) => {
      if (value === disc.dataset.dots) return paint(disc);
      cancelAnimationFrame(discFrame);
      const initialQuestion = value === "?" && !disc.hasAttribute("data-dots");
      disc.dataset.dots = value;
      const digits = Array.from(value, ch => GLYPHS[ch]);
      finalRows = GLYPHS["?"].map((_, y) => digits.map(glyph => glyph[y]).join("0"));
      if (!value || initialQuestion || reduced.matches) return finishDisc();

      // Erase seven rows, then light the new count. Clearing only needs the second pass.
      const startRows = discRows;
      const firstStep = value === "?" ? 7 : 0;
      if (firstStep) discRows = [];
      paint(disc);
      const start = performance.now();
      let row = firstStep;
      const tick = now => {
        const step = firstStep + Math.floor((now - start) / 18);
        if (step >= 14 || reduced.matches || !dialog.open) return finishDisc();
        if (step > row) {
          row = step;
          discRows = finalRows.map((line, i) => i >= row ? startRows[i] : i < row - 7 ? line : "");
          paint(disc);
        }
        discFrame = requestAnimationFrame(tick);
      };
      discFrame = requestAnimationFrame(tick);
    };
    const syncSearchFade = () => {
      content.classList.toggle("can-scroll", content.scrollHeight - content.clientHeight - content.scrollTop > 2);
    };
    content.addEventListener("scroll", syncSearchFade, { passive: true });
    if (window.ResizeObserver) {
      const sizeObserver = new ResizeObserver(syncSearchFade);
      sizeObserver.observe(content);
      sizeObserver.observe(results);
    }
    const isNotes = Boolean(document.querySelector(".notes-page"));
    const maxResults = 30;
    const maxRelated = 24;
    const originalMeta = meta ? meta.textContent : "";
    const normalize = (value) => String(value).normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
    const compact = (value) => normalize(value).replace(/[^\p{L}\p{N}]+/gu, "");
    const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const soften = (value) => value.replace(/[的了吗呢啊呀吧哦嘛么我你他她它们这那]/g, "");
    const bigrams = (value) => {
      const pairs = new Set();
      for (let index = 0; index < value.length - 1; index += 1) pairs.add(value.slice(index, index + 2));
      return pairs;
    };
    const similarity = (left, right) => {
      const a = bigrams(left);
      const b = bigrams(right);
      if (!a.size || !b.size) return 0;
      let shared = 0;
      for (const pair of a) if (b.has(pair)) shared += 1;
      return (2 * shared) / (a.size + b.size);
    };
    const countMatches = (haystack, needle) => {
      if (!needle) return 0;
      let count = 0;
      let cursor = 0;
      while ((cursor = haystack.indexOf(needle, cursor)) !== -1) {
        count += 1;
        cursor += needle.length;
      }
      return count;
    };

    const documents = (Array.isArray(data.docs) ? data.docs : []).map((doc, order) => ({
      ...doc,
      order,
      titleNorm: normalize(doc.title),
      contextNorm: normalize(doc.context || ""),
      bodyNorm: normalize(doc.body || ""),
    }));
    const byId = new Map(documents.map((doc) => [doc.id, doc]));
    const lexicon = data.lexicon || {};
    const stopWords = Array.from(new Set((lexicon.stopWords || []).map(normalize).filter(Boolean)))
      .sort((left, right) => right.length - left.length);
    const stopEnglish = new Set((lexicon.stopWordsEnglish || []).map(normalize));
    const groups = (lexicon.groups || []).map((group) => ({
      ...group,
      terms: Array.from(new Set((group.terms || []).map(normalize).filter(Boolean))),
      weight: Number.isFinite(Number(group.weight)) ? Number(group.weight) : 1,
    }));
    const intents = (lexicon.intents || []).map((intent) => ({
      ...intent,
      when: Array.from(new Set((intent.when || []).map(compact).filter(Boolean))),
      terms: Array.from(new Set((intent.terms || []).map(normalize).filter(Boolean))),
    }));

    const clearResults = () => {
      while (results && results.firstChild) results.removeChild(results.firstChild);
    };

    const analyze = (raw) => {
      const normalized = normalize(raw);
      const compactQuery = compact(raw);
      const concepts = [];
      const matchedTriggers = [];
      for (const group of groups) {
        const hits = group.terms.filter((term) => normalized.includes(term));
        if (!hits.length) continue;
        concepts.push({ weight: group.weight, variants: group.terms, matched: hits });
        matchedTriggers.push(...hits);
      }

      const boosts = new Map();
      const intentTerms = [];
      const softQuery = compactQuery.length >= 6 && /[\u3400-\u9fff]/.test(compactQuery)
        ? soften(compactQuery)
        : "";
      for (const intent of intents) {
        const exact = intent.when.some((trigger) => trigger.length >= 2 && compactQuery.includes(trigger));
        let fuzzyScore = 0;
        if (!exact && softQuery.length >= 6) {
          for (const trigger of intent.when) {
            if (trigger.length < 4) continue;
            const softTrigger = soften(trigger);
            if (softTrigger.length < 4) continue;
            if (softQuery.length > softTrigger.length * 2.1 || softQuery.length * 2.1 < softTrigger.length) continue;
            fuzzyScore = Math.max(fuzzyScore, similarity(softQuery, softTrigger));
          }
        }
        const matched = exact ? 1 : fuzzyScore >= 0.72 ? fuzzyScore : 0;
        if (!matched) continue;
        intent.ids.forEach((id, index) => {
          if (!byId.has(id)) return;
          const strength = Math.max(24, 220 - index * 48);
          // Several related phrasings can describe the same question. Keep the
          // strongest signal for a page instead of stacking every intent on it.
          boosts.set(id, Math.max(boosts.get(id) || 0, Math.round(strength * matched)));
        });
        if (exact) intentTerms.push(...intent.terms);
      }

      // Remove already-understood trigger words, then treat what is left as literal terms.
      let residual = normalized;
      for (const trigger of Array.from(new Set(matchedTriggers)).sort((a, b) => b.length - a.length)) {
        residual = residual.split(trigger).join(" ");
      }
      for (const stop of stopWords) residual = residual.split(stop).join(" ");
      residual = residual.replace(/[^\p{L}\p{N}\s._+#-]/gu, " ");
      const plain = [];
      for (let token of residual.split(/\s+/).filter(Boolean)) {
        token = token.replace(/^[./]+|[./]+$/g, "");
        if (!token || stopEnglish.has(token)) continue;
        if (/^[a-z0-9]/.test(token)) {
          if (token.length < 2 && !/\d/.test(token)) continue;
          plain.push({ weight: token.length >= 3 ? 1 : 0.5, variants: [token], matched: [token] });
        } else if (/^[\u3400-\u9fff]+$/.test(token)) {
          plain.push({ weight: token.length === 1 ? 0.55 : 1, variants: [token], matched: [token] });
        } else if (token.length >= 2) {
          plain.push({ weight: 0.75, variants: [token], matched: [token] });
        }
      }
      concepts.push(...plain);
      return { concepts, boosts, intentTerms, totalWeight: concepts.reduce((sum, item) => sum + item.weight, 0) };
    };

    const scoreAll = (analysis) => documents.map((doc) => {
      const chapterFactor = doc.type === "chapter" ? 0.38 : 1;
      const intentBoost = analysis.boosts.get(doc.id) || 0;
      let keywordScore = 0;
      let semanticScore = 0;
      let directWeight = 0;
      let semanticWeight = 0;
      let titleHit = 0;
      const matchedTerms = [];
      const literalTerms = [];
      const expandedTerms = [];
      const recordTerm = (list, term, titleCount, contextCount, bodyCount) => {
        if (!titleCount && !contextCount && !bodyCount) return;
        if (!matchedTerms.includes(term)) matchedTerms.push(term);
        if (!list.includes(term)) list.push(term);
      };

      for (const concept of analysis.concepts) {
        const direct = Array.from(new Set(concept.matched));
        const expanded = concept.variants.filter((term) => !direct.includes(term));
        let directTitle = 0;
        let directContext = 0;
        let directBody = 0;
        for (const term of direct) {
          const titleCount = countMatches(doc.titleNorm, term);
          const contextCount = countMatches(doc.contextNorm, term);
          const bodyCount = countMatches(doc.bodyNorm, term);
          recordTerm(literalTerms, term, titleCount, contextCount, bodyCount);
          directTitle = Math.max(directTitle, titleCount);
          directContext = Math.max(directContext, contextCount);
          directBody = Math.max(directBody, bodyCount);
        }
        if (directTitle || directContext || directBody) {
          directWeight += concept.weight;
          const exactTitle = direct.some((term) => doc.titleNorm === term);
          const leadingTitle = direct.some((term) => term.length >= 2 && doc.titleNorm.startsWith(term));
          const titleScore = exactTitle ? 900 : leadingTitle ? 740 : directTitle ? 620 + Math.min(directTitle - 1, 3) * 20 : 0;
          const contextScore = Math.min(directContext, 3) * 16;
          const bodyScore = directBody ? (90 + Math.log2(1 + directBody) * 18) * chapterFactor : 0;
          keywordScore += (titleScore + contextScore + bodyScore) * concept.weight;
          if (exactTitle) titleHit = Math.max(titleHit, 2);
          else if (directTitle) titleHit = Math.max(titleHit, 1);
        }

        let semanticTitle = 0;
        let semanticContext = 0;
        let semanticBody = 0;
        for (const term of expanded) {
          const titleCount = countMatches(doc.titleNorm, term);
          const contextCount = countMatches(doc.contextNorm, term);
          const bodyCount = countMatches(doc.bodyNorm, term);
          recordTerm(expandedTerms, term, titleCount, contextCount, bodyCount);
          semanticTitle = Math.max(semanticTitle, titleCount);
          semanticContext = Math.max(semanticContext, contextCount);
          semanticBody = Math.max(semanticBody, bodyCount);
        }
        if (semanticTitle || semanticContext || semanticBody) {
          semanticWeight += concept.weight;
          const titleScore = semanticTitle ? 70 + Math.min(semanticTitle, 3) * 12 : 0;
          const contextScore = Math.min(semanticContext, 3) * 4;
          const bodyScore = semanticBody ? (10 + Math.log2(1 + semanticBody) * 5) * chapterFactor : 0;
          semanticScore += (titleScore + contextScore + bodyScore) * concept.weight;
        }
      }

      const coverage = analysis.totalWeight ? directWeight / analysis.totalWeight : 0;
      return {
        doc,
        score: keywordScore + semanticScore + intentBoost,
        keywordScore,
        semanticScore,
        intentBoost,
        directWeight,
        semanticWeight,
        coverage,
        matchedTerms,
        literalTerms,
        expandedTerms,
        titleHit,
        boosted: intentBoost > 0,
      };
    }).filter((item) => item.score > 0);

    const byRank = (left, right) => (
      right.score - left.score ||
      right.directWeight - left.directWeight ||
      right.titleHit - left.titleHit ||
      left.doc.order - right.doc.order
    );

    const chooseResults = (analysis) => {
      const scored = scoreAll(analysis);
      const hasDirect = scored.some((item) => item.directWeight > 0);
      let primaryPool = scored.filter((item) => item.coverage >= 0.52 || item.boosted);
      // A question can be understood by an intent even when one of its words
      // also happens to occur in passing elsewhere. Do not let those incidental
      // matches suppress the understood question.
      if (!primaryPool.length) {
        primaryPool = scored.filter((item) => item.boosted);
      }
      const familyOf = (item) => (
        item.doc.type === "chapter"
          ? item.doc.id
          : item.doc.type === "part"
            ? item.doc.parent || item.doc.id
            : item.doc.id
      );
      const pickFamilies = (pool) => {
        const buckets = new Map();
        pool.forEach((item) => {
          const family = familyOf(item);
          if (!buckets.has(family)) buckets.set(family, []);
          buckets.get(family).push(item);
        });
        return Array.from(buckets.values()).map((bucket) => {
          const chapterHit = bucket.find((item) => item.doc.type === "chapter" && item.titleHit > 0);
          if (chapterHit) return chapterHit;
          const titleHits = bucket.filter((item) => item.titleHit > 0).sort(byRank);
          if (titleHits.length) return titleHits[0];
          const boosted = bucket.filter((item) => item.intentBoost > 0);
          if (boosted.length) return boosted.sort((left, right) => (
            right.intentBoost - left.intentBoost || byRank(left, right)
          ))[0];
          return bucket.slice().sort(byRank)[0];
        });
      };
      const primary = pickFamilies(primaryPool)
        .filter((item) => item.directWeight > 0 || !hasDirect || item.boosted)
        .sort((left, right) => (
          right.titleHit - left.titleHit ||
          right.intentBoost - left.intentBoost ||
          byRank(left, right)
        ));
      const primaryFamilies = new Set(primary.map(familyOf));
      const related = pickFamilies(scored.filter((item) => !primaryFamilies.has(familyOf(item))))
        .sort(byRank);
      return { primary, related };
    };

    const pickSnippet = (doc, terms) => {
      const body = doc.body || "";
      let hit = null;
      const unique = Array.from(new Set(terms.filter(Boolean))).sort((a, b) => b.length - a.length);
      for (const term of unique) {
        const position = doc.bodyNorm.indexOf(term);
        if (position !== -1 && (hit === null || position < hit.position)) hit = { position, length: term.length };
      }
      if (!hit) return body.length > 112 ? `${body.slice(0, 112).trim()}…` : body;
      let start = Math.max(0, hit.position - 30);
      let end = Math.min(body.length, hit.position + hit.length + 86);
      return `${start > 0 ? "…" : ""}${body.slice(start, end).trim()}${end < body.length ? "…" : ""}`;
    };

    const appendMarked = (container, text, terms) => {
      const usable = Array.from(new Set(terms.filter((term) => term && term.length >= 2)))
        .sort((a, b) => b.length - a.length).slice(0, 24);
      if (!usable.length) {
        container.textContent = text;
        return;
      }
      const matcher = new RegExp(usable.map(escapeRegExp).join("|"), "gi");
      let cursor = 0;
      let found;
      while ((found = matcher.exec(text)) !== null) {
        if (found.index > cursor) container.append(document.createTextNode(text.slice(cursor, found.index)));
        const mark = document.createElement("mark");
        mark.textContent = found[0];
        container.append(mark);
        cursor = found.index + found[0].length;
        if (found[0].length === 0) matcher.lastIndex += 1;
      }
      if (cursor < text.length) container.append(document.createTextNode(text.slice(cursor)));
    };

    const open = () => {
      if (!dialog.open) dialog.showModal();
      const start = () => {
        if (!dialog.open) return;
        render();
        if (input) {
          input.focus();
          input.select();
          syncAddress(input.value.trim());
        }
      };
      if (typeof window.requestAnimationFrame === "function") window.requestAnimationFrame(start);
      else start();
    };

    const syncAddress = (value) => {
      if (!input) return;
      try {
        const url = new URL(window.location.href);
        if (value) url.searchParams.set("q", value.slice(0, 160));
        else url.searchParams.delete("q");
        window.history.replaceState(window.history.state, "", url.href);
      } catch (error) {
        // A local file or an embedded preview may not allow history updates.
      }
    };

    const render = () => {
      if (!input || !results) return;
      const query = normalize(input.value);
      clearResults();
      content.scrollTop = 0;
      dialog.classList.toggle("has-query", Boolean(query));
      dialog.classList.remove("is-empty");
      if (!query) {
        title.textContent = "搜索笔记";
        showDisc("?");
        if (meta) meta.textContent = originalMeta;
        return;
      }
      const analysis = analyze(input.value);
      const { primary, related } = chooseResults(analysis);
      const shownPrimary = primary.slice(0, maxResults);
      const shownRelated = related.slice(0, maxRelated);
      // Count the unique result links offered here, including the collapsed group.
      const count = shownPrimary.length + shownRelated.length;
      if (!count) {
        dialog.classList.add("is-empty");
        title.textContent = "搜索笔记";
        showDisc("");
        if (meta) meta.textContent = "没有找到相关内容";
        const empty = document.createElement("div");
        empty.className = "search-empty";
        empty.textContent = "试试工具名、报错信息，或直接输入问题。";
        results.append(empty);
        return;
      }
      title.textContent = "搜索结果";
      showDisc(String(count));
      const directCount = shownPrimary.filter((item) => item.directWeight > 0).length;
      const groupName = directCount
        ? (directCount === shownPrimary.length ? "直接命中" : "优先结果")
        : "相关问题";
      if (meta) {
        const total = document.createElement("span");
        if (disc.classList.contains("is-painted")) total.className = "sr-only";
        total.textContent = `共 ${count} 条结果。`;
        meta.replaceChildren(total);
        if (shownPrimary.length && shownRelated.length) {
          meta.append(`${groupName} ${shownPrimary.length} 条 · 相关 ${shownRelated.length} 条`);
        } else meta.append("按相关性排序");
      }
      const buildResult = (item, highlightTerms, isRelated) => {
        const { doc } = item;
        const link = document.createElement("a");
        link.className = `search-result${isRelated ? " is-related" : ""}`;
        const supportTarget = doc.type === "support" ? document.getElementById("support-dialog") : null;
        const supportUsable = Boolean(supportTarget && typeof supportTarget.showModal === "function");
        link.href = supportTarget
          ? `${isNotes ? "index.html" : ""}#support`
          : doc.type === "site"
            ? `${isNotes ? "index.html" : ""}#${doc.id}`
            : `${isNotes ? "" : "notes.html"}#${doc.id}`;
        const number = document.createElement("span");
        number.className = "result-no";
        number.textContent = doc.type === "chapter" ? `CH.${doc.no}` : doc.no;
        const copy = document.createElement("span");
        copy.className = "result-copy";
        const title = document.createElement("span");
        title.className = "result-title";
        appendMarked(title, doc.title, highlightTerms);
        const context = document.createElement("span");
        context.className = "result-context";
        appendMarked(context, pickSnippet(doc, highlightTerms), highlightTerms);
        if (doc.type === "part" && doc.context) {
          const parent = document.createElement("span");
          parent.className = "result-parent";
          parent.textContent = doc.context.replace(/^\d+\s+/, "");
          copy.append(parent);
        }
        copy.append(title, context);
        const arrow = document.createElement("span");
        arrow.className = "result-arrow";
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = "↗";
        link.append(number, copy, arrow);
        // Keep deep links clean even when opened in a new tab.
        const destination = new URL(link.href);
        destination.searchParams.delete("q");
        link.href = destination.href;
        link.addEventListener("click", (event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          syncAddress("");
          if (supportUsable) {
            event.preventDefault();
            dialog.close();
            supportTarget.showModal();
            const closeButton = supportTarget.querySelector("[data-support-close]");
            if (closeButton) closeButton.focus();
            return;
          }
          dialog.close();
        });
        return link;
      };
      if (shownPrimary.length) {
        const group = document.createElement("div");
        group.className = "search-group";
        group.textContent = groupName;
        results.append(group);
        shownPrimary.forEach((item) => {
          const highlightTerms = item.directWeight > 0
            ? item.literalTerms
            : [...item.matchedTerms, ...analysis.intentTerms];
          results.append(buildResult(item, highlightTerms, false));
        });
      }
      if (shownRelated.length) {
        const details = document.createElement("details");
        details.className = "search-related";
        const summary = document.createElement("summary");
        summary.textContent = "相关结果";
        details.open = !shownPrimary.length;
        details.append(summary);
        shownRelated.forEach((item) => {
          details.append(buildResult(item, [...item.matchedTerms, ...analysis.intentTerms], true));
        });
        results.append(details);
      }
    };

    document.querySelectorAll("[data-search-open]").forEach((button) => button.addEventListener("click", open));
    dialog.querySelectorAll("[data-search-close]").forEach((button) => button.addEventListener("click", () => dialog.close()));
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      if (!dialog.open) {
        finishDisc();
        syncAddress("");
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "/" || event.isComposing || event.repeat || event.defaultPrevented ||
          event.metaKey || event.ctrlKey || event.altKey || document.querySelector("dialog[open]") ||
          event.target.isContentEditable || event.target.matches("input, textarea, select")) return;
      event.preventDefault();
      open();
    });
    if (input && results) {
      const refreshSearch = () => {
        render();
        syncAddress(input.value.trim());
      };
      dialog.querySelectorAll(".suggestions button").forEach((button) => {
        button.addEventListener("click", () => {
          input.value = button.querySelector(".prompt").textContent;
          refreshSearch();
          input.focus();
        });
      });
      dialog.querySelector("form").addEventListener("submit", (event) => {
        event.preventDefault();
        const result = results.querySelector(":scope > a, details[open] a");
        if (result) result.click();
        else input.focus();
      });
      input.addEventListener("compositionend", refreshSearch);
      input.addEventListener("input", (event) => {
        if (!event.isComposing) refreshSearch();
      });
      dialog.addEventListener("keydown", (event) => {
        if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        if (event.key === "Escape") {
          event.preventDefault();
          dialog.close();
          return;
        }
        const fromInput = event.target === input;
        if (!fromInput && !event.target.matches(".search-result")) return;
        if (!["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) return;
        const links = [...results.querySelectorAll(":scope > a, details[open] a")];
        if (!links.length) return;
        if (event.key === "Enter") {
          if (fromInput) {
            event.preventDefault();
            links[0].click();
          }
          return;
        }
        event.preventDefault();
        const index = links.indexOf(event.target) + (event.key === "ArrowDown" ? 1 : -1);
        (links[index] || input).focus();
      });
    }
    const initialQuery = (new URLSearchParams(window.location.search).get("q") || "").trim().slice(0, 160);
    if (initialQuery && input) input.value = initialQuery;
    if (initialQuery) open();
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

  /* ---------- Bottom navigation: scroll-spy and in-page tab destinations ---------- */
  const syncFade = () => {
    root.classList.toggle("has-more", root.scrollHeight - innerHeight - scrollY > 2);
  };
  window.addEventListener("scroll", syncFade, { passive: true });
  window.addEventListener("resize", syncFade);
  if (window.ResizeObserver) new ResizeObserver(syncFade).observe(document.body);
  syncFade();
  const tabbar = document.querySelector(".home-page .tabbar");
  if (tabbar) {
    const homeTabs = document.querySelectorAll('.site-nav a, .tabbar a[href^="#"]');
    const spySections = ["directory", "overview", "tools", "scope"].map((id) => ({
      element: document.getElementById(id),
      hash: "#" + id,
    })).filter((section) => section.element);
    let spyQueued = false;
    let activeTab;
    const syncSpy = () => {
      spyQueued = false;
      if (!spySections.length) return;
      const probe = Math.max(110, Math.min(200, window.innerHeight * 0.3));
      let current = spySections[0];
      for (const section of spySections) {
        if (section.element.getBoundingClientRect().top <= probe) current = section;
      }
      const scrollable = root.scrollHeight - window.innerHeight;
      if (scrollable > 0 && window.scrollY >= scrollable - 2) {
        // On tall tablets the two final links can land at the same scroll position.
        const target = spySections.find(({ element }) => `#${element.id}` === window.location.hash);
        current = target && target.element.getBoundingClientRect().top >= 0
          ? target
          : spySections[spySections.length - 1];
      }
      if (activeTab === current.hash) return;
      activeTab = current.hash;
      homeTabs.forEach((tab) => {
        const active = tab.hash === activeTab;
        tab.classList.toggle("is-active", active);
        if (active) tab.setAttribute("aria-current", tab.hash ? "location" : "page");
        else tab.removeAttribute("aria-current");
      });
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

  /* ---------- Reading narrow tables and long lines ---------- */
  const chapters = Array.from(document.querySelectorAll(".note-chapter"));
  if (!chapters.length) return;

  // Keep the original table (including its accessible headers) in both layouts.
  const tables = document.querySelectorAll(".table-scroll");
  tables.forEach((container) => {
    const table = container.querySelector("table");
    const labels = Array.from(table.tHead.rows[0].cells, (cell) => cell.textContent.trim());
    table.setAttribute("role", "table");
    table.querySelectorAll("tr").forEach((row) => row.setAttribute("role", "row"));
    table.querySelectorAll("th").forEach((cell) => cell.setAttribute("role", "columnheader"));
    table.querySelectorAll("td").forEach((cell) => {
      cell.setAttribute("role", "cell");
      if (!cell.cellIndex || labels.length === 2) return;
      const label = document.createElement("span");
      label.className = "cell-label";
      label.setAttribute("aria-hidden", "true");
      label.textContent = labels[cell.cellIndex];
      cell.prepend(label);
    });
  });
  const sizeTables = (width) => {
    const fontSize = parseFloat(getComputedStyle(article).fontSize);
    tables.forEach((container) => {
      const stacked = width - 2 < (container.classList.contains("is-wide") ? 46 : 36) * fontSize;
      container.classList.toggle("stacked", stacked);
      if (stacked) container.removeAttribute("tabindex");
      else container.tabIndex = 0;
      container.setAttribute("aria-label", stacked ? "表格，逐行显示" : "表格，可横向滚动");
    });
  };

  const wrapControls = Array.from(document.querySelectorAll(".code-shell"), (shell) => {
    const pre = shell.querySelector("pre");
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "wrap-toggle";
    toggle.textContent = "自动换行";
    toggle.setAttribute("aria-pressed", "true");
    shell.querySelector(".copy-button").before(toggle);
    toggle.addEventListener("click", () => {
      const wrap = pre.classList.toggle("wrap");
      toggle.setAttribute("aria-pressed", String(wrap));
      pre.scrollLeft = 0;
    });
    return { pre, toggle };
  });
  // Measure without wrapping, then update all blocks together to avoid forced reflows.
  const sizeCode = () => {
    wrapControls.forEach(({ pre }) => pre.classList.remove("wrap"));
    const overflow = wrapControls.map(({ pre }) => pre.scrollWidth > pre.clientWidth + 1);
    wrapControls.forEach(({ pre, toggle }, i) => {
      toggle.hidden = !overflow[i];
      pre.classList.toggle("wrap", overflow[i] && toggle.getAttribute("aria-pressed") === "true");
    });
  };
  // The mobile address bar and virtual keyboard change the height frequently.
  // Only reflow the article when its available width actually changes.
  const article = document.querySelector(".note-body");
  let articleWidth;
  const sizeArticle = () => {
    const width = article.clientWidth;
    if (width === articleWidth) return;
    articleWidth = width;
    sizeTables(width);
    sizeCode();
  };
  sizeArticle();
  window.addEventListener("resize", sizeArticle);
  document.addEventListener("readerlayout", () => {
    articleWidth = undefined;
    sizeArticle();
    document.querySelectorAll("#reader-settings .dot-screen").forEach(canvas => paint(canvas));
    schedule();
  });
  // A locally served font can still arrive after the first layout.
  document.fonts?.ready.then(sizeCode);

  /* ---------- Two-level reader navigation ---------- */
  const progress = document.querySelector(".reading-progress i");
  const mobileToc = document.querySelector(".toc-mobile");
  const summaryNote = mobileToc.querySelector(".toc-summary-note");
  const summaryDefault = summaryNote.textContent;
  const nextChapter = document.getElementById("next-chapter");
  const readerIndex = document.getElementById("reader-index");
  const headings = chapters.map((chapter) => chapter.querySelector("h2"));
  const points = Array.from(document.querySelectorAll(".note-chapter h2, .note-chapter h3[id], #audit"));
  const audit = document.getElementById("audit");
  const partNames = new Map();
  chapters.forEach((chapter, index) => {
    chapter.querySelectorAll("h3[id]").forEach((part, i) => {
      const number = part.querySelector(".part-no")?.textContent || (index + 1) + "." + (i + 1);
      const title = (part.querySelector(".part-name") || part).textContent;
      partNames.set(part.id, { number, title });
    });
  });

  // Move only the list, never the article or the user's keyboard focus.
  const reveal = (list, row, center = false) => {
    if (!row || !list.clientHeight) return;
    const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    const bottom = top + row.offsetHeight;
    if (center) list.scrollTop += top - (list.clientHeight - row.offsetHeight) / 2;
    else if (top < 0) list.scrollTop += top;
    else if (bottom > list.clientHeight) list.scrollTop += bottom - list.clientHeight;
  };
  const makeToc = (toc, index) => {
    const onMobile = mobileToc.contains(toc);
    const list = onMobile ? mobileToc.querySelector(".toc-mobile-inner") : toc.querySelector("ol");
    const chapterLinks = Array.from(toc.querySelectorAll('a[href^="#section-"]'));
    const setGroup = (button, expanded) => {
      button.nextElementSibling.hidden = !expanded;
      button.setAttribute("aria-expanded", String(expanded));
    };
    chapterLinks.forEach((link, i) => {
      const parts = chapters[i].querySelectorAll("h3[id]");
      if (!parts.length) return;
      const group = document.createElement("ul");
      group.id = "outline-" + index + "-" + i;
      group.className = "toc-parts";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "toc-toggle";
      button.setAttribute("aria-label", link.lastElementChild.textContent + "的小节");
      button.setAttribute("aria-controls", group.id);
      button.addEventListener("click", () => {
        const expand = group.hidden;
        setGroup(button, expand);
        if (expand) reveal(list, group.firstElementChild);
      });
      parts.forEach(({ id }) => {
        const { number, title } = partNames.get(id);
        const row = document.createElement("li");
        const a = document.createElement("a");
        a.href = "#" + id;
        a.title = title;
        const num = document.createElement("span");
        num.className = "mono";
        num.textContent = number;
        const name = document.createElement("span");
        name.textContent = title;
        a.append(num, name);
        row.append(a);
        group.append(row);
      });
      const item = link.parentElement;
      item.className = "toc-group";
      item.append(button, group);
      setGroup(button, false);
    });
    const links = Array.from(toc.querySelectorAll("a"));
    let autoGroup;
    const follow = (chapter, point, opening = false) => {
      const chapterLink = chapterLinks[chapter];
      const partLink = links.find((el) => el.hash === "#" + point);
      const active = partLink || chapterLink;
      for (const link of links) {
        link.classList.toggle("is-active", link === active || link === chapterLink);
        if (link === active) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      }
      if (onMobile && !opening) return;
      if (!opening && list.contains(document.activeElement)) return;
      const toggle = chapterLink?.parentElement.querySelector(".toc-toggle");
      if (autoGroup && autoGroup !== toggle) setGroup(autoGroup, false);
      if (toggle && (opening || autoGroup !== toggle || active !== chapterLink)) setGroup(toggle, true);
      autoGroup = toggle;
      reveal(list, active, opening);
    };
    return follow;
  };
  const followDesktop = makeToc(document.querySelector(".reader-aside .toc"), "side");
  const followMobile = makeToc(mobileToc.querySelector(".toc"), "mobile");
  let lastPoint;
  let lastChapter;
  document.addEventListener("click", (event) => {
    if (!mobileToc.contains(event.target) || event.target.closest("a")) mobileToc.open = false;
  });
  document.addEventListener("keydown", (event) => {
    if (!event.defaultPrevented && event.key === "Escape" && mobileToc.open) {
      mobileToc.open = false;
      mobileToc.querySelector("summary").focus();
    }
  });
  mobileToc.addEventListener("toggle", () => {
    if (!mobileToc.open) return;
    if (mobileToc.getBoundingClientRect().top > 16) mobileToc.scrollIntoView({ block: "start" });
    followMobile(lastChapter, lastPoint, true);
  });

  /* ---------- Remember one position for the lifetime of this tab ---------- */
  // A fraction within the section survives changes in viewport width better than absolute scrollY.
  const inset = (point) => parseFloat(getComputedStyle(point).scrollMarginTop) || 0;
  // The headings are in document order. Find the last one above the reading line.
  const pointAt = (line) => {
    let start = 0;
    let end = points.length;
    while (start < end) {
      const mid = Math.floor((start + end) / 2);
      if (points[mid].getBoundingClientRect().top <= line) start = mid + 1;
      else end = mid;
    }
    return start - 1;
  };
  const remember = () => {
    const top = inset(points[0]);
    const index = pointAt(top + 2);
    const point = points[index];
    if (!point || point === audit) return;
    const start = point.getBoundingClientRect().top;
    const span = points[index + 1].getBoundingClientRect().top - start;
    const offset = Math.min(1, Math.max(0, (top - start) / span));
    const heading = point.closest(".note-chapter").querySelector("h2");
    const end = headings[headings.indexOf(heading) + 1] || audit;
    const chapterTop = heading.getBoundingClientRect().top;
    const progress = (top - chapterTop) / (end.getBoundingClientRect().top - chapterTop);
    tabState.write(bookmarkKey, { id: point.id, offset, progress });
  };
  window.addEventListener("pagehide", remember);
  // A fragment stays in the browser. Shared links still land on a real heading.
  if (location.hash.startsWith("#resume-")) {
    const id = location.hash.slice("#resume-".length);
    const i = points.findIndex((el) => el.id === id);
    if (i >= 0 && points[i + 1]) {
      const saved = tabState.read(bookmarkKey);
      const offset = saved?.id === id && Number.isFinite(saved.offset)
        ? Math.min(1, Math.max(0, saved.offset)) : 0;
      history.replaceState(history.state, "", "#" + id);
      window.addEventListener("pageshow", () => {
        const start = points[i].getBoundingClientRect().top;
        const span = points[i + 1].getBoundingClientRect().top - start;
        window.scrollBy(0, start - inset(points[i]) + offset * span);
      }, { once: true });
    }
  }

  /* ---------- Track the current heading and update the reading controls ---------- */
  const showNext = (index, atEnd) => {
    const next = atEnd ? null : headings[index + 1];
    const position = atEnd ? headings.length : Math.max(1, index + 1);
    readerIndex.textContent = "( " + String(position).padStart(2, "0") + " / " + headings.length + " )";
    nextChapter.href = atEnd ? "index.html" : next ? "#" + next.id : "#audit";
    const label = nextChapter.querySelector("span");
    label.textContent = atEnd ? "返回主页" : !next ? "查看校对记录" : index >= 0 ? "下一章" : "开始阅读";
    if (next && index >= 0) {
      const number = document.createElement("span");
      number.className = "mono";
      number.textContent = "( " + String(index + 2).padStart(2, "0") + " )";
      label.append(number);
      nextChapter.setAttribute("aria-label", "下一章，" + next.querySelector(".chapter-title").textContent);
    } else {
      nextChapter.removeAttribute("aria-label");
    }
  };
  let scheduled = false;
  const update = () => {
    scheduled = false;
    const scrollable = root.scrollHeight - window.innerHeight;
    const ratio = scrollable > 0 ? Math.min(1, Math.max(0, scrollY / scrollable)) : 1;
    progress.style.transform = "scaleX(" + ratio + ")";
    const readingLine = Math.max(110, Math.min(150, innerHeight * .18));
    let point = points[pointAt(readingLine)];
    if (scrollY >= scrollable - 2) {
      const target = headings.find((el) => "#" + el.id === location.hash);
      point = target && target.getBoundingClientRect().top >= 0 ? target : audit;
    }
    const id = point?.id || "";
    if (lastPoint === id) return;
    lastPoint = id;
    const chapter = point?.closest(".note-chapter");
    const index = chapters.indexOf(chapter);
    const part = partNames.get(id);
    followDesktop(index, id);
    followMobile(index, id);
    if (chapter) {
      const title = headings[index].querySelector(".chapter-title").textContent;
      summaryNote.textContent = part ? part.number + " · " + part.title : String(index + 1).padStart(2, "0") + " · " + title;
    } else {
      summaryNote.textContent = point === audit ? "校对与时效" : summaryDefault;
    }
    if (index !== lastChapter || index < 0) showNext(index, point === audit);
    lastChapter = index;
  };
  const schedule = () => {
    if (!scheduled) {
      scheduled = true;
      window.requestAnimationFrame(update);
    }
  };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("hashchange", schedule);
  window.addEventListener("resize", () => {
    lastPoint = undefined;
    lastChapter = undefined;
    schedule();
  }, { passive: true });
  update();
})();
