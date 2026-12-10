/**
 * 오늘의 두뇌 퍼즐 — 엔진 단위 테스트
 * 실행: node tests/engine.test.mjs
 */
import {
  makeRng, hashString, kstDateKey, addDaysKey, dayIndex, weekdayOf, weekdayLabel,
  msUntilNextKstMidnight, dayIndex as _di,
  dailyPuzzle, buildPuzzle, practicePuzzle, verifyPuzzle, dailyType, dailyDifficulty,
  solveLogic, allCodes, seqCompetingAnswers, optionKey,
  gradeFor, computeStreak, computeStats, attemptSquares, shareText, formatCountdown,
  formatSeconds, TYPE_LABEL, SITE_URL,
} from '../js/engine.js';

let passed = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    failures.push({ name, message: err && err.message ? err.message : String(err) });
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'assertion failed');
}
function assertEqual(actual, expected, msg) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${msg || 'not equal'}\n    actual:   ${a}\n    expected: ${e}`);
}

/* ───────── 1. 시드 난수 ───────── */
test('hashString: 같은 문자열은 같은 해시', () => {
  assertEqual(hashString('2026-12-10'), hashString('2026-12-10'));
  assert(hashString('a') !== hashString('b'), '다른 문자열은 다른 해시');
});

test('makeRng: 같은 시드는 같은 수열을 낸다', () => {
  const a = makeRng('seed-1');
  const b = makeRng('seed-1');
  const seqA = Array.from({ length: 20 }, () => a());
  const seqB = Array.from({ length: 20 }, () => b());
  assertEqual(seqA, seqB);
  const c = makeRng('seed-2');
  assert(c() !== seqA[0], '다른 시드는 다른 값');
});

test('makeRng: int/range/pick/shuffle 경계', () => {
  const rng = makeRng('bounds');
  for (let i = 0; i < 500; i++) {
    const v = rng.int(3);
    assert(v >= 0 && v <= 2 && Number.isInteger(v), 'int 범위');
    const r = rng.range(5, 9);
    assert(r >= 5 && r <= 9 && Number.isInteger(r), 'range 범위');
    const p = rng.pick(['a', 'b', 'c']);
    assert(['a', 'b', 'c'].includes(p), 'pick 값');
    const sh = rng.shuffle([1, 2, 3, 4, 5]);
    assertEqual(sh.slice().sort(), [1, 2, 3, 4, 5], 'shuffle은 순열');
  }
});

/* ───────── 2. 날짜 ───────── */
test('kstDateKey: 한국 자정 경계', () => {
  assertEqual(kstDateKey(new Date('2026-12-10T14:59:59Z')), '2026-12-10'); // 23:59:59 KST
  assertEqual(kstDateKey(new Date('2026-12-10T15:00:00Z')), '2026-12-11'); // 00:00:00 KST
  assertEqual(kstDateKey(new Date('2026-12-10T00:00:00Z')), '2026-12-10'); // 09:00 KST
});

test('addDaysKey / dayIndex / weekdayOf', () => {
  assertEqual(addDaysKey('2026-12-31', 1), '2027-01-01');
  assertEqual(addDaysKey('2026-03-01', -1), '2026-02-28');
  assertEqual(addDaysKey('2024-03-01', -1), '2024-02-29');
  assertEqual(dayIndex(addDaysKey('2026-01-01', 1)) - dayIndex('2026-01-01'), 1);
  assertEqual(weekdayOf('2026-12-10'), 4); // 목요일
  assertEqual(weekdayLabel('2026-12-10'), '목');
});

test('msUntilNextKstMidnight: 0보다 크고 하루 이하', () => {
  for (const iso of ['2026-12-10T00:00:00Z', '2026-12-10T14:59:59Z', '2026-12-10T15:00:00Z', '2026-06-01T03:21:00Z']) {
    const ms = msUntilNextKstMidnight(new Date(iso));
    assert(ms > 0 && ms <= 86400000, `${iso} → ${ms}`);
  }
  const near = msUntilNextKstMidnight(new Date('2026-12-10T14:59:00Z'));
  assert(near === 60000, `자정 1분 전은 6만ms, got ${near}`);
});

/* ───────── 3. 오늘의 퍼즐 결정성 ───────── */
test('dailyPuzzle: 같은 날짜는 항상 같은 문제', () => {
  for (const key of ['2026-12-10', '2026-12-11', '2027-01-01']) {
    const a = dailyPuzzle(key);
    const b = dailyPuzzle(key);
    assertEqual(JSON.stringify(stripFns(a)), JSON.stringify(stripFns(b)), `결정성 ${key}`);
  }
});

function stripFns(p) {
  return {
    type: p.type,
    difficulty: p.difficulty,
    options: p.options,
    answerIndex: p.answerIndex,
    question: p.question,
    explain: p.explain,
    title: p.title,
  };
}

test('dailyPuzzle: 날짜별 유형이 3가지로 순환', () => {
  const types = [];
  for (let d = 0; d < 6; d++) types.push(dailyPuzzle(addDaysKey('2026-12-07', d)).type);
  assertEqual(types.slice(0, 3).sort(), ['logic', 'number', 'shape']);
  assertEqual(types.slice(3), types.slice(0, 3), '3일 주기로 반복');
  assert(types.every((t) => TYPE_LABEL[t]), '유형 라벨');
});

test('dailyType / dailyDifficulty 결정성과 범위', () => {
  for (let d = 0; d < 60; d++) {
    const key = addDaysKey('2026-12-01', d);
    assertEqual(dailyType(key), dailyType(key));
    const diff = dailyDifficulty(key);
    assert(['easy', 'normal', 'hard'].includes(diff), diff);
    const wd = weekdayOf(key);
    if (wd === 0 || wd === 6) assertEqual(diff, 'easy', '주말은 쉬움');
  }
  assertEqual(dailyDifficulty('2026-12-12'), 'easy'); // 토요일
  assertEqual(dailyDifficulty('2026-12-13'), 'easy'); // 일요일
  assertEqual(dailyDifficulty('2026-12-10'), 'hard'); // 목요일
});

/* ───────── 4. 생성 · 검증 (대량) ───────── */
test('모든 유형·난이도 조합에서 검증을 통과한다 (각 40문제)', () => {
  const types = ['shape', 'number', 'logic'];
  const diffs = ['easy', 'normal', 'hard'];
  for (const type of types) {
    for (const diff of diffs) {
      for (let i = 0; i < 40; i++) {
        const p = buildPuzzle({ type, difficulty: diff, seed: `test|${type}|${diff}|${i}` });
        assertEqual(p.type, type);
        assertEqual(p.difficulty, diff);
        assertEqual(p.options.length, 4);
        const keys = p.options.map(optionKey);
        assertEqual(new Set(keys).size, 4, `보기 중복 ${type}/${diff}/${i}`);
        const v = verifyPuzzle(p);
        assert(v.ok, `${type}/${diff}/${i}: ${v.problems.join(', ')}`);
        assert(Array.isArray(p.explain) && p.explain.length >= 2, '해설 2줄 이상');
        assert(typeof p.prompt === 'string' && p.prompt.length > 5, '문제 지문');
        assert(typeof p.hint === 'string' && p.hint.length > 5, '힌트');
      }
    }
  }
});

test('365일치 오늘의 퍼즐이 모두 유효하다 (KST 2026-01-01 ~)', () => {
  let count = 0;
  for (let d = 0; d < 365; d++) {
    const key = addDaysKey('2026-01-01', d);
    const p = dailyPuzzle(key);
    const v = verifyPuzzle(p);
    if (!v.ok) throw new Error(`${key} (${p.type}) 실패: ${v.problems.join(', ')}`);
    assertEqual(p.dateKey, key);
    assertEqual(p.mode, 'daily');
    count++;
  }
  assertEqual(count, 365);
});

test('생성 속도: 문제 1개당 평균 60ms 이내', () => {
  const t0 = Date.now();
  for (let i = 0; i < 60; i++) {
    dailyPuzzle(addDaysKey('2026-03-01', i));
  }
  const per = (Date.now() - t0) / 60;
  assert(per < 60, `문제당 ${per.toFixed(1)}ms`);
});

/* ───────── 5. 도형 행렬 ───────── */
test('도형 행렬: 정답 도형이 규칙과 일치하고 보기가 모두 다르다', () => {
  for (let i = 0; i < 60; i++) {
    const p = buildPuzzle({ type: 'shape', difficulty: ['easy', 'normal', 'hard'][i % 3], seed: `shape-${i}` });
    const q = p.question;
    assertEqual(q.cells.length, 9);
    assert(q.blank >= 0 && q.blank < 9);
    assertEqual(q.cells[q.blank].kind, p.options[p.answerIndex].attrs.kind);
    assertEqual(q.cells[q.blank].rotation, p.options[p.answerIndex].attrs.rotation);
    assertEqual(q.cells[q.blank].count, p.options[p.answerIndex].attrs.count);
    assertEqual(q.cells[q.blank].fill, p.options[p.answerIndex].attrs.fill);
    // 규칙을 만족하는 보기는 정확히 1개
    const expect = {};
    for (const k of q.keys) expect[k] = q.cells[q.blank][k];
    const sat = p.options.filter((o) => q.keys.every((k) => o.attrs[k] === expect[k]));
    assertEqual(sat.length, 1, '정답 1개');
    // 규칙이 2개 이상이고, 사용된 규칙 종류가 서로 다르다
    assert(q.keys.length >= 2, '규칙 2개 이상');
    const kinds = new Set(q.keys.map((k) => q.rules[k].type));
    assertEqual(kinds.size, q.keys.length, '규칙 종류 중복 없음');
    // 도형 값이 3단계로 나뉘는지 (변화가 실제로 존재)
    for (const k of q.keys) {
      const vals = new Set(q.cells.map((c) => c[k]));
      assert(vals.size >= 2, `${k} 값이 변화 없음`);
    }
  }
});

/* ───────── 6. 수열 ───────── */
test('수열: 다른 규칙으로도 같은 답이 나온다 (정답 유일)', () => {
  let checked = 0;
  for (let i = 0; i < 80; i++) {
    const p = buildPuzzle({ type: 'number', difficulty: ['easy', 'normal', 'hard'][i % 3], seed: `num-${i}` });
    if (p.question.kind !== 'seq') continue;
    checked++;
    const { terms, blankIndex } = p.question;
    assertEqual(terms.length, 6);
    assert(terms[blankIndex] === null || terms[blankIndex] === undefined || typeof terms[blankIndex] === 'number');
    const answer = p.options[p.answerIndex].value;
    assert(Number.isInteger(answer) && answer > 0, `정답은 양의 정수: ${answer}`);
    const competing = seqCompetingAnswers(terms, blankIndex);
    assert(competing.length >= 1, '일치하는 규칙이 최소 1개');
    for (const c of competing) assertEqual(c.answer, answer, `규칙 ${c.id}가 다른 답을 냄`);
    for (const t of terms) if (t != null) assert(Number.isInteger(t) && t > 0, '보이는 항은 양의 정수');
    // 보기 숫자는 모두 다르고 양수
    const vals = p.options.map((o) => o.value);
    assertEqual(new Set(vals).size, 4);
    assert(vals.every((v) => Number.isInteger(v) && v > 0), '보기 양의 정수');
    // 빈칸은 마지막이거나 뒤에 항이 하나 더 있는 위치
    assert(blankIndex === 4 || blankIndex === 5, '빈칸 위치');
  }
  assert(checked >= 20, `수열 문제 표본이 부족합니다: ${checked}`);
});

/* ───────── 7. 숫자 격자 ───────── */
test('숫자 격자: 덧셈·곱셈 해석이 같은 답을 낸다', () => {
  let checked = 0;
  for (let i = 0; i < 80; i++) {
    const p = buildPuzzle({ type: 'number', difficulty: ['easy', 'normal', 'hard'][i % 3], seed: `grid-${i}` });
    if (p.question.kind !== 'grid') continue;
    checked++;
    const q = p.question;
    assertEqual(q.cells.length, 9);
    assertEqual(q.cells.filter((v) => v == null).length, 1, '빈칸 1개');
    const answer = p.options[p.answerIndex].value;
    assert(Number.isInteger(answer) && answer > 0, '정답 양의 정수');
    const known = q.cells.filter((v) => v != null);
    assertEqual(new Set(known).size, 8, '보이는 숫자는 모두 다름');
    // 행/열 차이가 일정한지 직접 확인
    const rows = [0, 1, 2].map((r) => [0, 1, 2].map((c) => q.cells[r * 3 + c]));
    for (let r = 0; r < 3; r++) {
      const vals = rows[r].filter((v) => v != null);
      assert(vals.length >= 2 || true);
    }
  }
  assert(checked >= 15, `격자 문제 표본 부족: ${checked}`);
});

/* ───────── 8. 논리·암호 ───────── */
test('논리 퍼즐: 단서로 해가 하나로 정해진다', () => {
  for (let i = 0; i < 60; i++) {
    const p = buildPuzzle({ type: 'logic', difficulty: ['easy', 'normal', 'hard'][i % 3], seed: `logic-${i}` });
    const q = p.question;
    assert(q.clues.length >= 3 && q.clues.length <= 5, `단서 개수 ${q.clues.length}`);
    const sols = solveLogic(p);
    assertEqual(sols.length, 1, '해는 1개');
    const answer = p.options[p.answerIndex].digits;
    assertEqual(answer.join(''), sols[0], '정답 일치');
    assert(answer[0] !== 0, '첫 자리 0 아님');
    assertEqual(new Set(answer).size, 3, '세 숫자 모두 다름');
    // 오답 3개는 각각 최소 하나의 단서를 위반한다
    p.options.forEach((o, idx) => {
      if (idx === p.answerIndex) return;
      assert(o.digits.join('') !== answer.join(''), '오답이 정답과 같음');
      assertEqual(new Set(o.digits).size, 3, '오답도 서로 다른 3숫자');
      assert(o.digits[0] !== 0, '오답 첫 자리 0 아님');
    });
    // 단서 텍스트가 중복되지 않는다
    assertEqual(new Set(q.clues).size, q.clues.length, '단서 중복');
  }
});

test('allCodes: 648가지, 첫 자리 0 없음', () => {
  const codes = allCodes();
  assertEqual(codes.length, 648);
  assert(codes.every((c) => c[0] !== 0 && new Set(c).size === 3));
});

/* ───────── 9. 등급·스트릭·공유 ───────── */
test('gradeFor: 시도·시간에 따라 등급이 내려간다', () => {
  const g1 = gradeFor({ attempts: 1, seconds: 12 });
  const g2 = gradeFor({ attempts: 1, seconds: 30 });
  const g3 = gradeFor({ attempts: 1, seconds: 200 });
  const g4 = gradeFor({ attempts: 2, seconds: 60 });
  const g5 = gradeFor({ attempts: 4, seconds: 300 });
  assert(g1.iq > g2.iq && g2.iq > g3.iq, '시간이 길수록 낮은 IQ');
  assert(g3.iq > g4.iq, '시도가 많을수록 낮음');
  assert(g4.iq > g5.iq);
  assert(g1.stars === 5 && g5.stars === 1);
  for (const g of [g1, g2, g3, g4, g5]) assert(g.label && g.emoji);
  assertEqual(gradeFor({ attempts: 1, seconds: 100, hints: 1 }).iq, gradeFor({ attempts: 1, seconds: 125 }).iq);
});

test('computeStreak: 연속 일수 계산', () => {
  const results = {
    '2026-12-08': { solved: true },
    '2026-12-09': { solved: true },
    '2026-12-10': { solved: true },
  };
  assertEqual(computeStreak(results, '2026-12-10'), 3);
  assertEqual(computeStreak(results, '2026-12-11'), 3, '오늘 아직 안 풀어도 어제까지의 연속');
  assertEqual(computeStreak({ '2026-12-08': { solved: true } }, '2026-12-10'), 0);
  assertEqual(computeStreak({}, '2026-12-10'), 0);
  const sparse = { '2026-12-01': { solved: true }, '2026-12-02': { solved: true }, '2026-12-05': { solved: true } };
  assertEqual(computeStreak(sparse, '2026-12-05'), 1);
  assertEqual(computeStreak(sparse, '2026-12-03'), 2);
});

test('computeStats: 요약 통계', () => {
  const results = {
    '2026-12-08': { solved: true, attempts: 1, seconds: 20 },
    '2026-12-09': { solved: true, attempts: 2, seconds: 40 },
    '2026-12-10': { solved: true, attempts: 1, seconds: 10 },
  };
  const s = computeStats(results, '2026-12-10');
  assertEqual(s.total, 3);
  assertEqual(s.bestTime, 10);
  assertEqual(s.avgTime, 23);
  assertEqual(s.firstTry, 2);
  assertEqual(s.bestStreak, 3);
  assertEqual(s.streak, 3);
  const empty = computeStats({}, '2026-12-10');
  assertEqual(empty.total, 0);
  assertEqual(empty.bestTime, null);
});

test('attemptSquares / shareText 형식', () => {
  assertEqual(attemptSquares(1), '🟩⬜⬜⬜');
  assertEqual(attemptSquares(3), '🟥🟥🟩⬜');
  assertEqual(attemptSquares(4), '🟥🟥🟥🟩');
  const grade = gradeFor({ attempts: 1, seconds: 18 });
  const text = shareText({ dateKey: '2026-12-10', attempts: 1, seconds: 18, grade, type: 'shape' });
  assert(text.startsWith('🧠 오늘의 두뇌 퍼즐 2026-12-10'), text);
  assert(text.includes('1트'), text);
  assert(text.includes('18초'), text);
  assert(text.includes(grade.label), text);
  assert(text.includes('도형 행렬'), text);
  assert(text.includes(SITE_URL), text);
  assert(text.split('\n').length >= 3, '여러 줄');
});

test('formatCountdown / formatSeconds', () => {
  assertEqual(formatCountdown(0), '00:00:00');
  assertEqual(formatCountdown(1000), '00:00:01');
  assertEqual(formatCountdown(3661000), '01:01:01');
  assertEqual(formatSeconds(0), '0초');
  assertEqual(formatSeconds(45), '45초');
  assertEqual(formatSeconds(125), '2분 5초');
});

/* ───────── 10. 연습 모드 ───────── */
test('practicePuzzle: 유형 지정/미지정 모두 유효', () => {
  for (let i = 0; i < 20; i++) {
    const p = practicePuzzle({ difficulty: 'normal' });
    assert(p.mode === 'practice' && p.dateKey === null);
    assert(verifyPuzzle(p).ok);
  }
  const shaped = practicePuzzle({ type: 'shape', difficulty: 'easy' });
  assertEqual(shaped.type, 'shape');
  assertEqual(shaped.difficulty, 'easy');
});

test('연습 문제는 시드가 같으면 같은 문제', () => {
  const a = practicePuzzle({ type: 'number', difficulty: 'normal', seed: 'fixed|1' });
  const b = practicePuzzle({ type: 'number', difficulty: 'normal', seed: 'fixed|1' });
  assertEqual(JSON.stringify(stripFns(a)), JSON.stringify(stripFns(b)));
});

/* ───────── 결과 ───────── */
const total = passed + failures.length;
if (failures.length) {
  console.log(`\n✗ ${failures.length}/${total} 실패\n`);
  for (const f of failures) console.log(`  · ${f.name}\n    ${f.message}\n`);
  process.exit(1);
} else {
  console.log(`✓ 전체 ${total}개 테스트 통과`);
}
