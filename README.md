# English Trainer — Data / Marketing / ML

Offline-first PWA для тренировки профессионального английского под роль Data/Marketing/ML аналитика. Английский — язык интерфейса и контента, техническая предметная область — наполнение. Целевой уровень: B2–C2, подготовка к релокации и интервью.

## Стек

- React + Vite + TypeScript + TailwindCSS v4 (mobile-first, dark-mode, минимализм)
- IndexedDB через Dexie.js — единственный источник истины по прогрессу (Шаг 2)
- PWA: manifest + service worker (`vite-plugin-pwa`), устанавливается, работает офлайн
- SRS-движок: FSRS (`ts-fsrs`) (Шаг 3)
- Озвучка: Web Speech API `speechSynthesis` (TTS) (Шаг 3)
- Распознавание речи: Web Speech API `SpeechRecognition` (STT, online-only, fallback на ввод) (Шаг 5)

## Команды

```bash
npm install            # установка зависимостей
npm run dev            # дев-сервер (SW включён через devOptions)
npm run build          # сборка в dist/ (tsc + vite build)
npm run preview        # предпросмотр собранного билда
node scripts/generate_icons.mjs   # перегенерация иконок PWA
```

## Генератор контента (Anthropic API)

`scripts/generate_cards.js` наполняет спринты без ручного труда. Темы, раскладку
50/25/25 и имя seed берёт из того же `src/config/track.config.ts`.

```bash
# ключ один раз: cp .env.example .env  и вписать ANTHROPIC_API_KEY
node scripts/generate_cards.js <theme> [count]      # напр. stats 40
node scripts/generate_cards.js stats 12 --dry-run   # офлайн-проверка пайплайна
```

- Модель `claude-sonnet-4-6`, structured output через tool-use (строго схема `Card`).
- Карточки сида передаются моделью как эталон формата; `id` и `srs` проставляет скрипт.
- Дедуп по `term` против всех бандлов в `src/data/`.
- Вывод по умолчанию — `src/data/generated-<theme>.json`; при следующем старте
  приложение **append-merge'ит все** бандлы из `src/data/` (прогресс не сбрасывается).
- Ключ только из `.env` (в git не попадает).

## Сборка под GitHub Pages

`base` по умолчанию `/english-trainer/` (project page вида `https://<user>.github.io/english-trainer/`).
Для корня домена или кастомного домена:

```bash
VITE_BASE=/ npm run build
```

PWA устанавливается только по HTTPS (GitHub Pages даёт HTTPS из коробки).

## How to fork for another specialty

Приложение переиспользуется под любую профессию сменой **только контента** — код движка и компонентов трогать не нужно. Меняются 3 места:

1. **`src/config/track.config.ts`** — единственный источник правды:
   - `appName` / `appShortName` / `appDescription` / `specialtyLabel` — имя приложения и подзаголовок (идут в PWA-манифест и шапку);
   - `domains[]` — список доменов специальности (`id` + `label` + `color`);
   - `roles` — какие домены играют роль `work` / `general` / `phrase` (фраза дня);
   - `sprintThemes[]` — порядок тем спринтов (спринт N → domain id, циклически);
   - `composition` — раскладка спринта (тема / work / general, сумма = 1);
   - `daily`, `sprint` — дневные лимиты, длина спринта, порог Grand Review;
   - `seedFile` — имя стартового файла в `src/data/`.
   В DEV конфиг валидируется при загрузке (сумма раскладки, наличие ролей/тем среди доменов) — ошибка форка всплывёт в консоли.

2. **`src/data/<seedFile>.json`** — контент в той же схеме `Card`. Имя файла должно совпадать с `trackConfig.seedFile`. `domain` карточек должны быть среди `domains[].id`.

3. **Иконки** в `public/` (`pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png`, `favicon.svg`) — перегенерировать `node scripts/generate_icons.mjs` или заменить вручную. Плюс один литерал — `<title>` в `index.html`.

Имя приложения в манифесте подтягивается из конфига автоматически; генератор карточек (`scripts/generate_cards.js`, Шаг 7) берёт темы и раскладку из того же `track.config.ts`.

## Структура (по мере выполнения шагов)

- `public/` — иконки PWA, favicon
- `scripts/generate_icons.mjs` — генератор иконок (чистый Node, без зависимостей)
- `src/config/track.config.ts` — единый конфиг специальности (см. «How to fork»)
- `src/data/<seedFile>.json` — стартовый датасет, загружается при первом запуске (Шаг 2)
- `src/` — приложение

## Прогресс по шагам

- [x] Шаг 1 — каркас проекта и PWA-оболочка
- [x] Шаг 2 — локальная БД (Dexie) и append-merge
- [x] Шаг 3 — движок обучения (FSRS, dual-track, TTS)
- [x] Шаг 4 — логика спринтов (50 дней, Grand Review)
- [x] Шаг 5 — Explain-it режим (STT + fallback)
- [x] Шаг 6 — UI (свайп-карточки, дашборд, импорт/экспорт)
- [x] Шаг 7 — генератор карточек (Anthropic API)
