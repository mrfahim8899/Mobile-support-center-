#!/usr/bin/env python3
"""Validate public SEO metadata, JSON-LD, robots.txt, and sitemap without dependencies."""
from html.parser import HTMLParser
from pathlib import Path
import json
import sys
import xml.etree.ElementTree as ET

BASE = "https://mrfahim8899.github.io/Mobile-support-center-/"
PAGES = {
    "homepage": ("admin-panel/mobile-support-centre.html", BASE, {"MobilePhoneStore"}),
    "store": ("admin-panel/store.html", BASE + "admin-panel/store.html", {"MobilePhoneStore"}),
    "app": ("admin-panel/app.html", BASE + "admin-panel/app.html", {"MobilePhoneStore", "SoftwareApplication"}),
}
EXPECTED_SITEMAP = {
    BASE,
    BASE + "admin-panel/store.html",
    BASE + "admin-panel/app.html",
}
errors = []


def check(condition, message):
    if not condition:
        errors.append(message)


class SEOParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.meta = {}
        self.links = {}
        self.jsonld = []
        self._in_jsonld = False
        self._jsonld_parts = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta":
            key = attrs.get("name") or attrs.get("property")
            if key:
                self.meta[key.lower()] = attrs.get("content", "").strip()
        elif tag == "link":
            rel = attrs.get("rel", "").lower().split()
            if "canonical" in rel:
                self.links["canonical"] = attrs.get("href", "").strip()
        elif tag == "script" and attrs.get("type", "").lower() == "application/ld+json":
            self._in_jsonld = True
            self._jsonld_parts = []

    def handle_data(self, data):
        if self._in_jsonld:
            self._jsonld_parts.append(data)

    def handle_endtag(self, tag):
        if tag == "script" and self._in_jsonld:
            raw = "".join(self._jsonld_parts).strip()
            try:
                self.jsonld.append(json.loads(raw))
            except (json.JSONDecodeError, TypeError) as exc:
                errors.append(f"Invalid JSON-LD in current page: {exc}")
            self._in_jsonld = False
            self._jsonld_parts = []


def walk_types(value):
    found = set()
    if isinstance(value, dict):
        item_type = value.get("@type")
        if isinstance(item_type, str):
            found.add(item_type)
        elif isinstance(item_type, list):
            found.update(item_type)
        for child in value.values():
            found.update(walk_types(child))
    elif isinstance(value, list):
        for child in value:
            found.update(walk_types(child))
    return found


business_ids = set()
for label, (path, canonical, required_types) in PAGES.items():
    source = Path(path)
    check(source.is_file(), f"{label}: missing file {path}")
    if not source.is_file():
        continue

    parser = SEOParser()
    parser.feed(source.read_text(encoding="utf-8"))
    parser.close()

    check(bool(parser.meta.get("description")), f"{label}: missing meta description")
    check(bool(parser.meta.get("robots")), f"{label}: missing robots directive")
    check("noindex" not in parser.meta.get("robots", "").lower(), f"{label}: public page is marked noindex")
    check(parser.links.get("canonical") == canonical, f"{label}: canonical URL must be {canonical}")
    check(bool(parser.meta.get("og:title")), f"{label}: missing Open Graph title")
    check(parser.meta.get("og:url") == canonical, f"{label}: og:url must match canonical URL")
    check(bool(parser.meta.get("og:image")), f"{label}: missing Open Graph image")
    check(parser.meta.get("twitter:card") in {"summary", "summary_large_image"}, f"{label}: missing/invalid Twitter card")
    check(bool(parser.jsonld), f"{label}: missing JSON-LD structured data")

    types = set()
    for item in parser.jsonld:
        types.update(walk_types(item))
        if isinstance(item, dict) and item.get("@type") == "MobilePhoneStore":
            business_ids.add(item.get("@id"))
            check(item.get("name") == "Mobile Support Centre", f"{label}: incorrect LocalBusiness name")
            check(bool(item.get("telephone")), f"{label}: LocalBusiness telephone missing")
            address = item.get("address", {})
            check(address.get("@type") == "PostalAddress", f"{label}: PostalAddress missing")
            check(address.get("addressCountry") == "BD", f"{label}: address country must be BD")
            check(address.get("addressLocality") == "Pekua", f"{label}: address locality must be Pekua")
        if isinstance(item, dict) and item.get("@type") == "SoftwareApplication":
            check(item.get("operatingSystem") == "Android", "app: SoftwareApplication operatingSystem must be Android")
            check(bool(item.get("downloadUrl", "").startswith("https://")), "app: SoftwareApplication downloadUrl must be HTTPS")
            check(bool(item.get("applicationCategory")), "app: SoftwareApplication category missing")
    check(required_types.issubset(types), f"{label}: required JSON-LD types missing: {sorted(required_types - types)}")

check(len(business_ids) == len(PAGES), "Each public page must identify its LocalBusiness entity with a non-empty @id")

sitemap_path = Path("sitemap.xml")
check(sitemap_path.is_file(), "Missing root sitemap.xml")
if sitemap_path.is_file():
    try:
        root = ET.parse(sitemap_path).getroot()
        ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
        locs = {node.text.strip() for node in root.findall(".//sm:loc", ns) if node.text}
        check(EXPECTED_SITEMAP.issubset(locs), "Sitemap is missing one or more public homepage/store/app URLs")
        check(not any("/admin-panel/" in url and url.endswith("/admin-panel/") for url in locs),
              "Admin login URL must not be listed in sitemap")
    except ET.ParseError as exc:
        errors.append(f"Invalid sitemap.xml: {exc}")

robots_path = Path("robots.txt")
check(robots_path.is_file(), "Missing root robots.txt")
if robots_path.is_file():
    robots = robots_path.read_text(encoding="utf-8")
    check(f"Sitemap: {BASE}sitemap.xml" in robots, "robots.txt must reference the root sitemap.xml")

# The admin login is intentionally excluded from indexing.
admin_login = Path("admin-panel/index.html")
if admin_login.is_file():
    admin_parser = SEOParser()
    admin_parser.feed(admin_login.read_text(encoding="utf-8"))
    check("noindex" in admin_parser.meta.get("robots", "").lower(),
          "Admin login page must retain its noindex directive")

if errors:
    print("SEO validation FAILED:")
    for error in errors:
        print(f" - {error}")
    sys.exit(1)

print("SEO validation PASSED: public metadata, canonical URLs, JSON-LD, sitemap, robots.txt, and admin noindex.")
