# Deploying Scotland Yard (Apache + Node, Amazon Linux 2023)

The front end is static files served by Apache at `/scotland-yard/`. The online
game server is a small Node service on `127.0.0.1:8787`; Apache proxies
`/scotland-yard/api/` (including the WebSocket) to it. The existing site
(Django via mod_wsgi at `/`) is untouched apart from one `Include` line.

`<ssh-host>` is your own SSH alias and `<site>` your domain. Keep both, and any
keys, out of this repo.

## Server requirements

- Node >= 22.13 (`sudo dnf install nodejs22`), rsync, passwordless sudo for the deploy user
- Apache with mod_proxy, mod_proxy_http, mod_proxy_wstunnel, mod_headers (default on AL2023)
- If SELinux is enforcing: `sudo setsebool -P httpd_can_network_connect 1`

## One-time setup

From the repo root on your laptop:

```bash
scp deploy/scotland-yard.service deploy/apache-scotland-yard.inc <ssh-host>:/tmp/
ssh <ssh-host>
```

On the server:

```bash
# 1. Directories (owned by the deploy user; Apache group can read the front end)
sudo install -d -o ec2-user -g apache -m 775 /var/www/scotland-yard
sudo install -d -o ec2-user -g ec2-user -m 755 /opt/scotland-yard

# 2. systemd unit
sudo install -m 644 /tmp/scotland-yard.service /etc/systemd/system/scotland-yard.service
sudo systemctl daemon-reload
sudo systemctl enable scotland-yard     # starts on boot; first start happens in deploy.sh

# 3. Apache rules file (not loaded until the vhost includes it)
sudo install -m 644 /tmp/apache-scotland-yard.inc /etc/httpd/conf.d/scotland-yard.inc
exit
```

Then deploy the code once (next section) so the service has something to run,
and only after that hook it into Apache:

```bash
ssh <ssh-host>
VHOST=/etc/httpd/conf.d/<site>-le-ssl.conf      # the site's <VirtualHost *:443> file
sudo cp -a "$VHOST" ~/vhost-backup-$(date +%F).conf   # backup OUTSIDE conf.d
# Add the Include just before </VirtualHost>:
sudo sed -i 's|^</VirtualHost>|    Include conf.d/scotland-yard.inc\n</VirtualHost>|' "$VHOST"
grep -n "scotland-yard" "$VHOST"
sudo apachectl configtest && sudo systemctl reload httpd
```

If `configtest` fails, nothing has been reloaded. Undo with
`sudo cp ~/vhost-backup-*.conf "$VHOST"` and look at the error.

## Every deploy

From the repo root on your laptop:

```bash
deploy/deploy.sh <ssh-host>
```

It runs tests and lint, builds with `BASE_PATH=/scotland-yard/`, uploads the
front end to `/var/www/scotland-yard/` and the server (plus its one dependency,
`ws`) to `/opt/scotland-yard/`, restarts the service and checks the local API.
Read `git log -p deploy/` after pulling: this script runs with your SSH access.

## Checks

```bash
curl -sI https://<site>/scotland-yard/ | head -1                 # 200
curl -s  https://<site>/scotland-yard/api/games/XXXXX            # {"error":"No game with that code"}
curl -sI https://<site>/ | head -1                               # existing site still OK
ssh <ssh-host> 'systemctl status scotland-yard --no-pager; journalctl -u scotland-yard -n 20 --no-pager'
```

## Removing it

Delete the `Include` line, `sudo systemctl reload httpd`, then
`sudo systemctl disable --now scotland-yard` and remove `/etc/systemd/system/scotland-yard.service`,
`/etc/httpd/conf.d/scotland-yard.inc`, `/var/www/scotland-yard`, `/opt/scotland-yard` and
`/var/lib/private/scotland-yard` (the game database).
