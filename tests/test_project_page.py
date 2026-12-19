import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin


ROOT = Path(__file__).resolve().parents[1]
PAGES = "https://example.org/webarchives/"


class ProjectPage(HTMLParser):
    def __init__(self, filename):
        super().__init__()
        self.og = {}
        self.images = []
        self.viewport = ""
        self.feed((ROOT / filename).read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "meta" and attributes.get("property", "").startswith("og:"):
            self.og[attributes["property"]] = attributes["content"]
        if tag == "img":
            self.images.append(attributes["src"])
        if tag == "meta" and attributes.get("name") == "viewport":
            self.viewport = attributes["content"]


class PageTests(unittest.TestCase):
    def test_banner_uses_the_repository_image_under_the_pages_subpath(self):
        banner = "img/quick-webarchive.png"
        page = ProjectPage("index.html")
        self.assertIn(PAGES + banner, [urljoin(PAGES, src) for src in page.images])
        self.assertTrue((ROOT / banner).is_file())
        self.assertIn(f"]({banner})", (ROOT / "README.md").read_text(encoding="utf-8"))

    def test_share_card_links_to_the_public_banner(self):
        og = ProjectPage("index.html").og
        root = "https://kandotrun.github.io/webarchives/"
        self.assertEqual(og["og:url"], root)
        self.assertEqual(og["og:image"], root + "img/quick-webarchive.png")
        self.assertEqual(og["og:title"], "Quick WebArchive")
        self.assertEqual(og["og:type"], "website")
        self.assertTrue(og["og:image:alt"])

    def test_pages_use_the_device_width(self):
        for name in ("index.html", "privacy-policy.html"):
            with self.subTest(page=name):
                self.assertIn("width=device-width", ProjectPage(name).viewport)
