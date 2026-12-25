/* Monochrome interface: dot-matrix tiles, search, copy, reading aids. */
(() => {
  let leaving = false;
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
    leaving = false;
    root.classList.remove("is-leaving");
    if (event.persisted) root.classList.remove("is-arriving");
  });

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
  if (plot) {
    const total = (lengths.reduce((sum, n) => sum + n, 0) / 10000).toFixed(2);
    const figure = plot.closest("figure");
    figure.querySelector(".dot-screen").dataset.dots = total;
    figure.querySelector(".fallback").textContent = total;
    figure.setAttribute("aria-label", `全文约 ${total} 万字，各章篇幅对比`);
    plot.setAttribute("aria-label", "各章正文字符数，含表格和代码。" +
      lengths.map((n, i) => `第${i + 1} 章 ${n} 字符`).join("，"));
  }

  const paint = (canvas) => {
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
    const glyphs = Array.from(canvas.dataset.dots || "?", (ch) => GLYPHS[ch]);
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
        for (let x = 0; x < 13; x++) {
          if (Math.hypot(x - 6, y - 6) > 6.35) continue;
          const on = empty ? x === 6 && y === 6 : GLYPHS["?"][y - 3]?.[x - 4] === "1";
          dot(x, y, on ? (empty ? red : ink) : off);
        }
      }
    } else if (plotMode) {
      const max = Math.log1p(Math.max(...lengths) / 100);
      lengths.forEach((length, i) => {
        const level = Math.round(rows * Math.log1p(length / 100) / max);
        const light = i === lengths.length - 1 ? red : ink;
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
  window.addEventListener("resize", () => displays.forEach(paint), { passive: true });

  // Filters affect the list only. The cover describes the full book.
  const filters = document.querySelector(".filters");
  if (filters) {
    const items = document.querySelectorAll(".chapter-list li");
    const count = document.querySelector(".directory .count");
    filters.hidden = false;
    filters.addEventListener("click", (event) => {
      const selected = event.target.closest("[data-filter]");
      if (!selected) return;
      const group = selected.dataset.filter;
      filters.querySelectorAll("button").forEach((el) => el.setAttribute("aria-pressed", el === selected));
      let n = 0;
      items.forEach((el) => {
        el.hidden = group !== "all" && group !== el.dataset.group;
        if (!el.hidden) n++;
      });
      count.textContent = `( ${String(n).padStart(2, "0")} )`;
      selected.scrollIntoView({ block: "nearest", inline: "nearest" });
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
    const content = dialog.querySelector(".search-content");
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
        paint(disc);
        if (meta) meta.textContent = originalMeta;
        return;
      }
      const analysis = analyze(input.value);
      const { primary, related } = chooseResults(analysis);
      const shownPrimary = primary.slice(0, maxResults);
      const shownRelated = related.slice(0, maxRelated);
      const directCount = shownPrimary.filter((item) => item.directWeight > 0).length;
      if (meta) {
        if (!primary.length && !related.length) meta.textContent = "没有找到相关内容";
        else if (primary.length) {
          let message = directCount
            ? `找到 ${primary.length} 条${directCount === primary.length ? "直接命中" : "优先结果"}`
            : `按问题定位到 ${primary.length} 条相关内容`;
          if (related.length) message += ` · 另有 ${related.length} 条相关结果`;
          if (primary.length > shownPrimary.length) message += ` · 显示前 ${shownPrimary.length} 条`;
          meta.textContent = message;
        } else {
          meta.textContent = `没有直接命中 · 收起 ${related.length} 条相关结果`;
        }
      }
      if (!primary.length && !related.length) {
        dialog.classList.add("is-empty");
        paint(disc);
        const empty = document.createElement("div");
        empty.className = "search-empty";
        empty.textContent = "试试工具名、功能或报错信息，也可以直接输入问题。";
        results.append(empty);
        return;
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
        group.textContent = directCount
          ? (directCount === shownPrimary.length ? "直接命中" : "优先结果")
          : "相关问题";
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
        summary.textContent = `相关结果 · ${related.length} 条`;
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
      if (!dialog.open) syncAddress("");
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

  /* ---------- Page transitions and consistent in-page scrolling ---------- */
  const transitionLabel = document.querySelector(".transition-label");
  const canonicalPath = (pathname) => pathname.replace(/\/index\.html$/, "/");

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
    // Native fragment navigation handles focus, history and CSS smooth scrolling.
    if (samePage && url.hash) return;
    if (samePage) {
      event.preventDefault();
      if (window.location.hash) window.history.pushState({}, "", url.href);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    event.preventDefault();
    if (leaving) return;
    leaving = true;
    if (transitionLabel) {
      transitionLabel.textContent = canonicalPath(url.pathname).endsWith("/notes.html") ? "打开笔记" : "返回概览";
    }
    root.classList.add("is-leaving");
    window.setTimeout(() => window.location.assign(url.href), 180);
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
    const homeTabs = Array.from(tabbar.querySelectorAll('a[href^="#"]'));
    const tabForHash = new Map(homeTabs.map((link) => [link.hash, link]));
    const spySections = ["directory", "overview", "tools", "scope"].map((id) => ({
      element: document.getElementById(id),
      link: tabForHash.get(`#${id}`),
    })).filter((section) => section.element && section.link);
    let spyQueued = false;
    let activeTab;
    const syncSpy = () => {
      spyQueued = false;
      if (!tabbar.offsetWidth || !spySections.length) return;
      const probe = Math.min(200, window.innerHeight * 0.3);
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
      if (activeTab === current.link) return;
      activeTab = current.link;
      homeTabs.forEach((tab) => {
        const active = tab === activeTab;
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

  /* ---------- Chapter progress and active directory entry ---------- */
  const chapters = Array.from(document.querySelectorAll(".note-chapter"));
  if (!chapters.length) return;
  const progress = document.querySelector(".reading-progress i");
  const chapterLinks = Array.from(document.querySelectorAll('.toc a[href^="#section-"]'));
  const mobileToc = document.querySelector(".toc-mobile");
  const summaryNote = mobileToc?.querySelector(".toc-summary-note");
  const summaryDefault = summaryNote?.textContent;
  if (mobileToc) {
    const closeToc = () => { mobileToc.open = false; };
    document.addEventListener("click", (event) => {
      if (!mobileToc.contains(event.target) || event.target.closest("a")) closeToc();
    });
    document.addEventListener("keydown", (event) => {
      if (!event.defaultPrevented && event.key === "Escape" && mobileToc.open) {
        closeToc();
        mobileToc.querySelector("summary").focus();
      }
    });
    mobileToc.addEventListener("toggle", () => {
      if (!mobileToc.open) return;
      // Open the menu above the bottom tabs, even from the start of the article.
      if (mobileToc.getBoundingClientRect().top > 16) {
        mobileToc.scrollIntoView({ block: "start", behavior: "instant" });
      }
      const list = mobileToc.querySelector(".toc-mobile-inner");
      const active = list.querySelector(".is-active");
      list.scrollTop = active ? active.offsetTop - list.clientHeight / 2 : 0;
    });
  }

  const nextChapter = document.getElementById("next-chapter");
  const readerIndex = document.getElementById("reader-index");
  const headings = chapters.map((chapter) => chapter.querySelector("h2"));
  const audit = document.getElementById("audit");
  let lastChapter;
  let scheduled = false;
  const update = () => {
    scheduled = false;
    const scrollable = root.scrollHeight - window.innerHeight;
    if (progress) {
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 1;
      progress.style.transform = `scaleX(${ratio})`;
    }
    const readingLine = Math.max(120, Math.min(190, window.innerHeight * 0.23));
    let current = "";
    headings.forEach((heading) => {
      if (heading && heading.getBoundingClientRect().top <= readingLine) current = heading.id;
    });
    if (audit.getBoundingClientRect().top <= readingLine) {
      current = "audit";
    } else if (window.scrollY >= scrollable - 2) {
      // On tall screens the final chapter and review may share the last scroll position.
      const target = headings.find((el) => "#" + el.id === location.hash);
      current = target && target.getBoundingClientRect().top >= 0 ? target.id : "audit";
    }
    if (current === lastChapter) return;
    lastChapter = current;
    const atEnd = current === "audit";
    const position = atEnd ? headings.length : headings.findIndex((el) => el.id === current) + 1;
    const next = headings[position];
    readerIndex.textContent = `( ${String(position || 1).padStart(2, "0")} / ${headings.length} )`;
    nextChapter.href = atEnd ? "index.html" : next ? "#" + next.id : "#audit";
    const label = nextChapter.querySelector("span");
    label.textContent = atEnd ? "返回主页" : !next ? "查看校对记录" : current ? "下一章" : "开始阅读";
    if (next && current) {
      const number = document.createElement("span");
      number.className = "mono";
      number.textContent = `( ${String(position + 1).padStart(2, "0")} )`;
      label.append(number);
      nextChapter.setAttribute("aria-label", `下一章，${next.querySelector(".chapter-title").textContent}`);
    } else {
      nextChapter.removeAttribute("aria-label");
    }
    if (summaryNote) summaryNote.textContent = atEnd ? "校对与时效" : summaryDefault;
    chapterLinks.forEach((link) => {
      const active = link.getAttribute("href") === `#${current}`;
      link.classList.toggle("is-active", active);
      if (active) {
        link.setAttribute("aria-current", "location");
        if (summaryNote) summaryNote.textContent = Array.from(link.children, (span) => span.textContent).join(" · ");
        const list = link.closest(".reader-aside ol");
        if (list && list.clientHeight && !list.contains(document.activeElement)) {
          const top = link.offsetTop;
          const bottom = top + link.offsetHeight;
          if (top < list.scrollTop) list.scrollTop = top;
          else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
        }
      } else link.removeAttribute("aria-current");
    });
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
    // Recheck the visible range when switching between mobile and desktop.
    lastChapter = undefined;
    schedule();
  }, { passive: true });
  update();
})();
