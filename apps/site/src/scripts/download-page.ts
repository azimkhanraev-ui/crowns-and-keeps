import { detectPlatform } from './detect-os';
import { desktopTarget } from '../lib/os';
import './copy';

/** Отмечает платформу посетителя и поднимает её раздел наверх списка. */
async function init(): Promise<void> {
  const target = desktopTarget(await detectPlatform());
  if (!target) return;
  const section = document.getElementById(target);
  if (!section) return;
  section.classList.add('is-yours');
  section.querySelector('[data-yours]')?.removeAttribute('hidden');
  const list = section.parentElement;
  if (list && list.firstElementChild !== section) list.insertBefore(section, list.firstElementChild);
}

void init();
