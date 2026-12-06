# Короны и Крепости

Пошаговая средневековая 4X-стратегия для браузера: исследуйте, расширяйтесь, развивайтесь, воюйте и договаривайтесь. Одиночная игра против ботов (всё считается локально в Web Worker) и онлайн-мультиплеер с авторитетным сервером.

**Сайт:** https://azimkhanraev-ui.github.io/crowns-and-keeps/ — игра в браузере, скачивание для Windows, macOS и Linux, энциклопедия.

Архитектура игры — [docs/DESIGN.md](docs/DESIGN.md), сайт, настольные сборки и релизы — [docs/SITE.md](docs/SITE.md).

## Запуск

Нужен Node.js ≥ 22.

```bash
npm install
npm run dev          # клиент: http://localhost:5173
npm run dev:server   # сервер (онлайн-режим): ws://localhost:8787, проверка: /health
npm run dev:site     # сайт игры: http://localhost:4321
```

## Команды

| Команда                                | Что делает                                                                  |
| -------------------------------------- | --------------------------------------------------------------------------- |
| `npm test`                             | все тесты (vitest), включая тест детерминизма и релизного конвейера         |
| `npm run lint` / `npm run typecheck`   | ESLint / TypeScript и `astro check`                                         |
| `npm run build`                        | сборка клиента, сервера и сайта (клиент попадает на сайт в `/play/app/`)    |
| `npm run ci`                           | всё вышеперечисленное подряд                                                |
| `npm run check:links -w @ck/site`      | все внутренние ссылки и якоря собранного сайта                              |
| `npm run lighthouse`                   | Lighthouse по ключевым страницам, порог 95 (нужен Chrome или `CHROME_PATH`) |
| `npm run screenshots`                  | скриншоты игры для сайта в `apps/site/src/assets/screenshots`               |
| `npm run icons -w @ck/desktop`         | иконки настольной версии из герба игры                                      |
| `npm run civs`                         | проверка держав (схема, бюджет, формулы) и справочник в docs/CIVS.md        |
| `npm run balance`                      | турнир баланса держав → docs/BALANCE.md (`-- --check` — только проверка)    |
| `npm run release -- X.Y.Z [--dry-run]` | выпуск версии: версии, CHANGELOG, тег — дальше всё делает GitHub Actions    |

## Выпуск версии

1. Опишите изменения в разделе «Не выпущено» файла [CHANGELOG.md](CHANGELOG.md).
2. `npm run release -- 0.2.0` — обновит версии, перенесёт раздел в «0.2.0», создаст тег и отправит его.
3. Workflow **Release** прогонит тесты, соберёт Windows/macOS/Linux, опубликует GitHub Release с `SHA256SUMS`, `releases.json` и `latest.json` (автообновление) и пересоберёт сайт.

Подпись кода необязательна: шаги включаются секретами репозитория (список — в [docs/SITE.md](docs/SITE.md#4-схема-релизов)).

## Структура

- `packages/shared` — игровая логика (детерминированная, без DOM), данные баланса (`src/data`), i18n.
- `apps/client` — Vite + PixiJS + Preact; движок одиночной игры в Web Worker.
- `apps/server` — Node.js + WebSocket.
- `apps/site` — сайт игры на Astro (скачивание, игра в браузере, энциклопедия, новости). Устройство и деплой — [docs/SITE.md](docs/SITE.md).
- `apps/desktop` — настольная версия на Tauri 2 (обёртка над `apps/client`, автообновление).
- `scripts/release` — генерация `SHA256SUMS`, `releases.json`, `latest.json` для релиза.

## Державы и правители

24 державы и 28 правителей: у пары свои бонусы, слабость, уникальные отряд и здание, указ, события и реплики. Данные — `packages/shared/src/data/civs/*.json`, правила, бюджет очков и решения — [docs/CIVS.md](docs/CIVS.md), турнир баланса — [docs/BALANCE.md](docs/BALANCE.md).

Как добавить державу: скопируйте `civs/_template.json` в `<id>.json`, подключите его в `civs/index.ts`, заполните тексты и эффекты и запустите `npm run civs` — команда скажет, сколько очков лишних или недостающих и в какой эпохе. Затем `npm test` и `npm run balance`. Подробно — [docs/CIVS.md](docs/CIVS.md#11-как-добавить-державу-или-правителя).

## Управление

ЛКМ по своему отряду — выбрать (повторный клик — следующий отряд на клетке); ЛКМ/ПКМ по карте — идти. Колесо/щипок — масштаб, перетаскивание — прокрутка.
Горячие клавиши: `Enter` — конец хода, `Пробел`/`N` — следующий отряд, `Esc` — снять выбор, `Ctrl+Z` — отмена, `WASD`/стрелки — прокрутка, `+`/`-` — масштаб, `F5` — сохранить.

## Онлайн

Сервер не нужен: «Онлайн» → «Создать комнату» → передайте друзьям код. Партию ведёт игра того, кто создал комнату (`packages/shared/src/net/host.ts`), игроки соединяются напрямую через WebRTC; найти друг друга по коду помогает открытый сервис PeerJS. Проверка вживую: `npm run build -w @ck/client && node scripts/e2e-online.mjs` (нужны интернет и Edge/Chrome).

## Выделенный сервер в Docker (необязательно)

Для постоянных комнат. Адрес указывается в настройках игры.

```bash
docker build -f apps/server/Dockerfile -t ck-server .
docker run -p 8787:8787 -v ck-data:/app/data ck-server
```

## Лицензия

[MIT](LICENSE). Шрифты EB Garamond и Cormorant SC — SIL Open Font License 1.1.
