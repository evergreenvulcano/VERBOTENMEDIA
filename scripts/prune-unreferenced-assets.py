#!/usr/bin/env python3
"""Drop public/assets files that no public HTML, MD, CSS, JS, JSON or SVG names."""

import sys
from pathlib import Path

TEXT_SUFFIXES = {".html", ".md", ".css", ".js", ".json", ".svg"}


def load_blob(public: Path) -> str:
    parts = []
    for path in public.rglob("*"):
        if not path.is_file():
            continue
        if path.suffix.lower() not in TEXT_SUFFIXES:
            continue
        if "assets" in path.relative_to(public).parts and path.suffix.lower() not in {".svg", ".css", ".js", ".json", ".md"}:
            continue
        try:
            parts.append(path.read_text(encoding="utf-8", errors="ignore"))
        except OSError:
            continue
    return "\n".join(parts)


def main() -> int:
    public = Path(sys.argv[1]).resolve()
    assets = public / "assets"
    if not assets.is_dir():
        print("no assets directory")
        return 0

    blob = load_blob(public)
    removed = []
    for path in sorted(assets.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(public).as_posix()
        name = path.name
        if rel in blob or name in blob:
            continue
        # The reader asks for the 800 px sibling of a referenced WebP.
        if name.endswith("-800.webp"):
            full = name[: -len("-800.webp")] + ".webp"
            if full in blob or full.replace(".webp", ".png") in blob:
                continue
        removed.append(rel)
        path.unlink()

    # Drop directories that the prune emptied.
    for path in sorted(assets.rglob("*"), reverse=True):
        if path.is_dir() and not any(path.iterdir()):
            path.rmdir()

    print(f"unreferenced assets omitted from public/: {len(removed)}")
    for rel in removed:
        print(f"  {rel}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
