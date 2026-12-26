/* The chapter dial uses the same titles and destinations as the directory. */
(() => {
  const home = document.querySelector(".impression");
  const dial = home.querySelector(".dial");
  const face = dial.querySelector(".dial-face");
  const svg = face.querySelector(".scale");
  const dialog = document.getElementById("dial-dialog");
  const link = dial.querySelector(".dial-link");
  const controls = dial.querySelector(".dial-controls");
  const resume = document.querySelector(".resume");
  const filters = document.querySelector(".filters");
  const reset = dialog.querySelector(".dial-reset");
  const haptic = dialog.querySelector(".dial-haptic");
  const dialNumber = dialog.querySelector(".dial-meta .dot-screen");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const aperture = dial.querySelector(".aperture");
  const [previous, next] = controls.querySelectorAll("button");
  const chapters = Array.from(document.querySelectorAll(".chapter-list a"), a => ({
    item: a.closest("li"),
    id: a.hash.slice(1),
    name: a.querySelector(".row-copy > span").textContent,
    number: a.querySelector(".num").textContent,
    summary: a.querySelector(".row-copy small").textContent,
    length: a.querySelector(".chapter-size")?.textContent.replace("字", " 字"),
    icon: a.querySelector(".row-icon svg").cloneNode(true),
    href: a.href,
  }));

  // Bearings are clockwise from twelve o'clock. Leave room below for the title.
  const count = chapters.length;
  const span = 252;
  const step = span / (count - 1);
  const angle = i => i * step - span / 2;
  const rad = Math.PI / 180;
  const point = (a, r) => [Math.sin(a * rad) * r, -Math.cos(a * rad) * r];
  function node(tag, attrs, parent = svg) {
    const el = document.createElementNS(svg.namespaceURI, tag);
    Object.entries(attrs).forEach(([name, value]) => el.setAttribute(name, value));
    parent.append(el);
    return el;
  }
  const arc = (from, to, r) => `M${point(from, r)}A${r} ${r} 0 0 1 ${point(to, r)}`;
  const sections = chapters.map(({ number }, i) => {
    const a = angle(i);
    const group = node("g", { class: "sector" });
    const start = a - step / 2;
    const end = a + step / 2;
    node("path", { d: arc(start + 1.1, end - 1.1, 178), class: "band" }, group);
    node("path", { d: arc(start + 1.1, end - 1.1, 166), class: "position", pathLength: 1 }, group);
    const ticks = [];
    for (let j = -5; j <= 5; j++) {
      const t = a + j * step / 11;
      ticks.push(`M${point(t, 189)}L${point(t, j === 0 ? 204 : 195)}`);
    }
    node("path", { d: ticks.join("") }, group);
    const [x, y] = point(a, 222);
    node("text", { x, y }, group).textContent = number;
    node("path", { d: arc(start, end, 192), class: "hit-area" }, group);
    return group;
  });
  const needle = node("g", { class: "needle" });
  node("circle", { cx: 0, cy: -178, r: 6 }, needle);

  // A dial preview never moves the bookmark. The white card remains the book
  // entry until the reader explicitly chooses a chapter on the dial.
  const card = document.querySelector(".total");
  const cardLabel = card.querySelector(".total-label");
  const foot = card.querySelector(".readout-foot");
  const screen = card.querySelector(".dot-screen");
  const book = {
    name: foot.textContent, label: cardLabel.textContent, number: screen.dataset.dots,
    href: card.href, description: card.getAttribute("aria-label"),
  };
  let currentCard = book;
  function showCard(chapter = book) {
    if (currentCard === chapter) return;
    currentCard = chapter;
    card.href = chapter.href;
    cardLabel.textContent = chapter.label || "阅读本章";
    card.setAttribute("aria-label", chapter.description || `阅读第${chapter.number}章，${chapter.name}`);
    foot.textContent = chapter.name;
    screen.dataset.dots = card.querySelector(".fallback").textContent = chapter.number;
  }

  const hapticKey = "privacy-notes.haptic";
  if (navigator.maxTouchPoints && typeof navigator.vibrate === "function") {
    haptic.hidden = false;
    try {
      haptic.setAttribute("aria-pressed", String(localStorage.getItem(hapticKey) === "true"));
    } catch { /* Default to silent when storage is unavailable. */ }
    haptic.addEventListener("click", () => {
      const enabled = haptic.getAttribute("aria-pressed") !== "true";
      haptic.setAttribute("aria-pressed", String(enabled));
      try { localStorage.setItem(hapticKey, String(enabled)); } catch { /* Session only. */ }
      if (enabled) navigator.vibrate(8);
    });
  }

  let index;
  let available = [];
  let previewTimer;
  function feedback(from, to) {
    aperture.classList.add("show-icon");
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => aperture.classList.remove("show-icon"), 1100);
    if (dialog.open && haptic.getAttribute("aria-pressed") === "true") navigator.vibrate(7);
    if (reduced.matches || !face.animate) return;
    const direction = Math.sign(to - from);
    const labels = dialog.open
      ? [dialog.querySelector(".dial-title"), dialog.querySelector(".dial-summary")]
      : [link.querySelector(".dial-name")];
    for (const label of labels) {
      label.getAnimations().forEach(animation => animation.cancel());
      label.animate([{ opacity: .45, transform: `translateY(${direction * 5}px)` },
        { opacity: 1, transform: "translateY(0)" }], { duration: 200, easing: "ease-out" });
    }
    // Briefly light only the intervening ticks. Cancel a previous sweep on a quick reversal.
    sections.forEach((sector, i) => {
      const band = sector.querySelector(".band");
      band.getAnimations().forEach(animation => animation.cancel());
      if (chapters[i].item.hidden || (i - from) * (i - to) >= 0) return;
      band.animate([{ stroke: "#b1b3b3" }, { stroke: "#2c2c2c" }], {
        duration: 180, delay: 200 * Math.abs((i - from) / (to - from)),
      });
    });
  }

  function select(i, user = true) {
    const chapter = chapters[i];
    if (user) showCard(chapter);
    if (index === i) return;
    const from = index;
    sections[from]?.classList.remove("selected");
    sections[i].classList.add("selected");
    index = i;
    dial.style.setProperty("--angle", angle(i) + "deg");
    face.setAttribute("aria-valuenow", i + 1);
    face.setAttribute("aria-valuetext", chapter.number + " " + chapter.name);
    link.href = chapter.href;
    link.setAttribute("aria-label", `阅读本章，第${i + 1}章，${chapter.name}`);
    link.querySelector(".num").textContent = chapter.number;
    link.querySelector(".dial-name").textContent = chapter.name;
    dialog.querySelector(".dial-title").textContent = chapter.name;
    dialNumber.dataset.dots = dialog.querySelector(".fallback").textContent = chapter.number;
    dialog.querySelector(".mono-kicker").textContent = "/ " + count;
    dialog.querySelector(".dial-meta .sr-only").textContent = `第 ${i + 1} 章，共 ${count} 章`;
    dialog.querySelector(".dial-summary").textContent = chapter.summary;
    dialog.querySelector(".dial-stats").textContent = chapter.length || "";
    aperture.replaceChildren(chapter.icon);
    if (user) feedback(from, i);
  }

  // Preserve absolute chapter bearings even when just one category is visible.
  function syncDirectory() {
    const saved = chapters.findIndex(chapter => chapter.id === resume.dataset.chapter);
    const fraction = Number(resume.dataset.progress) || 0;
    available = [];
    sections.forEach((sector, i) => {
      const hidden = chapters[i].item.hidden;
      if (!hidden) available.push(i);
      sector.classList.toggle("dimmed", hidden);
      const progress = sector.querySelector(".position");
      progress.style.strokeDasharray = (i < saved ? 1 : i === saved ? Math.max(.09, fraction) : 0) + " 1";
    });
    if (!available.length) return;
    face.setAttribute("aria-valuemin", available[0] + 1);
    face.setAttribute("aria-valuemax", available.at(-1) + 1);
    reset.hidden = available.length === count;
    const category = filters.querySelector('[aria-pressed="true"]');
    reset.querySelector("span").textContent = category.querySelector(".filter-short").textContent;
    reset.setAttribute("aria-label", "取消筛选，当前为" + category.getAttribute("aria-label"));
    select(available.includes(saved) ? saved : available[0], false);
    showCard();
  }
  filters.addEventListener("directorychange", syncDirectory);
  reset.addEventListener("click", () => {
    filters.querySelector('[data-filter="all"]').click();
    face.focus({ preventScroll: true });
  });

  const stepBy = n => select(available[(available.indexOf(index) + n + available.length) % available.length]);
  // Clamp a drag to the nearest visible chapter, even with gaps in a category.
  const nearest = target => available.reduce((a, b) => Math.abs(a - target) <= Math.abs(b - target) ? a : b);
  let tap;
  function track(event) {
    const box = face.getBoundingClientRect();
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    if (Math.hypot(x, y) < box.width * .3) {
      if (event.type === "pointerdown") tap = { x: event.clientX, y: event.clientY };
      return;
    }
    tap = null;
    const a = Math.atan2(x, -y) / rad;
    if (Math.abs(a) > span / 2 + step / 2) return;
    const target = Math.round((a + span / 2) / step);
    if (available.includes(target)) select(target);
    else if (event.type === "pointermove") select(nearest(target));
  }
  face.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !event.isPrimary) return;
    face.setPointerCapture(event.pointerId);
    track(event);
  });
  face.addEventListener("pointermove", event => {
    if (!face.hasPointerCapture(event.pointerId)) return;
    if (tap && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8) tap = null;
    track(event);
  });
  face.addEventListener("pointerup", event => {
    if (face.hasPointerCapture(event.pointerId) && tap) stepBy(1);
    tap = null;
  });
  face.addEventListener("pointercancel", () => { tap = null; });
  face.addEventListener("keydown", event => {
    const position = available.indexOf(index);
    const keys = {
      ArrowRight: position + 1, ArrowLeft: position - 1, ArrowUp: position + 1,
      ArrowDown: position - 1, Home: 0, End: available.length - 1,
    };
    if (event.key === "Enter") return link.click();
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    select(available[Math.max(0, Math.min(available.length - 1, keys[event.key]))]);
  });
  previous.addEventListener("click", () => stepBy(-1));
  next.addEventListener("click", () => stepBy(1));

  // Reuse the actual dial so the selection survives opening, closing and resizing.
  const compact = matchMedia("(max-width: 699px), (max-height: 500px)");
  function sync() {
    face.inert = compact.matches && !dialog.open;
    if (!compact.matches && dialog.open) dialog.close();
  }
  home.querySelector(".dial-open").addEventListener("click", () => {
    dialog.querySelector(".dial-slot").append(dial);
    dialog.querySelector(".dial-footer").append(controls);
    dialog.showModal();
    sync();
  });
  dialog.addEventListener("close", () => {
    dial.append(controls);
    home.prepend(dial);
    sync();
  });
  compact.addEventListener("change", sync);
  face.setAttribute("role", "slider");
  face.setAttribute("aria-label", "选择章节");
  face.tabIndex = 0;
  syncDirectory();
  sync();
  home.classList.add("enhanced");
  dial.classList.add("ready");

  // Run once per tab. Never delay interaction while the print is developing.
  if (!reduced.matches && !location.hash) {
    try {
      if (sessionStorage.getItem("privacy-notes.scanned")) return;
      sessionStorage.setItem("privacy-notes.scanned", "1");
    } catch { return; }
    const print = face.querySelector(".print");
    const stop = () => print.classList.remove("scanning");
    print.classList.add("scanning");
    print.addEventListener("animationend", stop, { once: true });
    face.addEventListener("pointerdown", stop, { once: true });
    home.querySelector(".dial-open").addEventListener("click", stop, { once: true });
  }
})();
