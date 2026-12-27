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
  const chapters = Array.from(document.querySelectorAll(".chapter-list > li > a"), a => ({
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
    // Six equal intervals leave the center LED exactly on the chapter bearing.
    node("path", { d: arc(start + 2, end - 2, 178), class: "band", pathLength: 6 }, group);
    node("path", { d: arc(start + 1.1, end - 1.1, 166), class: "position", pathLength: 1 }, group);
    // Major and minor ticks have different weights on the full-size scale.
    node("path", { d: `M${point(a, 191)}L${point(a, 204)}`, class: "ticks" }, group);
    const ticks = [];
    for (let j = -6; j <= 6; j++) {
      if (j === 0) continue;
      const t = a + j * step / 13;
      ticks.push(`M${point(t, 191)}L${point(t, 196)}`);
    }
    node("path", { d: ticks.join(""), class: "ticks minor" }, group);
    const [x, y] = point(a, 223);
    node("text", { x, y }, group).textContent = number;
    node("path", { d: arc(start, end, 192), class: "hit-area" }, group);
    return group;
  });
  const needle = node("g", { class: "needle" });
  node("circle", { cx: 0, cy: -178, r: 5 }, needle);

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
  let drag;
  let glide;
  const setAngle = value => dial.style.setProperty("--angle", angle(value) + "deg");

  // Looking around the scale is independent of selecting a chapter or moving
  // the bookmark. Wait briefly so passing over a tick won't hide the print.
  const hidePreview = () => {
    clearTimeout(previewTimer);
    aperture.classList.remove("show-icon");
  };
  function showPreview(chapter) {
    aperture.replaceChildren(chapter.icon);
    aperture.dataset.name = chapter === chapters[index] ? chapter.summary : chapter.name;
    aperture.dataset.stats = chapter.length || "";
    aperture.classList.add("show-icon");
  }
  sections.forEach((sector, i) => {
    sector.addEventListener("pointerenter", event => {
      if (event.pointerType !== "mouse" || event.buttons || drag || glide !== undefined ||
          dialog.open || !available.includes(i)) return;
      clearTimeout(previewTimer);
      if (aperture.classList.contains("show-icon")) showPreview(chapters[i]);
      else previewTimer = setTimeout(() => showPreview(chapters[i]), 120);
    });
    sector.addEventListener("pointerleave", event => {
      if (event.pointerType !== "mouse" || event.buttons || dialog.open) return;
      clearTimeout(previewTimer);
      previewTimer = setTimeout(hidePreview, 80);
    });
  });

  // Keep the trail on the numbered scale, separate from the saved reading arc.
  function clearTrail() {
    svg.querySelectorAll(".band, .ticks").forEach(el => el.getAnimations?.().forEach(a => a.cancel()));
  }

  function feedback(from, to) {
    clearTimeout(previewTimer);
    showPreview(chapters[to]);
    previewTimer = setTimeout(hidePreview, 1100);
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
    // A direct jump sweeps the scale. During a drag each step leaves a short trail.
    const turning = face.classList.contains("turning");
    if (!turning) clearTrail();
    for (let i = from; i !== to; i += direction) {
      if (!available.includes(i)) continue;
      sections[i].querySelectorAll(".band, .ticks").forEach(el => {
        el.getAnimations().forEach(a => a.cancel());
        el.animate([{ stroke: "#fff" }, {}], {
          duration: 200, delay: (turning ? 60 : 210) * Math.abs((i - from) / (to - from)),
        });
      });
    }
    if (turning) {
      sections[to].querySelectorAll(".band, .ticks").forEach(el => el.getAnimations().forEach(a => a.cancel()));
    }
  }

  function select(i, user = true) {
    const chapter = chapters[i];
    if (user) showCard(chapter);
    if (index === i) return;
    const from = index;
    sections[from]?.classList.remove("selected");
    chapters[from]?.item.classList.remove("on-dial");
    sections[i].classList.add("selected");
    chapter.item.classList.add("on-dial");
    index = i;
    setAngle(i);
    face.setAttribute("aria-valuenow", i + 1);
    face.setAttribute("aria-valuetext", [chapter.number, chapter.name, chapter.length].filter(Boolean).join(" "));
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
    if (user) feedback(from, i);
  }

  // Preserve absolute chapter bearings even when just one category is visible.
  function syncDirectory() {
    stopMotion();
    hidePreview();
    clearTrail();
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

  function stepBy(n) {
    stopMotion();
    select(available[(available.indexOf(index) + n + available.length) % available.length]);
  }
  // Clamp a drag to the nearest visible chapter, even with gaps in a category.
  const nearest = target => available.reduce((a, b) => Math.abs(a - target) <= Math.abs(b - target) ? a : b);

  function stopMotion() {
    if (glide !== undefined) cancelAnimationFrame(glide);
    glide = undefined;
    drag = undefined;
    face.classList.remove("turning");
    if (index !== undefined) setAngle(index);
  }

  // The pointer moves continuously. The chapter changes only across a detent.
  function turn(value) {
    if (!reduced.matches && !face.classList.contains("turning")) {
      clearTrail();
      face.classList.add("turning");
    }
    const i = nearest(value);
    if (i !== index) select(i);
    if (reduced.matches) return;
    setAngle(Math.max(available[0], Math.min(available.at(-1), value)));
  }

  function release(samples, time) {
    const first = samples[0];
    const last = samples.at(-1);
    // Ignore a tap, a pause before release, or a short, jittery change of direction.
    if (reduced.matches || samples.length < 3 || time - last.time > 65) return stopMotion();
    const distance = last.value - first.value;
    const speed = Math.abs(distance) / Math.max(40, time - first.time);
    if (Math.abs(distance) < 1.35 || speed < .014) return stopMotion();

    // A flick can travel up to three more chapters, never through a disabled stop.
    const direction = Math.sign(distance);
    const steps = Math.min(3, Math.ceil((speed - .013) * 55));
    let end = index;
    for (let i = 0; i < steps && available.includes(end + direction); i++) end += direction;
    if (end === index) return stopMotion();
    const start = performance.now();
    const duration = 180 + 70 * Math.abs(end - last.value);
    const coast = now => {
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      turn(end - (end - last.value) * (1 - t) ** 2);
      // Paint the last frame before restoring CSS transitions, even at low frame rates.
      glide = requestAnimationFrame(t < 1 ? coast : stopMotion);
    };
    glide = requestAnimationFrame(coast);
  }

  function track(event) {
    const { box, samples } = drag;
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    if (Math.hypot(x, y) < box.width * .3) {
      if (event.type === "pointerdown") drag.center = true;
      samples.length = 0;
      return;
    }
    const a = Math.atan2(x, -y) / rad;
    const value = (a + span / 2) / step;
    const target = Math.round(value);
    if (!available.includes(target)) {
      if (samples.length && Math.abs(a) <= span / 2 + step / 2) turn(nearest(target));
      samples.length = 0;
      return;
    }
    // Estimate angular velocity from the final 120 ms of uninterrupted travel.
    const time = event.timeStamp;
    while (samples.length && time - samples[0].time > 120) samples.shift();
    const last = samples.at(-1);
    if (last) {
      const delta = value - last.value;
      // Ignore stationary samples and discard a reversal or a jump across the gap.
      if (Math.abs(delta) < .015 && target === index) return;
      if (Math.abs(delta) > 3.5 || delta * (last.value - samples[0].value) < 0) {
        samples.length = 0;
        clearTrail();
      }
    }
    samples.push({ value, time });
    if (event.type === "pointerdown") select(target);
    else turn(value);
  }
  document.addEventListener("pointerdown", () => {
    if (glide !== undefined) stopMotion();
  }, true);
  face.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !event.isPrimary || drag) return;
    face.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY,
      box: face.getBoundingClientRect(), samples: [] };
    track(event);
  });
  face.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 8) return;
    drag.moved = true;
    track(event);
  });
  face.addEventListener("pointerup", event => {
    if (drag?.id !== event.pointerId) return;
    const { center, moved, samples } = drag;
    drag = undefined;
    if (center && !moved) stepBy(1);
    else release(samples, event.timeStamp);
  });
  face.addEventListener("lostpointercapture", event => {
    if (drag?.id === event.pointerId) stopMotion();
  });
  window.addEventListener("blur", stopMotion);
  window.addEventListener("pagehide", stopMotion);
  document.addEventListener("visibilitychange", stopMotion);
  reduced.addEventListener("change", () => { stopMotion(); clearTrail(); });
  face.addEventListener("keydown", event => {
    const position = available.indexOf(index);
    const keys = {
      ArrowRight: position + 1, ArrowLeft: position - 1, ArrowUp: position + 1,
      ArrowDown: position - 1, Home: 0, End: available.length - 1,
    };
    if (event.key === "Enter") { stopMotion(); return link.click(); }
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    stopMotion();
    select(available[Math.max(0, Math.min(available.length - 1, keys[event.key]))]);
  });
  previous.addEventListener("click", () => stepBy(-1));
  next.addEventListener("click", () => stepBy(1));

  // Reuse the actual dial so the selection survives opening, closing and resizing.
  const compact = matchMedia("(max-width: 699px), (max-height: 500px)");
  function sync() {
    stopMotion();
    hidePreview();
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
