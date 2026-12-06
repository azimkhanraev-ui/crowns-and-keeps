/** Кнопки «копировать» для SHA256 и команд. Без JS кнопки скрыты, текст можно выделить вручную. */
for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
  btn.hidden = false;
  btn.addEventListener('click', async () => {
    const text = btn.dataset.copy ?? '';
    const status = btn.querySelector('[data-copy-status]');
    const idle = btn.dataset.labelIdle ?? '';
    try {
      await navigator.clipboard.writeText(text);
      if (status) status.textContent = btn.dataset.labelDone ?? '';
    } catch {
      if (status) status.textContent = btn.dataset.labelFail ?? '';
    }
    setTimeout(() => {
      if (status) status.textContent = idle;
    }, 2000);
  });
}
