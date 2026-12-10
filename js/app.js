/**
 * 오늘의 두뇌 퍼즐 — 화면 로직
 */
import {
  dailyPuzzle, practicePuzzle, kstDateKey, msUntilNextKstMidnight, formatCountdown,
  formatDateKo, formatSeconds, gradeFor, shareText, attemptSquares,
  computeStreak, computeStats, TYPE_LABEL, TYPE_ICON, DIFF_LABEL, SITE_URL,
} from './engine.js';

/* ══════════════════ 저장소 ══════════════════ */
const STORE_KEY = 'dbp.v1';

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') throw new Error('empty');
    return { v: 1, results: {}, prefs: {}, ...parsed };
  } catch {
    return { v: 1, results: {}, prefs: {} };
  }
}

const store = loadStore();
let saveTimer = null;
function saveStore() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch {
      /* 저장 공간이 없거나 시크릿 모드 — 무시 */
    }
  }, 60);
}

/* ══════════════════ 화면 모드 ══════════════════ */
const themeToggle = document.getElementById('themeToggle');

function preferredTheme() {
  if (store.prefs && store.prefs.theme) return store.prefs.theme;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
  themeToggle.title = theme === 'light' ? '어두운 화면으로' : '밝은 화면으로';
}

applyTheme(preferredTheme());

themeToggle.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  store.prefs.theme = next;
  saveStore();
  applyTheme(next);
});

/* ══════════════════ 탭 전환 ══════════════════ */
const tabToday = document.getElementById('tabToday');
const tabPractice = document.getElementById('tabPractice');
const viewToday = document.getElementById('viewToday');
const viewPractice = document.getElementById('viewPractice');

let activeView = 'today';
function showView(view) {
  activeView = view;
  const isToday = view === 'today';
  viewToday.hidden = !isToday;
  viewPractice.hidden = isToday;
  tabToday.classList.toggle('is-active', isToday);
  tabPractice.classList.toggle('is-active', !isToday);
  tabToday.setAttribute('aria-selected', String(isToday));
  tabPractice.setAttribute('aria-selected', String(!isToday));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
tabToday.addEventListener('click', () => showView('today'));
tabPractice.addEventListener('click', () => showView('practice'));

/* ══════════════════ 도형 SVG ══════════════════ */
const SVG_NS = 'http://www.w3.org/2000/svg';
const SHAPE_PATHS = {
  // 오른쪽을 가리키는 화살표
  arrow: 'M -13 -8 L 3 -8 L 3 -17 L 17 0 L 3 17 L 3 8 L -13 8 Z',
  // 직각삼각형
  triangle: 'M -12 -12 L -12 12 L 14 12 Z',
  // ㄴ자(엘) 조각
  L: 'M -12 -12 L -2 -12 L -2 2 L 12 2 L 12 12 L -12 12 Z',
};

function shapeSvg(attrs, cls = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('role', 'img');
  svg.setAttribute('class', `shape ${cls}`.trim());
  svg.setAttribute('aria-label', shapeDescription(attrs));
  const count = attrs.count || 1;
  const positions = count === 1 ? [0] : count === 2 ? [-17, 17] : [-28, 0, 28];
  const scale = count === 1 ? 1 : count === 2 ? 0.76 : 0.58;
  for (const x of positions) {
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('transform', `translate(${50 + x} 50) rotate(${attrs.rotation || 0}) scale(${scale})`);
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', SHAPE_PATHS[attrs.kind] || SHAPE_PATHS.arrow);
    path.setAttribute('class', `fill-${attrs.fill}`);
    g.appendChild(path);
    svg.appendChild(g);
  }
  return svg;
}

function shapeDescription(attrs) {
  const kind = { arrow: '화살표', triangle: '삼각형', L: 'ㄴ자' }[attrs.kind] || '도형';
  const fill = { outline: '테두리만', solid: '꽉 채움', tint: '옅게 채움' }[attrs.fill] || '';
  return `${kind} ${attrs.count}개, ${attrs.rotation}도 회전, ${fill}`;
}

/* ══════════════════ 공용 유틸 ══════════════════ */
const pad2 = (n) => String(n).padStart(2, '0');
const clockOf = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
};

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

const toastEl = document.getElementById('toast');
let toastTimer = null;
function toast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  requestAnimationFrame(() => toastEl.classList.add('is-on'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('is-on');
    setTimeout(() => { toastEl.hidden = true; }, 240);
  }, 2200);
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    throw new Error('no clipboard');
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/* ══════════════════ 세션(문제 풀이 상태) ══════════════════ */
const WRONG_LINES = [
  '아쉬워요. 규칙을 한 번 더 볼까요?',
  '좋은 시도예요. 다른 줄을 비교해 보세요.',
  '거의 다 왔어요! 남은 보기에서 다시 골라 보세요.',
];

function createSession(opts) {
  const session = {
    ...opts,
    el: {
      prompt: document.querySelector(opts.prompt),
      board: document.querySelector(opts.board),
      options: document.querySelector(opts.options),
      timer: document.querySelector(opts.timer),
      attempts: opts.attempts ? document.querySelector(opts.attempts) : null,
      hintBtn: document.querySelector(opts.hintBtn),
      hint: document.querySelector(opts.hint),
      feedback: document.querySelector(opts.feedback),
      explain: document.querySelector(opts.explain),
      explainList: document.querySelector(opts.explainList),
      result: opts.result ? document.querySelector(opts.result) : null,
      nextBtn: opts.nextBtn ? document.querySelector(opts.nextBtn) : null,
      count: opts.count ? document.querySelector(opts.count) : null,
    },
    puzzle: null,
    solved: false,
    attempts: 0,
    wrong: new Set(),
    hintUsed: false,
    startedAt: 0,
    timerId: null,
    solvedCount: 0,
  };
  session.el.hintBtn.addEventListener('click', () => revealHint(session));
  return session;
}

function startTimer(session) {
  stopTimer(session);
  session.startedAt = Date.now();
  const tick = () => {
    session.el.timer.textContent = clockOf(Date.now() - session.startedAt);
  };
  tick();
  session.timerId = setInterval(tick, 500);
}

function stopTimer(session) {
  if (session.timerId) {
    clearInterval(session.timerId);
    session.timerId = null;
  }
}

function updateAttempts(session) {
  if (session.el.attempts) session.el.attempts.textContent = `${session.attempts} / 4`;
}

function renderPuzzle(session, puzzle) {
  session.puzzle = puzzle;
  session.solved = false;
  session.attempts = 0;
  session.wrong.clear();
  session.hintUsed = false;

  const { el: nodes } = session;
  nodes.prompt.textContent = '';
  const label = el('span', 'prompt-label', puzzle.title);
  nodes.prompt.appendChild(label);
  nodes.prompt.appendChild(document.createTextNode(puzzle.prompt));

  renderBoard(session);
  renderOptions(session);

  nodes.feedback.textContent = '';
  nodes.feedback.className = 'feedback';
  nodes.explain.hidden = true;
  nodes.explainList.textContent = '';
  nodes.hint.hidden = true;
  nodes.hint.textContent = puzzle.hint;
  nodes.hintBtn.hidden = false;
  nodes.hintBtn.textContent = '💡 힌트 보기';
  if (nodes.result) {
    nodes.result.hidden = true;
    nodes.result.textContent = '';
  }
  if (nodes.nextBtn) nodes.nextBtn.textContent = '새 문제';
  updateAttempts(session);
  startTimer(session);
}

function renderBoard(session) {
  const { puzzle } = session;
  const q = puzzle.question;
  const board = session.el.board;
  board.textContent = '';

  if (q.kind === 'shape') {
    const matrix = el('div', 'matrix');
    q.cells.forEach((attrs, i) => {
      const cell = el('div', `cell${i === q.blank ? ' is-blank' : ''}`);
      if (i === q.blank) cell.appendChild(el('span', '', '?'));
      else cell.appendChild(shapeSvg(attrs));
      matrix.appendChild(cell);
    });
    board.appendChild(matrix);
    return;
  }

  if (q.kind === 'seq') {
    const row = el('div', 'seq');
    q.terms.forEach((value, i) => {
      const blank = i === q.blankIndex;
      row.appendChild(el('div', `seq-cell${blank ? ' is-blank' : ''}`, blank ? '?' : String(value)));
    });
    board.appendChild(row);
    return;
  }

  if (q.kind === 'grid') {
    const grid = el('div', 'numgrid');
    q.cells.forEach((value, i) => {
      const blank = i === q.blankIndex;
      grid.appendChild(el('div', `num-cell${blank ? ' is-blank' : ''}`, blank ? '?' : String(value)));
    });
    board.appendChild(grid);
    return;
  }

  // 암호 추리
  const lock = el('div', 'lock');
  for (let i = 0; i < 3; i++) lock.appendChild(el('div', 'lock-slot', '?'));
  board.appendChild(lock);

  const list = el('ul', 'clues');
  q.clues.forEach((text, i) => {
    const li = el('li');
    li.appendChild(el('span', 'clue-num', String(i + 1)));
    li.appendChild(el('span', '', text));
    list.appendChild(li);
  });
  board.appendChild(list);
  if (q.note) board.appendChild(el('p', 'board-note', q.note));
}

function optionVisual(opt) {
  if (opt.kind === 'shape') {
    const svg = shapeSvg(opt.attrs);
    svg.setAttribute('aria-hidden', 'true');
    svg.removeAttribute('aria-label');
    return svg;
  }
  if (opt.kind === 'number') return el('span', 'opt-num', String(opt.value));
  const wrap = el('span', 'opt-code');
  opt.digits.forEach((d) => wrap.appendChild(el('span', '', String(d))));
  return wrap;
}

function renderOptions(session) {
  const wrap = session.el.options;
  wrap.textContent = '';
  session.puzzle.options.forEach((opt, i) => {
    const btn = el('button', 'opt');
    btn.type = 'button';
    btn.dataset.index = String(i);
    btn.setAttribute('aria-label', `${'ABCD'[i]} 보기: ${describeOption(opt)}`);
    btn.appendChild(el('span', 'opt-key', 'ABCD'[i]));
    const visual = el('span', 'opt-visual');
    visual.appendChild(optionVisual(opt));
    btn.appendChild(visual);
    btn.addEventListener('click', () => choose(session, i));
    wrap.appendChild(btn);
  });
}

function describeOption(opt) {
  if (opt.kind === 'shape') return shapeDescription(opt.attrs);
  if (opt.kind === 'number') return String(opt.value);
  return opt.digits.join(' ');
}

function revealHint(session) {
  if (!session.puzzle || session.solved) return;
  session.hintUsed = true;
  session.el.hint.hidden = false;
  session.el.hintBtn.textContent = '💡 힌트를 봤어요';
}

function choose(session, index) {
  if (!session.puzzle || session.solved || session.wrong.has(index)) return;
  const buttons = [...session.el.options.children];
  session.attempts += 1;
  updateAttempts(session);

  if (index === session.puzzle.answerIndex) {
    solve(session, index);
    return;
  }

  session.wrong.add(index);
  const btn = buttons[index];
  if (btn) {
    btn.classList.add('is-wrong');
    btn.disabled = true;
  }
  session.el.feedback.textContent = WRONG_LINES[(session.attempts - 1) % WRONG_LINES.length];
  session.el.feedback.className = 'feedback is-no';
}

function solve(session, index) {
  session.solved = true;
  const seconds = Math.max(1, Math.round((Date.now() - session.startedAt) / 1000));
  stopTimer(session);
  session.el.timer.textContent = clockOf(seconds * 1000);

  const buttons = [...session.el.options.children];
  buttons.forEach((b, i) => {
    b.disabled = true;
    if (i === index) b.classList.add('is-correct');
  });

  session.el.feedback.textContent = `정답! ${formatSeconds(seconds)} 만에 풀었습니다.`;
  session.el.feedback.className = 'feedback is-ok';
  session.el.hintBtn.hidden = true;
  showExplain(session);
  session.onSolved(session, { seconds });
}

function showExplain(session) {
  const list = session.el.explainList;
  list.textContent = '';
  session.puzzle.explain.forEach((line) => list.appendChild(el('li', '', line)));
  session.el.explain.hidden = false;
}

/* ══════════════════ 오늘의 퍼즐 ══════════════════ */
let dateKey = kstDateKey();

const todaySession = createSession({
  mode: 'daily',
  prompt: '#todayPrompt',
  board: '#todayBoard',
  options: '#todayOptions',
  timer: '#todayTimer',
  attempts: '#todayAttempts',
  hintBtn: '#todayHintBtn',
  hint: '#todayHint',
  feedback: '#todayFeedback',
  explain: '#todayExplain',
  explainList: '#todayExplainList',
  result: '#todayResult',
  onSolved: (session, info) => {
    const grade = gradeFor({ attempts: session.attempts, seconds: info.seconds, hints: session.hintUsed ? 1 : 0 });
    const record = {
      solved: true,
      attempts: session.attempts,
      seconds: info.seconds,
      hints: session.hintUsed ? 1 : 0,
      grade,
      type: session.puzzle.type,
      at: Date.now(),
    };
    if (!store.results[dateKey]) {
      store.results[dateKey] = record;
      saveStore();
    }
    const saved = store.results[dateKey];
    showTodayResult(saved, { justSolved: true });
    renderStats();
    renderStreakChip();
  },
});

const dateChip = document.getElementById('dateChip');
const typeChip = document.getElementById('typeChip');
const diffChip = document.getElementById('diffChip');
const streakChip = document.getElementById('streakChip');

function loadToday() {
  dateKey = kstDateKey();
  let puzzle;
  try {
    puzzle = dailyPuzzle(dateKey);
  } catch (err) {
    console.error(err);
    document.getElementById('todayPrompt').textContent = '문제를 만들지 못했어요. 페이지를 새로 고치면 다시 시도합니다.';
    return;
  }

  dateChip.textContent = formatDateKo(dateKey);
  typeChip.textContent = `${TYPE_ICON[puzzle.type]} ${TYPE_LABEL[puzzle.type]}`;
  diffChip.textContent = DIFF_LABEL[puzzle.difficulty];
  diffChip.dataset.diff = puzzle.difficulty;

  renderPuzzle(todaySession, puzzle);
  renderStreakChip();

  const saved = store.results[dateKey];
  if (saved && saved.solved) restoreSolved(puzzle, saved);
}

function restoreSolved(puzzle, saved) {
  const session = todaySession;
  session.solved = true;
  session.attempts = saved.attempts;
  stopTimer(session);
  session.el.timer.textContent = clockOf(saved.seconds * 1000);
  updateAttempts(session);
  [...session.el.options.children].forEach((b, i) => {
    b.disabled = true;
    if (i === puzzle.answerIndex) b.classList.add('is-correct');
  });
  session.el.feedback.textContent = '오늘의 퍼즐은 이미 완료했어요. 해설로 다시 확인해 보세요.';
  session.el.feedback.className = 'feedback is-ok';
  session.el.hintBtn.hidden = true;
  showExplain(session);
  showTodayResult(saved, { justSolved: false });
}

function showTodayResult(record, { justSolved }) {
  const box = todaySession.el.result;
  if (!box) return;
  const grade = record.grade || gradeFor({ attempts: record.attempts, seconds: record.seconds });
  const streak = computeStreak(store.results, dateKey);
  const text = shareText({
    dateKey,
    attempts: record.attempts,
    seconds: record.seconds,
    grade,
    type: todaySession.puzzle.type,
    url: SITE_URL,
  });

  box.textContent = '';
  box.hidden = false;

  const top = el('div', 'result-top');
  top.appendChild(el('span', 'result-emoji', grade.emoji));
  const head = el('div');
  head.appendChild(el('h2', 'result-headline', justSolved ? `정답! ${grade.label}` : `오늘의 등급 · ${grade.label}`));
  head.appendChild(el('p', 'result-sub', `${formatDateKo(dateKey)} · ${TYPE_LABEL[todaySession.puzzle.type]} · ${DIFF_LABEL[todaySession.puzzle.difficulty]}`));
  top.appendChild(head);
  box.appendChild(top);

  const rows = el('div', 'result-rows');
  const addRow = (label, value, cls) => {
    const row = el('div', 'result-row');
    row.appendChild(el('span', '', label));
    const b = el('b', cls || '', '');
    if (cls === 'squares') b.textContent = `${attemptSquares(record.attempts)} ${record.attempts}트`;
    else b.textContent = value;
    row.appendChild(b);
    rows.appendChild(row);
  };
  addRow('시도', '', 'squares');
  addRow('소요 시간', formatSeconds(record.seconds));
  addRow('연속 참여', `🔥 ${streak}일`);
  box.appendChild(rows);

  const shareBtn = el('button', 'result-share', '📋 결과 복사하기');
  shareBtn.type = 'button';
  shareBtn.addEventListener('click', async () => {
    const ok = await copyText(text);
    toast(ok ? '결과를 복사했어요. 붙여넣기 해 보세요!' : '복사가 막혔어요. 아래 결과를 직접 선택해 주세요.');
  });
  box.appendChild(shareBtn);

  const actions = el('div', 'result-actions');
  const practiceBtn = el('button', 'ghost-btn', '연습 모드에서 더 풀기 →');
  practiceBtn.type = 'button';
  practiceBtn.addEventListener('click', () => {
    showView('practice');
    if (!practiceSession.puzzle) newPractice();
  });
  actions.appendChild(practiceBtn);
  box.appendChild(actions);

  box.appendChild(el('pre', 'result-preview', text));
}

function renderStreakChip() {
  const streak = computeStreak(store.results, dateKey);
  streakChip.textContent = `🔥 ${streak}일 연속`;
  streakChip.classList.toggle('is-hot', streak >= 3);
  streakChip.title = streak > 0 ? `연속 ${streak}일 참여 중` : '오늘 풀면 연속 기록이 시작됩니다';
}

function renderStats() {
  const s = computeStats(store.results, dateKey);
  document.getElementById('statStreak').textContent = s.streak;
  document.getElementById('statBest').textContent = s.bestStreak;
  document.getElementById('statTotal').textContent = s.total;
  document.getElementById('statFirst').textContent = s.firstTry;
  document.getElementById('statBestTime').textContent = s.bestTime != null ? `${s.bestTime}초` : '—';
  document.getElementById('statAvg').textContent = s.avgTime != null ? `${s.avgTime}초` : '—';
}

/* ══════════════════ 연습 모드 ══════════════════ */
const practiceState = { type: 'all', diff: 'normal' };

const practiceSession = createSession({
  mode: 'practice',
  prompt: '#practicePrompt',
  board: '#practiceBoard',
  options: '#practiceOptions',
  timer: '#practiceTimer',
  hintBtn: '#practiceHintBtn',
  hint: '#practiceHint',
  feedback: '#practiceFeedback',
  explain: '#practiceExplain',
  explainList: '#practiceExplainList',
  nextBtn: '#practiceNewBtn',
  count: '#practiceCount',
  onSolved: (session, info) => {
    session.solvedCount += 1;
    if (session.el.count) session.el.count.textContent = `${session.solvedCount}문제`;
    if (session.el.nextBtn) session.el.nextBtn.textContent = '다음 문제 →';
    toast(`정답! ${formatSeconds(info.seconds)} · ${gradeFor({ attempts: session.attempts, seconds: info.seconds, hints: session.hintUsed ? 1 : 0 }).label}`);
  },
});

function newPractice() {
  let puzzle;
  try {
    puzzle = practicePuzzle({
      type: practiceState.type === 'all' ? undefined : practiceState.type,
      difficulty: practiceState.diff,
    });
  } catch (err) {
    console.error(err);
    practiceSession.el.feedback.textContent = '문제를 만들지 못했어요. 다시 눌러 주세요.';
    practiceSession.el.feedback.className = 'feedback is-no';
    return;
  }
  renderPuzzle(practiceSession, puzzle);
}

document.getElementById('practiceNewBtn').addEventListener('click', () => newPractice());

function bindChips(containerId, dataKey, onPick) {
  const container = document.getElementById(containerId);
  container.addEventListener('click', (event) => {
    const btn = event.target.closest('.pill');
    if (!btn || !container.contains(btn)) return;
    [...container.querySelectorAll('.pill')].forEach((p) => p.classList.toggle('is-on', p === btn));
    onPick(btn.dataset[dataKey]);
    newPractice();
  });
}

bindChips('typeChips', 'type', (v) => { practiceState.type = v; });
bindChips('diffChips', 'diff', (v) => { practiceState.diff = v; });

/* ══════════════════ 카운트다운 ══════════════════ */
const countdownEl = document.getElementById('countdown');

function tickCountdown() {
  const left = msUntilNextKstMidnight();
  countdownEl.textContent = formatCountdown(left);
  const nowKey = kstDateKey();
  if (nowKey !== dateKey) {
    // 자정이 지나 새 문제가 나온 시점
    loadToday();
    renderStats();
    toast('새로운 오늘의 퍼즐이 나왔어요!');
  }
}

/* ══════════════════ 키보드 ══════════════════ */
document.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const tag = (event.target && event.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  const key = event.key.toLowerCase();
  const map = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };

  if (activeView === 'today') {
    if (map[key] != null) {
      event.preventDefault();
      choose(todaySession, map[key]);
      return;
    }
    if (key === 'h') revealHint(todaySession);
    if (key === 'p') showView('practice');
    return;
  }

  if (map[key] != null) {
    event.preventDefault();
    choose(practiceSession, map[key]);
    return;
  }
  if (key === 'h') { revealHint(practiceSession); return; }
  if (key === 'enter' || key === 'n') {
    if (practiceSession.solved || !practiceSession.puzzle) newPractice();
  }
});

/* ══════════════════ 시작 ══════════════════ */
loadToday();
renderStats();
tickCountdown();
setInterval(tickCountdown, 1000);

// 첫 연습 문제는 연습 탭을 처음 열 때 만든다
tabPractice.addEventListener('click', () => {
  if (!practiceSession.puzzle) newPractice();
});

// 화면 복귀 시 시간 갱신(백그라운드에서 타이머가 멈춘 경우 대비)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && todaySession.puzzle && !todaySession.solved) {
    todaySession.el.timer.textContent = clockOf(Date.now() - todaySession.startedAt);
  }
});
