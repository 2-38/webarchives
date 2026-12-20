import ipaddress
import re
from urllib.parse import urlsplit, urlunsplit

from fastapi import FastAPI
import requests

# Setup
app = FastAPI()
webarchive = "https://web.archive.org/"
_NUMERIC_LABEL_RE = re.compile(r"^(?:0x[0-9a-f]+|[0-9]+)$")
# Setup end


def _is_public_host(hostname: str) -> bool:
    raw = hostname.lower()
    host = raw[:-1] if raw.endswith(".") else raw
    if not host or "%" in host or host == "localhost" or host.endswith((".localhost", ".local")):
        return False
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        if "." not in host:
            return False
        labels = host.split(".")
        if any(not label for label in labels):
            return False
        if all(_NUMERIC_LABEL_RE.match(label) for label in labels):
            return False
        return True
    return ip.is_global and not ip.is_multicast


def _normalize_archive_url(url: str) -> str | None:
    if not isinstance(url, str):
        return None
    if not url or any(ord(ch) <= 0x20 or ord(ch) == 0x7F for ch in url):
        return None
    try:
        parts = urlsplit(url)
        # urllib validates numeric syntax and range only when port is read.
        port = parts.port
    except ValueError:
        return None
    if parts.scheme.lower() not in ("http", "https"):
        return None
    if not parts.hostname or parts.username is not None or parts.password is not None:
        return None
    if port == 0 or parts.netloc.endswith(":"):
        return None
    if not _is_public_host(parts.hostname):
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
