#!/bin/bash
set -euo pipefail
umask 077
export WRANGLER_SEND_METRICS=false
src="$(cd "$(dirname "$0")" && pwd)"
target="${1:-}"
[[ -n "$target" && -d "$target" ]] || { echo 'Nakon naredbe bash i putanje ove skripte povuci i mapu koja sadrži svoj postojeći wrangler.toml.'; exit 1; }
cd "$target"
[[ -f wrangler.toml && -f worker.mjs && -f handler.mjs && -f public/index.html && -f public/nastavnik.html ]] || { echo 'Ovo nije mapa postojećeg Cloudflare pilota.';exit 1; }
grep -Eq '^name[[:space:]]*=[[:space:]]*"ucimo-pilot-49beda73"[[:space:]]*$' wrangler.toml || { echo 'Ovo nije očekivani Worker ucimo-pilot-49beda73. Ništa nije promijenjeno.'; exit 1; }
printf 'Ažuriranje postojećeg pilot portala. Baza, postavke i zaporka ostaju iste.\n'
read -r -p 'Za objavu na tom istom Workeru (na planu Free) upiši DA: ' ok
[[ "$ok" == DA ]] || exit 0
backup="$(mktemp -d .pilot-backup.XXXXXX)"
mkdir "$backup/public"
for f in handler.mjs public/index.html public/nastavnik.html; do
 cp "$f" "$backup/$f"
 cp "$src/$f" "$f"
done
printf 'Stari kod sačuvan u %s\n' "$backup"
printf 'Objavljujem kod bez slanja ili mijenjanja postojećih tajnih ključeva.\n'
npx --yes wrangler@4 deploy
printf 'Gotovo. Nastavnički ulaz: https://ucimo-pilot-49beda73.nikoemo.workers.dev/nastavnik.html\n'
