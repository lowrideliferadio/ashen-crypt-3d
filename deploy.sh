#!/usr/bin/env bash
# Build and publish dist/ to the gh-pages branch of lowrideliferadio/ashen-crypt-3d.
# Needs explicit approval first: it creates a PUBLIC repo and publishes the game assets.
set -euo pipefail
cd "$(dirname "$0")"
npx vite build
gh repo view lowrideliferadio/ashen-crypt-3d >/dev/null 2>&1 || gh repo create lowrideliferadio/ashen-crypt-3d --public --source . --remote origin --description "Ashen Crypt 3D: Three.js isometric ARPG slice"
git push -u origin main
rm -rf /tmp/ashen-pages && cp -r dist /tmp/ashen-pages && touch /tmp/ashen-pages/.nojekyll
cd /tmp/ashen-pages && git init -q -b gh-pages && git add -A && git -c user.name=lowrideliferadio -c user.email=lowrideliferadio@users.noreply.github.com commit -qm "Deploy" \
  && git push -f "https://github.com/lowrideliferadio/ashen-crypt-3d.git" gh-pages
gh api -X POST repos/lowrideliferadio/ashen-crypt-3d/pages -f "source[branch]=gh-pages" -f "source[path]=/" 2>/dev/null || true
echo "https://lowrideliferadio.github.io/ashen-crypt-3d/"
