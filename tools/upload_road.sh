#!/bin/sh
# Copies the road files of a verified wide-mobile package to City storage. Shows the plan unless --go is given.
# Needs `az login` with Storage Blob Data Contributor on the cogs container. Files already there are skipped, so a stopped upload can be run again.
set -eu
cd "$(dirname "$0")/.."
base=$(sed -n 's/^"files": "\(.*\)",$/\1/p' tools/road.json)
folder=${base#https://your-account.blob.core.windows.net/cogs/}
case "$folder" in millcreek-canyon/[0-9]*/) ;; *) echo "Unexpected folder: $base" >&2; exit 1;; esac
node -e '
const fs=require("fs"),c=require("crypto"),{road}=JSON.parse(fs.readFileSync("tools/road.json")),dir=".lidar/wide-mobile/corridor/"
const same=JSON.stringify(fs.readdirSync(dir).sort())===JSON.stringify(Object.keys(road).sort())
if(!same||Object.entries(road).some(([f,[,h]])=>c.createHash("sha256").update(fs.readFileSync(dir+f)).digest("hex")!==h)){console.error("The local files do not match tools/road.json");process.exit(1)}
console.log(Object.keys(road).length+" files match tools/road.json")'
echo "Destination: $base"
[ "${1:-}" = "--go" ] || { echo "Nothing uploaded. Run again with --go."; exit 0; }
todo=$(mktemp -d)
trap 'rm -rf "$todo"' EXIT
az storage blob list --auth-mode login --account-name your-account --container-name cogs \
  --prefix "$folder" --num-results '*' --query '[].name' --output tsv > "$todo.list"
for f in .lidar/wide-mobile/corridor/*; do
  grep -qxF "$folder${f##*/}" "$todo.list" || ln "$f" "$todo/"
done
rm "$todo.list"
echo "$(ls "$todo" | wc -l | tr -d ' ') files to upload"
[ -z "$(ls "$todo")" ] || az storage blob upload-batch --auth-mode login --account-name your-account \
  --destination cogs --destination-path "${folder%/}" --source "$todo" \
  --content-type application/octet-stream --content-cache-control "public, max-age=31536000, immutable" --output none
node tests/live.mjs --road --full
