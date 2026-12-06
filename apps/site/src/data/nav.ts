/** Пункты основной навигации (маршрут без языкового префикса). */
export const NAV: readonly { route: string; key: string }[] = [
  { route: '/download/', key: 'nav.download' },
  { route: '/play/', key: 'nav.play' },
  { route: '/guide/', key: 'nav.guide' },
  { route: '/news/', key: 'nav.news' },
];

/** Ссылки в подвале. */
export const FOOTER_NAV: readonly { route: string; key: string }[] = [
  { route: '/changelog/', key: 'nav.changelog' },
  { route: '/servers/', key: 'nav.servers' },
  { route: '/about/', key: 'nav.about' },
  { route: '/privacy/', key: 'nav.privacy' },
  { route: '/terms/', key: 'nav.terms' },
];
