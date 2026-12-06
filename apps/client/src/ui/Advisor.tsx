/**
 * Советник — оригинальный персонаж: седой канцлер в бархатном берете с золотой цепью и пером.
 * Рисуется SVG прямо в коде.
 */
export function Advisor({ size = 84 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="advisor">
      <defs>
        <radialGradient id="adv-bg" cx="50%" cy="40%" r="70%">
          <stop offset="0" stop-color="#5b4630" />
          <stop offset="1" stop-color="#241a10" />
        </radialGradient>
        <linearGradient id="adv-robe" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#4b2a5e" />
          <stop offset="1" stop-color="#2a1636" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="8" fill="url(#adv-bg)" />
      {/* мантия с меховым воротником */}
      <path d="M14 100 C18 74 32 66 50 66 C68 66 82 74 86 100 Z" fill="url(#adv-robe)" />
      <path d="M26 74 C36 66 64 66 74 74 C66 80 34 80 26 74 Z" fill="#e8e0cf" />
      {/* шея и лицо */}
      <rect x="44" y="56" width="12" height="12" fill="#d7a785" />
      <ellipse cx="50" cy="45" rx="15" ry="18" fill="#e2b592" />
      {/* седая борода и усы */}
      <path d="M36 48 C38 66 46 72 50 72 C54 72 62 66 64 48 C60 56 40 56 36 48 Z" fill="#d9d6cf" />
      <path d="M42 53 C46 50 54 50 58 53 C54 55 46 55 42 53 Z" fill="#c9c5bd" />
      {/* глаза и брови */}
      <ellipse cx="44" cy="42" rx="2" ry="1.4" fill="#2b1d12" />
      <ellipse cx="56" cy="42" rx="2" ry="1.4" fill="#2b1d12" />
      <path d="M40 38 L47 37.5 M53 37.5 L60 38" stroke="#bdb7ad" stroke-width="2" stroke-linecap="round" />
      <path d="M50 43 L48.5 49 L51.5 49" stroke="#b98a6a" stroke-width="1.2" fill="none" />
      {/* бархатный берет */}
      <path d="M31 33 C30 20 70 18 70 31 C64 28 38 28 31 33 Z" fill="#8e1b1b" />
      <ellipse cx="50" cy="31" rx="20" ry="4" fill="#6d1414" />
      <circle cx="66" cy="24" r="3" fill="#c9971c" />
      {/* золотая цепь канцлера */}
      <path
        d="M30 76 C40 88 60 88 70 76"
        stroke="#c9971c"
        stroke-width="2.5"
        fill="none"
        stroke-dasharray="3 1.5"
      />
      <circle cx="50" cy="86" r="4" fill="#e0b021" stroke="#8a6410" />
      {/* перо */}
      <path d="M78 96 L90 60 C92 66 88 76 80 94 Z" fill="#f3efe4" stroke="#bfb6a3" stroke-width="0.6" />
    </svg>
  );
}
