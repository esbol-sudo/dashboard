# Деплой LifeOS на homelab-ноутбук (Ubuntu + Tailscale)

Адрес: **https://app.kenessary.com**, доступен только с устройств в вашем tailnet.

Как это устроено:
- DNS-запись в Route53 указывает на Tailscale-IP ноутбука (100.x.y.z). Вне tailnet этот адрес никуда не ведёт.
- Caddy слушает только этот IP: в LAN и в интернет порты не открыты.
- Сертификат Let's Encrypt Caddy получает через проверку DNS-01 в Route53, поэтому ноутбуку не нужен доступ из интернета.
- CI деплоит по обычному SSH с ключом. Tailscale здесь только сеть: Tailscale SSH выключен, авторизации через браузер нет.

```
браузер (в tailnet) ──https──▶ app.kenessary.com = 100.x.y.z ──▶ Caddy :443 ──▶ api / SPA
GitHub Actions (tag:ci) ──SSH по ключу через tailnet──▶ deploy@lifeos ──▶ deploy.sh <sha> (pull из GHCR)
Caddy ──DNS-01──▶ Route53 TXT _acme-challenge.app.kenessary.com ──▶ Let's Encrypt
```

| Файл | Где | Что делает |
|---|---|---|
| `../infra/dns/main.tf` | ваш Mac, Terraform | A-запись `app.kenessary.com` → Tailscale-IP; IAM-пользователь, который может менять только TXT `_acme-challenge.app` |
| `setup-homelab.sh` | ноутбук, один раз, `sudo` | Docker, Tailscale, пользователь `deploy`, привязка к Tailscale-IP при загрузке, без сна с закрытой крышкой, ротация логов, автообновления, таймер бэкапа |
| `make-env.sh` | ваш Mac | `deploy/.env.prod` со случайными паролями (в git не попадает) |
| `deploy.sh` | ноутбук (вызывает CI) | pull образов по тегу, рестарт, health-check |
| `backup.sh` / `restore.sh` | ноутбук | `pg_dump` каждую ночь в 03:30, 14 дней / восстановление |
| `../docker-compose.homelab.yml` + `../caddy/Caddyfile.homelab` | ноутбук | Caddy на Tailscale-IP, TLS через Route53 |

## 1. Политика Tailscale (admin console → Access controls)

```jsonc
{
  "tagOwners": {
    "tag:homelab": ["autogroup:admin"],
    "tag:ci":      ["autogroup:admin"]
  },
  "grants": [
    // вы со своих устройств: сайт (80 перенаправляет на 443) и SSH
    { "src": ["autogroup:member"], "dst": ["tag:homelab"], "ip": ["443", "80", "22"] },
    // CI: только SSH до ноутбука
    { "src": ["tag:ci"], "dst": ["tag:homelab"], "ip": ["22"] }
  ]
  // секции "ssh" нет: Tailscale SSH на ноутбуке выключен, порт 22 слушает OpenSSH с ключами
}
```

## 2. Ноутбук

```bash
scp deploy/setup-homelab.sh <user>@<ноутбук>:      # с Mac
sudo bash setup-homelab.sh                          # на ноутбуке
sudo tailscale up --ssh=false --advertise-tags=tag:homelab --hostname=lifeos
tailscale ip -4                                     # → 100.x.y.z, пригодится дальше
```

Если ноутбук на Wi-Fi, лучше подключить его кабелем или хотя бы отключить энергосбережение Wi-Fi.

## 3. DNS и сертификат (Terraform, на Mac)

```bash
cd infra/dns
export AWS_PROFILE=personal
terraform init
terraform apply -var tailscale_ip=100.x.y.z
```

Создаётся 4 ресурса: A-запись и IAM-пользователь `lifeos-caddy-acme` с политикой и ключом доступа.
State лежит в `s3://kenessary-terraform/lifeos/dns/`. Корневой `kenessary.com` и остальные записи не трогаются.

Tailscale-IP ноутбука не меняется, пока узел не удалят из tailnet. Если удалят, повторите `apply` с новым IP.

## 4. Секреты

```bash
deploy/make-env.sh                                            # → deploy/.env.prod
terraform -chdir=infra/dns output -raw caddy_env >> deploy/.env.prod
# заполните ALLOWED_EMAIL, GOOGLE_CLIENT_ID/SECRET, ANTHROPIC_API_KEY
scp deploy/.env.prod deploy@lifeos:/opt/lifeos/.env
```

В Google Cloud Console → OAuth client добавьте redirect URI:
`https://app.kenessary.com/api/auth/callback` и `https://app.kenessary.com/api/google/callback`.

Без Google OAuth прод не стартует (`ENV=prod` это проверяет). Так задумано: иначе любой участник tailnet получил бы доступ.

## 5. GitHub Actions

1. Tailscale admin console → Settings → **Trust credentials / OAuth clients** → новый клиент со scope **Auth Keys (write)** и тегом `tag:ci`.
2. GitHub repo → Settings → Secrets and variables → Actions:
   - Secrets: `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`
   - Variables: `DEPLOY_HOST` = `lifeos` (MagicDNS-имя ноутбука)

Ключ деплоя (на Mac, без пароля, только для CI):

```bash
ssh-keygen -t ed25519 -N "" -C lifeos-ci-deploy -f ~/.ssh/lifeos_deploy
# публичный ключ → /home/deploy/.ssh/authorized_keys на ноутбуке
ssh-keyscan -t ed25519 lifeos        # вывод → секрет DEPLOY_KNOWN_HOSTS
```

Приватный ключ `~/.ssh/lifeos_deploy` целиком → секрет `DEPLOY_SSH_KEY`.

После этого каждый push в `main` проходит тесты, собирает образы `linux/amd64` в GHCR, подключается к tailnet как эфемерный `tag:ci` и запускает на ноутбуке `deploy.sh <sha>`.

Первый деплой без CI (на ноутбуке, нужен GitHub-токен с `read:packages`):

```bash
echo <token> | docker login ghcr.io -u <github-user> --password-stdin
/opt/lifeos/deploy/deploy.sh latest
```

Первый запуск Caddy получает сертификат примерно за минуту. Ход видно в логах: `docker compose logs -f web`.

## Эксплуатация

На ноутбуке, в каталоге `/opt/lifeos`, с переменными `export COMPOSE_FILE=docker-compose.yml:docker-compose.homelab.yml TS_IP=$(tailscale ip -4)`:

| Задача | Команда |
|---|---|
| Статус | `docker compose ps` |
| Логи | `docker compose logs -f --tail 100 api worker web` |
| Бэкап сейчас | `sudo systemctl start lifeos-backup && journalctl -u lifeos-backup -n 5` |
| Восстановить | `deploy/restore.sh /var/backups/lifeos/<файл>.dump` |
| Откат версии | `deploy/deploy.sh <старый git sha>` |
| Ротация ключа ACME | `terraform -chdir=infra/dns apply -replace=aws_iam_access_key.acme`, обновить `.env`, `deploy.sh` |

**Бэкапы лежат на том же диске**, что и база. Время от времени копируйте `/var/backups/lifeos` на другой носитель или в облако.
