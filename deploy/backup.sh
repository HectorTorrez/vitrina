#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p backups
file="backups/vitrina-$(date +%Y%m%d-%H%M%S).dump"
docker compose --env-file .env exec -T db pg_dump -U vitrina -d vitrina -Fc > "$file.tmp"
mv "$file.tmp" "$file"
photos="backups/fotos-$(date +%Y%m%d-%H%M%S).tar.gz"
docker run --rm -v vitrina-prod_uploads:/fotos:ro alpine tar czf - --exclude=./variants -C /fotos . > "$photos.tmp"
mv "$photos.tmp" "$photos"
ls -1t backups/vitrina-*.dump | tail -n +15 | xargs -r rm --
ls -1t backups/fotos-*.tar.gz | tail -n +15 | xargs -r rm --
echo "Respaldo creado: $file y $photos"
