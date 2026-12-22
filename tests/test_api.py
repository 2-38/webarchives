import unittest
from unittest.mock import patch

import requests

from api.app import do_save


class SaveTests(unittest.TestCase):
    url = "https://example.org/?one=1&two=2"

    @patch("requests.Session.get")
    def test_archive_uses_https_and_a_timeout(self, get):
        get.return_value.text = "accepted"
        result = do_save(self.url)
        self.assertEqual(result, {"status": "success", "url": self.url, "answer": "accepted"})
        self.assertEqual(get.call_args.args[0], "https://web.archive.org/save/" + self.url)
        self.assertTrue(get.call_args.kwargs["timeout"])

    @patch("requests.Session.get")
    def test_upstream_error_is_not_success(self, get):
        get.return_value.raise_for_status.side_effect = requests.HTTPError()
        self.assertEqual(do_save(self.url), {"status": "error"})

    @patch("builtins.print")
    @patch("requests.Session.get", side_effect=requests.Timeout)
    def test_a_timeout_does_not_log_the_address(self, get, output):
        self.assertEqual(do_save(self.url), {"status": "error"})
        output.assert_not_called()

    @patch("requests.Session.get")
    def test_strips_fragment_before_archiving(self, get):
        get.return_value.text = "accepted"
        result = do_save(self.url + "#section")
        self.assertEqual(result, {"status": "success", "url": self.url, "answer": "accepted"})
        self.assertEqual(get.call_args.args[0], "https://web.archive.org/save/" + self.url)

    @patch("requests.Session.get")
    def test_rejects_invalid_non_http_and_credentialed_urls_without_upstream_request(self, get):
        for bad in (
            "",
            "   ",
            "../admin",
            "https://example.org:abc/",
            "https://example.org:65536/",
            "javascript:alert(1)",
            "file:///etc/passwd",
            "https://user:pass@example.org/",
            " https://example.org/ ",
            "\r\nhttps://example.org/\r\n",
            "https://example.org/a b",
            "https://example.org/\r\nX-Injected: 1",
            "https://example.org:0/",
            "https://example.org:00/",
            "https://example.org:/",
            "http://localhost/",
            "http://localhost./",
            "http://app.localhost/",
            "http://printer.local/",
            "http://intranet/",
            "http://127.0.0.1/",
            "http://0.0.0.0/",
            "http://10.0.0.1/",
            "http://172.16.0.1/",
            "http://192.168.1.1/",
            "http://169.254.169.254/latest/meta-data/",
            "http://100.64.0.1/",
            "http://224.0.0.1/",
            "http://0177.0.0.1/",
            "http://0x7f000001/",
            "http://１２７.０.０.１/",
            "http://foo.localhost。/",
            "http://192.0.0.1/",
            "http://[::1]/",
            "http://[100::1]/",
            "http://[fc00::1]/",
            "http://[fe80::1]/",
            "http://[::ffff:127.0.0.1]/",
            "http://[::ffff:224.0.0.1]/",
            "https://example..org/",
            "https://-bad.example/",
            "https://bad-.example/",
            "https://bad_.example/",
        ):
            with self.subTest(url=bad):
                self.assertEqual(do_save(bad), {"status": "error"})
        get.assert_not_called()

    @patch("requests.Session.get")
    def test_accepts_public_ips_and_explicit_ports(self, get):
        get.return_value.text = "accepted"
        for ok_url in (
            "https://example.org:8443/page",
            "https://日本語.jp/page",
            "https://93.184.216.34/page",
            "http://192.0.0.9/",
            "http://192.0.0.10/",
            "http://[::ffff:8.8.8.8]/",
            "https://[2606:2800:220:1:248:1893:25c8:1946]/page",
        ):
            with self.subTest(url=ok_url):
                result = do_save(ok_url)
                self.assertEqual(result["status"], "success")
                self.assertEqual(result["url"], ok_url)

    @patch("requests.Session.get")
    def test_normalizes_dot_segments_to_prevent_wayback_path_traversal(self, get):
        get.return_value.text = "accepted"
        cases = (
            ("https://example.org/../../../../account", "https://example.org/account"),
            ("https://example.org/a/../../admin", "https://example.org/admin"),
            ("https://example.org/a/b/../c/./d?x=1", "https://example.org/a/c/d?x=1"),
            ("https://example.org/a/b/..", "https://example.org/a/"),
            ("https://example.org/a/b/.", "https://example.org/a/b/"),
            ("https://example.org/..", "https://example.org/"),
            ("https://example.org/a/%2e%2e/%2e%2e/admin", "https://example.org/admin"),
            ("https://example.org/a/%2E/%2e%2E/b/", "https://example.org/b/"),
        )
        for raw_url, expected_target in cases:
            with self.subTest(url=raw_url):
                result = do_save(raw_url)
                self.assertEqual(result["status"], "success")
                self.assertEqual(result["url"], expected_target)
                upstream_url = get.call_args.args[0]
                self.assertEqual(upstream_url, f"https://web.archive.org/save/{expected_target}")
                prepared = requests.Request("GET", upstream_url).prepare().url
                self.assertEqual(prepared, upstream_url)
