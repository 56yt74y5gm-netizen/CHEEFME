#!/bin/bash
# Assemble le site dans docs/ : copie les fichiers et intègre recettes.json dans index.html
set -e
cd "$(dirname "$0")"
V=$(date +%Y%m%d%H%M)
mkdir -p docs/icons
cp src/manifest.webmanifest docs/
cp -r src/lib docs/
cp -r src/fonts docs/
cp recettes.json docs/recettes.json
cp src/recettes-perso.js src/aliments.json docs/
sed "s/__VERSION__/$V/" src/sw.js > docs/sw.js
python3 - <<'PY'
import json
html=open('src/index.html',encoding='utf-8').read()
rec=json.dumps(json.load(open('recettes.json',encoding='utf-8')),ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
open('docs/index.html','w',encoding='utf-8').write(html.replace('/*RECETTES*/',rec))
PY
touch docs/.nojekyll
echo "Construit : version $V"
