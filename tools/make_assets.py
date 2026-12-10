#!/usr/bin/env python3
"""OG 이미지 · 앱 아이콘을 HTML 렌더링으로 만든다 (개발용)."""
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'assets'
ASSETS.mkdir(exist_ok=True)

FONT = ('-apple-system, "Noto Sans KR", "Noto Sans CJK KR", "Apple SD Gothic Neo", sans-serif')

OG_HTML = f"""<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
  * {{ margin:0; padding:0; box-sizing:border-box; }}
  body {{ width:1200px; height:630px; font-family:{FONT}; background:#080b14; overflow:hidden; }}
  .wrap {{ position:relative; width:1200px; height:630px; display:flex; align-items:center; padding:0 72px;
          background:
            radial-gradient(700px 520px at 8% 4%, rgba(107,77,255,.55), transparent 62%),
            radial-gradient(620px 480px at 96% 92%, rgba(18,168,138,.42), transparent 62%),
            linear-gradient(160deg,#0a0e1b,#080b14 60%); }}
  .grid {{ position:absolute; inset:0; opacity:.5;
    background-image:linear-gradient(to right, rgba(255,255,255,.05) 1px, transparent 1px),
                     linear-gradient(to bottom, rgba(255,255,255,.05) 1px, transparent 1px);
    background-size:60px 60px;
    mask-image:radial-gradient(ellipse at 40% 30%, #000 5%, transparent 78%);
    -webkit-mask-image:radial-gradient(ellipse at 40% 30%, #000 5%, transparent 78%); }}
  .left {{ position:relative; z-index:2; width:660px; }}
  .brand {{ display:flex; align-items:center; gap:18px; margin-bottom:34px; }}
  .logo {{ width:76px; height:76px; border-radius:24px; display:grid; place-items:center;
           background:linear-gradient(140deg, rgba(139,123,255,.3), rgba(57,211,179,.18));
           border:1px solid rgba(160,150,255,.4); }}
  .logo svg {{ width:52px; height:52px; }}
  .kicker {{ font-size:22px; font-weight:800; color:#a9a2ff; letter-spacing:.02em; }}
  .kicker span {{ color:#5fd8bf; }}
  h1 {{ font-size:76px; line-height:1.12; font-weight:900; letter-spacing:-.04em; color:#fff; margin-bottom:20px; }}
  h1 em {{ font-style:normal; background:linear-gradient(100deg,#a89cff,#5fe0c4); -webkit-background-clip:text; background-clip:text; color:transparent; }}
  .sub {{ font-size:27px; font-weight:600; color:#a7aec6; line-height:1.5; }}
  .tags {{ display:flex; gap:12px; margin-top:36px; }}
  .tag {{ padding:11px 20px; border-radius:999px; font-size:20px; font-weight:800; color:#dcd8ff;
          background:rgba(139,123,255,.16); border:1px solid rgba(150,135,255,.38); }}
  .tag.g {{ color:#b6f2e2; background:rgba(57,211,179,.14); border-color:rgba(57,211,179,.35); }}
  .url {{ margin-top:40px; font-size:21px; font-weight:700; color:#7f88a4; letter-spacing:.01em; }}
  .right {{ position:relative; z-index:2; flex:1; display:grid; place-items:center; }}
  .panel {{ width:400px; height:400px; border-radius:40px; padding:26px;
            background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.13);
            box-shadow:0 40px 90px rgba(0,0,0,.5); display:grid; grid-template-columns:repeat(3,1fr); gap:12px; }}
  .cell {{ border-radius:18px; display:grid; place-items:center; background:rgba(255,255,255,.055);
           border:1px solid rgba(255,255,255,.08); }}
  .cell.q {{ border:2px dashed rgba(160,148,255,.75); background:rgba(139,123,255,.2); }}
  .cell.q b {{ font-size:48px; color:#c9c0ff; font-weight:900; }}
  .cell svg {{ width:82%; height:82%; }}
  .shape path {{ fill:none; stroke:#c6bcff; stroke-width:3; stroke-linejoin:round; }}
  .shape .solid {{ fill:#c6bcff; }}
  .shape .tint {{ fill:#c6bcff; fill-opacity:.34; }}
  .glow {{ position:absolute; width:520px; height:520px; border-radius:50%; filter:blur(90px);
           background:radial-gradient(circle, rgba(120,100,255,.5), transparent 70%); }}
</style></head><body>
<div class="wrap">
  <div class="grid"></div>
  <div class="left">
    <div class="brand">
      <div class="logo">
        <svg viewBox="0 0 48 48"><defs>
          <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a99cff"/><stop offset="1" stop-color="#54e0c2"/></linearGradient>
        </defs>
        <path d="M8 8h10v10H8z" fill="url(#lg)"/>
        <path d="M19 8h10v10H19z" fill="url(#lg)" opacity=".45"/>
        <path d="M8 19h10v10H8z" fill="url(#lg)" opacity=".45"/>
        <path d="M19 19h10v10H19z" fill="url(#lg)"/>
        <circle cx="13.5" cy="36" r="2.6" fill="url(#lg)"/>
        <circle cx="22" cy="36" r="2.6" fill="url(#lg)" opacity=".5"/>
        <circle cx="30.5" cy="36" r="2.6" fill="url(#lg)" opacity=".28"/>
        </svg>
      </div>
      <div class="kicker">DAILY BRAIN PUZZLE <span>· 매일 1문제</span></div>
    </div>
    <h1>오늘의<br><em>두뇌 퍼즐</em></h1>
    <p class="sub">매일 자정, 새 문제 1개.<br>정답 해설과 기록 공유까지 한 번에.</p>
    <div class="tags">
      <span class="tag">도형 행렬</span>
      <span class="tag g">수열 추론</span>
      <span class="tag">암호 추리</span>
    </div>
    <p class="url">yeonggyulim.github.io/daily-brain-puzzle</p>
  </div>
  <div class="right">
    <div class="glow"></div>
    <div class="panel">
      {''.join('<div class="cell">' + svg + '</div>' for svg in [
        '<svg class="shape" viewBox="0 0 100 100"><path d="M-13 -8L3 -8L3 -17L17 0L3 17L3 8L-13 8Z" transform="translate(50 50) scale(2.5)"/></svg>',
        '<svg class="shape" viewBox="0 0 100 100"><path class="solid" d="M-12 -12L-12 12L14 12Z" transform="translate(50 50) scale(2.5)"/></svg>',
        '<svg class="shape" viewBox="0 0 100 100"><path class="tint" d="M-12 -12L-12 12L14 12Z" transform="translate(50 50) rotate(180) scale(2.5)"/></svg>',
        '<svg class="shape" viewBox="0 0 100 100"><path class="solid" d="M-12 -12L-2 -12L-2 2L12 2L12 12L-12 12Z" transform="translate(50 50) scale(2.5)"/></svg>',
        '<div class="cell q"><b>?</b></div>',
        '<svg class="shape" viewBox="0 0 100 100"><path class="tint" d="M-13 -8L3 -8L3 -17L17 0L3 17L3 8L-13 8Z" transform="translate(50 50) rotate(180) scale(2.5)"/></svg>',
        '<svg class="shape" viewBox="0 0 100 100"><path class="tint" d="M-12 -12L-2 -12L-2 2L12 2L12 12L-12 12Z" transform="translate(50 50) rotate(180) scale(2.5)"/></svg>',
        '<svg class="shape" viewBox="0 0 100 100"><path d="M-13 -8L3 -8L3 -17L17 0L3 17L3 8L-13 8Z" transform="translate(50 50) rotate(180) scale(2.5)"/></svg>',
        '<svg class="shape" viewBox="0 0 100 100"><path d="M-12 -12L-12 12L14 12Z" transform="translate(50 50) rotate(90) scale(2.5)"/></svg>',
      ])}
    </div>
  </div>
</div>
</body></html>"""

ICON_HTML = """<!doctype html><html><head><meta charset="utf-8"><style>
  html, body { margin:0; width:512px; height:512px; background:#0a0e1b; }
  .tile { width:512px; height:512px; display:grid; place-items:center;
    background:
      radial-gradient(120% 120% at 10% 0%, rgba(107,77,255,.6), transparent 62%),
      radial-gradient(120% 120% at 100% 100%, rgba(18,168,138,.5), transparent 62%),
      #0a0e1b; }
  .sheet { width:360px; height:360px; border-radius:100px; display:grid; place-items:center;
    background:linear-gradient(150deg, rgba(139,123,255,.3), rgba(57,211,179,.14));
    border:3px solid rgba(168,156,255,.55);
    box-shadow: inset 0 2px 0 rgba(255,255,255,.16), 0 24px 50px rgba(0,0,0,.35); }
  .stack { display:flex; flex-direction:column; align-items:center; gap:14px; margin-top:-6px; }
  .q { font-family:"Noto Sans KR","Noto Sans CJK KR",sans-serif; font-weight:900; font-size:196px; line-height:1;
    background:linear-gradient(140deg,#d5ceff,#5ee3c4); -webkit-background-clip:text; background-clip:text; color:transparent; }
  .dots { display:flex; gap:12px; }
  .dots i { width:24px; height:24px; border-radius:50%; background:#a99cff; display:block; }
  .dots i:nth-child(2) { opacity:.55; }
  .dots i:nth-child(3) { opacity:.28; }
</style></head><body>
<div class="tile">
  <div class="sheet">
    <div class="stack">
      <span class="q">?</span>
      <div class="dots"><i></i><i></i><i></i></div>
    </div>
  </div>
</div></body></html>"""


def main():
    which = sys.argv[1] if len(sys.argv) > 1 else 'all'
    with sync_playwright() as p:
        browser = p.chromium.launch()
        if which in ('all', 'og'):
            page = browser.new_page(viewport={'width': 1200, 'height': 630}, device_scale_factor=1)
            page.set_content(OG_HTML, wait_until='load')
            page.wait_for_timeout(300)
            page.screenshot(path=str(ASSETS / 'og-image.png'), clip={'x': 0, 'y': 0, 'width': 1200, 'height': 630})
            page.close()
        if which in ('all', 'icon'):
            icon = browser.new_page(viewport={'width': 512, 'height': 512}, device_scale_factor=1)
            icon.set_content(ICON_HTML, wait_until='load')
            icon.wait_for_timeout(200)
            icon.screenshot(path=str(ASSETS / 'icon-512.png'), clip={'x': 0, 'y': 0, 'width': 512, 'height': 512})
            icon.close()
        browser.close()

    from PIL import Image
    big = Image.open(ASSETS / 'icon-512.png')
    big.resize((192, 192), Image.LANCZOS).save(ASSETS / 'icon-192.png')
    big.resize((180, 180), Image.LANCZOS).save(ASSETS / 'apple-touch-icon.png')
    print('생성 완료:', sorted(f.name for f in ASSETS.iterdir()))


if __name__ == '__main__':
    sys.exit(main())
