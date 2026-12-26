/* The chapter dial uses the same titles and destinations as the directory. */
(() => {
  const home = document.querySelector(".impression");
  const dial = home.querySelector(".dial");
  const face = dial.querySelector(".dial-face");
  const svg = face.querySelector(".scale");
  const dialog = document.getElementById("dial-dialog");
  const link = dial.querySelector(".dial-link");
  const controls = dial.querySelector(".dial-controls");
  const aperture = dial.querySelector(".aperture");
  const [previous, next] = controls.querySelectorAll("button");
  const chapters = Array.from(document.querySelectorAll(".chapter-list a"), a => ({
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

  let index;
  let previewTimer;
  function select(i) {
    if (index === i) return;
    const switched = index !== undefined;
    sections[index]?.classList.remove("selected");
    sections[i].classList.add("selected");
    index = i;
    const chapter = chapters[i];
    dial.style.setProperty("--angle", angle(i) + "deg");
    face.setAttribute("aria-valuenow", i + 1);
    face.setAttribute("aria-valuetext", chapter.number + " " + chapter.name);
    link.href = chapter.href;
    link.setAttribute("aria-label", `阅读本章，第${i + 1}章，${chapter.name}`);
    link.querySelector(".num").textContent = chapter.number;
    link.querySelector(".dial-name").textContent = chapter.name;
    dialog.querySelector(".dial-title").textContent = chapter.name;
    dialog.querySelector(".mono-kicker").textContent = `CHAPTER ${chapter.number} / ${count}`;
    dialog.querySelector(".dial-summary").textContent = chapter.summary;
    dialog.querySelector(".dial-stats").textContent = chapter.length || "";

    // Restart the timeout on each step so the icon stays visible while scrubbing.
    aperture.replaceChildren(chapter.icon);
    if (switched) {
      aperture.classList.add("show-icon");
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => aperture.classList.remove("show-icon"), 1100);
    }
  }

  const advance = () => select((index + 1) % count);
  const clamp = i => Math.max(0, Math.min(count - 1, i));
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
    if (Math.abs(a) <= span / 2 + step / 2) select(clamp(Math.round((a + span / 2) / step)));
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
    if (face.hasPointerCapture(event.pointerId) && tap) advance();
    tap = null;
  });
  face.addEventListener("pointercancel", () => { tap = null; });
  face.addEventListener("keydown", event => {
    const keys = {
      ArrowRight: index + 1, ArrowLeft: index - 1, ArrowUp: index + 1,
      ArrowDown: index - 1, Home: 0, End: count - 1,
    };
    if (event.key === "Enter") return link.click();
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    select(clamp(keys[event.key]));
  });
  previous.addEventListener("click", () => select((index + count - 1) % count));
  next.addEventListener("click", advance);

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
  face.setAttribute("aria-valuemin", 1);
  face.setAttribute("aria-valuemax", count);
  face.tabIndex = 0;
  select(0);
  sync();
  home.classList.add("enhanced");
  dial.classList.add("ready");
})();
