# LifeOS

Личный дашборд (метрики, привычки, канбан), подбор вакансий (около 15 в день), ATS-резюме в Google Docs и трекер откликов.

- Архитектура, стек и хостинг: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- План, TODO и прогресс: [PLAN.md](PLAN.md)

## Быстрый старт

```bash
cp .env.example .env   # по умолчанию DEV_AUTH_BYPASS=true: вход без Google
make up                # db → migrate → api + worker + web (Caddy)
open http://localhost
```

| Команда | Что делает |
|---|---|
| `make up` / `make down` | поднять или остановить всё |
| `make logs` | логи всех сервисов |
| `make test` | тесты backend (отдельная БД `<db>_test`) |
| `make lint` / `make fmt` | ruff + mypy, eslint + prettier + tsc |
| `make web-dev` | Vite с hot-reload на :5173 (проксирует `/api` в контейнер api) |
| `make gen-api` | обновить TS-типы API из OpenAPI |

API-документация: http://localhost/api/docs

Pre-commit: `pipx install pre-commit && pre-commit install` (до этого выполните `npm ci` в `frontend/`).

## Сервисы

| Сервис | Что делает |
|---|---|
| `db` | Postgres 16 + pgvector (данные, векторы, очередь задач) |
| `migrate` | одноразовый: `alembic upgrade head`, после него стартуют api и worker |
| `api` | FastAPI: auth + модули dashboard / jobs / resumes / applications |
| `worker` | Procrastinate: фоновые и cron-задачи (сбор вакансий, скоринг, резюме) |
| `web` | Caddy: статика SPA, `/api` → api, автоматический HTTPS в проде |

## Вход через Google

1. Google Cloud Console → APIs & Services → Credentials → OAuth client ID (Web application).
2. Authorized redirect URIs: `http://localhost/api/auth/callback` и `https://app.<домен>/api/auth/callback`.
3. В `.env` укажите `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOWED_EMAIL`, поставьте `DEV_AUTH_BYPASS=false`, затем `make up`.
