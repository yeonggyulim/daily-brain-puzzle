#!/usr/bin/env python3
"""라이브 사이트를 모바일 뷰포트로 접속해 실제 동작을 검증한다."""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

URL = 'https://yeonggyulim.github.io/daily-brain-puzzle/'
OUT = pathlib.Path('/workspace/browser/dbp-live')
OUT.mkdir(parents=True, exist_ok=True)


def main():
    errors, console = [], []
    report = {}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(
            viewport={'width': 390, 'height': 844}, device_scale_factor=2,
            is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul',
            color_scheme='dark', permissions=['clipboard-read', 'clipboard-write'],
        )
        page = ctx.new_page()
        page.on('console', lambda m: console.append(f'{m.type}: {m.text}'))
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL, wait_until='networkidle')
        page.wait_for_timeout(800)

        report['title'] = page.title()
        report['h1'] =page.evaluate("document.querySelector('h1').innerText")
        report['prompt'] = page.evaluate("document.querySelector('#todayPrompt').innerText")
        report['options'] = page.evaluate("[...document.querySelectorAll('#todayOptions .opt')].map(b=>b.innerText.replace(/\\n/g,' '))")
        report['og_image'] = page.evaluate("document.querySelector('meta[property=\"og:image\"]').content")
        report['overflow'] = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1")
        page.screenshot(path=str(OUT / 'live-mobile-01.png'))

        # 힌트 열기
        page.click('#todayHintBtn')
        page.wait_for_timeout(300)
        report['hint'] = page.evaluate("document.querySelector('#todayHint').innerText")
        page.screenshot(path=str(OUT / 'live-mobile-02-hint.png'))

        # 오답 → 정답
        page.click('#todayOptions .opt >> nth=0')
        page.wait_for_timeout(400)
        report['wrong_feedback'] = page.evaluate("document.querySelector('#todayFeedback').innerText")
        page.screenshot(path=str(OUT / 'live-mobile-03-wrong.png'))

        for _ in range(4):
            page.evaluate("""() => {
              const b = [...document.querySelectorAll('#todayOptions .opt')].find(x => !x.disabled);
              if (b) b.click();
            }""")
            page.wait_for_timeout(250)
            if page.evaluate("!!document.querySelector('#todayResult:not([hidden])')"):
                break
        page.wait_for_timeout(400)
        report['solved_feedback'] = page.evaluate("document.querySelector('#todayFeedback').innerText")
        report['explain'] = page.evaluate("[...document.querySelectorAll('#todayExplainList li')].map(li=>li.innerText)")
        report['result'] = page.evaluate("document.querySelector('#todayResult').innerText")
        report['attempts'] = page.evaluate("document.querySelector('#todayAttempts').innerText")
        page.screenshot(path=str(OUT / 'live-mobile-04-solved.png'), full_page=True)

        # 결과 복사 → 클립보드 확인
        page.click('#todayResult .result-share')
        page.wait_for_timeout(500)
        report['toast'] = page.evaluate("document.querySelector('#toast').innerText")
        try:
            report['clipboard'] = page.evaluate("navigator.clipboard.readText()")
        except Exception as exc:  # noqa: BLE001
            report['clipboard'] = f'(읽기 실패: {exc})'

        # 연습 모드: 유형별 전환 → 정답까지
        page.click('#tabPractice')
        page.wait_for_timeout(500)
        report['practice'] = {}
        for label in ['shape', 'number', 'logic']:
            page.click(f'#typeChips .pill[data-type="{label}"]')
            page.wait_for_timeout(600)
            report['practice'][label] = page.evaluate("document.querySelector('#practicePrompt').innerText")
            page.screenshot(path=str(OUT / f'live-mobile-05-{label}.png'))
            for _ in range(5):
                page.evaluate("""() => {
                  const b = [...document.querySelectorAll('#practiceOptions .opt')].find(x => !x.disabled);
                  if (b) b.click();
                }""")
                page.wait_for_timeout(200)
                if page.evaluate("document.querySelector('#practiceExplain') && !document.querySelector('#practiceExplain').hidden"):
                    break
            page.wait_for_timeout(300)
            report['practice'][label + '_explain'] = page.evaluate("[...document.querySelectorAll('#practiceExplainList li')].map(li=>li.innerText).slice(0,2)")
            page.screenshot(path=str(OUT / f'live-mobile-06-{label}-done.png'))

        # 새로고침 후 기록 유지 확인
        page.goto(URL, wait_until='networkidle')
        page.wait_for_timeout(700)
        report['after_reload'] = page.evaluate("document.querySelector('#todayFeedback').innerText")
        report['stats'] = page.evaluate("document.querySelector('#statsGrid').innerText.replace(/\\n/g, ' ')")
        report['streak'] = page.evaluate("document.querySelector('#streakChip').innerText")
        page.screenshot(path=str(OUT / 'live-mobile-07-reload.png'))

        ctx.close()
        browser.close()

    print(json.dumps(report, ensure_ascii=False, indent=1))
    print('\n=== errors ===')
    print('\n'.join(errors) if errors else '(none)')
    print('\n=== console ===')
    print('\n'.join(console[:15]) if console else '(none)')


if __name__ == '__main__':
    sys.exit(main())
