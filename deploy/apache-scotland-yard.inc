# Scotland Yard at https://<site>/scotland-yard/
# Install as /etc/httpd/conf.d/scotland-yard.inc (".inc", so Apache does not
# load it globally) and add this line inside the site's <VirtualHost *:443>:
#     Include conf.d/scotland-yard.inc
# Needs mod_proxy, mod_proxy_http, mod_proxy_wstunnel and mod_headers
# (all loaded by default on Amazon Linux 2023).

# Game server (Node, see scotland-yard.service). WebSocket rule first.
ProxyPass        /scotland-yard/api/ws  ws://127.0.0.1:8787/api/ws
ProxyPass        /scotland-yard/api/    http://127.0.0.1:8787/api/
ProxyPassReverse /scotland-yard/api/    http://127.0.0.1:8787/api/

# Static front end (deploy.sh uploads the build here).
Alias /scotland-yard /var/www/scotland-yard
<Directory /var/www/scotland-yard>
    Require all granted
    Options -Indexes
    DirectoryIndex index.html
    # Hashed bundle files never change: cache them for a year.
    <FilesMatch "\.(js|css|svg|png|woff2?)$">
        Header set Cache-Control "public, max-age=31536000, immutable"
    </FilesMatch>
    # Always revalidate the page so a new deploy shows up at once.
    <Files "index.html">
        Header set Cache-Control "no-cache"
    </Files>
</Directory>
