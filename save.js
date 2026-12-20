function isPublicHost(hostname) {
    const raw = hostname.toLowerCase();
    const host = raw.endsWith('.') ? raw.slice(0, -1) : raw;
    if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
        return false;
    }
    if (host.startsWith('[') && host.endsWith(']')) {
        const ip = host.slice(1, -1);
        if (ip === '::' || ip === '::1' || ip.includes('%') || ip.startsWith('::ffff:')) return false;
        const first = parseInt(ip.split(':')[0] || '0', 16);
        if (Number.isNaN(first) || first === 0) return false;
        if ((first & 0xfe00) === 0xfc00) return false;
        if ((first & 0xffc0) === 0xfe80) return false;
        if ((first & 0xff00) === 0xff00) return false;
        if (first === 0x2001 && ip.startsWith('2001:db8:')) return false;
        return true;
    }
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
        const [a, b, c] = host.split('.').map(Number);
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
    if (!host.includes('.')) return false;
    return host.split('.').every(Boolean);
}

function clickHandler() {
    const button = document.getElementById('save-btn');
    if (button.disabled) return;
    const status = document.getElementById('status');
    const endpoint = new URL('https://quick-webarchive.kan.run/save');
    let target;
    try {
        target = new URL(document.getElementById('url').value);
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
