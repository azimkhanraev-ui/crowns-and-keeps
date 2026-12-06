// Собирает файлы сборки Tauri под единые имена и пишет описание для релиза.
// node collect-artifacts.mjs <windows|macos|linux> <outDir>
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [platform, outDirArg] = process.argv.slice(2);
if (!['windows', 'macos', 'linux'].includes(platform) || !outDirArg) {
  console.error('usage: collect-artifacts.mjs <windows|macos|linux> <outDir>');
  process.exit(2);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const tauriDir = path.resolve(here, '../src-tauri');
const conf = JSON.parse(fs.readFileSync(path.join(tauriDir, 'tauri.conf.json'), 'utf8'));
const version = conf.version;
const outDir = path.resolve(outDirArg);
fs.mkdirSync(outDir, { recursive: true });

const targetRoot = path.join(tauriDir, 'target');
const releaseDir =
  platform === 'macos'
    ? path.join(targetRoot, 'universal-apple-darwin', 'release')
    : path.join(targetRoot, 'release');
const bundle = path.join(releaseDir, 'bundle');

function find(dir, suffix) {
  const d = path.join(bundle, dir);
  if (!fs.existsSync(d)) return null;
  const f = fs.readdirSync(d).find((n) => n.endsWith(suffix));
  return f ? path.join(d, f) : null;
}

const base = `CrownsAndKeeps_${version}`;
const files = [];
const updater = [];

function sha256(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function add(src, name, meta) {
  if (!src || !fs.existsSync(src)) throw new Error(`missing build output for ${name}`);
  const dst = path.join(outDir, name);
  fs.copyFileSync(src, dst);
  if (meta) files.push({ ...meta, name, size: fs.statSync(dst).size, sha256: sha256(dst) });
  return dst;
}

function addUpdater(src, name, targets) {
  const sig = `${src}.sig`;
  if (!fs.existsSync(sig)) throw new Error(`missing updater signature ${sig}`);
  fs.copyFileSync(sig, path.join(outDir, `${name}.sig`));
  updater.push({ name, targets, signature: fs.readFileSync(sig, 'utf8').trim() });
}

if (platform === 'windows') {
  const setup = find('nsis', '-setup.exe');
  const setupName = `${base}_windows_x64-setup.exe`;
  add(setup, setupName, { platform, arch: 'x64', kind: 'nsis' });
  addUpdater(setup, setupName, ['windows-x86_64']);
  add(find('msi', '.msi'), `${base}_windows_x64.msi`, { platform, arch: 'x64', kind: 'msi' });
  // Портативная версия: исполняемый файл + пояснение
  const stage = path.join(outDir, '_portable');
  fs.mkdirSync(stage, { recursive: true });
  fs.copyFileSync(
    path.join(releaseDir, `${conf.mainBinaryName}.exe`),
    path.join(stage, `${conf.mainBinaryName}.exe`),
  );
  fs.writeFileSync(
    path.join(stage, 'README.txt'),
    'Crowns and Keeps / Короны и Крепости — portable\r\n\r\nRun crowns-and-keeps.exe. Requires Microsoft Edge WebView2 Runtime (preinstalled on Windows 10/11).\r\nЗапустите crowns-and-keeps.exe. Нужен WebView2 Runtime (в Windows 10/11 обычно уже установлен).\r\n',
  );
  const zip = path.join(outDir, `${base}_windows_x64-portable.zip`);
  execFileSync('powershell', [
    '-NoProfile',
    '-Command',
    `Compress-Archive -Path '${stage}\\*' -DestinationPath '${zip}' -Force`,
  ]);
  fs.rmSync(stage, { recursive: true, force: true });
  files.push({
    platform,
    arch: 'x64',
    kind: 'portable',
    name: path.basename(zip),
    size: fs.statSync(zip).size,
    sha256: sha256(zip),
  });
} else if (platform === 'macos') {
  add(find('dmg', '.dmg'), `${base}_macos_universal.dmg`, { platform, arch: 'universal', kind: 'dmg' });
  const tgz = find('macos', '.app.tar.gz');
  const tgzName = `${base}_macos_universal.app.tar.gz`;
  add(tgz, tgzName, null);
  addUpdater(tgz, tgzName, ['darwin-x86_64', 'darwin-aarch64']);
} else {
  const appimage = find('appimage', '.AppImage');
  const appimageName = `${base}_linux_x86_64.AppImage`;
  add(appimage, appimageName, { platform, arch: 'x64', kind: 'appimage' });
  addUpdater(appimage, appimageName, ['linux-x86_64']);
  add(find('deb', '.deb'), `${base}_linux_amd64.deb`, { platform, arch: 'x64', kind: 'deb' });
}

fs.writeFileSync(
  path.join(outDir, `manifest-${platform}.json`),
  JSON.stringify({ version, platform, files, updater }, null, 2),
);
console.log(`collected ${files.length} files for ${platform} ${version}:`);
for (const f of files) console.log(`  ${f.name}  ${f.size}  ${f.sha256}`);
