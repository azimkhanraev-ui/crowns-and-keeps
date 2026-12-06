// Иконки приложения из герба игры: SVG → PNG 1024 → `tauri icon` (ico, icns, png всех размеров).
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { appIconSvg } from '../../../packages/shared/src/heraldry.ts';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const src = path.join(root, 'src-tauri', 'app-icon.png');
await sharp(Buffer.from(appIconSvg(1024, 0.04)))
  .resize(1024, 1024)
  .png()
  .toFile(src);
execSync(`npx tauri icon "${src}"`, { cwd: root, stdio: 'inherit' });
// Мобильные иконки не нужны
for (const dir of ['android', 'ios'])
  fs.rmSync(path.join(root, 'src-tauri', 'icons', dir), { recursive: true, force: true });
console.log('icons ok');
