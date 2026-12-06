/** Проверка WebGL перед запуском браузерной версии: без него игра не отрисует карту. */
function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

if (!hasWebGL()) {
  document.querySelector<HTMLElement>('[data-play-ok]')?.setAttribute('hidden', '');
  document.querySelector<HTMLElement>('[data-play-fail]')?.removeAttribute('hidden');
}
