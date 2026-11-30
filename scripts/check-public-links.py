#!/usr/bin/env python3
"""Fail if public/ contains a broken internal link."""

import re
import sys
from pathlib import Path
from urllib.parse import unquote, urlparse

SKIP_PREFIXES = ("http://", "https://", "mailto:", "tel:", "javascript:", "data:", "//")
SCAN_SUFFIXES = {".html", ".md", ".css", ".js", ".svg"}

HREF_RE = re.compile(r"""(?:href|src)\s*=\s*['"]([^'"]+)['"]""", re.I)
SRCSET_RE = re.compile(r"""srcset\s*=\s*['"]([^'"]+)['"]""", re.I)
CSS_URL_RE = re.compile(r"""url\(\s*['"]?([^'")]+)['"]?\s*\)""", re.I)
MD_LINK_RE = re.compile(r"""\[[^\]]*\]\(([^)\s]+)(?:\s+['"][^'"]*['"])?\)""")


def is_external(url: str) -> bool:
    value = url.strip()
    lower = value.lower()
    if not value or value.startswith("#"):
        return True
    return lower.startswith(SKIP_PREFIXES)


def candidates(text: str, suffix: str):
    found = []
    if suffix in {".html", ".svg", ".md"}:
        found.extend(HREF_RE.findall(text))
        for srcset in SRCSET_RE.findall(text):
            for part in srcset.split(","):
                bit = part.strip().split()
                if bit:
                    found.append(bit[0])
    if suffix == ".css":
        found.extend(CSS_URL_RE.findall(text))
    if suffix == ".md":
        found.extend(MD_LINK_RE.findall(text))
    if suffix == ".js":
        # JS builds URLs at runtime from the HTML page. Only flag literals
        # that are themselves relative or root paths.
        for match in re.findall(r"""['"]((?:/|\.\./|\./)[^'"]+)['"]""", text):
            found.append(match)
    return found


def resolve(page: Path, public: Path, raw: str):
    url = raw.strip().strip("<>")
    if is_external(url):
        return None
    parsed = urlparse(url)
    path = unquote(parsed.path)
    if not path:
        return None
    if path.startswith("/"):
        target = (public / path.lstrip("/")).resolve()
    else:
        target = (page.parent / path).resolve()
    try:
        target.relative_to(public)
    except ValueError:
        return ("escapes public/", raw)
    if parsed.query:
        # page.html?path=static-pages/foo.md
        from urllib.parse import parse_qs
        query = parse_qs(parsed.query)
        if "path" in query and page.name == "page.html" or "path" in query:
            md = unquote(query["path"][0]).lstrip("/")
            md_target = (public / md).resolve()
            try:
                md_target.relative_to(public)
            except ValueError:
                return ("escapes public/", raw)
            if not md_target.is_file():
                return ("missing", raw)
    if target.is_file() or (target.is_dir() and (target / "index.html").is_file()):
        return None
    # A directory link without index is broken for this static site.
    if target.is_dir():
        return ("missing", raw)
    return ("missing", raw)


def main() -> int:
    public = Path(sys.argv[1]).resolve()
    broken = []
    for page in sorted(public.rglob("*")):
        if not page.is_file() or page.suffix.lower() not in SCAN_SUFFIXES:
            continue
        # Asset SVGs are images; their internal refs are rare. Still scan.
        text = page.read_text(encoding="utf-8", errors="ignore")
        for raw in candidates(text, page.suffix.lower()):
            problem = resolve(page, public, raw)
            if problem:
                kind, link = problem
                rel = page.relative_to(public).as_posix()
                broken.append((rel, kind, link))

    if not broken:
        print("link check: no broken internal links")
        return 0

    print(f"link check: {len(broken)} broken internal links")
    for rel, kind, link in broken:
        print(f"  {kind}\t{rel}\t{link}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
