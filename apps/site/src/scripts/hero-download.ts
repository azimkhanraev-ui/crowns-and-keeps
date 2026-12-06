import { detectPlatform } from './detect-os';
import { desktopTarget } from '../lib/os';

/**
 * Кнопка «Скачать для <ОС>». Без JS кнопка ведёт на /download со всеми платформами;
 * с JS подписывается название ОС и ссылка ведёт к нужному разделу страницы.
 */
async function init(): Promise<void> {
  const btn = document.querySelector<HTMLAnchorElement>('[data-download-os]');
  if (!btn) return;
  const target = desktopTarget(await detectPlatform());
  if (!target) return;
  const label = btn.dataset[`label${target[0]!.toUpperCase()}${target.slice(1)}`];
  const text = btn.querySelector('[data-download-label]');
  if (label && text) text.textContent = label;
  btn.href = `${btn.href.split('#')[0]}#${target}`;
}

void init();
