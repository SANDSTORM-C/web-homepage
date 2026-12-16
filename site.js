/* Reading aids: copy code, chapter progress, mobile table of contents. */
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Copy buttons for every source code block; the code itself is never modified.
  document.querySelectorAll('.code-block').forEach((block) => {
    const code = block.querySelector('code');
    if (!code) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-button';
    button.textContent = '复制';
    button.setAttribute('aria-label', '复制这段代码');
    block.appendChild(button);
    let resetTimer = 0;
    button.addEventListener('click', async () => {
      const text = code.innerText.replace(/\n$/, '');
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
          const helper = document.createElement('textarea');
          helper.value = text;
          helper.setAttribute('readonly', '');
          helper.style.position = 'fixed';
          helper.style.opacity = '0';
          document.body.appendChild(helper);
          helper.select();
          copied = document.execCommand('copy');
          helper.remove();
        } catch (error) {
          copied = false;
        }
      }
      button.textContent = copied ? '已复制' : '复制失败';
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => { button.textContent = '复制'; }, 1800);
    });
  });

  const chapters = Array.from(document.querySelectorAll('.note-chapter'));
  if (!chapters.length) return;

  const progress = document.querySelector('.reading-progress i');
  const chapterLinks = Array.from(document.querySelectorAll('.toc a[href^="#section-"]'));
  const mobileToc = document.querySelector('.toc-mobile');
  if (mobileToc) {
    mobileToc.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => { mobileToc.open = false; });
    });
  }

  let scheduled = false;
  const update = () => {
    scheduled = false;
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    if (progress) {
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 1;
      progress.style.transform = `scaleX(${ratio})`;
    }
    const readingLine = Math.max(140, window.innerHeight * 0.28);
    let current = chapters[0].querySelector('h2').id;
    for (const chapter of chapters) {
      const heading = chapter.querySelector('h2');
      if (heading && heading.getBoundingClientRect().top <= readingLine) current = heading.id;
    }
    chapterLinks.forEach((link) => {
      const active = link.getAttribute('href') === `#${current}`;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };
  const schedule = () => {
    if (!scheduled) {
      scheduled = true;
      window.requestAnimationFrame(update);
    }
  };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  update();

  // Hash links should land below the sticky header even when reduced motion is on.
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', () => {
      if (reduceMotion) {
        const target = document.querySelector(link.getAttribute('href'));
        if (target) target.scrollIntoView({ block: 'start' });
      }
    });
  });
})();
