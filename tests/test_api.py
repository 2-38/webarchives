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
        ):
            with self.subTest(url=bad):
                self.assertEqual(do_save(bad), {"status": "error"})
        get.assert_not_called()
