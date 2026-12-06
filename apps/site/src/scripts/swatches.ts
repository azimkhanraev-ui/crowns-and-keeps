/** Цвет образцов местности задаётся из data-атрибута (CSP запрещает inline-стили в разметке). */
for (const el of document.querySelectorAll<HTMLElement>('[data-color]')) {
  el.style.background = `#${el.dataset.color}`;
}
