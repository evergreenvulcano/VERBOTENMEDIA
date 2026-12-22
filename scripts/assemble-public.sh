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
# Verify editorial decisions independently of the copy filters. A missing
# original or a forbidden publication must fail before artifact upload.
check_publication_boundary() {
  local path part failed=0
  for path in \
    tidningen.html banketter.html static-pages/banketter static-pages/xprmnt-zn/banketter.md \
    README.md AGENTS.md .git .github archive content docs inbox modules _rebuild scripts
  do
    if [[ -e "$DEST/$path" || -L "$DEST/$path" ]]; then
      printf 'publication boundary: forbidden path: %s\n' "$path" >&2
      failed=1
    fi
  done

  for path in index.html forlagsdeckaren.html page.html; do
    if [[ ! -f "$DEST/$path" ]]; then
      printf 'publication boundary: required page missing: %s\n' "$path" >&2
      failed=1
    fi
  done

  for part in 1 2 3 4; do
    path="static-pages/writings/forlagsdeckaren-del-${part}.md"
    if [[ ! -f "$ROOT/$path" || ! -f "$DEST/$path" ]] || ! cmp -s "$ROOT/$path" "$DEST/$path"; then
      printf 'publication boundary: missing or changed original: %s\n' "$path" >&2
      failed=1
    fi
  done

  if (( failed )); then
    return 1
  fi
  printf 'publication boundary: required pages and four original parts verified; forbidden paths absent\n'
}

check_publication_boundary

python3 "$ROOT/scripts/check-public-links.py" "$DEST"
