/* Typography preferences persist locally. The page's reading position stays tab-local. */
(() => {
  const dialog = document.getElementById("reader-settings");
  if (!dialog || typeof dialog.showModal !== "function") return;
  const form = dialog.querySelector("form");
  const page = document.body;
  const article = document.querySelector(".note-body");
  const contents = article.querySelector(".toc-mobile");
  const immersive = form.elements.immersive;
  const key = "privacy-notes.reader";
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    for (const input of form.querySelectorAll('input[type="radio"]')) {
      if (saved?.[input.name] === input.value) input.checked = true;
    }
    if (typeof saved?.immersive === "boolean") immersive.checked = saved.immersive;
  } catch { /* Storage is optional. */ }

  // Track one visible block across reflow, including individual rows of long tables.
  const markPosition = () => {
    if (scrollY <= 1) return () => scrollTo(0, 0);
    if (scrollY + innerHeight >= page.scrollHeight - 2) return () => scrollTo(0, page.scrollHeight);
    const line = parseFloat(getComputedStyle(article.querySelector("h2")).scrollMarginTop);
    const blocks = article.querySelectorAll("h2, h3, p, .note-chapter li, pre, tbody tr, .freshness-strip, #audit li");
    for (const block of blocks) {
      const { top, bottom } = block.getBoundingClientRect();
      if (bottom <= line) continue;
      return () => scrollBy(0, block.getBoundingClientRect().top - top);
    }
  };
  let restore;
  const apply = () => {
    const { size, leading, measure } = form.elements;
    page.style.setProperty("--reading-size", size.value + "px");
    page.style.setProperty("--reading-leading", leading.value);
    page.dataset.measure = measure.value;
    form.querySelector(".dot-screen").dataset.dots = size.value;
    form.querySelector(".fallback").textContent = size.value;
    document.dispatchEvent(new Event("readerlayout"));
    restore?.();
  };
  const update = () => {
    apply();
    if (!immersive.checked) showNav();
    const values = Object.fromEntries(new FormData(form));
    values.immersive = immersive.checked;
    try { localStorage.setItem(key, JSON.stringify(values)); } catch { /* Keep settings in memory. */ }
  };
  form.addEventListener("change", update);
  // Wait for the native reset action to update the checked controls.
  form.addEventListener("reset", () => setTimeout(update, 0));
  document.querySelectorAll("[data-reader-open]").forEach((button) => {
    button.hidden = false;
    button.addEventListener("click", () => {
      restore = markPosition();
      dialog.showModal();
      form.querySelector(".reading-options-body").scrollTop = 0;
    });
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    restore?.();
    restore = null;
    showNav();
  });
  apply();

  // On desktop, ignore small trackpad reversals so the reading column stays put.
  const desktop = matchMedia("(min-width: 1024px)");
  const dialogs = [...document.querySelectorAll("dialog")];
  let origin = scrollY;

  // Each interval covers one chapter. The final one includes the notes after chapter 13.
  const chart = document.querySelector(".lengths");
  const headings = [...article.querySelectorAll(".note-chapter h2")];
  const ruler = document.createElement("div");
  ruler.className = "reading-ruler";
  ruler.tabIndex = 0;
  ruler.setAttribute("role", "slider");
  ruler.setAttribute("aria-label", "全文阅读进度");
  ruler.setAttribute("aria-orientation", "vertical");
  ruler.setAttribute("aria-controls", "note-content");
  ruler.setAttribute("aria-description", "方向键逐行移动，PageUp 和 PageDown 切换章节，Home 跳到第一章，End 跳到文末，Esc 显示目录。");
  const marks = headings.map((heading) => {
    const segment = document.createElement("span");
    segment.className = "ruler-segment";
    segment.innerHTML = '<i class="ruler-mark"></i><i></i><i></i><i></i>';
    segment.firstChild.dataset.title = heading.querySelector(".chapter-title").textContent;
    ruler.append(segment);
    return segment.firstChild;
  });
  const dot = document.createElement("span");
  dot.className = "ruler-dot";
  dot.innerHTML = '<span class="ruler-info"><span></span><span class="mono"></span></span>';
  const label = dot.firstChild;
  ruler.append(dot);
  page.prepend(ruler);

  let drag, frame, lastY, lastPercent, chapter, readAhead;
  const stops = [];
  const clamp = value => Math.max(0, Math.min(1, value));
  const limit = () => document.documentElement.scrollHeight - innerHeight;
  function measureRuler() {
    if (!desktop.matches) return;
    const inset = parseFloat(getComputedStyle(headings[0]).scrollMarginTop);
    // Match the chapter reading line used by the table of contents in site.js.
    readAhead = Math.max(110, Math.min(150, innerHeight * .18)) - inset;
    stops[headings.length] = limit();
    for (let i = headings.length - 1; i >= 0; i--) {
      const start = scrollY + headings[i].getBoundingClientRect().top - inset;
      // Very tall windows can show more than one of the final headings at once.
      stops[i] = Math.min(Math.round(start), stops[i + 1] - 4);
    }
    lastY = undefined;
  }
  function chapterAt(y) {
    let i = 0;
    while (i < headings.length - 1 && y >= stops[i + 1] - .5) i++;
    return i;
  }
  function scheduleRuler() {
    if (desktop.matches && !frame) frame = requestAnimationFrame(updateRuler);
  }
  function updateRuler() {
    frame = null;
    if (drag?.moved) scrollTo(0, pointToPosition(drag.clientY, false));
    const visible = desktop.matches && page.classList.contains("reader-quiet") &&
      chart.getBoundingClientRect().bottom <= 0;
    ruler.classList.toggle("is-visible", visible);
    if (!visible) return;
    const end = limit();
    if (end !== stops[headings.length]) measureRuler();
    const y = scrollY;
    if (lastY === y) return;
    lastY = y;
    const i = chapterAt(y);
    const fraction = clamp((y - stops[i]) / (stops[i + 1] - stops[i]));
    dot.style.top = (i + fraction) / headings.length * 100 + "%";
    // Report real document progress, independently of the equal chapter spacing.
    const percent = Math.round(clamp(y / end) * 100);
    const active = chapterAt(y + readAhead);
    if (chapter === active && lastPercent === percent) return;
    if (chapter !== active) {
      marks[chapter]?.classList.remove("is-current");
      chapter = active;
      marks[chapter].classList.add("is-current");
      label.firstChild.textContent = marks[chapter].dataset.title;
    }
    if (lastPercent !== percent) ruler.setAttribute("aria-valuenow", percent);
    lastPercent = percent;
    label.lastChild.textContent = "( " + String(chapter + 1).padStart(2, "0") + " )  " + percent + "%";
    ruler.setAttribute("aria-valuetext", `第${chapter + 1}章，${label.firstChild.textContent}，全文 ${percent}%`);
  }

  function showNav() {
    if (drag) finishDrag();
    page.classList.remove("reader-quiet");
    ruler.classList.remove("is-visible");
    origin = scrollY;
  }
  function seek(y) {
    scrollTo(0, Math.max(stops[0], Math.min(y, limit())));
    // A seek, including a backwards drag, isn't an upward scrolling gesture.
    origin = scrollY;
    if (origin >= limit() - 2) showNav();
    else scheduleRuler();
  }
  function pointToPosition(clientY, snap) {
    const { top, height } = ruler.getBoundingClientRect();
    const position = clamp((clientY - top) / height) * headings.length;
    const nearest = Math.round(position);
    if (snap && Math.abs(nearest - position) <= Math.min(.4, 9 * headings.length / height)) {
      return stops[nearest];
    }
    const i = Math.min(headings.length - 1, Math.floor(position));
    return stops[i] + (position - i) * (stops[i + 1] - stops[i]);
  }
  function finishDrag() {
    const id = drag.id;
    drag = null;
    if (ruler.hasPointerCapture(id)) ruler.releasePointerCapture(id);
    ruler.classList.remove("is-dragging");
    origin = scrollY;
  }
  ruler.addEventListener("pointerdown", event => {
    if (drag || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    ruler.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, y: event.clientY };
    ruler.classList.add("is-dragging");
    ruler.focus({ preventScroll: true });
  });
  ruler.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    if (Math.abs(event.clientY - drag.y) >= 2) drag.moved = true;
    drag.clientY = event.clientY;
    if (drag.moved) scheduleRuler();
  });
  ruler.addEventListener("pointerup", event => {
    if (drag?.id !== event.pointerId) return;
    const y = pointToPosition(event.clientY, !drag.moved);
    finishDrag();
    seek(y);
  });
  function cancelDrag(event) {
    if (!drag || (event.pointerId != null && event.pointerId !== drag.id)) return;
    finishDrag();
    if (origin >= limit() - 2) showNav();
  }
  ruler.addEventListener("lostpointercapture", cancelDrag);
  ruler.addEventListener("pointercancel", cancelDrag);
  window.addEventListener("blur", cancelDrag);
  ruler.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || drag) return;
    const line = parseFloat(getComputedStyle(article).lineHeight);
    const active = chapterAt(scrollY + readAhead);
    const targets = {
      ArrowUp: scrollY - line, ArrowDown: scrollY + line,
      ArrowLeft: scrollY - line, ArrowRight: scrollY + line,
      PageUp: stops[Math.max(0, active - 1)], PageDown: stops[active + 1],
      Home: stops[0], End: limit()
    };
    if (event.key === "Escape") showNav();
    else if (Object.hasOwn(targets, event.key)) seek(targets[event.key]);
    else return;
    event.preventDefault();
  });
  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => {
      measureRuler();
      scheduleRuler();
    });
    observer.observe(article);
    observer.observe(document.querySelector(".reader-header"));
  }
  document.addEventListener("readerlayout", measureRuler);
  measureRuler();
  window.addEventListener("scroll", () => {
    const y = scrollY;
    if (!immersive.checked || y < 64 || (!drag && y >= limit() - 2) ||
        contents.open || dialogs.some((modal) => modal.open)) {
      showNav();
      return;
    }
    if (drag) return;
    if (page.classList.contains("reader-quiet")) {
      origin = Math.max(origin, y);
      if (origin - y > (desktop.matches ? 18 : 8)) showNav();
    } else {
      origin = Math.min(origin, y);
      if (y - origin > (desktop.matches ? 64 : 44)) {
        page.classList.add("reader-quiet");
        origin = y;
      }
    }
    scheduleRuler();
  }, { passive: true });
  window.addEventListener("pageshow", showNav);
  window.addEventListener("hashchange", showNav);
  // The mobile browser bar may resize the viewport as the user scrolls.
  let width = innerWidth;
  window.addEventListener("resize", () => {
    if (innerWidth !== width) showNav();
    width = innerWidth;
    measureRuler();
    scheduleRuler();
  });
  document.addEventListener("focusin", event => {
    if (event.target === ruler) return;
    // Keep the article under the pointer until click. Keyboard focus still restores navigation.
    if (article.contains(event.target) && event.target.matches(":active")) return;
    showNav();
  });
  contents.addEventListener("toggle", showNav);
  document.addEventListener("click", (event) => {
    if (event.target.closest('a[href^="#"]')) requestAnimationFrame(showNav);
    else if (article.contains(event.target) && !window.getSelection()?.toString()) showNav();
  });
})();
