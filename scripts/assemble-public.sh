#!/usr/bin/env bash
# Assemble the house that GitHub Pages serves.
# Everything not on the whitelist stays in the repo and off the domain.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="${1:-$ROOT/public}"

EXCLUDED_HTML=(
  tidningen.html
  banketter.html
  events.html
  shortstory-vm-1.html
  shortstory-vm-2.html
  shortstory-vm-3.html
  shortstory-vm-4.html
  shortstory-vm-5.html
  shortstory-vm-6.html
  article.html
  associated-projects.html
  lectures-workshops.html
  praktikanten.html
  writings.html
  verboten-media.html
  underhallningsmode.html
  statusgeologi.html
  experimental-sandbox.html
  capsules.html
  kretslexikon.html
  about.html
  contact.html
  martin.html
)

rm -rf "$DEST"
mkdir -p "$DEST"

is_excluded() {
  local base="$1"
  local item
  for item in "${EXCLUDED_HTML[@]}"; do
    if [[ "$base" == "$item" ]]; then
      return 0
    fi
  done
  return 1
}

shopt -s nullglob
for html in "$ROOT"/*.html; do
  base="$(basename "$html")"
  if is_excluded "$base"; then
    continue
  fi
  cp "$html" "$DEST/$base"
done

copy_tree() {
  local src="$1"
  local name="$2"
  if [[ -d "$src" ]]; then
    mkdir -p "$DEST/$name"
    # archive/ inside static-pages is historical residue, not a public room.
    # Keep source, editorial, and repository documentation out of visitor paths.
    rsync -a \
      --exclude 'archive' --exclude 'archive/**' \
      --exclude 'README.md' \
      --exclude 'templates/***' \
      --exclude 'writings/INDEX.md' \
      --exclude 'writings/PARKED.md' \
      --exclude '/banketter/***' \
      --exclude '/xprmnt-zn/banketter.md' \
      --exclude 'xprmnt-zn/SLUICE_REGISTER_TEMPLATE.md' \
      --exclude '/xprmnt-zn/ehm-levels-virusprosa/***' \
      --exclude '/xprmnt-zn/prf-srg/***' \
      --exclude 'writings/klangbotten-snippets.md' \
      --exclude 'writings/lex-funkonaturalism.md' \
      --exclude 'writings/shortstory-vm-1.md' \
      --exclude 'experimental-sandbox/forlagsdeckaren-associated-projects-lank-capsule.md' \
      --exclude 'experimental-sandbox/forlagsdeckaren-associated-projects-norrotiv-capsule.md' \
      --exclude 'experimental-sandbox/forlagsdeckaren-lectures-workshops-collaborative-creativity-in-technical-environments-capsule.md' \
      --exclude 'experimental-sandbox/forlagsdeckaren-lectures-workshops-cultural-memory-and-the-digital-archive-capsule.md' \
      --exclude 'experimental-sandbox/forlagsdeckaren-lectures-workshops-independent-cultural-infrastructure-capsule.md' \
      --exclude 'experimental-sandbox/forlagsdeckaren-lectures-workshops-living-in-the-feed-capsule.md' \
      --exclude 'experimental-sandbox/forlagsdeckaren-lectures-workshops-reading-the-interface-capsule.md' \
      --exclude 'experimental-sandbox/forlagsdeckaren-lectures-workshops-technology-culture-and-youth-capsule.md' \
      --exclude 'experimental-sandbox/forlagsdeckaren-lectures-workshops-the-aesthetics-of-now-capsule.md' \
      --exclude 'experimental-sandbox/forlagsdeckaren-lectures-workshops-writing-against-the-template-capsule.md' \
      "$src"/ "$DEST/$name"/
  fi
}

copy_tree "$ROOT/css" css
copy_tree "$ROOT/js" js
copy_tree "$ROOT/assets" assets
copy_tree "$ROOT/static-pages" static-pages
copy_tree "$ROOT/research-specimens" research-specimens
if [[ -f "$ROOT/CNAME" ]]; then
  cp "$ROOT/CNAME" "$DEST/CNAME"
fi
if [[ -f "$ROOT/.nojekyll" ]]; then
  cp "$ROOT/.nojekyll" "$DEST/.nojekyll"
fi

python3 "$ROOT/scripts/prune-unreferenced-assets.py" "$DEST"
python3 "$ROOT/scripts/check-public-links.py" "$DEST"
