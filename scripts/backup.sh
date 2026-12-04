#!/bin/sh
set -eu
umask 077

project=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$project"
directory=${RADAR_BACKUP_DIR:-/var/lib/radar-oportunidades/backups}
mkdir -p "$directory"
snapshot=$(mktemp "$directory/.radar-XXXXXXXX")
trap 'rm -f -- "$snapshot"' EXIT

docker compose exec -T app node --input-type=module -e '
import { backup, DatabaseSync } from "node:sqlite"
import { unlink } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { randomUUID } from "node:crypto"
import { pipeline } from "node:stream/promises"
import { createReadStream } from "node:fs"
const file = join(tmpdir(), randomUUID() + ".sqlite")
const db = new DatabaseSync(join(process.env.DATA_DIR, "radar.sqlite"), { readOnly: true })
try {
  await backup(db, file)
  await pipeline(createReadStream(file), process.stdout)
} finally {
  db.close()
  await unlink(file).catch(() => {})
}' > "$snapshot"

[ "$(sqlite3 -readonly "$snapshot" 'PRAGMA integrity_check; PRAGMA foreign_key_check;')" = ok ]
destination="$directory/radar-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
mv -- "$snapshot" "$destination"
find "$directory" -maxdepth 1 -type f -name 'radar-*.sqlite' -mtime +30 -delete
printf '%s\n' "$destination"
