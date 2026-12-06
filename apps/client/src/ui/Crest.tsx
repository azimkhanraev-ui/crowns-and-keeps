import { useMemo } from 'preact/hooks';
import { armsToSvg, generateArms } from './heraldry';

let uidCounter = 0;

export function Crest({ seed, size = 48 }: { seed: string; size?: number }) {
  const html = useMemo(() => armsToSvg(generateArms(seed), `c${uidCounter++}`), [seed]);
  return (
    <span
      class="crest"
      style={{ width: `${size}px`, height: `${size * 1.1}px` }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
