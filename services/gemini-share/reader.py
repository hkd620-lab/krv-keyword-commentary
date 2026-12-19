"""Read public Gemini answers. Run this file to serve a USB loopback preview.

Run with Playwright and Chromium installed. In the staged preview only, set
geminiShareEndpoint in lib/gemini-share-config.js to "./api/gemini-share".
"""

import argparse
import json
import re
from collections import defaultdict
from functools import partial
from html.parser import HTMLParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import BoundedSemaphore
from urllib.parse import urlsplit
from urllib.error import URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

from playwright.sync_api import Error as BrowserError
from playwright.sync_api import sync_playwright


SHARE_PATHS = {
    "share.gemini.google": re.compile(r"/[A-Za-z0-9_-]{6,80}/?"),
    "gemini.google.com": re.compile(r"/share/[A-Za-z0-9_-]{6,80}/?"),
    "g.co": re.compile(r"/gemini/share/[A-Za-z0-9_-]{6,80}/?"),
}
ANSWER_SELECTOR = 'message-content .markdown-main-panel, [data-message-author-role="assistant"]'
GOOGLE_ASSETS = {
    "gemini.google.com", "www.gstatic.com", "ssl.gstatic.com", "www.google.com",
    "fonts.gstatic.com", "fonts.googleapis.com", "waa-pa.clients6.google.com",
}
BROWSER_SLOT = BoundedSemaphore()


def share_page(url):
    pattern = SHARE_PATHS.get(url.netloc.lower())
    return url.scheme == "https" and bool(pattern and pattern.fullmatch(url.path))


def valid_share_url(value):
    if not isinstance(value, str) or len(value) > 160:
        return False
    try:
        url = urlsplit(value)
    except ValueError:
        return False
    return share_page(url) and not url.query and not url.fragment


class PublicRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, message, headers, new_url):
        if not share_page(urlsplit(new_url)):
            raise ValueError("Gemini 공유 주소 범위 오류")
        return super().redirect_request(request, fp, code, message, headers, new_url)


class PublicPreview(HTMLParser):
    def __init__(self):
        super().__init__()
        self.preload = False
        self.chunks = defaultdict(list)

    def handle_starttag(self, tag, attrs):
        if tag == "script":
            self.preload = "data-bg3-relay-preload" in dict(attrs)

    def handle_endtag(self, tag):
        if tag == "script":
            self.preload = False

    def handle_data(self, data):
        if not self.preload:
            return
        try:
            events = json.loads(data).get("events", [])
            for event in events:
                if isinstance(event.get("chunk"), str):
                    self.chunks[event["id"]].append(event["chunk"])
        except (AttributeError, KeyError, ValueError, TypeError):
            return

    def single_answer(self):
        for chunks in self.chunks.values():
            try:
                data = json.loads("".join(chunks))[0]["data"]
                shared = data["viewer"]["rpcs"]["getSharedConversation"]["sharedConversation"]
                responses = shared["content"]["singleResponse"]["turn"]["response"]["modelResponses"]
                if len(responses) != 1:
                    continue
                text = responses[0]["textResponse"]["text"].strip()
                if 0 < len(text) <= 16000:
                    return text
            except (AttributeError, IndexError, KeyError, TypeError, ValueError):
                continue
        return None


def read_public_page(public_url):
    try:
        opener = build_opener(PublicRedirect())
        request = Request(public_url, headers={"Accept-Language": "ko-KR,ko;q=0.9"})
        with opener.open(request, timeout=6) as response:
            resolved_url = response.geturl()
            body = response.read(2_000_001)
        if len(body) <= 2_000_000:
            preview = PublicPreview()
            preview.feed(body.decode("utf-8"))
            return resolved_url, preview.single_answer()
    except (URLError, UnicodeError, ValueError, TimeoutError) as error:
        raise ValueError("Gemini 공개 페이지를 가져오지 못했습니다.") from error
    return resolved_url, None


def read_answers(public_url, chromium_path=None):
    if not valid_share_url(public_url):
        raise ValueError("Gemini 링크 형식 오류")
    resolved_url, preloaded = read_public_page(public_url)
    if preloaded:
        return [preloaded]
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=chromium_path, headless=True)
        try:
            context = browser.new_context(locale="ko-KR", service_workers="block")

            def allow_public_page(route):
                request = route.request
                url = urlsplit(request.url)
                allowed = url.scheme == "https" and url.netloc in GOOGLE_ASSETS
                if request.is_navigation_request():
                    allowed = url.netloc == "gemini.google.com" and share_page(url)
                if allowed and request.resource_type not in {"image", "media"}:
                    route.continue_()
                else:
                    route.abort()

            context.route("**/*", allow_public_page)
            page = context.new_page()
            response = page.goto(resolved_url, wait_until="domcontentloaded", timeout=8500)
            if not response or not response.ok or not share_page(urlsplit(page.url)):
                raise ValueError("Gemini 공개 링크 요청 실패")
            preview = PublicPreview()
            preview.feed(response.text())
            preloaded = preview.single_answer()
            if preloaded:
                return [preloaded]
            messages = page.locator(ANSWER_SELECTOR)
            try:
                messages.first.wait_for(state="visible", timeout=9500)
            except BrowserError:
                preview = PublicPreview()
                preview.feed(page.content())
                preloaded = preview.single_answer()
                if preloaded:
                    return [preloaded]
                raise
            answers = [text.strip() for text in messages.all_inner_texts() if text.strip()]
            if not answers or len(answers) > 20 or any(len(text) > 16000 for text in answers):
                raise ValueError("Gemini 답변 형식 오류")
            return answers
        finally:
            browser.close()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, directory, chromium_path, port, **kwargs):
        self.chromium_path = chromium_path
        self.origin = f"http://127.0.0.1:{port}"
        super().__init__(*args, directory=directory, **kwargs)

    def log_message(self, *_):
        # Keep conversation text and public link identifiers out of server logs.
        return

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=UTF-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != "/api/gemini-share":
            self.send_json(404, {"error": "route"})
            return
        if self.headers.get("Origin") != self.origin or self.headers.get("Host") != urlsplit(self.origin).netloc:
            self.send_json(403, {"error": "origin"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 256 or self.headers.get_content_type() != "application/json":
                raise ValueError("Gemini 요청 형식 오류")
            public_url = json.loads(self.rfile.read(length))["url"]
            if not valid_share_url(public_url):
                raise ValueError("Gemini 링크 형식 오류")
        except (ValueError, TypeError, KeyError):
            self.send_json(400, {"error": "share"})
            return
        if not BROWSER_SLOT.acquire(blocking=False):
            self.send_json(429, {"error": "busy"})
            return
        try:
            self.send_json(200, {"answers": read_answers(public_url, self.chromium_path)})
        except (BrowserError, ValueError) as error:
            print(f"Gemini preview: {type(error).__name__}", flush=True)
            self.send_json(502, {"error": "gemini"})
        finally:
            BROWSER_SLOT.release()


if __name__ == "__main__":
    arguments = argparse.ArgumentParser()
    arguments.add_argument("site", type=Path)
    arguments.add_argument("--port", type=int, default=19067)
    arguments.add_argument("--chromium")
    options = arguments.parse_args()
    handler = partial(
        Handler, directory=str(options.site.resolve()), port=options.port,
        chromium_path=options.chromium,
    )
    with ThreadingHTTPServer(("127.0.0.1", options.port), handler) as server:
        print(f"Gemini A9 preview: http://127.0.0.1:{options.port}/", flush=True)
        server.serve_forever()
