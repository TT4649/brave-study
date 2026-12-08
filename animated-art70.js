(() => {
  'use strict';

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const entries = new Map();
  const observer = new IntersectionObserver(changes => {
    for (const {target, isIntersecting} of changes) {
      const entry = entries.get(target);
      if (!entry) continue;
      entry.visible = isIntersecting;
      paint(entry);
    }
  });

  function paint(entry) {
    const {image, path, host, fallback} = entry;
    const play = entry.visible && !document.hidden && !reduced.matches && !entry.failed;
    if (play && !image.hasAttribute('src')) image.src = path;
    if (!play) image.removeAttribute('src');
    image.hidden = !play || !entry.loaded;
    fallback.hidden = !image.hidden;
    host.toggleAttribute('data-playing', !image.hidden);
  }

  function mount(host, image, fallback, path) {
    const entry = {image, path, host, fallback, visible:false, loaded:false, failed:false};
    image.addEventListener('load', () => {
      if (!image.hasAttribute('src')) return;
      entry.loaded = true;
      paint(entry);
    });
    image.addEventListener('error', () => {
      if (!image.hasAttribute('src')) return;
      entry.failed = true;
      paint(entry);
    });
    entries.set(host, entry);
    observer.observe(host);
    paint(entry);
  }

  function unmount(host) {
    if (!entries.has(host)) return;
    observer.unobserve(host);
    entries.delete(host);
  }

  function refresh() { entries.forEach(paint); }
  document.addEventListener('visibilitychange', refresh);
  reduced.addEventListener('change', refresh);
  window.AnimatedArt70 = {mount, unmount};
})();
