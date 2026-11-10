# LifeOS: план, TODO и прогресс

> Отмечайте `[x]` по мере выполнения и обновляйте таблицу прогресса.
> Архитектура и обоснования описаны в [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Прогресс

| # | Фаза | Задач | Готово | Прогресс | Статус |
|---|---|---|---|---|---|
| 0 | Фундамент и инфраструктура | 12 | 11 | `█████████░` 92 % | 🟡 осталось: подтвердить первый прогон CI |
| 1 | Dashboard: метрики, привычки, канбан | 10 | 0 | `░░░░░░░░░░` 0 % | ⚪ не начато |
| 2 | Job Radar: сбор и фильтрация вакансий | 12 | 0 | `░░░░░░░░░░` 0 % | ⚪ |
| 3 | Resume Forge: ATS-резюме и Google Docs | 10 | 0 | `░░░░░░░░░░` 0 % | ⚪ |
| 4 | Application Tracker | 7 | 0 | `░░░░░░░░░░` 0 % | ⚪ |
| 5 | Деплой на AWS и эксплуатация | 10 | 0 | `░░░░░░░░░░` 0 % | ⚪ |
| 6 | Полировка и улучшения | 7 | 0 | `░░░░░░░░░░` 0 % | ⚪ |
| | **Всего** | **68** | **11** | `██░░░░░░░░` **16 %** | |

**Текущий фокус:** закрыть Фазу 0 (GitHub), затем Фаза 1.
**Последнее обновление:** 2026-11-10.

---

## Открытые решения (нужен ваш выбор)

- [ ] **Модель для резюме:** Opus 5.5 (~$47/мес), Sonnet 5.5 (~$23/мес) или Haiku 5.5 (~$1/мес). Сначала сравнить качество на 5–10 вакансиях.
- [ ] **Модель для скоринга вакансий:** Opus 5.5 / Sonnet 5.5 / Haiku 5.5 (от ~$0.5 до ~$21/мес).
- [ ] **Источники вакансий:** какие площадки, страны/remote, роли, минимальная зарплата.
- [ ] **Поддомен:** например `app.<домен>`, и регион AWS.
- [ ] **Куда слать дайджест:** только UI, Telegram или email.

---

## Фаза 0: фундамент (≈ 2–3 вечера)

- [x] Архитектура и выбор стека ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md))
- [x] План и трекер прогресса (этот файл)
- [x] Каркас монорепо: `backend/`, `frontend/`, `docker-compose.yml`, `Caddyfile`, `.env.example`
- [x] `git init`, приватный репозиторий на GitHub: [kenes0403/dashboard](https://github.com/kenes0403/dashboard)
- [x] Backend: SQLAlchemy async, Alembic (миграции 0001 users, 0002 схема очереди), одноразовый сервис `migrate` в compose
- [x] Backend: Procrastinate (очередь + cron) в контейнере `worker`, очереди `default/jobs/resumes`, тестовый `POST /api/system/echo`
- [x] Postgres: расширение `pgvector` (миграция 0001)
- [x] Auth: Google OAuth с allowlist на ваш email, подписанная httpOnly-cookie, `DEV_AUTH_BYPASS` для локальной разработки (в prod запрещён)
- [x] Frontend: Vite + React 19 + TS + Tailwind 4 + shadcn/ui + TanStack Query/Router, сайдбар (на мобильном выдвижное меню), экран входа, тёмная тема по системе
- [x] TS-клиент из OpenAPI: `openapi-typescript` + `openapi-fetch`, команда `make gen-api`
- [x] Линтеры: ruff + mypy, eslint + prettier, `.pre-commit-config.yaml`, команды `make lint` / `make fmt`
- [ ] CI в GitHub Actions: lint, test, сборка образов `linux/arm64`, push в GHCR (`.github/workflows/ci.yml` написан, но ещё не запускался на GitHub)

> Чтобы включить настоящий вход через Google: в Google Cloud Console создайте OAuth client (Web application) с redirect URI `http://localhost/api/auth/callback` (а позже `https://app.<домен>/api/auth/callback`). Заполните `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` и `ALLOWED_EMAIL` в `.env`, поставьте `DEV_AUTH_BYPASS=false` и выполните `make up`.

## Фаза 1: Dashboard (≈ 1 неделя)

- [ ] Модели и миграции: metrics, metric_entries, habits, habit_checks
- [ ] CRUD API для метрик и привычек
- [ ] UI: быстрый ввод метрик за день
- [ ] UI: чек-лист привычек на сегодня, streak, heatmap за год
- [ ] UI: графики метрик за 7/30/90 дней (Recharts)
- [ ] Модели канбана: boards, columns, tasks (priority, due, labels, position)
- [ ] API канбана и перестановка задач (fractional indexing для `position`)
- [ ] UI канбана на dnd-kit: drag-n-drop, быстрое создание, фильтр по меткам
- [ ] Главная: «сегодня» (задачи, привычки, метрики) и виджеты из других модулей
- [ ] Тесты API (pytest + testcontainers-postgres)

## Фаза 2: Job Radar (≈ 1–1.5 недели)

- [ ] Модели: jobs, search_profiles, job_scores, job_actions (hide/save)
- [ ] Интерфейс `JobSource` и нормализатор `RawJob → Job`
- [ ] Источник: hh.ru / hh.kz API
- [ ] Источник: Greenhouse / Lever / Ashby (список компаний в конфиге)
- [ ] Источник: RemoteOK / Remotive / WWR
- [ ] Источник: python-jobspy (LinkedIn, Indeed): низкие лимиты, отключаемый
- [ ] Дедупликация (hash + URL) и жёсткие фильтры из `search_profiles`
- [ ] Embeddings (fastembed) мастер-резюме и вакансий, предфильтр по pgvector до топ-50
- [ ] LLM-скоринг со структурированным JSON-ответом (fit_score, missing, red_flags), опционально через Batch API
- [ ] Ежедневная задача 06:00: fetch, score, дайджест из 15 вакансий
- [ ] UI «Вакансии дня»: карточки со скором и причинами, кнопки «Резюме», «В трекер», «Скрыть»
- [ ] Уведомление о дайджесте (Telegram-бот или email), если нужно

## Фаза 3: Resume Forge (≈ 1 неделя)

- [ ] Мастер-резюме: JSON-схема и UI-редактор (или импорт из существующего резюме)
- [ ] Google OAuth scopes `documents` + `drive.file`, хранение зашифрованного refresh token
- [ ] Шаблон резюме в Google Docs (ATS-friendly: один столбец, стандартные заголовки)
- [ ] Извлечение ключевых слов и требований из вакансии
- [ ] LLM-генерация: отбор и переформулировка только существующих фактов, ссылки на id фактов
- [ ] Валидатор: покрытие ключевых слов, длина, запрещённые элементы, проверка «нет выдуманных фактов»
- [ ] Создание doc из шаблона (`batchUpdate`), папка `Resumes/<Company> – <Role> – <date>`, экспорт PDF
- [ ] UI: превью, процент покрытия, ссылки на Doc и PDF, кнопка «перегенерировать»
- [ ] Опционально: cover letter
- [ ] Ручная проверка: 5–10 реальных вакансий, сравнение моделей, фиксация выбора

## Фаза 4: Application Tracker (≈ 3–4 дня)

- [ ] Модели: applications, application_events
- [ ] API и переходы статусов с историей
- [ ] Канбан: Saved → Applied → Screening → Interview → Offer → Rejected/Ghosted
- [ ] Карточка: вакансия, версия резюме, контакт, заметки, next action + дата
- [ ] Автоматический статус Ghosted через 21 день без движения, напоминания о next action
- [ ] Аналитика воронки: по неделям, источникам, версиям резюме
- [ ] Виджет воронки на главном Dashboard

## Фаза 5: деплой на AWS (≈ 2 вечера)

- [ ] Lightsail 2 GB (Ubuntu 24.04 LTS, arm64 если доступно), static IP
- [ ] Firewall: открыть только 22 (по вашему IP), 80 и 443
- [ ] Hardening: SSH только по ключу, `unattended-upgrades`, swap 2 GB, fail2ban
- [ ] Docker + compose plugin, deploy-пользователь
- [ ] Route53: `A app.<домен>` указывает на static IP
- [ ] `.env` на сервере, запуск `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`
- [ ] Автодеплой из GitHub Actions по ssh (`docker compose pull && up -d`)
- [ ] Бэкап: ночной `pg_dump` в S3 (IAM-пользователь только с `PutObject`) и lifecycle 30 дней
- [ ] Включить автоснапшоты Lightsail
- [ ] Мониторинг: healthchecks.io для cron-задач и uptime-пинг `/api/health`

## Фаза 6: полировка

- [ ] PWA и мобильная вёрстка (быстрый чек привычек с телефона)
- [ ] Тёмная тема
- [ ] Экспорт и импорт данных (JSON)
- [ ] Еженедельный отчёт: привычки, метрики, воронка откликов
- [ ] Обучение фильтров на действиях «скрыть» / «откликнулся»
- [ ] Telegram-бот: быстрые команды (`/habit`, `/task`, `/jobs`)
- [ ] Ревизия расходов на LLM (prompt caching, batch)

---

## Журнал решений

| Дата | Решение | Причина |
|---|---|---|
| 2026-11-10 | Модульный монолит + worker-контейнеры вместо микросервисов | 1 пользователь, меньше инфраструктуры. Границы модулей позволяют разделить позже |
| 2026-11-10 | Lightsail 2 GB + Docker Compose вместо ECS или Lambda | ~$12/мес против $70+ у ECS. Скрапинг и Playwright плохо подходят для Lambda |
| 2026-11-10 | Postgres-очередь (Procrastinate) вместо Redis | На один контейнер и одну зависимость меньше |
| 2026-11-10 | Без автоматической подачи откликов | Риск бана аккаунтов, качество важнее количества |
| 2026-11-10 | Схема Procrastinate применяется через Alembic (0002), а не CLI | Одна команда `alembic upgrade head` готовит всю БД |
| 2026-11-10 | TypeScript 5.x (а не последний major) | `openapi-typescript` 7 пока требует TS 5 |

## Журнал прогресса

- **2026-11-10**: архитектура, план, каркас репозитория с Docker Compose.
- **2026-11-10**: Фаза 0 (без GitHub). Добавлены миграции, очередь задач, Google OAuth, layout frontend, линтеры и CI. 13 тестов backend проходят, pre-commit и линтеры чистые. Проверено в браузере: desktop, мобильное меню, экран входа.
