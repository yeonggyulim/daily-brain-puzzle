/**
 * 오늘의 두뇌 퍼즐 — 퍼즐 엔진 (DOM 비의존, 브라우저·Node 공용 ES 모듈)
 *
 * 원칙
 *  1) 모든 문제는 시드(문자열)로부터 결정적으로 생성된다. 같은 날짜 → 같은 문제.
 *  2) 생성된 문제는 반드시 verifyPuzzle()을 통과한 것만 내보낸다.
 *     - 보기 4개 중 규칙을 만족하는 것은 정확히 1개
 *     - 같은 규칙으로 다른 해석이 가능하면(수열) 다른 답이 나오지 않아야 함
 *     - 논리 퍼즐은 전수 탐색으로 해가 1개임을 확인
 */

export const SITE_NAME = '오늘의 두뇌 퍼즐';
export const SITE_URL = 'https://yeonggyulim.github.io/daily-brain-puzzle/';
export const ENGINE_VERSION = 'dbp-v1';

export const TYPE_LABEL = { shape: '도형 행렬', number: '숫자 추론', logic: '암호 추리' };
export const TYPE_ICON = { shape: '🔷', number: '🔢', logic: '🔐' };
export const DIFF_LABEL = { easy: '쉬움', normal: '보통', hard: '어려움' };

/* ══════════════════════════════════════════════════════════
   1. 시드 기반 난수
   ══════════════════════════════════════════════════════════ */

export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 문자열 시드로 재현 가능한 난수 생성기 (mulberry32) */
export function makeRng(seed) {
  let a = hashString(String(seed)) || 0x9e3779b9;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = next;
  rng.next = next;
  rng.int = (n) => Math.floor(next() * n);
  rng.range = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  rng.pick = (arr) => arr[Math.floor(next() * arr.length)];
  rng.chance = (p) => next() < p;
  rng.shuffle = (arr) => {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return rng;
}

/* ══════════════════════════════════════════════════════════
   2. 날짜 (Asia/Seoul 기준)
   ══════════════════════════════════════════════════════════ */

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const pad2 = (n) => String(n).padStart(2, '0');

/** 주어진 시각을 한국 시간 기준 YYYY-MM-DD로 */
export function kstDateKey(date = new Date()) {
  const t = new Date(date.getTime() + KST_OFFSET_MS);
  return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`;
}

export function addDaysKey(key, delta) {
  const t = Date.parse(`${key}T00:00:00Z`) + delta * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

/** 1970-01-01부터의 일수 (날짜별 유형 순환에 사용) */
export function dayIndex(key) {
  return Math.round(Date.parse(`${key}T00:00:00Z`) / 86400000);
}

export function weekdayOf(key) {
  return new Date(Date.parse(`${key}T00:00:00Z`)).getUTCDay();
}

const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];
export function weekdayLabel(key) {
  return WEEKDAY_KO[weekdayOf(key)];
}

export function formatDateKo(key) {
  const [, m, d] = key.split('-');
  return `${Number(m)}월 ${Number(d)}일 (${weekdayLabel(key)})`;
}

/** 다음 한국 자정까지 남은 밀리초 */
export function msUntilNextKstMidnight(now = new Date()) {
  const kst = new Date(now.getTime() + KST_OFFSET_MS);
  const nextMidnight = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() + 1, 0, 0, 0, 0);
  return nextMidnight - (now.getTime() + KST_OFFSET_MS);
}

/* ══════════════════════════════════════════════════════════
   3. 보기 키 · 정답 판정 유틸
   ══════════════════════════════════════════════════════════ */

export function optionKey(opt) {
  if (!opt) return '';
  if (opt.kind === 'shape') {
    const a = opt.attrs || {};
    return `s:${a.kind}|${a.rotation}|${a.count}|${a.fill}`;
  }
  if (opt.kind === 'number') return `n:${opt.value}`;
  if (opt.kind === 'code') return `c:${(opt.digits || []).join('')}`;
  return JSON.stringify(opt);
}

const isInt = (v) => typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v);

/* ── 한국어 조사 (숫자를 읽은 소리 기준) ── */
const DIGIT_WORD = ['영', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];

function endsWithConsonant(word) {
  const code = word.charCodeAt(word.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return false;
  return (code - 0xac00) % 28 !== 0;
}

/** 한 자리 숫자 뒤에 붙는 조사: josaDigit(6,'이','가') → '이' */
export function josaDigit(n, withJong, withoutJong) {
  const word = DIGIT_WORD[Math.abs(n) % 10];
  return endsWithConsonant(word) ? withJong : withoutJong;
}

/* ══════════════════════════════════════════════════════════
   4. 도형 행렬 (3×3 SVG 패턴 추론)
   ══════════════════════════════════════════════════════════ */

const SHAPE_KEYS = ['kind', 'rotation', 'count', 'fill'];

const SHAPE_META = {
  kind: {
    label: '도형은',
    values: ['arrow', 'triangle', 'L'],
    names: { arrow: '화살표', triangle: '삼각형', L: 'ㄴ자' },
    step: (dir) => (dir > 0
      ? '화살표 → 삼각형 → ㄴ자 순서로 한 단계씩 바뀝니다.'
      : 'ㄴ자 → 삼각형 → 화살표 순서로 한 단계씩 바뀝니다.'),
  },
  rotation: {
    label: '회전은',
    values: [0, 90, 180],
    names: { 0: '회전 없음', 90: '90° 회전', 180: '180° 회전' },
    step: (dir) => (dir > 0 ? '90°씩 더 돌아갑니다.' : '90°씩 반대로 돌아갑니다.'),
  },
  count: {
    label: '개수는',
    values: [1, 2, 3],
    names: { 1: '1개', 2: '2개', 3: '3개' },
    step: (dir) => (dir > 0 ? '1개씩 늘어납니다.' : '1개씩 줄어듭니다.'),
  },
  fill: {
    label: '채움은',
    values: ['outline', 'tint', 'solid'],
    names: { outline: '테두리만', tint: '옅게 채움', solid: '꽉 채움' },
    step: (dir) => (dir > 0
      ? '테두리 → 옅게 → 꽉 채움 순서로 한 단계씩 바뀝니다.'
      : '꽉 채움 → 옅게 → 테두리 순서로 한 단계씩 바뀝니다.'),
  },
};

const SHAPE_FIXED = { kind: 'arrow', rotation: 0, count: 1, fill: 'solid' };

function genShapeMatrix(rng, difficulty) {
  const nAttrs = difficulty === 'easy' ? 2 : 3;
  const keys = ['kind', ...rng.shuffle(SHAPE_KEYS.filter((k) => k !== 'kind')).slice(0, nAttrs - 1)];
  const rulePool = difficulty === 'easy' ? ['col', 'row'] : ['col', 'row', 'diag', 'anti'];
  const ruleTypes = rng.shuffle(rulePool).slice(0, keys.length);

  const rules = {};
  keys.forEach((k, i) => {
    const type = ruleTypes[i];
    if (type === 'col' || type === 'row') {
      // 가로·세로 규칙은 1→2→3처럼 끊기지 않게 (3 다음에 다시 1로 도는 대신)
      const forward = rng.chance(0.5);
      rules[k] = { type, base: forward ? 0 : 2, dir: forward ? 1 : -1 };
    } else {
      rules[k] = { type, base: rng.int(3), dir: rng.chance(0.5) ? 1 : -1 };
    }
  });

  const blanks = difficulty === 'easy'
    ? [[1, 1], [2, 2], [2, 0]]
    : [[1, 1], [0, 0], [0, 2], [2, 0], [2, 2], [0, 1], [1, 0]];
  const [br, bc] = rng.pick(blanks);

  const valueAt = (k, r, c) => {
    const rule = rules[k];
    const idx = rule.type === 'col' ? c
      : rule.type === 'row' ? r
        : rule.type === 'diag' ? r + c
          : r - c;
    return (((rule.base + rule.dir * idx) % 3) + 3) % 3;
  };

  const attrsAt = (r, c) => {
    const attrs = {};
    for (const k of SHAPE_KEYS) {
      attrs[k] = rules[k] ? SHAPE_META[k].values[valueAt(k, r, c)] : SHAPE_FIXED[k];
    }
    return attrs;
  };

  const cells = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) cells.push(attrsAt(r, c));
  }

  const answerAttrs = attrsAt(br, bc);
  const options = [{ kind: 'shape', attrs: answerAttrs }];
  const seen = new Set([optionKey(options[0])]);
  let guard = 0;
  while (options.length < 4 && guard++ < 80) {
    const k = rng.pick(keys);
    const cur = answerAttrs[k];
    const others = SHAPE_META[k].values.filter((v) => v !== cur);
    const attrs = { ...answerAttrs, [k]: rng.pick(others) };
    const key = optionKey({ kind: 'shape', attrs });
    if (seen.has(key)) continue;
    seen.add(key);
    options.push({ kind: 'shape', attrs });
  }
  if (options.length < 4) throw new Error('shape: 보기 생성 실패');

  const correctIndex = 0;
  const shuffled = rng.shuffle(options.map((o, i) => ({ o, i })));
  const finalOptions = shuffled.map((x) => x.o);
  const answerIndex = shuffled.findIndex((x) => x.i === correctIndex);

  const desc = `${SHAPE_META.kind.names[answerAttrs.kind]} · ${answerAttrs.rotation}° · ${answerAttrs.count}개 · ${SHAPE_META.fill.names[answerAttrs.fill]}`;

  const explain = [];
  keys.forEach((k) => {
    const m = SHAPE_META[k];
    const rule = rules[k];
    const nameOf = (v) => m.names[v];
    if (rule.type === 'col') {
      const order = [0, 1, 2].map((c) => nameOf(SHAPE_META[k].values[valueAt(k, 0, c)]));
      explain.push(`${m.label} 세로줄마다 같고, 오른쪽 줄로 갈 때마다 ${m.step(rule.dir)}`);
      explain.push(`→ 열 순서: ${order.join(' → ')}`);
    } else if (rule.type === 'row') {
      const order = [0, 1, 2].map((r) => nameOf(SHAPE_META[k].values[valueAt(k, r, 0)]));
      explain.push(`${m.label} 가로줄마다 같고, 아래 줄로 갈 때마다 ${m.step(rule.dir)}`);
      explain.push(`→ 줄 순서: ${order.join(' → ')}`);
    } else if (rule.type === 'diag') {
      const order = [0, 1, 2].map((i) => nameOf(SHAPE_META[k].values[valueAt(k, i, 0)]));
      explain.push(`${m.label} ↗ 대각선(오른쪽 위 ↔ 왼쪽 아래) 방향으로는 같습니다. 한 칸 옆으로 갈 때마다 ${m.step(rule.dir)}`);
      explain.push(`→ 왼쪽 위에서 한 칸씩 내려갈 때: ${order.join(' → ')}`);
    } else {
      const order = [0, 1, 2].map((i) => nameOf(SHAPE_META[k].values[valueAt(k, i, 2)]));
      explain.push(`${m.label} ↘ 대각선(왼쪽 위 ↔ 오른쪽 아래) 방향으로는 같습니다. 한 칸 옆으로 갈 때마다 ${m.step(rule.dir)}`);
      explain.push(`→ 왼쪽 위에서 한 칸씩 내려갈 때: ${order.join(' → ')}`);
    }
  });
  explain.push(`빈칸은 ${br + 1}번째 줄 ${bc + 1}번째 칸 → ${desc}`);

  return {
    type: 'shape',
    title: '3×3 도형 행렬',
    prompt: '빈칸에 들어갈 도형을 고르세요.',
    hint: '도형의 종류·회전·개수·채움 중 무엇이 바뀌는지 보세요. 빈칸과 같은 세로줄·가로줄에서 무엇이 같고, 옆으로 갈 때 무엇이 바뀌는지 비교하면 규칙이 보입니다.',
    question: { kind: 'shape', cells, blank: br * 3 + bc, rules, keys },
    options: finalOptions,
    answerIndex,
    answerLabel: desc,
    explain,
  };
}

/* ── 도형 규칙 판정 ── */
export function shapeExpectation(p, key) {
  const { rules } = p.question;
  const rule = rules[key];
  if (!rule) return SHAPE_FIXED[key];
  const [r, c] = [Math.floor(p.question.blank / 3), p.question.blank % 3];
  const idx = rule.type === 'col' ? c
    : rule.type === 'row' ? r
      : rule.type === 'diag' ? r + c
        : r - c;
  return SHAPE_META[key].values[(((rule.base + rule.dir * idx) % 3) + 3) % 3];
}

function shapeSatisfying(p) {
  const keys = p.question.keys;
  const out = [];
  p.options.forEach((opt, i) => {
    const ok = keys.every((k) => opt.attrs[k] === shapeExpectation(p, k));
    if (ok) out.push(i);
  });
  return out;
}

/* ══════════════════════════════════════════════════════════
   5. 숫자 추론 (수열 · 격자)
   ══════════════════════════════════════════════════════════ */

const SEQ_LEN = 6;

const SEQ_FAMILIES = [
  {
    id: 'arith',
    need: [0, 1],
    derive(t) {
      const d = t[1] - t[0];
      if (d === 0) return null;
      return { a: t[0], d };
    },
    predict(p, i) { return p.a + i * p.d; },
    text: (p) => `앞 항에 ${p.d > 0 ? `${p.d}씩 더하는` : `${-p.d}씩 빼는`} 등차수열입니다.`,
  },
  {
    id: 'geo',
    need: [0, 1],
    derive(t) {
      if (t[0] === 0) return null;
      const r = t[1] / t[0];
      if (!Number.isInteger(r) || r < 2 || r > 4) return null;
      return { a: t[0], r };
    },
    predict(p, i) { return p.a * Math.pow(p.r, i); },
    text: (p) => `앞 항에 ${p.r}${josaDigit(p.r, '을', '를')} 곱하는 등비수열입니다.`,
  },
  {
    id: 'diff2',
    need: [0, 1, 2],
    derive(t) {
      const d0 = t[1] - t[0];
      const d1 = t[2] - t[1];
      const d2 = d1 - d0;
      if (d2 === 0) return null;
      return { a: t[0], d: d0, d2 };
    },
    predict(p, i) { return p.a + i * p.d + (i * (i - 1) / 2) * p.d2; },
    text: (p) => `이웃한 항의 차이가 ${p.d}, ${p.d + p.d2}, ${p.d + 2 * p.d2} … 처럼 ${p.d2 > 0 ? `${p.d2}씩 커지는` : `${-p.d2}씩 작아지는`} 수열입니다.`,
  },
  {
    id: 'fib',
    need: [0, 1],
    derive(t) { return { a: t[0], b: t[1] }; },
    predict(p, i) {
      if (i === 0) return p.a;
      if (i === 1) return p.b;
      let x = p.a;
      let y = p.b;
      for (let k = 2; k <= i; k++) {
        const z = x + y;
        x = y;
        y = z;
      }
      return y;
    },
    text: (p) => `앞의 두 항을 더하면 다음 항이 됩니다(${p.a} + ${p.b} = ${p.a + p.b}).`,
  },
  {
    id: 'multAdd',
    need: [0, 1, 2],
    derive(t) {
      if (t[1] === t[0]) return null;
      const k = (t[2] - t[1]) / (t[1] - t[0]);
      if (!Number.isInteger(k) || k < 2 || k > 4) return null;
      const c = t[1] - k * t[0];
      return { a: t[0], k, c };
    },
    predict(p, i) {
      let v = p.a;
      for (let k = 1; k <= i; k++) v = v * p.k + p.c;
      return v;
    },
    text: (p) => `앞 항에 ${p.k}${josaDigit(p.k, '을', '를')} 곱하고 ${p.c > 0 ? `${p.c}${josaDigit(p.c, '을', '를')} 더하는` : `${-p.c}${josaDigit(-p.c, '을', '를')} 빼는`} 규칙입니다.`,
  },
  {
    id: 'interleaved',
    need: [0, 1, 2, 3],
    derive(t) {
      const d0 = (t[2] - t[0]) / 2;
      const d1 = (t[3] - t[1]) / 2;
      if (!Number.isInteger(d0) || !Number.isInteger(d1)) return null;
      return { a0: t[0], d0, a1: t[1], d1 };
    },
    predict(p, i) { return i % 2 === 0 ? p.a0 + (i / 2) * p.d0 : p.a1 + ((i - 1) / 2) * p.d1; },
    text: (p) => `1·3·5번째 항은 ${p.d0 >= 0 ? `${p.d0}씩 커지고` : `${-p.d0}씩 작아지고`}, 2·4·6번째 항은 ${p.d1 >= 0 ? `${p.d1}씩 커지는` : `${-p.d1}씩 작아지는`} 두 수열이 번갈아 나옵니다.`,
  },
];

function seqTerms(famId, params, len = SEQ_LEN) {
  const fam = SEQ_FAMILIES.find((f) => f.id === famId);
  const out = [];
  for (let i = 0; i < len; i++) out.push(fam.predict(params, i));
  return out;
}

/** 수열에 그럴듯하게 들어맞는 다른 규칙들을 모두 찾는다 (정답 유일성 검사용) */
export function seqCompetingAnswers(terms, blankIndex) {
  const found = [];
  for (const fam of SEQ_FAMILIES) {
    if (fam.need.some((i) => i === blankIndex)) continue;
    if (fam.need.some((i) => i >= terms.length)) continue;
    const params = fam.derive(fam.need.map((i) => terms[i]));
    if (!params) continue;
    let fits = true;
    for (let i = 0; i < terms.length; i++) {
      if (i === blankIndex) continue;
      if (fam.predict(params, i) !== terms[i]) { fits = false; break; }
    }
    if (!fits) continue;
    found.push({ id: fam.id, answer: fam.predict(params, blankIndex) });
  }
  return found;
}

function sampleSeqParams(famId, rng, difficulty) {
  switch (famId) {
    case 'arith': {
      const mag = difficulty === 'hard' ? [7, 8, 9, 11, 12, 13] : [2, 3, 4, 5, 6, 7, 9];
      const d = rng.pick(mag) * (rng.chance(0.5) ? 1 : -1);
      const a = d > 0 ? rng.range(2, 30) : rng.range(1 - d * (SEQ_LEN - 1) + 2, 1 - d * (SEQ_LEN - 1) + 40);
      return { a, d };
    }
    case 'geo':
      return { a: rng.range(1, 6), r: rng.pick([2, 3]) };
    case 'diff2': {
      const d = rng.range(1, 9) * (rng.chance(0.4) ? -1 : 1);
      const d2 = rng.pick(difficulty === 'hard' ? [2, 3, 4, 5] : [1, 2, 3]) * (rng.chance(0.3) ? -1 : 1);
      const a = rng.range(10, 40);
      return { a, d, d2 };
    }
    case 'fib': {
      const a = rng.range(1, 9);
      return { a, b: rng.range(a + 1, a + 8) };
    }
    case 'multAdd': {
      const k = rng.pick([2, 3]);
      const c = rng.range(1, 9) * (rng.chance(0.25) ? -1 : 1);
      return { a: rng.range(1, 7), k, c };
    }
    case 'interleaved':
      return {
        a0: rng.range(2, 25),
        d0: rng.range(1, 8) * (rng.chance(0.3) ? -1 : 1),
        a1: rng.range(3, 30),
        d1: rng.range(1, 9) * (rng.chance(0.3) ? -1 : 1),
      };
    default:
      return null;
  }
}

function genSequence(rng, difficulty) {
  const fams = difficulty === 'easy' ? ['arith', 'geo', 'fib']
    : difficulty === 'normal' ? ['arith', 'geo', 'diff2', 'fib', 'interleaved']
      : ['diff2', 'multAdd', 'interleaved', 'geo', 'arith'];

  for (let attempt = 0; attempt < 400; attempt++) {
    const famId = rng.pick(fams);
    const params = sampleSeqParams(famId, rng, difficulty);
    if (!params) continue;
    const terms = seqTerms(famId, params, SEQ_LEN);
    if (!terms.every((v) => isInt(v) && v > 0 && v < 5000)) continue;
    if (new Set(terms).size !== SEQ_LEN) continue;

    const blankIndex = difficulty === 'hard' ? 4 : 5;
    const answer = terms[blankIndex];

    const competing = seqCompetingAnswers(terms, blankIndex);
    if (!competing.some((c) => c.id === famId && c.answer === answer)) continue;
    if (competing.some((c) => c.answer !== answer)) continue;

    // 보기: 그럴듯한 오답 + 약간의 변형
    const fam = SEQ_FAMILIES.find((f) => f.id === famId);
    const wrongs = [];
    const pushWrong = (v) => {
      if (!isInt(v) || v <= 0 || v === answer || v > 9999) return;
      if (wrongs.includes(v)) return;
      wrongs.push(v);
    };
    const prev = terms[blankIndex - 1];
    const prev2 = terms[blankIndex - 2];
    pushWrong(prev + (prev - prev2));          // 마지막 차이를 그대로 이어 붙임
    pushWrong(prev * 2 - prev2);               // 배수 추세 연장
    for (const c of competing) if (c.answer !== answer) pushWrong(c.answer);
    const deltas = [1, 2, 3, -1, -2, 4, -3, 5];
    for (const d of deltas) pushWrong(answer + d);
    for (const d of deltas) pushWrong(answer + d * 2);
    if (wrongs.length < 3) continue;

    const picked = [];
    const pool = rng.shuffle(wrongs);
    // 가까운 오답 1개 + 먼 오답 2개로 구성
    const nearest = wrongs.slice().sort((x, y) => Math.abs(x - answer) - Math.abs(y - answer));
    picked.push(nearest[0]);
    for (const v of pool) {
      if (picked.length >= 3) break;
      if (!picked.includes(v)) picked.push(v);
    }
    if (picked.length < 3) continue;

    const options = [{ kind: 'number', value: answer }, ...picked.map((v) => ({ kind: 'number', value: v }))];
    const shuffled = rng.shuffle(options.map((o, i) => ({ o, i })));
    const answerIndex = shuffled.findIndex((x) => x.i === 0);

    const diffLine = (() => {
      const d = [];
      for (let i = 1; i < SEQ_LEN; i++) d.push(terms[i] - terms[i - 1]);
      return d.map((x) => (x > 0 ? `+${x}` : `${x}`)).join(', ');
    })();

    return {
      type: 'number',
      title: '수열 추론',
      prompt: '수열의 규칙을 찾아 빈칸에 들어갈 숫자를 고르세요.',
      hint: '빈칸 바로 앞 항들의 차이(또는 비율)를 구해 보세요. 차이가 일정한지, 차이마저 규칙적으로 변하는지 확인하면 규칙이 드러납니다.',
      question: { kind: 'seq', terms, blankIndex, family: famId },
      options: shuffled.map((x) => x.o),
      answerIndex,
      answerLabel: `${answer}`,
      explain: [
        fam.text(params),
        `이웃한 항의 차이: ${diffLine}`,
        `그래서 ${blankIndex + 1}번째 항은 ${answer}입니다.`,
      ],
      meta: { family: famId, params },
    };
  }
  throw new Error('sequence: 조건을 만족하는 수열을 찾지 못했습니다');
}

/* ── 숫자 격자 ── */

function fitGrid(cells, blankIndex, mode) {
  const known = cells.map((v, i) => ({ v, i })).filter((x) => x.v != null);
  if (known.length < 5) return null;
  const at = (r, c) => cells[r * 3 + c];

  const ratioOrDiff = (v1, v2, gap) => {
    if (mode === 'add') {
      const d = (v2 - v1) / gap;
      return Number.isInteger(d) ? d : null;
    }
    if (v1 === 0 || v2 === 0) return null;
    const q = v2 / v1;
    if (q <= 0) return null;
    const r = Math.round(Math.pow(q, 1 / gap));
    if (r < 2) return null;
    return Math.abs(Math.pow(r, gap) - q) < 1e-9 ? r : null;
  };

  let step1 = null; // 행 방향(열 인덱스 증가)
  for (let r = 0; r < 3 && step1 === null; r++) {
    const cols = [0, 1, 2].filter((c) => at(r, c) != null);
    if (cols.length >= 2) {
      step1 = ratioOrDiff(at(r, cols[0]), at(r, cols[1]), cols[1] - cols[0]);
    }
  }
  if (step1 === null) return null;

  let step2 = null; // 열 방향(행 인덱스 증가)
  for (let c = 0; c < 3 && step2 === null; c++) {
    const rows = [0, 1, 2].filter((r) => at(r, c) != null);
    if (rows.length >= 2) {
      step2 = ratioOrDiff(at(rows[0], c), at(rows[1], c), rows[1] - rows[0]);
    }
  }
  if (step2 === null) return null;

  // 기준값 역산
  let base = null;
  for (const { v, i } of known) {
    const r = Math.floor(i / 3);
    const c = i % 3;
    const cand = mode === 'add'
      ? v - r * step2 - c * step1
      : v / (Math.pow(step2, r) * Math.pow(step1, c));
    if (cand == null || !Number.isFinite(cand)) continue;
    if (mode === 'add' && !Number.isInteger(cand)) continue;
    if (mode === 'mul' && !Number.isInteger(cand)) continue;
    if (base === null) base = cand;
    else if (base !== cand) return null;
  }
  if (base === null) return null;

  const predict = (i) => {
    const r = Math.floor(i / 3);
    const c = i % 3;
    return mode === 'add'
      ? base + r * step2 + c * step1
      : base * Math.pow(step2, r) * Math.pow(step1, c);
  };
  for (const { v, i } of known) if (predict(i) !== v) return null;
  return { predict, base, step1, step2 };
}

function genNumberGrid(rng, difficulty) {
  const blankChoices = [[1, 1], [0, 0], [0, 2], [2, 0], [2, 2], [0, 1], [2, 1], [1, 0], [1, 2]];

  for (let attempt = 0; attempt < 300; attempt++) {
    const mult = difficulty === 'hard' && rng.chance(0.4);
    let cells;
    let mode;
    if (mult) {
      mode = 'mul';
      const rm = rng.pick([2, 3]);
      const cm = rng.pick([2, 3]);
      const base = rng.range(1, 3);
      cells = [];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) cells.push(base * Math.pow(rm, r) * Math.pow(cm, c));
      }
      if (Math.max(...cells) > 1200) continue;
    } else {
      mode = 'add';
      const dr = rng.range(2, 9);
      let dc = rng.range(2, 9);
      if (dc === dr) dc = dc === 9 ? 3 : dc + 1;
      const base = rng.range(2, 18);
      cells = [];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) cells.push(base + r * dr + c * dc);
      }
      if (Math.max(...cells) > 200) continue;
    }

    const [br, bc] = rng.pick(blankChoices);
    const blankIndex = br * 3 + bc;
    const answer = cells[blankIndex];
    if (new Set(cells).size !== 9) continue;

    const masked = cells.map((v, i) => (i === blankIndex ? null : v));

    // 다른 해석(덧셈/곱셈)으로도 같은 답이 나오는지 확인
    const fits = ['add', 'mul'].map((m) => fitGrid(masked, blankIndex, m)).filter(Boolean);
    const answers = fits.map((f) => f.predict(blankIndex));
    if (answers.some((a) => a !== answer)) continue;

    // 보기
    const dr = mode === 'add' ? cells[3] - cells[0] : null;
    const dc = mode === 'add' ? cells[1] - cells[0] : null;
    const wrongs = [];
    const pushWrong = (v) => {
      if (!isInt(v) || v <= 0 || v === answer || v > 9999) return;
      if (wrongs.includes(v)) return;
      wrongs.push(v);
    };
    if (mode === 'add') {
      pushWrong(answer + dr);
      pushWrong(answer + dc);
      pushWrong(answer - dr);
      pushWrong(answer - dc);
      pushWrong(answer + dr + dc);
      pushWrong(answer + 10);
      pushWrong(answer - 10);
    } else {
      const ratio = cells[3] / cells[0];
      const ratio2 = cells[1] / cells[0];
      pushWrong(Math.round(answer * ratio));
      pushWrong(Math.round(answer * ratio2));
      pushWrong(Math.round(answer / ratio));
      pushWrong(Math.round(answer / ratio2));
      pushWrong(answer + 1);
      pushWrong(answer * 2);
      pushWrong(Math.round(answer * 1.5));
    }
    if (wrongs.length < 3) continue;

    const nearest = wrongs.slice().sort((x, y) => Math.abs(x - answer) - Math.abs(y - answer));
    const picked = [nearest[0]];
    for (const v of rng.shuffle(wrongs)) {
      if (picked.length >= 3) break;
      if (!picked.includes(v)) picked.push(v);
    }
    if (picked.length < 3) continue;

    const options = [{ kind: 'number', value: answer }, ...picked.map((v) => ({ kind: 'number', value: v }))];
    const shuffled = rng.shuffle(options.map((o, i) => ({ o, i })));
    const answerIndex = shuffled.findIndex((x) => x.i === 0);

    const r0 = Math.floor(blankIndex / 3);
    const c0 = blankIndex % 3;
    const explainLines = mode === 'add'
      ? [
        `세로(아래)로 한 칸 갈 때마다 ${dr}씩 커지고, 가로(오른쪽)로 한 칸 갈 때마다 ${dc}씩 커집니다.`,
        `빈칸(${r0 + 1}행 ${c0 + 1}열)은 ${cells[0]}에서 아래로 ${r0}칸, 오른쪽으로 ${c0}칸 간 값입니다.`,
        `${cells[0]} + ${r0}×${dr} + ${c0}×${dc} = ${answer}`,
      ]
      : [
        `아래로 한 칸 갈 때마다 ${cells[3] / cells[0]}배, 오른쪽으로 한 칸 갈 때마다 ${cells[1] / cells[0]}배가 됩니다.`,
        `빈칸(${r0 + 1}행 ${c0 + 1}열)은 ${cells[0]}에서 아래로 ${r0}칸, 오른쪽으로 ${c0}칸 간 값입니다.`,
        `${cells[0]} × ${cells[3] / cells[0]}^${r0} × ${cells[1] / cells[0]}^${c0} = ${answer}`,
      ];

    return {
      type: 'number',
      title: '숫자 격자',
      prompt: '규칙을 찾아 빈칸에 들어갈 숫자를 고르세요.',
      hint: '가로줄과 세로줄이 각각 얼마씩(또는 몇 배씩) 변하는지 따로 확인해 보세요.',
      question: { kind: 'grid', cells: masked, blankIndex, mode },
      options: shuffled.map((x) => x.o),
      answerIndex,
      answerLabel: `${answer}`,
      explain: explainLines,
      meta: { mode },
    };
  }
  throw new Error('grid: 조건을 만족하는 격자를 찾지 못했습니다');
}

function genNumberPuzzle(rng, difficulty) {
  return rng.chance(0.5) ? genSequence(rng, difficulty) : genNumberGrid(rng, difficulty);
}

/** 숫자 문제: 규칙을 만족하는 보기 인덱스 */
function numberSatisfying(p) {
  const q = p.question;
  if (q.kind === 'seq') {
    const fam = SEQ_FAMILIES.find((f) => f.id === q.family);
    const params = p.meta.params;
    const expected = fam.predict(params, q.blankIndex);
    return p.options.map((o, i) => (o.value === expected ? i : -1)).filter((i) => i >= 0);
  }
  const fits = ['add', 'mul'].map((m) => fitGrid(q.cells, q.blankIndex, m)).filter(Boolean);
  const valid = new Set(fits.map((f) => f.predict(q.blankIndex)));
  return p.options.map((o, i) => (valid.has(o.value) ? i : -1)).filter((i) => i >= 0);
}

/* ══════════════════════════════════════════════════════════
   6. 논리·암호 추론 (3자리 자물쇠)
   ══════════════════════════════════════════════════════════ */

export function allCodes() {
  const out = [];
  for (let a = 1; a <= 9; a++) {
    for (let b = 0; b <= 9; b++) {
      if (b === a) continue;
      for (let c = 0; c <= 9; c++) {
        if (c === a || c === b) continue;
        out.push([a, b, c]);
      }
    }
  }
  return out;
}

const ALL_CODES = allCodes();
const CODE_SPACE = ALL_CODES.length; // 648

function codeClues(code) {
  const [a, b, c] = code;
  const clues = [];
  const digits = [a, b, c];
  const has = (d) => digits.includes(d);

  for (let p = 0; p < 3; p++) {
    clues.push({
      kind: 'pos',
      text: `${p + 1}번째 자리 숫자는 ${code[p]}입니다.`,
      test: (x) => x[p] === code[p],
    });
  }

  for (let q = 0; q < 3; q++) {
    for (let p = 0; p < 3; p++) {
      if (p === q) continue;
      clues.push({
        kind: 'at',
        text: `숫자 ${code[q]}${josaDigit(code[q], '이', '가')} 들어 있지만 ${p + 1}번째 자리는 아닙니다.`,
        test: (x) => x.includes(code[q]) && x[p] !== code[q],
      });
    }
  }

  const absentDigits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !has(d));
  for (let i = 0; i < absentDigits.length; i++) {
    for (let j = i + 1; j < absentDigits.length; j++) {
      const [x, y] = [absentDigits[i], absentDigits[j]];
      clues.push({
        kind: 'absent',
        text: `숫자 ${x}${josaDigit(x, '과', '와')} ${y}${josaDigit(y, '은', '는')} 들어 있지 않습니다.`,
        test: (cd) => !cd.includes(x) && !cd.includes(y),
      });
    }
  }

  clues.push({
    kind: 'sum',
    text: `세 숫자의 합은 ${a + b + c}입니다.`,
    test: (x) => x[0] + x[1] + x[2] === a + b + c,
  });
  clues.push({
    kind: 'max',
    text: `가장 큰 숫자는 ${Math.max(a, b, c)}입니다.`,
    test: (x) => Math.max(...x) === Math.max(a, b, c),
  });
  clues.push({
    kind: 'min',
    text: `가장 작은 숫자는 ${Math.min(a, b, c)}입니다.`,
    test: (x) => Math.min(...x) === Math.min(a, b, c),
  });
  clues.push({
    kind: 'even',
    text: `세 숫자 중 짝수는 ${digits.filter((d) => d % 2 === 0).length}개입니다.`,
    test: (x) => x.filter((d) => d % 2 === 0).length === digits.filter((d) => d % 2 === 0).length,
  });
  clues.push({
    kind: 'order13',
    text: `1번째 숫자가 3번째 숫자보다 ${a > c ? '큽니다' : '작습니다'}.`,
    test: (x) => (a > c ? x[0] > x[2] : x[0] < x[2]),
  });
  clues.push({
    kind: 'gap12',
    text: `1번째와 2번째 숫자의 차이는 ${Math.abs(a - b)}입니다.`,
    test: (x) => Math.abs(x[0] - x[1]) === Math.abs(a - b),
  });
  clues.push({
    kind: 'sum12',
    text: `1번째와 2번째 숫자의 합은 ${a + b}입니다.`,
    test: (x) => x[0] + x[1] === a + b,
  });
  clues.push({
    kind: 'sum23',
    text: `2번째와 3번째 숫자의 합은 ${b + c}입니다.`,
    test: (x) => x[1] + x[2] === b + c,
  });
  return clues;
}

function selectClues(rng, code, maxClues, allowedKinds) {
  let cands = ALL_CODES;
  const chosen = [];
  const snapshots = [];
  const usedKinds = new Set();
  const pool = rng.shuffle(codeClues(code).filter((cl) => allowedKinds.includes(cl.kind)));

  while (cands.length > 1 && chosen.length < maxClues) {
    let best = null;
    let bestSize = Infinity;
    for (const cl of pool) {
      if (usedKinds.has(cl.kind)) continue;
      const kept = cands.filter(cl.test);
      if (kept.length === 0 || kept.length === cands.length) continue;
      if (kept.length < bestSize) {
        best = cl;
        bestSize = kept.length;
      }
    }
    if (!best) break;
    const after = cands.filter(best.test);
    snapshots.push({ before: cands, after, clue: best });
    chosen.push(best);
    usedKinds.add(best.kind);
    cands = after;
  }
  return { chosen, snapshots, final: cands };
}

function randomCode(rng) {
  const digits = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 3);
  if (digits[0] === 0) {
    const swap = digits.findIndex((d) => d !== 0);
    [digits[0], digits[swap]] = [digits[swap], digits[0]];
  }
  return digits;
}

function genLogicPuzzle(rng, difficulty) {
  const maxClues = difficulty === 'easy' ? 3 : difficulty === 'hard' ? 5 : 4;
  const allowedKinds = difficulty === 'easy'
    ? ['pos', 'sum', 'absent', 'max', 'at']
    : difficulty === 'hard'
      ? ['at', 'gap12', 'sum12', 'sum23', 'even', 'order13', 'min', 'max', 'absent', 'sum']
      : ['pos', 'at', 'sum', 'absent', 'max', 'min', 'even', 'order13', 'gap12', 'sum12', 'sum23'];

  for (let attempt = 0; attempt < 300; attempt++) {
    const code = randomCode(rng);
    const { chosen, snapshots, final } = selectClues(rng, code, maxClues, allowedKinds);
    if (final.length !== 1 || chosen.length < 3) continue;
    if (!final[0].every((d, i) => d === code[i])) continue;

    // 오답: 마지막 단서 직전까지 통과한 '아슬아슬한' 후보들
    const distractorPool = [];
    for (let i = snapshots.length - 1; i >= 0 && distractorPool.length < 3; i--) {
      for (const cand of snapshots[i].before) {
        if (cand.every((d, k) => d === code[k])) continue;
        const key = cand.join('');
        if (distractorPool.some((x) => x.join('') === key)) continue;
        distractorPool.push(cand);
        if (distractorPool.length >= 3) break;
      }
    }
    if (distractorPool.length < 3) continue;

    // 세 정답/오답이 모든 단서를 만족하지 않는지 재확인 (만족하면 그건 또 다른 정답)
    const okDistractors = distractorPool.filter((cand) => !chosen.every((cl) => cl.test(cand)));
    if (okDistractors.length < 3) continue;

    const options = [
      { kind: 'code', digits: code },
      ...okDistractors.slice(0, 3).map((d) => ({ kind: 'code', digits: d })),
    ];
    const shuffled = rng.shuffle(options.map((o, i) => ({ o, i })));
    const answerIndex = shuffled.findIndex((x) => x.i === 0);

    const explain = [`정답은 ${code.join(' · ')}입니다. 세 자리 숫자는 모두 다르고, 첫 자리는 0이 아닙니다.`];
    let prev = CODE_SPACE;
    snapshots.forEach((s, i) => {
      explain.push(`단서 ${i + 1} — ${s.clue.text} → 후보 ${prev}가지에서 ${s.after.length}가지로`);
      prev = s.after.length;
    });
    explain.push('모든 단서를 만족하는 암호는 하나뿐입니다.');

    return {
      type: 'logic',
      title: '암호 자물쇠',
      prompt: '아래 단서를 모두 만족하는 3자리 암호를 고르세요.',
      hint: '후보를 가장 많이 지워 주는 단서부터 적용해 보세요. 숫자의 합이나 "들어 있지 않은 숫자" 단서가 보통 가장 강력합니다.',
      question: { kind: 'logic', clues: chosen.map((c) => c.text), note: '세 자리 숫자는 모두 다르고, 첫 자리는 0이 아닙니다.' },
      options: shuffled.map((x) => x.o),
      answerIndex,
      answerLabel: code.join(' · '),
      explain,
      meta: { code, clueFns: chosen.map((c) => c.test) },
    };
  }
  throw new Error('logic: 단서 조합을 찾지 못했습니다');
}

function logicSatisfying(p) {
  // 단서를 코드에 대한 술어로 보관해 두고 전수 탐색으로 해를 확인한다
  const clues = p.meta && p.meta.clueFns;
  if (!clues || !clues.length) return [];
  const sols = ALL_CODES.filter((cd) => clues.every((fn) => fn(cd)));
  if (sols.length !== 1) return [];
  const target = sols[0].join('');
  const out = [];
  p.options.forEach((o, i) => {
    if (o.digits.join('') === target) out.push(i);
  });
  return out;
}

/** 논리 퍼즐을 단서 텍스트 없이 코드로 재검증하기 위한 전수 탐색 */
export function solveLogic(p) {
  const fns = p.meta.clueFns || [];
  if (!fns.length) return null;
  const sols = ALL_CODES.filter((cd) => fns.every((fn) => fn(cd)));
  return sols.map((cd) => cd.join(''));
}

/* ══════════════════════════════════════════════════════════
   7. 생성 · 검증
   ══════════════════════════════════════════════════════════ */

export function buildPuzzle({ type, difficulty = 'normal', seed, meta = {} }) {
  const rng = makeRng(seed != null ? seed : `${Date.now()}|${Math.random()}`);
  let lastError = null;

  for (let attempt = 0; attempt < 80; attempt++) {
    let puzzle = null;
    try {
      if (type === 'shape') puzzle = genShapeMatrix(rng, difficulty);
      else if (type === 'number') puzzle = genNumberPuzzle(rng, difficulty);
      else if (type === 'logic') puzzle = genLogicPuzzle(rng, difficulty);
      else throw new Error(`unknown type: ${type}`);
    } catch (err) {
      lastError = err;
      continue;
    }
    if (!puzzle) continue;
    puzzle.type = type;
    puzzle.difficulty = difficulty;
    puzzle.seed = String(seed);
    puzzle.mode = meta.mode || 'practice';
    puzzle.dateKey = meta.dateKey || null;
    const check = verifyPuzzle(puzzle);
    if (check.ok) return puzzle;
    lastError = new Error(`verify: ${check.problems.join(' / ')}`);
  }
  throw lastError || new Error('puzzle generation failed');
}

export function verifyPuzzle(p) {
  const problems = [];
  if (!p || typeof p !== 'object') return { ok: false, problems: ['no puzzle'] };
  if (!Array.isArray(p.options) || p.options.length !== 4) problems.push('보기는 4개여야 합니다');
  if (!Number.isInteger(p.answerIndex) || p.answerIndex < 0 || p.answerIndex > 3) problems.push('answerIndex 범위 오류');
  if (problems.length) return { ok: false, problems };

  const keys = p.options.map(optionKey);
  if (new Set(keys).size !== 4) problems.push('보기가 중복됩니다');

  let satisfying = [];
  if (p.type === 'shape') satisfying = shapeSatisfying(p);
  else if (p.type === 'number') satisfying = numberSatisfying(p);
  else if (p.type === 'logic') satisfying = logicSatisfying(p);
  else problems.push('알 수 없는 유형');

  if (satisfying.length !== 1) problems.push(`규칙을 만족하는 보기가 ${satisfying.length}개입니다`);
  else if (satisfying[0] !== p.answerIndex) problems.push('answerIndex가 정답과 다릅니다');

  if (p.type === 'number' && p.question.kind === 'seq') {
    const competing = seqCompetingAnswers(p.question.terms, p.question.blankIndex);
    const answer = p.question.terms[p.question.blankIndex];
    if (!competing.some((c) => c.answer === answer)) problems.push('의도한 규칙이 성립하지 않습니다');
    if (competing.some((c) => c.answer !== answer)) problems.push('다른 규칙으로 다른 답이 나옵니다');
  }
  if (p.type === 'number' && p.question.kind === 'grid') {
    const blank = p.question.blankIndex;
    const answer = p.options[p.answerIndex].value;
    for (const mode of ['add', 'mul']) {
      const fit = fitGrid(p.question.cells, blank, mode);
      if (fit && fit.predict(blank) !== answer) problems.push(`격자 ${mode} 해석이 다른 답을 냅니다`);
    }
  }
  if (p.type === 'logic') {
    const sols = solveLogic(p);
    if (sols && (sols.length !== 1 || sols[0] !== p.options[p.answerIndex].digits.join(''))) {
      problems.push(`논리 퍼즐 해가 ${sols.length}개입니다`);
    }
  }
  if (!p.explain || !p.explain.length) problems.push('해설이 없습니다');
  return { ok: problems.length === 0, problems };
}

/* ══════════════════════════════════════════════════════════
   8. 오늘의 퍼즐 (KST 날짜 시드)
   ══════════════════════════════════════════════════════════ */

const TYPE_CYCLE = ['shape', 'number', 'logic'];

export function dailyType(key) {
  const idx = ((dayIndex(key) % 3) + 3) % 3;
  return TYPE_CYCLE[idx];
}

export function dailyDifficulty(key) {
  // 일요일은 쉬움, 월·목요일은 어려움, 주말은 가볍게
  return ['easy', 'hard', 'normal', 'normal', 'hard', 'normal', 'easy'][weekdayOf(key)];
}

export function dailyPuzzle(dateKey = kstDateKey()) {
  const type = dailyType(dateKey);
  const difficulty = dailyDifficulty(dateKey);
  return buildPuzzle({
    type,
    difficulty,
    seed: `${ENGINE_VERSION}|daily|${dateKey}`,
    meta: { mode: 'daily', dateKey },
  });
}

export function practicePuzzle({ type, difficulty = 'normal', seed }) {
  const picked = type || TYPE_CYCLE[Math.floor(Math.random() * 3)];
  return buildPuzzle({
    type: picked,
    difficulty,
    seed: seed != null ? seed : `${ENGINE_VERSION}|practice|${Date.now()}|${Math.random()}`,
    meta: { mode: 'practice' },
  });
}

/* ══════════════════════════════════════════════════════════
   9. 등급 · 스트릭 · 공유
   ══════════════════════════════════════════════════════════ */

export function gradeFor({ attempts = 1, seconds = 60, hints = 0 } = {}) {
  const s = seconds + hints * 25;
  if (attempts === 1 && s <= 20) return { label: '번뜩이는 천재', iq: 145, stars: 5, emoji: '🧠', tone: 'top' };
  if (attempts === 1 && s <= 45) return { label: 'IQ 140', iq: 140, stars: 4, emoji: '⚡', tone: 'high' };
  if (attempts === 1) return { label: 'IQ 130', iq: 130, stars: 4, emoji: '🎯', tone: 'high' };
  if (attempts === 2 && s <= 90) return { label: 'IQ 118', iq: 118, stars: 3, emoji: '👏', tone: 'mid' };
  if (attempts === 2) return { label: 'IQ 112', iq: 112, stars: 3, emoji: '🙂', tone: 'mid' };
  if (attempts === 3) return { label: 'IQ 104', iq: 104, stars: 2, emoji: '💡', tone: 'low' };
  return { label: '끝까지 해냄', iq: 96, stars: 1, emoji: '💪', tone: 'low' };
}

export function computeStreak(results, todayKey) {
  if (!results) return 0;
  let key = results[todayKey] && results[todayKey].solved ? todayKey : addDaysKey(todayKey, -1);
  let streak = 0;
  let guard = 0;
  while (results[key] && results[key].solved && guard++ < 10000) {
    streak++;
    key = addDaysKey(key, -1);
  }
  return streak;
}

export function computeStats(results, todayKey) {
  const entries = Object.entries(results || {}).filter(([, r]) => r && r.solved);
  const total = entries.length;
  const times = entries.map(([, r]) => r.seconds).filter((s) => isInt(s) && s >= 0).sort((a, b) => a - b);
  const bestTime = times.length ? times[0] : null;
  const avgTime = times.length ? Math.round(times.reduce((s, v) => s + v, 0) / times.length) : null;
  const firstTry = entries.filter(([, r]) => r.attempts === 1).length;
  let bestStreak = 0;
  let run = 0;
  let prev = null;
  const keys = entries.map(([k]) => k).sort();
  for (const k of keys) {
    if (prev && addDaysKey(prev, 1) === k) run++;
    else run = 1;
    bestStreak = Math.max(bestStreak, run);
    prev = k;
  }
  bestStreak = Math.max(bestStreak, computeStreak(results, todayKey));
  return { total, bestTime, avgTime, firstTry, bestStreak, streak: computeStreak(results, todayKey) };
}

export function formatSeconds(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return m > 0 ? `${m}분 ${rest}초` : `${rest}초`;
}

export function attemptSquares(attempts, total = 4) {
  const n = Math.min(Math.max(attempts, 1), total);
  return '🟥'.repeat(n - 1) + '🟩' + '⬜'.repeat(Math.max(0, total - n));
}

export function shareText({ dateKey, attempts, seconds, grade, type, url = SITE_URL }) {
  const lines = [
    `🧠 오늘의 두뇌 퍼즐 ${dateKey}`,
    `${attemptSquares(attempts)} ${attempts}트 · ⏱️ ${Math.round(seconds)}초 · ${grade.label}`,
    `${TYPE_ICON[type] || ''} ${TYPE_LABEL[type] || ''}`.trim(),
    url,
  ];
  return lines.join('\n');
}

export function formatCountdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}
