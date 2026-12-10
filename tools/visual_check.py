#!/usr/bin/env python3
"""로컬 파일을 가상 서버로 띄워 스크린샷과 콘솔 오류를 확인한다 (개발용)."""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path('/workspace/browser/dbp')
OUT.mkdir(parents=True, exist_ok=True)
BASE = 'http://dbp.local/'

CTYPES = {
    'html': 'text/html; charset=utf-8', 'js': 'text/javascript; charset=utf-8',
    'mjs': 'text/javascript; charset=utf-8', 'css': 'text/css; charset=utf-8',
    'svg': 'image/svg+xml', 'png': 'image/png', 'jpg': 'image/jpeg',
    'json': 'application/json', 'webmanifest': 'application/manifest+json',
    'xml': 'application/xml', 'txt': 'text/plain; charset=utf-8',
}


def make_handler(page):
    def handler(route, request):
        path = request.url[len(BASE) - 1:].split('?')[0].split('#')[0] or '/'
        if path.endswith('/'):
            path += 'index.html'
        fp = ROOT / path.lstrip('/')
        if not fp.is_file():
            route.fulfill(status=404, body='not found')
            return
        ctype = CTYPES.get(fp.suffix.lstrip('.').lower(), 'application/octet-stream')
        route.fulfill(status=200, body=fp.read_bytes(), headers={'content-type': ctype})
    return handler


def want_prompt(page):
    return page.evaluate("document.querySelector('#todayPrompt')?.innerText || ''")


def run():
    errors, console = [], []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for name, vp, mobile, scheme in [
            ('mobile', {'width': 390, 'height': 844}, True, 'light'),
            ('dark', {'width': 390, 'height': 844}, True, 'dark'),
            ('desktop', {'width': 1280, 'height': 940}, False, 'dark'),
        ]:
            ctx = browser.new_context(
                viewport=vp, device_scale_factor=2 if mobile else 1,
                is_mobile=mobile, has_touch=mobile, locale='ko-KR',
                timezone_id='Asia/Seoul', color_scheme=scheme,
            )
            page = ctx.new_page()
            page.route('**/*', make_handler(page))
            page.on('console', lambda m: console.append(f'[{name}] {m.type}: {m.text}'))
            page.on('pageerror', lambda e: errors.append(f'[{name}] {e}'))
            page.goto(BASE, wait_until='networkidle')
            page.wait_for_timeout(600)
            page.screenshot(path=str(OUT / f'{name}-01-today.png'))

            # 오답 1회 → 정답까지
            page.evaluate("document.querySelectorAll('#todayOptions .opt')[0].click()")
            page.wait_for_timeout(450)
            page.screenshot(path=str(OUT / f'{name}-02-wrong.png'))
            for _ in range(4):
                page.evaluate("""() => {
                  const b = [...document.querySelectorAll('#todayOptions .opt')].find(x => !x.disabled);
                  if (b) b.click();
                }""")
                page.wait_for_timeout(220)
                if page.evaluate("!!document.querySelector('#todayResult:not([hidden])')"):
                    break
            page.wait_for_timeout(400)
            page.screenshot(path=str(OUT / f'{name}-03-solved.png'), full_page=True)

            info = page.evaluate("""() => ({
              prompt: document.querySelector('#todayPrompt')?.innerText,
              feedback: document.querySelector('#todayFeedback')?.innerText,
              explain: [...document.querySelectorAll('#todayExplainList li')].map(li => li.innerText),
              result: document.querySelector('#todayResult')?.innerText,
              countdown: document.querySelector('#countdown')?.innerText,
              chips: [...document.querySelectorAll('.meta-row .chip')].map(c => c.innerText),
            })""")
            if name == 'mobile':
                print(json.dumps(info, ensure_ascii=False, indent=1))

            # 연습 모드 · 유형별
            page.click('#tabPractice')
            page.wait_for_timeout(500)
            for i, label in enumerate(['shape', 'number', 'logic']):
                page.click(f'#typeChips .pill[data-type="{label}"]')
                page.wait_for_timeout(500)
                page.screenshot(path=str(OUT / f'{name}-04-practice-{label}.png'))
                page.evaluate("""() => {
                  const btns = [...document.querySelectorAll('#practiceOptions .opt')];
                  for (let i = 0; i < 5; i++) {
                    const b = btns.find(x => !x.disabled);
                    if (!b) break;
                    b.click();
                  }
                }""")
                page.wait_for_timeout(400)
                page.screenshot(path=str(OUT / f'{name}-05-practice-{label}-done.png'))

            # 어려움 난이도 샘플
            page.click('#diffChips .pill[data-diff="hard"]')
            page.wait_for_timeout(500)
            page.screenshot(path=str(OUT / f'{name}-06-practice-hard.png'))

            # 소개 글
            page.evaluate("window.scrollTo(0, document.body.scrollHeight - 1500)")
            page.wait_for_timeout(300)
            page.screenshot(path=str(OUT / f'{name}-07-article.png'))

            # 360px 좁은 화면 오버플로 체크
            if name == 'mobile':
                overflow = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1")
                print('가로 오버플로:', overflow)

            ctx.close()
        browser.close()

    print('\n=== page errors ===')
    print('\n'.join(errors) if errors else '(none)')
    print('\n=== console ===')
    print('\n'.join(console[:20]) if console else '(none)')
    print(f'\nscreenshots → {OUT}')


if __name__ == '__main__':
    sys.exit(run())
