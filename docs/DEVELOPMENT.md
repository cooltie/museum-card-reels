# museum-card-reels

Вставляешь ссылку на статью → получаешь набор карточек в формате
сторис/рилс (перефразированный текст + подобранные изображения),
скачиваешь PNG. Ничего не сохраняется дольше сессии.

## Setup

```bash
npm ci                 # именно ci, не install — см. «Грабли» про package-lock.json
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

Чтобы не тратить токены Anthropic при итерациях по одной статье —
`DEV_CACHE=1` в `.env` (кэш в `.cache/`, **никогда не включать на проде**).
Рендер карточек без сети и LLM: `npm run preview:fixture`.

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
5. Job и файлы job'а самоудаляются через 1 час после создания
   (`lib/store.ts`).

## Лог парсинга (диагностика)

`lib/log.ts` пишет в Postgres (таблица `parse_events`, создаётся сама при
первой записи) одну строку на каждый вызов `/api/peek` и `/api/jobs`:
домен статьи, слов на странице / извлечено, сработало ли достраивание
текста (`recoverFullText` в `lib/parse.ts`), число картинок и подписей,
статус, шаг ошибки (`fetch` / `extract` / `plan`), число карточек,
длительность.

**Что не пишется:** текст карточек, правки пользователя, загруженные
картинки, IP. Только домен открытой страницы (она и так публичная) и
метрики. Это осознанное ограничение — на главной обещано «we don't store
anything long-term», и это должно оставаться правдой.

Включается переменной `DATABASE_URL` (Neon, пуловое подключение — см.
`.env.example`). Без неё логирование тихо отключено, ничего не ломается.
Запись — в фоне, её сбой (сеть, лимиты Neon) не должен ронять генерацию;
ошибки уходят в `console.error`, не пользователю.

Посмотреть: обычный SQL к базе, например

```sql
select domain, count(*), avg(extracted_words)::int, sum((recovered)::int)
from parse_events
where status = 'ok'
group by domain
order by count(*) desc;
```

## Telegram bot (публикация с телефона)

Проблема: `/create` принимает только ссылку на статью, а на телефоне свою
подборку фото + текст никуда быстро не опубликуешь. Бот закрывает это:
кидаешь ему в личку фото (с подписями) и текст, командой `/publish Название`
он собирает из этого страницу **на своём же домене** (`/p/[id]`) и присылает
ссылку — её и вставляешь в `/create` как обычную статью.

(Изначально страница собиралась на Telegraph — оказалось, что их
недокументированный `/upload`-эндпоинт сейчас не отвечает ни на что, ни из
браузера, ни из curl, всегда `400 "Unknown error"` — так что фото и страницу
хостим сами, благо инфраструктура уже была: те же `STORAGE_DIR` и
`/api/uploads/[jobId]/[filename]`, что и для картинок, которые пользователь
подгружает вручную на экране review.)

Код: `app/api/telegram/webhook/route.ts` (принимает апдейты от Telegram),
`lib/telegram.ts` (Bot API), `lib/telegram-draft.ts` (черновик по chat_id —
только в памяти, как и job'ы), `lib/telegram-pages.ts` (опубликованная
страница, отдаётся `app/p/[id]/route.ts`).

### Настройка

1. `@BotFather` в Telegram → `/newbot` → получить токен →
   `TELEGRAM_BOT_TOKEN` в `.env` (и в Railway Variables на проде).
2. Узнать свой `chat_id`: написать боту что угодно, затем открыть в браузере
   `https://api.telegram.org/bot<TOKEN>/getUpdates` — id лежит в
   `message.chat.id`. Положить в `TELEGRAM_ALLOWED_CHAT_ID`, иначе ботом
   сможет пользоваться кто угодно, кто найдёт его username.
3. Придумать случайную строку и положить в `TELEGRAM_WEBHOOK_SECRET`
   (Telegram будет присылать её обратно в заголовке — так вебхук отличает
   реальные апдейты от чужих POST-запросов на тот же URL).
4. Задеплоить (см. ниже), затем один раз зарегистрировать вебхук:
   ```bash
   curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://<домен>/api/telegram/webhook&secret_token=<TELEGRAM_WEBHOOK_SECRET>"
   ```

### Как пользоваться

- Слать боту фото (можно с подписью — станет `figcaption`) и/или текстовые
  сообщения (каждое — отдельный абзац), в любом порядке.
- `/publish Название` — публикует накопленное на `/p/[id]`, присылает ссылку,
  черновик очищается (сами фото и страница живут ещё 2 часа — успеть вставить
  в `/create`).
- `/reset` — очистить черновик, ничего не публикуя.

## Deploy на Railway

Прод: сервис `into cards` в проекте `plendid-courtesy` (без «s» в начале —
не `splendid`), https://into-cards.up.railway.app. Сборка — по `Dockerfile`.
Код лежит на GitHub (`cooltie/museum-card-reels`), но Railway к нему не
подключён: деплой идёт прямо из локальной папки.

### Как это устроено

`railway up` пакует текущую папку проекта (минус `.gitignore`), грузит
на Railway, и **Railway сам собирает Docker-образ** по `Dockerfile`
(`npm ci` → `npm run build` → лёгкий образ с Next standalone) и
запускает контейнер. Локальный Docker не нужен. Публичный домен
проксирует на порт 3000 контейнера.

Важно: пуш в GitHub деплой не запускает. Деплоится **текущее состояние
папки**, а не последний коммит. Перед `railway up` проверь `git status`: незакоммиченный
мусор (например, сломанный `package-lock.json`) уедет на сервер вместе с
остальным.

Нужен установленный и залогиненный `railway` CLI (`brew install railway`,
`railway login`).

### Первый раз

```bash
railway login
railway link -p plendid-courtesy       # или свой проект; в списке сервисов выбрать «into cards»
railway add -s "into cards"            # пустой сервис (только для нового проекта)
railway up -d                          # собрать и задеплоить в привязанный сервис
railway domain                         # публичный URL
```

Затем в Railway dashboard → сервис → **Variables** добавить
`ANTHROPIC_API_KEY=sk-ant-...` (без кавычек). Без него генерация карточек
не работает, статика — работает.

### Обновление

```bash
railway up -d          # пересобирает и катит текущее состояние папки
railway status         # смотреть статус деплоя
```

`railway up` уважает `.gitignore` (`.env` в образ не попадает) и
`.dockerignore`.

### Что не попадает в деплой

Фильтруется в два слоя: `railway up` при загрузке исходников пропускает
всё из `.gitignore`, а сборка образа дополнительно — всё из `.dockerignore`.

| Что | Почему |
| --- | --- |
| `.env*` | локальные секреты (свой `ANTHROPIC_API_KEY`) не должны попасть в образ; на проде ключ задаётся в Variables |
| `node_modules`, `.next`, `out`, `build`, `coverage` | пересобираются в Docker (`npm ci` + `npm run build`) |
| `.git` | не нужен в образе (только `.dockerignore`) |
| `.storage`, `.cache` | локальные рендеры и dev-кэш LLM (`DEV_CACHE`) |
| `Daily/`, `Refs/`, `.claude/` | личные заметки, референсные фото (несколько МБ) и локальные конфиги — не часть приложения, лежат в этой Dropbox-папке случайно |
| `*.pem`, `.DS_Store`, `*-debug.log*`, `*.tsbuildinfo` | мусор / потенциальные ключи |

Если добавляешь в корень что-то личное или тяжёлое — внеси и в
`.gitignore`, и в `.dockerignore`, иначе оно уедет на сервер.

### Грабли, на которые уже наступили

- **Не запускай `npm install` в этом проекте.** На маке он переписывает
  `package-lock.json` и выкидывает записи `@emnapi/core` и
  `@emnapi/runtime` (нужны `sharp` для wasm32-фоллбека) — после этого
  `npm ci` в Docker на Railway падает. Зависимости ставь через `npm ci`
  (lockfile не трогает). Если `npm install` всё же запускался — сделай
  `git checkout -- package-lock.json` и перед коммитом/деплоем проверь:
  `grep -c '"node_modules/@emnapi' package-lock.json` должно дать `3`.
- **`npm ci` падает в Docker, локально всё ок** — `package-lock.json`
  рассинхронизирован (обычно после точечного `npm install <pkg>`).
  Лечится: `rm -rf node_modules package-lock.json && npm install`.
- **Node ≥ 22** — `nanoid@6` его требует, поэтому в Dockerfile `node:22-slim`.
- **502 «Application failed to respond» при рабочем процессе** — Docker
  сам кладёт `HOSTNAME=<id контейнера>`, а Next standalone биндится на
  `process.env.HOSTNAME`, а не на `0.0.0.0`. Поэтому в `CMD` явно заданы
  `PORT=3000 HOSTNAME=0.0.0.0`. Не убирать. Если менять порт — менять
  вместе с `EXPOSE` и target port домена.
- **Volume пока не подключён.** `STORAGE_DIR=/data/storage` в Dockerfile
  указывает на эфемерную ФС контейнера: рендеры теряются при рестарте/
  редеплое (job'ы живут 1 час, для MVP терпимо). Для надёжности:
  Railway → сервис → Volumes → mount `/data/storage`.
- Job'ы хранятся в памяти процесса — рестарт контейнера убивает все
  активные job'ы; масштабировать на >1 реплику нельзя.

## Что дальше (не в скелете)

- PDF-источники (сейчас только URL статьи)
- Больше шаблонов карточек (сейчас: `image-full`, `image-full-top`, `image-top`, `image-bottom`, `white`)
- Явный экран processing с progress-баром вместо одной фразы
- Rate limiting / защита от абьюза (сервис анонимный). Подумать, как
  блокировать пользователя после 10 ссылок с одного IP: счётчик на
  `POST /api/jobs` (за окно времени, например сутки), IP брать из
  `x-forwarded-for` (за прокси Railway), хранение — в памяти процесса
  (сбрасывается при рестарте, как и job'ы) или во внешнем хранилище, если
  нужно надёжнее. Учесть, что IP — персональные данные: хранить только
  счётчик и не дольше окна блокировки, в согласии с обещанием на главной.
  Защитить и `/api/peek` (он тоже ходит за страницей).
- Когда появится автопостинг в Instagram/соцсети — добавлять в подпись к посту ссылку на
  статью-источник (+ упоминание CC BY-SA) вместо ручного копирования пользователем
