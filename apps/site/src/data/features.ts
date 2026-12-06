/**
 * Возможности игры для главной страницы. status — честное состояние:
 * 'ready' — уже работает в текущей сборке, 'planned' — в разработке (stage — этап из docs/DESIGN.md).
 * При завершении этапа меняйте статус здесь.
 */
export interface Feature {
  id: string;
  status: 'ready' | 'planned';
  stage?: string;
  /** SVG-path иконки в поле 0..24 */
  icon: string;
}

export const FEATURES: readonly Feature[] = [
  { id: 'world', status: 'ready', icon: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15' },
  {
    id: 'fog',
    status: 'ready',
    icon: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  },
  {
    id: 'economy',
    status: 'planned',
    stage: 'M2',
    icon: 'M3 21V9l4-3 4 3v12 M11 21V5l5-3 5 3v16 M2 21h20 M14 9h4 M14 13h4',
  },
  {
    id: 'war',
    status: 'planned',
    stage: 'M3',
    icon: 'M4 20L16 8 M16 8l2-4 2 2-4 2 M20 20L8 8 M8 8L6 4 4 6l4 2 M7 17l-3 3 M17 17l3 3',
  },
  {
    id: 'science',
    status: 'planned',
    stage: 'M4',
    icon: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M5 17a3 3 0 0 1 3-3h11 M9 8h6',
  },
  { id: 'kingdoms', status: 'planned', stage: 'M5', icon: 'M4 18L3 7l5 4 4-7 4 7 5-4-1 11z M4 21h16' },
  {
    id: 'bots',
    status: 'planned',
    stage: 'M6',
    icon: 'M9 3h6l-1 3h-4z M8 6h8l2 8H6z M5 14h14v3H5z M4 17h16v4H4z',
  },
  {
    id: 'diplomacy',
    status: 'planned',
    stage: 'M7',
    icon: 'M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M12 6v6l3 2 M8 15l-2 6 6-3 6 3-2-6',
  },
  {
    id: 'online',
    status: 'planned',
    stage: 'M8',
    icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M2 12h20 M12 2c3 3 4 6 4 10s-1 7-4 10c-3-3-4-6-4-10s1-7 4-10z',
  },
];
