#!/bin/zsh
# Our own copy of the live database, kept on this Mac, because the free Aiven plan
# doesn't say how long its own backups last. Run every night by launchd
# (~/Library/LaunchAgents/app.nakuruwalk.backup.plist); safe to run by hand too:
#
#   scripts/backup-live.sh
#
# The live database address is read from ~/.config/nakuru-walk/live-db-url
# (readable only by you, never in this repo). Keeps the last 14 nightly copies in
# ~/nakuru-walk-backups. Restore one into a scratch database to check it:
#   createdb nw_restore_check && pg_restore -d nw_restore_check --no-owner ~/nakuru-walk-backups/<file>.dump
set -euo pipefail

URL_FILE="$HOME/.config/nakuru-walk/live-db-url"
DIR="$HOME/nakuru-walk-backups"
KEEP=14
PG_DUMP="$(command -v pg_dump || echo /usr/local/bin/pg_dump)"

[[ -r "$URL_FILE" ]] || { echo "No live database address in $URL_FILE" >&2; exit 1; }
mkdir -p "$DIR"
chmod 700 "$DIR"

stamp="$(date +%Y-%m-%d-%H%M)"
out="$DIR/nakuru-walk-$stamp.dump"
tmp="$out.partial"

# Keep the password out of the command line (where any process list would show it):
# split it off into a private password file that pg_dump reads, and connect without it.
url="$(cat "$URL_FILE")"
rest="${url#*://}"; creds="${rest%%@*}"; user="${creds%%:*}"; pass="${creds#*:}"
hostpart="${rest#*@}"; hostport="${hostpart%%/*}"; host="${hostport%%:*}"; port="${hostport##*:}"
dbq="${hostpart#*/}"; db="${dbq%%\?*}"
export PGPASSFILE="$HOME/.config/nakuru-walk/pgpass"
( umask 077; printf '%s:%s:%s:%s:%s\n' "$host" "$port" "$db" "$user" "${${pass//\\/\\\\}//:/\\:}" > "$PGPASSFILE" )

# Custom format: compressed, and pg_restore can bring back one table at a time.
PGCONNECT_TIMEOUT=20 "$PG_DUMP" --format=custom --no-owner --no-privileges --dbname="postgres://$user@$host:$port/$db?sslmode=require" --file="$tmp"
mv "$tmp" "$out"
chmod 600 "$out"

# Keep the newest $KEEP copies.
ls -1t "$DIR"/nakuru-walk-*.dump 2>/dev/null | tail -n +$((KEEP + 1)) | while read -r old; do rm -f "$old"; done

echo "$(date '+%Y-%m-%d %H:%M') saved $out ($(du -h "$out" | cut -f1))"
