const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

function popup(value) {
    const requests = [];
    class Request {
        open(method, address) { this.address = new URL(address); }
        send() { requests.push(this); }
    }
    const elements = {
        url: { value, addEventListener(type, fn) { this[type] = fn; } },
        status: { textContent: '' },
        'save-btn': { addEventListener(type, fn) { this[type] = fn; } },
    };
    const document = {
        addEventListener(type, fn) { if (type === 'DOMContentLoaded') fn(); },
        getElementById(id) { return elements[id]; },
        querySelector() { return elements['save-btn']; },
    };
    runInNewContext(readFileSync(join(__dirname, '../save.js'), 'utf8'), { document, XMLHttpRequest: Request, URL });
    const click = () => elements['save-btn'].click();
    click();
    return { requests, input: elements.url, click, button: elements['save-btn'], status: elements.status };
}

test('an address with its own query is one parameter, without the local fragment', () => {
    const url = 'https://example.org/a?q=a%2Bb&sort=recent&tag=one&tag=two';
    const { requests } = popup(url + '#local');
    assert.deepEqual([...requests[0].address.searchParams], [['url', url]]);
});

test('invalid, credentialed and non-HTTP addresses stay local', () => {
    for (const value of ['', 'not a url', 'file:///tmp/doc', 'https://user@example.org/']) {
        const { requests, status } = popup(value);
        assert.equal(requests.length, 0);
        assert.ok(status.textContent);
    }
});

test('repeated clicks while saving do not send a second request', () => {
    const { requests, click, button, status } = popup('https://example.org/');
    click();
    assert.equal(requests.length, 1);
    assert.equal(button.disabled, true);
    Object.assign(requests[0], { status: 200, response: { status: 'success' } }).onload();
    assert.equal(button.disabled, false);
    assert.match(status.textContent, /受け付け/);
});

test('HTTP, API, network and timeout failures let the user retry', () => {
    for (const [event, code, response] of [
        ['onload', 500, { status: 'success' }], ['onload', 200, { status: 'error' }],
        ['onload', 200, null], ['onerror'], ['ontimeout'],
    ]) {
        const { requests, click, button, status } = popup('https://example.org/');
        Object.assign(requests[0], { status: code, response })[event]();
        assert.match(status.textContent, /できません/);
        assert.equal(button.disabled, false);
        click();
        assert.equal(requests.length, 2);
    }
});

test('Enter retries from the labelled address field after editing, except during composition', () => {
    const { requests, input } = popup('');
    input.value = 'https://example.org/';
    input.keydown({ key: 'Enter', isComposing: true });
    input.keydown({ key: 'Tab' });
    input.keydown({ key: 'Enter', repeat: true });
    assert.equal(requests.length, 0);
    input.keydown({ key: 'Enter' });
    input.keydown({ key: 'Enter' });
    assert.equal(requests.length, 1);
    const html = readFileSync(join(__dirname, '../popup.html'), 'utf8');
    assert.match(html, /<label [^>]*for="url"/);
});

test('an aborted request can be retried with the edited address', () => {
    const { requests, input, click, button, status } = popup('https://example.org/first');
    requests[0].onabort();
    assert.equal(button.disabled, false);
    assert.match(status.textContent, /できません/);
    input.value = 'https://example.org/second';
    click();
    assert.equal(requests.length, 2);
    assert.equal(requests[1].address.searchParams.get('url'), input.value);
});

test('non-public hosts and port zero are rejected locally before calling the API', () => {
    for (const value of [
        'https://example.org:0/',
        'http://localhost:3000/',
        'http://app.localhost/',
        'http://foo.localhost。/',
        'http://printer.local/',
        'http://intranet/',
        'http://127.0.0.1/',
        'http://１２７.０.０.１/',
        'http://192.0.0.1/',
        'http://192.168.1.10/',
        'http://169.254.169.254/',
        'http://[::1]/',
        'http://[100::1]/',
        'http://[fe80::1]/',
        'http://[::ffff:127.0.0.1]/',
        'http://[::ffff:224.0.0.1]/',
        'https://example..org/',
        'https://-bad.example/',
        'https://bad_.example/',
    ]) {
        const { requests, status } = popup(value);
        assert.equal(requests.length, 0, value);
        assert.match(status.textContent, /公開/);
    }
    for (const value of [
        'https://example.org:8443/page',
        'https://93.184.216.34/page',
        'http://192.0.0.9/',
        'http://192.0.0.10/',
        'http://[::ffff:8.8.8.8]/',
        'https://[2606:2800:220:1:248:1893:25c8:1946]/page',
    ]) {
        const { requests } = popup(value);
        assert.equal(requests.length, 1, value);
        assert.equal(requests[0].address.searchParams.get('url'), new URL(value).href);
    }
    const idn = popup('https://日本語.jp/page');
    assert.equal(idn.requests.length, 1);
});

test('an address typed without a scheme is saved over https, and other malformed input stays local', () => {
    for (const [value, expected] of [
        ['example.org', 'https://example.org/'],
        ['  example.org/a/b?q=1#local ', 'https://example.org/a/b?q=1'],
        ['example.org:8443/page', 'https://example.org:8443/page'],
        ['https:93.184.216.34', 'https://93.184.216.34/'],
        ['HTTP:93.184.216.34/x', 'http://93.184.216.34/x'],
    ]) {
        const { requests } = popup(value);
        assert.equal(requests.length, 1, value);
        assert.equal(requests[0].address.searchParams.get('url'), expected);
    }
    for (const value of ['localhost:3000', 'intranet', '192.168.1.10/admin', '//example.org/', 'javascript:alert(1)', 'mailto:a@example.org', 'ftp://example.org/']) {
        const { requests, status } = popup(value);
        assert.equal(requests.length, 0, value);
        assert.ok(status.textContent, value);
    }
});
