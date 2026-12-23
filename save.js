const DNS_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const NUMERIC_LABEL_RE = /^(?:0x[0-9a-f]+|[0-9]+)$/;

function isPublicIPv4(a, b, c, d) {
    if (a === 192 && b === 0 && c === 0 && (d === 9 || d === 10)) return true;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    if (a === 198 && b === 51 && c === 100) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    return true;
}

function parseIPv6Hextets(ip) {
    if (ip.includes('%')) return null;
    const sides = ip.split('::');
    if (sides.length > 2) return null;
    const left = sides[0] ? sides[0].split(':') : [];
    const right = sides.length === 2 && sides[1] ? sides[1].split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (sides.length === 1 ? missing !== 0 : missing < 1) return null;
    const parts = sides.length === 2
        ? [...left, ...Array(missing).fill('0'), ...right]
        : left;
    const hextets = parts.map((part) => (/^[0-9a-f]{1,4}$/.test(part) ? parseInt(part, 16) : NaN));
    return hextets.some(Number.isNaN) ? null : hextets;
}

function isPublicIPv6(ip) {
    const h = parseIPv6Hextets(ip);
    if (!h) return false;
    if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0xffff) {
        return isPublicIPv4(h[6] >> 8, h[6] & 0xff, h[7] >> 8, h[7] & 0xff);
    }
    if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0 && h[6] === 0 && h[7] <= 1) {
        return false;
    }
    if (h[0] === 0x0064 && h[1] === 0xff9b && h[2] === 0x0001) return false;
    if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) return false;
    if (h[0] === 0x2001 && h[1] <= 0x01ff) {
        if (h[1] === 0x0001 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0 && h[6] === 0 && (h[7] === 1 || h[7] === 2)) return true;
        if (h[1] === 0x0003) return true;
        if (h[1] === 0x0004 && h[2] === 0x0112) return true;
        if (h[1] >= 0x0020 && h[1] <= 0x003f) return true;
        return false;
    }
    if (h[0] === 0x2001 && h[1] === 0x0db8) return false;
    if (h[0] === 0x2002) return false;
    if (h[0] === 0x3fff && h[1] <= 0x0fff) return false;
    if ((h[0] & 0xfe00) === 0xfc00) return false;
    if ((h[0] & 0xffc0) === 0xfe80) return false;
    if ((h[0] & 0xff00) === 0xff00) return false;
    return true;
}

function isPublicHost(hostname) {
    const raw = hostname.toLowerCase();
    const host = raw.endsWith('.') ? raw.slice(0, -1) : raw;
    if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
        return false;
    }
    if (host.startsWith('[') && host.endsWith(']')) {
        return isPublicIPv6(host.slice(1, -1));
    }
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
        const [a, b, c, d] = host.split('.').map(Number);
        return isPublicIPv4(a, b, c, d);
    }
    if (host.length > 253 || !host.includes('.')) return false;
    const labels = host.split('.');
    if (labels.some((label) => !DNS_LABEL_RE.test(label))) return false;
    if (labels.every((label) => NUMERIC_LABEL_RE.test(label))) return false;
    return true;
}

function withDefaultScheme(value) {
    const text = value.trim();
    // Keep anything that already has a scheme (https://, file:, mailto:) or is scheme-relative as typed.
    // "http:" and "https:" always count as schemes (even "https:1.1.1.1"); "host:8080" is a host and port, not a scheme, so it still gets https://.
    if (!text || text.startsWith('/') || /^https?:/i.test(text) || /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text)) return value;
    return `https://${text}`;
}

function clickHandler() {
    const button = document.getElementById('save-btn');
    if (button.disabled) return;
    const status = document.getElementById('status');
    const endpoint = new URL('https://quick-webarchive.kan.run/save');
    let target;
    try {
        target = new URL(withDefaultScheme(document.getElementById('url').value));
    } catch {
        status.textContent = 'URLを確認してください。';
        return;
    }
    if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) {
        status.textContent = 'ユーザー名やパスワードを含まないHTTPまたはHTTPSのURLを入力してください。';
        return;
    }
    if (target.port === '0' || !isPublicHost(target.hostname)) {
        status.textContent = '公開されているHTTPまたはHTTPSのURLを入力してください。';
        return;
    }
    target.hash = '';
    endpoint.searchParams.set('url', target.href);

    button.disabled = true;
    status.textContent = '保存を依頼しています。';
    function finish(success) {
        button.disabled = false;
        status.textContent = success
            ? '保存の依頼を受け付けました。'
            : '保存を依頼できませんでした。もう一度お試しください。';
    }
    try {
        const req = new XMLHttpRequest();
        req.open('GET', endpoint.href, true);
        req.responseType = 'json';
        req.timeout = 35000;
        req.onload = () => finish(req.status >= 200 && req.status < 300 && req.response?.status === 'success');
        req.onerror = req.ontimeout = req.onabort = () => finish(false);
        req.send();
    } catch {
        finish(false);
    }
}

document.addEventListener('DOMContentLoaded', function() {
    document.getElementById('url').addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.isComposing && !event.repeat) clickHandler();
    });
    document.getElementById('save-btn').addEventListener('click', clickHandler);
});
