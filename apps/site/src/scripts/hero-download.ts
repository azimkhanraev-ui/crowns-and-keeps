import { detectPlatform } from './detect-os';
import { desktopTarget } from '../lib/os';

/**
 * Кнопка «Скачать для <ОС>». Без JS кнопка ведёт на /download со всеми платформами;
 * с JS подписывается название ОС, а ссылка ведёт прямо на файл (если он есть) или к разделу платформы.
 */
async function init(): Promise<void> {
  const btn = document.querySelector<HTMLAnchorElement>('[data-download-os]');
  if (!btn) return;
  const target = desktopTarget(await detectPlatform());
  if (!target) return;
  const cap = `${target[0]!.toUpperCase()}${target.slice(1)}`;
  const label = btn.dataset[`label${cap}`];
  const direct = btn.dataset[`url${cap}`];
  const text = btn.querySelector('[data-download-label]');
  if (label && text) text.textContent = label;
  // есть проверенный файл — скачиваем сразу, иначе ведём к разделу платформы
  btn.href = direct || `${btn.href.split('#')[0]}#${target}`;
}

void init();
