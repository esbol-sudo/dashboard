# Деплой LifeOS на homelab-ноутбук (Ubuntu + Tailscale)

Приложение доступно только внутри вашего tailnet: `https://lifeos.<tailnet>.ts.net`.
Открытых в интернет портов нет. TLS выдаёт и обновляет Tailscale. CI деплоит через Tailscale SSH, ключи не нужны.

```
браузер (в tailnet) ──https──▶ tailscale serve :443 ──▶ 127.0.0.1:8080 Caddy ──▶ api / SPA
GitHub Actions (tag:ci) ──Tailscale SSH──▶ deploy@lifeos ──▶ deploy.sh <sha> (pull образов из GHCR)
```

| Файл | Где запускается | Что делает |
|---|---|---|
| `setup-homelab.sh` | ноутбук, один раз, `sudo` | Docker, Tailscale, пользователь `deploy`, без сна с закрытой крышкой, ротация логов, автообновления, таймер бэкапа |
| `make-env.sh` | ваш Mac | `deploy/.env.prod` со случайными паролями (в git не попадает) |
| `deploy.sh` | ноутбук (вызывает CI) | pull образов по тегу, рестарт, health-check |
| `backup.sh` | ноутбук, таймер 03:30 | `pg_dump` в `/var/backups/lifeos`, хранит 14 дней |
| `restore.sh` | ноутбук, вручную | восстановление из дампа (спросит подтверждение) |
| `../docker-compose.homelab.yml` | ноутбук | Caddy только на `127.0.0.1:8080` |

## 1. Политика Tailscale (admin console → Access controls)

Добавьте в policy file (объедините со своими правилами):

```jsonc
{
  "tagOwners": {
    "tag:homelab": ["autogroup:admin"],
    "tag:ci":      ["autogroup:admin"]
  },
  "grants": [
    // вы со своих устройств: сайт и SSH
    { "src": ["autogroup:member"], "dst": ["tag:homelab"], "ip": ["443", "22"] },
    // CI: только SSH до ноутбука
    { "src": ["tag:ci"], "dst": ["tag:homelab"], "ip": ["22"] }
  ],
  "ssh": [
    { "action": "accept", "src": ["tag:ci"], "dst": ["tag:homelab"], "users": ["deploy"] },
    { "action": "check",  "src": ["autogroup:member"], "dst": ["tag:homelab"], "users": ["autogroup:nonroot", "root"] }
  ]
}
```

Ещё в admin console включите **MagicDNS** и **HTTPS Certificates** (DNS → HTTPS Certificates).

## 2. Ноутбук

```bash
# с Mac
scp deploy/setup-homelab.sh <user>@<ноутбук>:
# на ноутбуке
sudo bash setup-homelab.sh
sudo tailscale up --ssh --advertise-tags=tag:homelab --hostname=lifeos
sudo tailscale serve --bg --https=443 http://127.0.0.1:8080
tailscale status --self   # имя: lifeos.<tailnet>.ts.net
```

Если ноутбук будет ходить через Wi-Fi, лучше подключить его кабелем или хотя бы отключить энергосбережение Wi-Fi.

## 3. Секреты

```bash
deploy/make-env.sh lifeos.<tailnet>.ts.net
# заполните ALLOWED_EMAIL, GOOGLE_CLIENT_ID/SECRET, ANTHROPIC_API_KEY
scp deploy/.env.prod deploy@lifeos:/opt/lifeos/.env
```

В Google Cloud Console → OAuth client добавьте redirect URI:
`https://lifeos.<tailnet>.ts.net/api/auth/callback` и `https://lifeos.<tailnet>.ts.net/api/google/callback`.

Без Google OAuth прод не стартует (`ENV=prod` это проверяет). Так задумано: иначе любой участник tailnet получил бы доступ.

## 4. GitHub Actions

1. Tailscale admin console → Settings → **Trust credentials / OAuth clients** → новый клиент со scope **Auth Keys (write)** и тегом `tag:ci`.
2. GitHub repo → Settings → Secrets and variables → Actions:
   - Secrets: `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET`
   - Variables: `DEPLOY_HOST` = `lifeos` (MagicDNS-имя ноутбука)

После этого каждый push в `main` проходит тесты, собирает образы `linux/amd64` в GHCR, подключается к tailnet как эфемерный `tag:ci` и запускает `deploy.sh <sha>` на ноутбуке. Ноутбук логинится в GHCR токеном конкретного job и выходит после pull.

Первый деплой без CI (на ноутбуке, нужен GitHub-токен с `read:packages`):

```bash
echo <token> | docker login ghcr.io -u <github-user> --password-stdin
/opt/lifeos/deploy/deploy.sh latest
```

## Эксплуатация

| Задача | Команда (на ноутбуке, `cd /opt/lifeos`) |
|---|---|
| Статус | `COMPOSE_FILE=docker-compose.yml:docker-compose.homelab.yml docker compose ps` |
| Логи | `… docker compose logs -f --tail 100 api worker` |
| Бэкап сейчас | `sudo systemctl start lifeos-backup && journalctl -u lifeos-backup -n 5` |
| Восстановить | `deploy/restore.sh /var/backups/lifeos/<файл>.dump` |
| Откат версии | `deploy/deploy.sh <старый git sha>` |

**Бэкапы лежат на том же диске**, что и база. Время от времени копируйте `/var/backups/lifeos` на другой носитель или в облако.
