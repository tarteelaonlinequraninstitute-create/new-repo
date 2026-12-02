#!/bin/sh
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Install Node.js LTS from https://nodejs.org first"; exit 1; }
export ADMIN_PASSWORD=${ADMIN_PASSWORD:-admin12345}
node build.mjs
(sleep 1; open http://localhost:3000 2>/dev/null || xdg-open http://localhost:3000 2>/dev/null) &
echo "Site: http://localhost:3000  admin: /admin/  password: $ADMIN_PASSWORD"
node server.mjs
