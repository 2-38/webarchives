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
