#!/usr/bin/env bash
# Build the site for GitHub Pages and push it to the gh-pages branch.
#   ./publish.sh --build-only DIR   build into DIR without pushing
#   ./publish.sh                    build and push
# Works on a temporary export of the last commit; the working tree is never changed.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
base=/commodity-explorer
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

git -C "$root" archive HEAD frontend data contract | tar -x -C "$tmp"
# The site is served from a subfolder, so the router needs to know its base path.
main="$tmp/frontend/src/main.tsx"
if ! grep -q basename "$main"; then
  sed -i 's|<BrowserRouter>|<BrowserRouter basename={import.meta.env.BASE_URL}>|' "$main"
  grep -q basename "$main" || { echo "could not set the router base path" >&2; exit 1; }
fi
cd "$tmp/frontend"
npm ci --no-audit --no-fund
npx tsc --noEmit
VITE_DATA_BASE=$base/data npx vite build --base="$base/"
cp dist/index.html dist/404.html   # lets links such as /pair/GOLD/SILVER open directly
touch dist/.nojekyll

if [[ ${1:-} == --build-only ]]; then
  mkdir -p "$2" && cp -r dist/. "$2"
  exit
fi
url=$(git -C "$root" remote get-url origin)
name=$(git -C "$root" log -1 --format=%an)
mail=$(git -C "$root" log -1 --format=%ae)
cd dist
git init -q -b gh-pages
git add -A
git -c user.name="$name" -c user.email="$mail" commit -q -m "site: $(git -C "$root" rev-parse --short HEAD)"
# gh-pages holds only the built site, so each publish replaces it.
git push -f "$url" gh-pages
