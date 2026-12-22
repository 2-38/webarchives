import ipaddress
import re
from urllib.parse import urlsplit, urlunsplit

from fastapi import FastAPI
import requests

# Setup
app = FastAPI()
webarchive = "https://web.archive.org/"
_DNS_LABEL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
_NUMERIC_LABEL_RE = re.compile(r"^(?:0x[0-9a-f]+|[0-9]+)$")
# Setup end


def _is_public_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if ip.version == 6 and ip.ipv4_mapped is not None:
        return ip.ipv4_mapped.is_global and not ip.ipv4_mapped.is_multicast
    return ip.is_global and not ip.is_multicast


def _is_public_host(hostname: str) -> bool:
    raw = hostname.lower()
    if not raw or "%" in raw:
        return False
    if ":" in raw:
        try:
            return _is_public_ip(ipaddress.ip_address(raw))
        except ValueError:
            return False
    try:
        # Normalize Unicode/fullwidth hosts for validation only; preserve returned URL.
        ascii_host = raw.encode("idna").decode("ascii").lower()
    except UnicodeError:
        return False
    host = ascii_host[:-1] if ascii_host.endswith(".") else ascii_host
    if not host or host == "localhost" or host.endswith((".localhost", ".local")):
        return False
    try:
        return _is_public_ip(ipaddress.ip_address(host))
    except ValueError:
        pass
    if len(host) > 253 or "." not in host:
        return False
    labels = host.split(".")
    if any(not _DNS_LABEL_RE.match(label) for label in labels):
        return False
    if all(_NUMERIC_LABEL_RE.match(label) for label in labels):
        return False
    return True


def _is_single_dot(segment: str) -> bool:
    return segment.lower() in (".", "%2e")


def _is_double_dot(segment: str) -> bool:
    return segment.lower() in ("..", ".%2e", "%2e.", "%2e%2e")


def _normalize_path(path: str) -> str:
    if not path:
        return ""
    segments = path.split("/")
    leading_slash = path.startswith("/")
    trailing_slash = path.endswith("/")
    output: list[str] = []
    start = 1 if leading_slash else 0
    for index in range(start, len(segments)):
        segment = segments[index]
        is_last = index == len(segments) - 1
        if _is_single_dot(segment):
            if is_last:
                trailing_slash = True
            continue
        if _is_double_dot(segment):
            if output:
                output.pop()
            if is_last:
                trailing_slash = True
            continue
        if is_last and segment == "":
            trailing_slash = True
            continue
        output.append(segment)
    prefix = "/" if leading_slash else ""
    joined = "/".join(output)
    if trailing_slash and (output or not leading_slash):
        return f"{prefix}{joined}/"
    return f"{prefix}{joined}"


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
    normalized_path = _normalize_path(parts.path)
    return urlunsplit((parts.scheme, parts.netloc, normalized_path, parts.query, ""))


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
