#!/usr/bin/env python3
"""Discover Markdown books and upsert their metadata to Supabase."""
import json, os, re, sys, unicodedata
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
EXCLUDED_DIRS = {".git", ".github", "supabase", "node_modules", "vendor", "dist"}
EXCLUDED_FILES = {"README.md", "CHANGELOG.md", "CONTRIBUTING.md", "LICENSE.md"}

def slugify(value):
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii").lower()
    return re.sub(r"[^a-z0-9]+", "-", value).strip("-") or "book"

def clean(value):
    if value is None: return None
    value = re.sub(r"[*_]", "", str(value))
    return re.sub(r"\s+", " ", value).strip() or None

def parse_frontmatter(text):
    match = re.match(r"^---\s*\n(.*?)\n---\s*\n?", text, re.S)
    if not match: return {}, text
    import yaml
    data = yaml.safe_load(match.group(1)) or {}
    return (data if isinstance(data, dict) else {}), text[match.end():]

def metadata_for(path):
    raw = path.read_text(encoding="utf-8-sig", errors="replace")
    meta, body = parse_frontmatter(raw)
    lines = [line.strip() for line in body.splitlines() if line.strip()]
    title = clean(meta.get("title"))
    # OCR book packages use book.md; their containing folder identifies the book.
    book_name = path.parent.name if path.stem.lower() == "book" else path.stem
    author = clean(meta.get("author"))
    bold = [clean(re.sub(r"^\*\*(.*?)\*\*$", r"\1", x)) for x in lines[:12] if re.match(r"^\*\*.+\*\*$", x)]
    if not author:
        author = bold[0] if bold else "Автор не указан"
    if not title and len(bold) > 1:
        title = bold[1]
    if not title:
        heading = next((re.sub(r"^#{1,2}\s*", "", x) for x in lines if re.match(r"^#{1,2}\s+", x)), None)
        title = clean(heading) or re.sub(r"[_-]+", " ", book_name).strip()
    year = meta.get("year")
    if year is None:
        match = re.search(r"\b(1[5-9]\d{2}|20\d{2})\b", "\n".join(lines[:30]))
        year = int(match.group(1)) if match else None
    description = clean(meta.get("description"))
    if not description:
        for line in lines:
            if line.startswith("#") or line.startswith("[") or line.startswith("**"): continue
            if len(line) > 70:
                description = clean(line)[:320]
                break
    return {
        "id": clean(meta.get("id")) or slugify(book_name),
        "title": title,
        "author": author,
        "description": description or "Текст для вдумчивого чтения.",
        "year": int(year) if year else None,
        "language": clean(meta.get("language")) or "ru",
        "category": clean(meta.get("category")) or "Книга",
        "file_path": path.relative_to(ROOT).as_posix(),
        "is_published": str(meta.get("published", "true")).lower() not in {"false", "no", "0"},
        "sort_order": int(meta.get("sort_order", 100)),
    }

def main():
    if not SUPABASE_URL or not SUPABASE_KEY:
        print("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY", file=sys.stderr)
        return 2
    # Only files inside books/ are treated as books. Site documentation stays out of the catalogue.
    books_dir = ROOT / "books"
    paths = sorted(books_dir.rglob("*.md")) if books_dir.exists() else []
    paths = [path for path in paths if not any(part in EXCLUDED_DIRS for part in path.relative_to(ROOT).parts)]
    books = [metadata_for(path) for path in sorted(paths)]
    if not books:
        print("No Markdown books found.")
        return 0
    payload = json.dumps(books, ensure_ascii=False).encode("utf-8")
    request = Request(SUPABASE_URL + "/rest/v1/books?on_conflict=id", data=payload, method="POST", headers={
        "apikey": SUPABASE_KEY, "Authorization": "Bearer " + SUPABASE_KEY,
        "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=representation"
    })
    try:
        with urlopen(request, timeout=30) as response:
            result = response.read().decode("utf-8")
            # Keep legacy accidental entries hidden; they must not reappear on later syncs.
            for legacy_id in ("readme", "book"):
                hide_legacy = Request(SUPABASE_URL + "/rest/v1/books?id=eq." + legacy_id,
                    data=json.dumps({"is_published": False}).encode("utf-8"), method="PATCH", headers={
                        "apikey": SUPABASE_KEY, "Authorization": "Bearer " + SUPABASE_KEY,
                        "Content-Type": "application/json", "Prefer": "return=minimal"
                    })
                with urlopen(hide_legacy, timeout=30):
                    pass
            print("Supabase catalogue sync completed.")
            for book in books: print(" - " + book["title"] + " [" + book["file_path"] + "]")
            print("Rows returned:", len(json.loads(result)) if result else 0)
    except HTTPError as exc:
        print("Supabase API error:", exc.code, exc.read().decode("utf-8", errors="replace"), file=sys.stderr)
        return 1
    except URLError as exc:
        print("Network error:", exc, file=sys.stderr)
        return 1
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
