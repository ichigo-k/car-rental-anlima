#!/usr/bin/env bash
# Moves the live database from Neon to PostgreSQL 18 on this server.
# Run once on the VPS as root: bash /var/www/anlima/deploy/move-db.sh
#
# 1. Installs the PostgreSQL 18 server (listening on this server only) and
#    creates an "anlima" database with a random password. The site stays up.
# 2. Stops the site (a few minutes), copies everything from Neon, and checks
#    that every table has the same number of rows as on Neon.
# 3. Points .env at the new database (the old file is kept), starts the site,
#    checks it is healthy and takes a backup.
# If anything fails, the site is started again on Neon. Neon is only read,
# never changed, so switching back is always possible (see the end).
set -Eeuo pipefail
APP=/var/www/anlima
DEST=${BACKUP_DIR:-/var/backups/anlima}
FLAG=/run/anlima-maintenance # tells watchdog.sh not to restart the site
export PATH=/opt/node22/bin:$PATH
export DEBIAN_FRONTEND=noninteractive
cd "$APP"
say() { echo "== $*"; }
die() {
  echo "MOVE STOPPED: $*" >&2
  exit 1
}
[ "$(id -u)" = 0 ] || die "run this as root"
env_value() { grep -E "^$1=" "$APP/.env" | tail -1 | cut -d= -f2- | tr -d "\"'\r"; }

source_url=$(env_value DATABASE_URL)
[ -n "$source_url" ] || die "DATABASE_URL is not set in $APP/.env"
case "$source_url" in
  *@127.0.0.1* | *@localhost*) die "the database is already on this server; nothing to do" ;;
esac
source_url="${source_url/-pooler./.}" # dumps need Neon's direct connection

say "1/3 Installing PostgreSQL 18 (the site stays up)"
cluster() { pg_lsclusters -h 2>/dev/null | awk '$1 == 18 && $2 == "main"'; }
[ -n "$(cluster)" ] || apt-get install -y -q postgresql-18 >/dev/null
[ -n "$(cluster)" ] || pg_createcluster 18 main >/dev/null
systemctl enable --now postgresql >/dev/null 2>&1
pg_ctlcluster 18 main start 2>/dev/null || true
port=$(cluster | awk '{print $3}')
[ -n "$port" ] || die "PostgreSQL 18 did not start (see: pg_lsclusters)"
if ss -ltn | awk '{print $4}' | grep -E "^(0\.0\.0\.0|\*|\[::\]):$port$" >/dev/null; then
  die "PostgreSQL is listening on all addresses; set listen_addresses = 'localhost'"
fi

password=$(openssl rand -hex 24)
runuser -u postgres -- psql -q -v ON_ERROR_STOP=1 -p "$port" -v pw="$password" <<'SQL'
SELECT 'CREATE ROLE anlima LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anlima')\gexec
ALTER ROLE anlima PASSWORD :'pw';
SELECT 'CREATE DATABASE anlima OWNER anlima' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'anlima')\gexec
ALTER DATABASE anlima SET timezone TO 'UTC';
SQL
target_url="postgresql://anlima:$password@127.0.0.1:$port/anlima"
q() { psql "$1" -At -v ON_ERROR_STOP=1 -c "$2"; }
existing=$(q "$target_url" "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")
[ "$existing" = 0 ] || die "the new database already has $existing tables; it was not touched"
q "$source_url" "SELECT 1" >/dev/null || die "cannot reach the Neon database"

say "2/3 Stopping the site and copying the data from Neon"
started=0
switched=0
stamp=$(date -u +%Y%m%d-%H%M)
env_backup="$APP/.env.before-move-$stamp"
recover() {
  echo "Something went wrong; putting the site back on Neon." >&2
  [ "$switched" = 1 ] && cp "$env_backup" "$APP/.env"
  [ "$started" = 0 ] && pm2 restart anlima >/dev/null
  rm -f "$FLAG"
}
trap recover ERR
trap 'rm -f "$FLAG"' EXIT
touch "$FLAG"
pm2 stop anlima >/dev/null

umask 077
mkdir -p "$DEST"
dump="$DEST/neon-final-$stamp.dump"
pg_dump --format=custom --no-owner --no-privileges --file="$dump" "$source_url"
pg_restore --no-owner --no-privileges --dbname="$target_url" "$dump" 2>"$DEST/move-restore-$stamp.log" ||
  echo "pg_restore reported warnings (checked below): $DEST/move-restore-$stamp.log"

tables=$(q "$source_url" "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")
count=0
bad=""
for t in $tables; do
  a=$(q "$source_url" "SELECT count(*) FROM public.\"$t\"")
  b=$(q "$target_url" "SELECT count(*) FROM public.\"$t\"" 2>/dev/null || echo missing)
  [ "$a" = "$b" ] || bad="$bad $t(neon $a, new $b)"
  count=$((count + 1))
done
[ -z "$bad" ] || { echo "row counts differ:$bad" >&2; false; }
[ "$count" -ge 20 ] || { echo "only $count tables found" >&2; false; }
DATABASE_URL="$target_url" npx prisma migrate status >/dev/null
for t in Vehicle User Booking Payment; do
  echo "   $t: $(q "$target_url" "SELECT count(*) FROM public.\"$t\"")"
done
echo "   All $count tables match Neon row for row."

say "3/3 Switching the site to the new database"
cp "$APP/.env" "$env_backup"
chmod 600 "$env_backup"
switched=1
awk -v line="DATABASE_URL=$target_url" '
  /^DATABASE_URL=/ { if (!done) print line; done = 1; next }
  { print }
  END { if (!done) print line }' "$env_backup" >"$APP/.env.new"
chmod 600 "$APP/.env.new"
mv "$APP/.env.new" "$APP/.env"
pm2 restart anlima >/dev/null
started=1
healthy() {
  for _ in $(seq 1 45); do
    [ "$(curl -s -o /dev/null -m 10 -w '%{http_code}' http://127.0.0.1:3100/api/health)" = 200 ] && return 0
    sleep 2
  done
  return 1
}
if ! healthy; then
  echo "The site is not healthy on the new database; switching back to Neon." >&2
  cp "$env_backup" "$APP/.env"
  pm2 restart anlima >/dev/null
  trap - ERR
  die "nothing was lost; Neon is still the live database"
fi
trap - ERR
pm2 save >/dev/null
rm -f "$FLAG"
bash "$APP/deploy/backup.sh"

cat <<EOF

DONE. The site now uses the database on this server.
- Neon was not changed. New bookings now go to this server only.
- The old settings are in $env_backup
- To switch back to Neon (only in the first days, before new bookings):
    cp $env_backup $APP/.env && pm2 restart anlima
EOF
