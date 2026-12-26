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
  function showNav() {
    page.classList.remove("reader-quiet");
    origin = scrollY;
  }
  window.addEventListener("scroll", () => {
    const y = scrollY;
    if (!immersive.checked || y < 64 || y + innerHeight >= page.scrollHeight - 2 ||
        contents.open || dialogs.some((modal) => modal.open)) {
      showNav();
      return;
    }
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
  }, { passive: true });
  window.addEventListener("pageshow", showNav);
  window.addEventListener("hashchange", showNav);
  // The mobile browser bar may resize the viewport as the user scrolls.
  let width = innerWidth;
  window.addEventListener("resize", () => {
    if (innerWidth !== width) showNav();
    width = innerWidth;
  });
  document.addEventListener("focusin", showNav);
  contents.addEventListener("toggle", showNav);
  document.addEventListener("click", (event) => {
    if (event.target.closest('a[href^="#"]')) requestAnimationFrame(showNav);
    else if (article.contains(event.target) && !window.getSelection()?.toString()) showNav();
  });
})();
