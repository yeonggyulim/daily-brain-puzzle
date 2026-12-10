# 🧠 오늘의 두뇌 퍼즐 (Daily Brain Puzzle)

매일 자정(한국 시간) 새로 나오는 **두뇌 퍼즐 1문제**를 푸는 웹 앱입니다.
워들처럼 날짜로 문제가 정해져 있어 같은 날에는 누구나 같은 문제를 풀고,
소요 시간·시도 횟수·연속 참여 기록을 공유할 수 있습니다.

- 라이브: <https://yeonggyulim.github.io/daily-brain-puzzle/>
- 설치·로그인·광고 없음. 모든 계산과 기록은 브라우저 안에서만 이뤄집니다.

## 기능

| 구분 | 내용 |
| --- | --- |
| 오늘의 퍼즐 | KST 날짜를 시드로 생성. 전 세계 동일 문제, 매일 0시 갱신 |
| 3가지 유형 | 도형 행렬(3×3 SVG) · 수열·격자 숫자 추론 · 암호 추리(3자리 자물쇠) |
| 난이도 순환 | 주말은 쉬움, 월·목요일은 어려움 |
| 등급 | 시도 횟수와 시간으로 오늘의 등급(재미용) 산정 |
| 기록 | `localStorage`에 연속 일수·최고 연속·평균 시간 저장 |
| 공유 | 워들 스타일 결과 텍스트 복사(🟥🟩 + 트 수 + 시간 + 링크) |
| 연습 모드 | 유형·난이도 선택, 무한 반복 (기록에는 미반영) |
| 접근성 | 키보드 1~4/A~D 선택, `H` 힌트, 다크/라이트 모드, `prefers-reduced-motion` 존중 |

## 정답 유일성 보장

모든 문제는 생성 직후 `verifyPuzzle()`을 통과한 것만 화면에 나옵니다.

1. **보기 4개 중 규칙을 만족하는 것은 정확히 1개** — 정답을 규칙으로 역산해 확인합니다.
2. **도형 행렬** — 각 속성(도형·회전·개수·채움)은 행/열/대각선 단위 규칙을 따르고,
   정답은 규칙이 정한 값과 비교해 판정합니다. 오답 보기는 정답에서 속성 하나만 바꾼 것이므로 반드시 규칙을 어깁니다.
3. **수열** — 등차·등비·계차·피보나치형·곱셈덧셈·두 수열 교차 6가지 해석을 모두 대입해 보고,
   다른 해석이 다른 답을 내면 그 문제는 버립니다.
4. **숫자 격자** — 덧셈 해석과 곱셈 해석이 모두 같은 답을 내야만 출제합니다.
5. **암호 추리** — 가능한 3자리 조합 648가지를 전수 탐색해 해가 정확히 1개임을 확인하고,
   오답 보기는 "마지막 단서 직전까지 살아남은" 근접 오답으로 고릅니다.

## 구조

```
index.html            화면 · SEO 메타 · JSON-LD(WebApplication, FAQPage)
css/style.css         디자인 토큰(다크/라이트), 레이아웃, 애니메이션
js/engine.js          시드 난수, 퍼즐 생성기 3종, 검증, 등급·스트릭·공유 텍스트 (DOM 비의존)
js/app.js             렌더링, 채점, 저장소, 카운트다운, 연습 모드, 키보드
tests/engine.test.mjs 엔진 단위 테스트 (24개)
tools/                개발용: 로컬 스크린샷 점검, OG 이미지·아이콘 생성
assets/               og-image.png, 아이콘, favicon
```

## 개발

```bash
node tests/engine.test.mjs     # 엔진 테스트 (365일치 오늘의 퍼즐 포함)
python3 -m http.server 4173    # 로컬 확인 (ES 모듈이라 file:// 로는 동작하지 않음)
```

개발용 스크린샷 점검(Playwright + Chromium):

```bash
python3 tools/visual_check.py
python3 tools/make_assets.py og     # OG 이미지 다시 만들기
python3 tools/make_assets.py icon   # 앱 아이콘 다시 만들기
```

## 배포

정적 파일만으로 동작합니다. `main` 브랜치 루트를 GitHub Pages 소스로 사용합니다.

```bash
git push origin main
```

- 저장소 생성·Pages 설정은 Pickle의 GitHub 연결 토큰으로는 API가 403(`Resource not accessible by integration`)을
  돌려주므로, GitHub 웹 UI(저장소 만들기 → Settings → Pages → Branch: `main` / root → Save)에서 설정했습니다.
- 코드 push는 `git push origin main`으로 그대로 됩니다.

## 참고

- 등급(IQ)은 시간과 시도 횟수를 재미있게 표현한 것으로 실제 지능 지수와 무관합니다.
- 기록은 브라우저 저장소에만 남습니다(시크릿 모드·기기 변경 시 이어지지 않음).
