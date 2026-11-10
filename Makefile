.PHONY: up down logs ps migrate test lint fmt web-dev gen-api

up:          ## build + start db, migrate, api, worker, web
	docker compose up -d --build

down:
	docker compose down

logs:
	docker compose logs -f --tail=100

ps:
	docker compose ps -a

migrate:     ## apply Alembic migrations
	docker compose run --rm migrate

test:        ## backend tests in the dev image (uses a separate <db>_test database)
	docker compose --profile test run --rm --build test

lint:        ## ruff + mypy (backend), eslint + prettier + tsc (frontend)
	docker compose --profile test run --rm --build --no-deps test sh -c "ruff format --check . && ruff check . && mypy app"
	cd frontend && npm run -s format:check && npm run -s lint && npm run -s typecheck

fmt:
	docker compose --profile test run --rm --no-deps -v "$(CURDIR)/backend:/app" test sh -c "ruff format . && ruff check --fix ."
	cd frontend && npm run -s format

web-dev:     ## Vite dev server on :5173 (proxies /api to the api container)
	cd frontend && npm install && npm run dev

gen-api:     ## regenerate frontend/src/api/schema.d.ts from the running API
	cd frontend && npm run -s gen:api
