"""Check links, fragment targets and images in the built Pages site."""
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.parse import quote, unquote, urljoin, urlsplit


def srcset_urls(value):
    # A comma within an image URL (including a data URL) belongs to that URL.
    candidates = re.compile(r"[^\s,][^\s]*")
    position = 0
    while match := candidates.search(value, position):
        url = match.group()
        yield url.rstrip(",")
        if url.endswith(","):
            position = match.end()
        else:
            separator = value.find(",", match.end())
            if separator < 0:
                break
            position = separator + 1


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.anchors = set()
        self.references = set()
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        anchor = attrs.get("id") or (tag == "a" and attrs.get("name"))
        if anchor:
            self.anchors.add(anchor)
        if tag == "a" and attrs.get("href"):
            self.references.add(attrs["href"])
        if tag == "img" and attrs.get("src"):
            self.references.add(attrs["src"])
        if tag in ("img", "source") and attrs.get("srcset"):
            self.references.update(srcset_urls(attrs["srcset"]))


def check_site(root, site_url):
    site = urlsplit(site_url)
    pages = {path: Page(path) for path in root.rglob("*.html")}
    if root / "index.html" not in pages:
        sys.exit(f"找不到构建首页：{root / 'index.html'}")
    errors = defaultdict(list)
    for path, page in pages.items():
        relative = path.relative_to(root).as_posix()
        page_url = urljoin(site_url, quote(relative))
        for ref in sorted(page.references):
            link = urlsplit(urljoin(page_url, ref))
            if link.scheme not in ("http", "https") or link.netloc != site.netloc:
                continue
            url_path = unquote(link.path)
            if not url_path.startswith(site.path):
                errors[f"超出站点路径：{url_path}"].append(relative)
                continue
            target = (root / url_path[len(site.path):]).resolve()
            if target.is_dir():
                target = target / "index.html"
            if not target.is_relative_to(root) or not target.is_file():
                errors[f"目标不存在：{url_path}"].append(relative)
            elif target in pages and link.fragment:
                anchor = unquote(link.fragment).partition(":~:text=")[0]
                if anchor and anchor not in pages[target].anchors:
                    errors[f"锚点不存在：{url_path}#{anchor}"].append(relative)
    for error, sources in sorted(errors.items()):
        print(f"{error}  ←  {sources[0]}（共 {len(sources)} 处）", file=sys.stderr)
    if errors:
        sys.exit(1)
    print(f"已检查 {len(pages)} 个 HTML 页面的站内链接、锚点和图片。")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("用法：python3 scripts/check-site.py 构建目录 站点根URL")
    check_site(Path(sys.argv[1]).resolve(), sys.argv[2].rstrip("/") + "/")
