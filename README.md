# itolymp-site

Статичний сайт освітнього проєкту **it:olymp** ([itolymp.com](https://itolymp.com/)) для розміщення на **GitHub Pages**.

## Структура
- `data/site.json` — налаштування сайту, соцмереж (Telegram, YouTube, Facebook) і порталів (`isdb`, `ioit`, `sql`, `contest`).
- `data/olympiads.json` — конфігурація архіву олімпіад (`/olympiads/`): умови, розв'язки, відеорозбори та плейлисти.
- `data/subpages.json` + `src/` — шаблони головної сторінки та курсів.
- `build.py` — генератор статичних HTML-сторінок, `sitemap.xml`, `robots.txt` та `404.html` (тільки стандартна бібліотека Python 3.9+).

## Як оновити сайт
1. Відредагуйте `data/olympiads.json` або `data/site.json`.
2. Запустіть з кореня репозиторію:
   ```bash
   python3 build.py
   ```
3. Закомітьте та запуште зміни у `main` — GitHub Pages оновить сайт автоматично.

## Перемикання домену на nic.ua (без поломки піддоменів)
Перед перемиканням створіть у корені репозиторію файл `CNAME` із текстом `itolymp.com`, увімкніть **Enforce HTTPS** у налаштуваннях GitHub Pages, а в DNS на `nic.ua` змініть **лише** записи кореневого домену та `www` (не чіпаючи `sql.`, `contest.`, `isdb.`, `ioit.`):
- `A` для `@`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
- `CNAME` для `www`: `<ваш-логін>.github.io`
