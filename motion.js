(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  // Only pair visible numbers. A visit from search or a deep link keeps its own scroll position.
  function pairDigits(event) {
    const transition = event.viewTransition;
    if (!transition) return;
    // History traversal or a second navigation can cancel either snapshot.
    transition.ready.catch(() => {});
    const destination = event.activation?.entry?.url;
    const card = document.querySelector(".total");
    if (reduced.matches || document.querySelector("dialog[open]") ||
        (card && destination && destination !== card.href)) {
      transition.skipTransition();
      return;
    }
    const digits = document.querySelector(".total .dot-screen.is-painted, .note-chapter h2:target .chapter-index")
      || document.querySelector(".length-stats .dot-screen.is-painted");
    if (!digits) return;
    const rect = digits.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= innerHeight) return;
    digits.style.viewTransitionName = "chapter-digits";
    const clear = () => digits.style.removeProperty("view-transition-name");
    transition.finished.then(clear, clear);
  }

  window.addEventListener("pageswap", pairDigits);
  window.addEventListener("pagereveal", pairDigits);

  const figure = document.querySelector(".last-impression");
  if (!figure || !window.IntersectionObserver) return;

  // Read just the path data from the same local illustration used on the cover.
  async function preparePrint() {
    const image = figure.querySelector("img");
    const response = await fetch(image.src);
    if (!response.ok) return;
    const source = new DOMParser().parseFromString(await response.text(), "image/svg+xml");
    const ridges = source.querySelectorAll("#ridges path");
    const count = document.querySelectorAll(".note-chapter").length;
    if (ridges.length !== count * 2) return;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "-250 -250 500 500");
    svg.setAttribute("aria-hidden", "true");
    function stroke(kind, d, index, transform) {
      const path = document.createElementNS(svg.namespaceURI, "path");
      path.classList.add(kind);
      path.setAttribute("d", d);
      path.setAttribute("transform", transform);
      path.setAttribute("pathLength", "1");
      path.style.setProperty("--delay", index * 50 + "ms");
      svg.append(path);
    }

    ridges.forEach((path, i) => {
      stroke("ridge", path.getAttribute("d"), Math.floor(i / 2), "translate(-5 9) rotate(28)");
    });
    for (let i = 0; i < count; ++i) {
      stroke("tick", "M0 -222V-244", i, `rotate(${i * 360 / count})`);
    }
    image.replaceWith(svg);
    if (reduced.matches) return;

    figure.classList.add("waiting");
    const reveal = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.intersectionRatio >= .45)) return;
      reveal.disconnect();
      figure.classList.remove("waiting");
      if (reduced.matches || !figure.getAnimations) return;
      figure.classList.add("drawing");
      const animations = figure.getAnimations({ subtree: true });
      Promise.allSettled(animations.map(animation => animation.finished))
        .then(() => figure.classList.remove("drawing"));
    }, { rootMargin: "0px 0px -72px", threshold: .45 });
    reveal.observe(svg);
  }

  const nearby = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    nearby.disconnect();
    preparePrint().catch(() => { /* The static illustration remains available. */ });
  }, { rootMargin: "800px 0px" });
  nearby.observe(figure);
})();
