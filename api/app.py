from urllib.parse import urlsplit, urlunsplit

from fastapi import FastAPI
import requests

# Setup
app = FastAPI()
webarchive = "https://web.archive.org/"
# Setup end


def _normalize_archive_url(url: str) -> str | None:
    if not isinstance(url, str):
        return None
    if not url or any(ord(ch) <= 0x20 or ord(ch) == 0x7F for ch in url):
        return None
    try:
        parts = urlsplit(url)
        # urllib validates numeric syntax and range only when port is read.
        _ = parts.port
    except ValueError:
        return None
    if parts.scheme.lower() not in ("http", "https"):
        return None
    if not parts.hostname or parts.username is not None or parts.password is not None:
        return None
    return urlunsplit((parts.scheme, parts.netloc, parts.path, parts.query, ""))


# api system
@app.get("/save")
def do_save(url: str):
    target = _normalize_archive_url(url)
    if target is None:
        return {"status": "error"}
    try:
        with requests.Session() as session:
            req = session.get(f"{webarchive}save/{target}", timeout=(5, 25))
            req.raise_for_status()
            return {"status": "success", "url": target, "answer": req.text}
    except requests.RequestException:
        return {"status": "error"}

# api system end
