# Сайт, настольные сборки и релизы — дизайн-документ

Сайт игры «Короны и Крепости»: скачивание для Windows, macOS и Linux, игра в браузере, энциклопедия из данных игры, автоматический выпуск версий.

---

## 1. Структура сайта

| Путь                           | Содержание                                                                                                                                  | JS на клиенте                                      |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `/`                            | Герой (заголовок, слоган, «Скачать для <ОС>», «Играть в браузере»), возможности, королевства, режимы, скриншоты, системные требования, FAQ  | определение ОС (необязательно), переключатель темы |
| `/download`                    | Все платформы и форматы, версия, дата, размер, SHA256 + «копировать», инструкции установки и проверки, SmartScreen/Gatekeeper, архив версий | определение ОС, копирование хэша                   |
| `/play`                        | Проверка WebGL и запуск статической сборки клиента (`/play/app/`)                                                                           | проверка WebGL; сама игра                          |
| `/guide`                       | Энциклопедия: королевства, юниты, здания, технологии, чудеса, местность — генерируется из `packages/shared/src/data`                        | нет                                                |
| `/changelog`                   | Из `CHANGELOG.md`                                                                                                                           | нет                                                |
| `/news`, `/news/<slug>`        | Markdown-посты (`apps/site/src/content/news`)                                                                                               | нет                                                |
| `/servers`                     | Список публичных серверов (`apps/site/src/data/servers.json`) с проверкой `/health` при сборке и (опционально) в браузере                   | опциональная живая проверка                        |
| `/about`, `/privacy`, `/terms` | О проекте, приватность (никаких трекеров), условия                                                                                          | нет                                                |
| `/404`                         | Страница «Сия земля не нанесена на карту»                                                                                                   | нет                                                |
| `/en/...`                      | Английские версии всех страниц                                                                                                              | —                                                  |

Служебное: `sitemap-index.xml`, `robots.txt`, `manifest.webmanifest`, `favicon.svg`, `og/<page>.png` (генерируются при сборке), `_headers` (CSP и др.), `releases.json` (копия данных о релизах).

## 2. Стек и решения

| #   | Решение                                                                                                                                                                                     | Почему                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| S1  | **Astro 7**, статическая сборка, TypeScript, чистый CSS с custom properties                                                                                                                 | Нулевой JS по умолчанию, отличный Lighthouse; Tailwind не нужен для одного сайта |
| S2  | Встроенная i18n Astro: `ru` по умолчанию без префикса, `en` под `/en/`. Словари — `apps/site/src/i18n/{ru,en}.ts`, тест на совпадение ключей                                                | ТЗ; добавить язык = словарь + строка в конфиге                                   |
| S3  | Страницы — тонкие обёртки (`pages/x.astro`, `pages/en/x.astro`) над компонентами с пропом `lang`                                                                                            | Нет дублирования вёрстки                                                         |
| S4  | Шрифты **EB Garamond** (текст) и **Cormorant SC** (заголовки), OFL 1.1, пакеты `@fontsource/*`, подмножества latin + cyrillic, раздаются с нашего домена                                    | Open source, без CDN                                                             |
| S5  | Гербы — общий модуль `packages/shared/src/heraldry.ts` (чистая функция → SVG-строка); у королевств гербы заданы в `data/kingdoms.ts`                                                        | Одни и те же гербы в игре и на сайте, данные не копируются                       |
| S6  | Тема: по умолчанию `prefers-color-scheme`; переключатель (JS) сохраняет выбор в `localStorage` и ставит `data-theme`. Без JS работает системная тема                                        | Работает без JS                                                                  |
| S7  | Никаких inline-скриптов и inline-стилей: `inlineStylesheets: 'never'`, скрипты — отдельные файлы. CSP `script-src 'self'`, `style-src 'self'`                                               | Строгая CSP без хэшей                                                            |
| S8  | Хостинг по умолчанию — **GitHub Pages** (workflow `site.yml`), поддерживается и Cloudflare Pages (`_headers` применяется только там). На GitHub Pages CSP дублируется в `<meta http-equiv>` | GitHub Pages не умеет произвольные заголовки                                     |
| S9  | Базовый путь задаётся переменными `SITE_URL` и `SITE_BASE` (для `user.github.io/repo` — `/repo`, для своего домена — `/`). Все ссылки строятся через хелпер `href()`                        | Один код для любого хостинга                                                     |
| S10 | Блок «Возможности» честно помечает статус каждой функции: «в игре» / «в разработке» (`src/data/features.ts`)                                                                                | Игра ещё в разработке — не обещаем того, чего нет                                |
| S11 | Скриншоты: показываются только реальные файлы из `apps/site/src/assets/screenshots` (их пишет Playwright-скрипт); если файлов нет — честная заглушка «скоро»                                | ТЗ                                                                               |
| S12 | OG-картинки рисуются при сборке: SVG → PNG через `sharp` (зависимость Astro)                                                                                                                | Без внешних сервисов                                                             |
| S13 | Аналитики нет. Опция на будущее — self-hosted Plausible или Umami (скрипт со своего домена, без куки); по умолчанию выключено                                                               | ТЗ: никаких трекеров и куки-баннеров                                             |
| S14 | Счётчик скачиваний не показываем, пока нет реальных данных; когда появится — сумма `download_count` из GitHub API при сборке                                                                | Только реальные цифры                                                            |

## 3. Настольные версии (`apps/desktop`)

**Выбор: Tauri 2.** Установщик ~5–10 МБ против ~90 МБ у Electron. Клиент использует module Web Worker и WebGL2 (PixiJS):

- Windows — WebView2 (Chromium): полная поддержка.
- macOS — WKWebView (Safari 15+): module workers и WebGL2 поддерживаются; minimum macOS 11.
- Linux — WebKitGTK 4.1: WebGL2 и module workers поддерживаются; на некоторых драйверах нужен `WEBKIT_DISABLE_DMABUF_RENDERER=1` — выставляется лаунчером.

Если на этапе S3 обнаружится несовместимость, которую не обойти, переходим на Electron и записываем причину сюда.

Форматы: Windows — NSIS `.exe`, `.msi`, portable `.zip`; macOS — `.dmg` universal (`--target universal-apple-darwin`); Linux — `.AppImage`, `.deb`.
Иконки генерируются скриптом из герба игры (SVG → PNG 1024 → `tauri icon`).
Автообновление — плагин `tauri-plugin-updater` (подписанный `latest.json` в релизе); ключ подписи обновлений — секрет `TAURI_SIGNING_PRIVATE_KEY`.
Онлайн: адрес сервера по умолчанию из `apps/client/src/config.ts`, переопределяется в настройках игры.

## 4. Схема релизов

```
npm run release -- 0.2.0
  ├─ обновляет version во всех package.json и tauri.conf.json
  ├─ переносит раздел «Не выпущено» CHANGELOG.md в «0.2.0 — дата»
  ├─ git commit + git tag v0.2.0 + git push --follow-tags
  ▼
GitHub Actions: release.yml (on push tag v*.*.*)
  ├─ job test: lint, typecheck, test
  ├─ job build (матрица windows-latest / macos-latest / ubuntu-22.04): tauri build
  ├─ job publish: собирает файлы, SHA256SUMS, releases.json → GitHub Release
  └─ вызывает site.yml (workflow_call) → сайт пересобирается
```

`releases.json` (схема — `apps/site/src/lib/releases.ts`):

```json
{
  "schema": 1,
  "releases": [
    {
      "version": "0.2.0",
      "date": "2027-01-15",
      "changelog": "markdown",
      "files": [
        {
          "platform": "windows",
          "arch": "x64",
          "kind": "nsis",
          "name": "…",
          "size": 1,
          "sha256": "…",
          "url": "https://github.com/…"
        }
      ]
    }
  ]
}
```

Сайт при сборке берёт `releases.json` из (по порядку): переменной `RELEASES_JSON_URL` → последнего GitHub Release репозитория (`GITHUB_REPOSITORY`) → локального `apps/site/src/data/releases.json`. Перед отрисовкой каждая ссылка проверяется (`HEAD`), несуществующие файлы скрываются — на странице не бывает битых ссылок. Офлайн-сборка (без сети) показывает только локальные данные и помечает это.

**Подпись кода** (необязательно сейчас). Места в `release.yml` уже заложены, шаги включаются наличием секретов:

- Windows: `WINDOWS_CERTIFICATE` (base64 .pfx), `WINDOWS_CERTIFICATE_PASSWORD`.
- macOS: `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD` (app-specific), `APPLE_TEAM_ID` — подпись и нотаризация.
- Обновления Tauri: `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

## 5. Безопасность и приватность

- Заголовки (`public/_headers`): `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (всё выключено), `X-Frame-Options: DENY` (кроме `/play/app/`, где `SAMEORIGIN`).
- CSP: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'none'`. Для `/play/app/` дополнительно `connect-src` к игровым серверам (wss:).
- Все ресурсы со своего домена; ссылки на скачивание ведут на GitHub Releases (это обычные переходы, а не загрузка ресурсов страницей).

## 6. Дизайн

Пергамент, восковые печати, геральдика, орнаменты — только SVG и CSS. Светлая тема — пергамент и чернила, тёмная — «ночной скрипторий» (тёмный дуб, золото). Адаптив от 320 px до 4K (контейнер до 1200 px, крупнее — масштаб шрифта через `clamp`). WCAG AA: контраст ≥ 4.5:1, видимый фокус, skip-link, alt-тексты, `prefers-reduced-motion` отключает анимации.

## 7. Проверки

- `npm run check:links -w @ck/site` — все внутренние ссылки и ассеты в `dist`, существование файлов релиза.
- Тест генерации `/download` из тестовых `releases.json`: все платформы, пустой релиз, отсутствующий файл.
- Lighthouse CI (`lighthouserc.json`, пороги 0.95), `cspell` для текстов, `markdown-link-check` для markdown.

## 8. План этапов

| Этап   | Содержание                                                                                                                                 |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **S0** | `apps/site`, Astro, i18n, базовая вёрстка, темы, шрифты, деплой-workflow                                                                   |
| **S1** | Главная: герой, возможности, королевства с гербами, режимы, скриншоты, требования, FAQ; SEO (meta, OG, sitemap, robots, JSON-LD, manifest) |
| **S2** | `/download`, `releases.json` (тестовые данные), определение ОС, SHA256, тест генерации                                                     |
| **S3** | `apps/desktop` (Tauri 2), локальная сборка, иконки из герба                                                                                |
| **S4** | `release.yml`: матрица сборок, релиз по тегу, `SHA256SUMS`, `releases.json`, пересборка сайта, `npm run release`                           |
| **S5** | `/play`, `/guide`, `/changelog`, `/news`, `/servers`, автоскриншоты                                                                        |
| **S6** | Доступность, производительность, 404, юридические страницы, README, Lighthouse CI                                                          |

## 9. Статус

- [x] S0
- [x] S1 (Lighthouse локально: 100/100/100/100 на / и /en/)
- [x] S2
- [x] S3 — сборка в GitHub Actions (локально на диске C: не хватает места под MSVC и Rust)
- [x] S4
- [x] S5 (скриншоты: `npm run screenshots`)
- [x] S6 (Lighthouse ≥ 96 на 7 страницах; check:links; cspell не подключён — словари для русского дают много ложных срабатываний)
