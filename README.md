# museum-card-reels

Вставляешь ссылку на статью → получаешь набор карточек в формате
сторис/рилс (перефразированный текст + подобранные изображения),
скачиваешь PNG. Ничего не сохраняется дольше сессии.

## Setup

```bash
npm install
cp .env.example .env   # заполнить ANTHROPIC_API_KEY
```

Рендер карточек (satori) требует шрифт на диске — положи файлы в
`public/fonts/`:

- `Inter-Regular.ttf`
- `Inter-Bold.ttf`

(fonts.google.com/specimen/Inter)

```bash
npm run dev
```

## Как это работает

1. `POST /api/jobs` — принимает `{ url, cardCount }`, сразу возвращает
   `id`, дальше в фоне: парсит статью (`lib/parse.ts`), зовёт Claude
   (`lib/llm.ts`) на перефраз + распределение по карточкам + подбор
   изображений.
2. Клиент поллит `GET /api/jobs/[id]` (`app/jobs/[id]/page.tsx`) —
   экран меняется по `status`: `parsing/processing` → `ready` (review
   и правка текста/цветов) → `rendering` → `done` (скачивание).
3. `POST /api/jobs/[id]/render` — рендерит каждую карточку в PNG
   (`lib/render.tsx`, satori → resvg) на диск (`STORAGE_DIR`,
   локально `.storage/`).
4. `GET /api/files/[jobId]/[cardId]` — отдаёт PNG.
5. Job и файлы job'а самоудаляются через 30 минут после создания
   (`lib/store.ts`).

## Deploy на Railway

1. New service → Deploy from Dockerfile (в репозитории уже есть `Dockerfile`).
2. Env: `ANTHROPIC_API_KEY`.
3. Подключить Volume, смонтировать на `/data/storage` (уже задан как
   `STORAGE_DIR` в Dockerfile) — иначе рендеры теряются при рестарте
   контейнера между запросами одного job'а.

## Что дальше (не в скелете)

- PDF-источники (сейчас только URL статьи)
- Больше шаблонов карточек (сейчас: `image-full`, `image-top`, `image-bottom`, `white`)
- Явный экран processing с progress-баром вместо одной фразы
- Rate limiting / защита от абьюза (сервис анонимный)
- Когда появится автопостинг в Instagram/соцсети — добавлять в подпись к посту ссылку на
  статью-источник (+ упоминание CC BY-SA) вместо ручного копирования пользователем
