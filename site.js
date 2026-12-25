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
    if (!ctx) return;
    canvas.classList.add("is-painted");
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
    const lit = "#f2f2f2";
    const off = "#373737";

    let x = 0;
    chars.forEach((ch, index) => {
      const glyph = GLYPHS[ch];
      glyph.forEach((row, rowIndex) => {
        Array.from(row).forEach((state, colIndex) => {
          const cx = startX + (x + colIndex + 0.5) * cell;
          const cy = startY + (rowIndex + 0.5) * cell;
          const on = state === "1";
          ctx.beginPath();
          ctx.arc(cx, cy, cell * (on ? 0.34 : 0.09), 0, Math.PI * 2);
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

  /* ---------- Search: offline full text, synonyms and question intents ---------- */
  const dialog = document.getElementById("search-dialog");
  if (dialog && typeof dialog.showModal === "function") {
    const input = dialog.querySelector("#search-input");
    const results = dialog.querySelector("#search-results");
    const meta = dialog.querySelector("#search-meta");
    const data = window.PRIVACY_SEARCH_DATA || {};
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
      if (!query) {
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
        const empty = document.createElement("div");
        empty.className = "search-empty";
        const title = document.createElement("strong");
        title.textContent = "没有找到相关内容";
        const hint = document.createElement("span");
        hint.textContent = "换个说法试试：可以搜工具名、功能或报错，也可以直接输入一句问题。";
        empty.append(title, hint);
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
        results.scrollTop = 0;
        syncAddress(input.value.trim());
      };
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
  const tabbar = document.querySelector(".home-page .tabbar");
  if (tabbar) {
    const homeTabs = Array.from(tabbar.querySelectorAll('a[href^="#"], a[href="index.html"]'));
    const tabForHash = new Map(homeTabs.map((link) => [link.hash, link]));
    // The project overview shares the home tab.
    const spySections = ["main", "directory", "overview", "tools", "scope"].map((id) => ({
      element: document.getElementById(id),
      link: tabForHash.get(`#${id}`) || tabForHash.get(""),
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

  let lastChapter;
  let scheduled = false;
  const update = () => {
    scheduled = false;
    const scrollable = root.scrollHeight - window.innerHeight;
    if (progress) {
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 1;
      progress.style.transform = `scaleX(${ratio})`;
    }
    const readingLine = Math.max(140, window.innerHeight * 0.28);
    let current = "";
    chapters.forEach((chapter) => {
      const heading = chapter.querySelector("h2");
      if (heading && heading.getBoundingClientRect().top <= readingLine) current = heading.id;
    });
    if (current === lastChapter) return;
    lastChapter = current;
    if (summaryNote) summaryNote.textContent = summaryDefault;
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
  window.addEventListener("resize", () => {
    // Recheck the visible range when switching between mobile and desktop.
    lastChapter = undefined;
    schedule();
  }, { passive: true });
  update();
})();
