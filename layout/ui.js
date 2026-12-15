// ===== 画面の表示と操作 =====
// game.js の計算結果(S)を、画面に表示する。

const $ = (id) => document.getElementById(id);
const DIFF_LABEL = ['', '★1', '★2', '★3'];
const DIFFICULTY_NAME = { normal: 'Normal', hard: 'Hard', expert: 'Expert' };

let stage = 1;           // 決断画面: 1 = 選ぶ / 2 = 結果と解説
let lastResult = null;
let timer = null;
let screenMode = 'title'; // title | intro | ending | end | null
let resetArmed = false;
let selectedDifficulty = 'normal'; // 難易度
let companyName = '';   // 会社名(タイトル画面で入力)
let debugEventSelecting = false;
let debugPreviewMode = false;
let debugDatabaseRefreshing = false;
let jobsHelpOpen = false;
let employeeHelpOpen = false;
let reportsOpen = false;
let reportPeriod = 'monthly';
const investDetailOpen = {};
let offerSkillGateOfferId = null;
let offerSkillGateNavigationMode = false;
let endingSequenceStep = 0;
let endingSequenceTimer = null;
let endingPlaying = false;
let endingStep = 0;
let endingTimer = null;
let endingFade = 0;
let endView = 'result';   // 終了画面: 'result' = 結果 / 'town' = 街だけ見る
let mobileTimelineCollapsed = window.matchMedia('(max-width: 700px)').matches;
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isTouchDevice = () => window.matchMedia('(max-width: 700px)').matches;

// ----- 部品 -----
function avatar(skill, label) {
  return `<svg class="px" viewBox="0 0 8 8" role="img" aria-label="${label}">` +
    '<rect class="skin" x="2" y="0" width="4" height="3"/><rect class="hair" x="2" y="0" width="4" height="1"/>' +
    `<rect class="b-${skill}" x="1" y="3" width="6" height="3" style="fill:${skillColor(skill)}"/>` +
    '<rect class="legs" x="2" y="6" width="1" height="2"/><rect class="legs" x="5" y="6" width="1" height="2"/></svg>';
}
const SKILL_ICON = { design: 'pen', dev: 'pc', test: 'bug', infra: 'bug', security: 'shield' };
const skillTag = (sk, state) => `<span class="stag ${state || ''}" title="${SKILL_HELP[sk]}">${SKILL_ICON[sk] ? pxiSvg(SKILL_ICON[sk], 18) : ''}${SKILLS[sk]}</span>`;
const pips = (lv, max) => '<span class="pips">' + Array.from({ length: max }, (_, i) => `<span class="${i < lv ? 'on' : ''}"></span>`).join('') + '</span>';
const seg = (cur, max, cells) => {
  const on = Math.floor(clamp(cur / max, 0, 1) * cells + 1e-9);
  return '<div class="seg">' + Array.from({ length: cells }, (_, i) => `<span class="${i < on ? 'on' : ''}"></span>`).join('') + '</div>';
};
const leftText = (job) => { const l = remainDays(job); return l >= 0 ? `残り${l}日` : `${-l}日遅れ`; };
const progressPct = (job) => {
  if (job.work <= 0) return 0;
  if (job.progress >= job.work) return 100;
  return Math.min(99, Math.max(0, Math.floor(job.progress / job.work * 100)));
};
const employeeStats = (e) => Object.entries(EMPLOYEE_STAT_LABELS)
  .map(([key, label]) => `${label} ${e.stats?.[key] ?? 0}/100`).join(' / ');
const employeeStatus = (e) => {
  const salesRest = e.sales && e.salesCooldownUntil > S.day ? `（休止中 あと${e.salesCooldownUntil - S.day}日）` : '';
  if (isAbsent(e)) return `休職中（あと${e.absentUntil - S.day}日）`;
  if (e.sales) return `営業担当${salesRest}`;
  const job = e.job ? jobById(e.job) : null;
  return job ? `「${job.name}」を担当中` : '待機中';
};
const employeeStatusMarkup = (e) => {
  const away = isAbsent(e);
  return `<div class="employee-status ${away ? 'employee-status-away' : ''}"${away ? ` data-employee-away="${e.absentUntil}"` : ''}>${employeeStatus(e)}</div>`;
};
const employeeMoraleMarkup = (e) => {
  const morale = clamp(Number(e.morale) || 0, 0, 100);
  const level = morale < EMPLOYEE_RESIGN_MORALE_THRESHOLD ? 'low' : morale < EMPLOYEE_LOW_MORALE_THRESHOLD ? 'warn' : 'good';
  return `<div class="employee-morale">
    <div class="employee-morale-row"><span>士気</span><strong class="morale-${level}">${morale}/100</strong></div>
    <div class="morale-bar"><span class="morale-${level}" style="width:${morale}%"></span></div>
  </div>`;
};
const requirementSkills = (job) => ['design', 'dev', 'security', 'infra']
  .filter((skill) => Number(job.requirements?.[skill]) > 0);
const requirementText = (job) => requirementSkills(job)
  .map((skill) => `${SKILLS[skill]} ${getProjectNeed(
    Number(job.requirements?.[skill]) || 0,S.difficulty)}`)
  .join(' / ');
const requirementProgressText = (job, employees) => requirementSkills(job)
  .map((skill) => {
    const total = abilityTotalWithoutSkillMatch(employees, skill);
    const required = getProjectNeed(
      Number(job.requirements?.[skill]) || 0, S.difficulty);
    const status = total >= required ? 'pos' : 'neg';
    return `<span class="${status}">${SKILLS[skill]} ${total}/${required}</span>`;
  })
  .join(' / ');
function unlockSkillStatus(job) {
  const difficulty = Number(job.diff);
  const required = difficulty <= 1
    ? 0
    : difficulty === 2
      ? getMidUnlockSkill(S.difficulty)
      : getHighUnlockSkill(S.difficulty);
  const skills = requirementSkills(job).map((key) => ({
    key,
    label: SKILLS[key] || key,
    value: getSpecialtySkill(key)
  }));
  const missingSkills = difficulty <= 1
    ? []
    : skills.filter((skill) => skill.value === null);
  const deficiencies = difficulty <= 1
    ? []
    : skills.filter((skill) => skill.value !== null && skill.value < required);
  return {
    difficulty,
    required,
    skills,
    missingSkills,
    deficiencies,
    meets: missingSkills.length === 0 && deficiencies.length === 0
  };
}
const unlockSkillText = (job) => {
  const status = unlockSkillStatus(job);
  if (status.skills.length === 0) return '';
  if (status.difficulty <= 1) {
    return status.missingSkills.length
      ? `<div class="small neg">受注には${status.missingSkills.map((skill) => skill.label).join('・')}の社員が必要です。</div>`
      : '';
  }
  const color = status.meets ? '#2a9d6f' : '#d14b4b';
  return `<div class="small" style="color:${color};">${'★'.repeat(status.difficulty)}の案件を受注するには、必要な職種ごとに能力${status.required}以上の社員が1人必要です。</div>`;
};
function meetsUnlockSkill(job) {
  return unlockSkillStatus(job).meets;
}
async function fetchJson(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${url} の読み込みに失敗しました (${response.status})`);
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(`${url} がJSONを返していません。npm startでサーバーを起動してください`);
  }
  return response.json();
}

// ----- 画面の切り替え -----
// 「街へ戻る」ボタンに、キー M(マップ)を割り当てる(ボタンの文言か data-go に「街」「town」があるものを探す)
function tagTownButton() {
  document.querySelectorAll('#page-home button, #page-home a').forEach((b) => {
    if (b.dataset.key) return;
    if (b.dataset.go === 'town' || (b.textContent.includes('街') && b.textContent.includes('戻'))) {
      b.dataset.key = 'M';
      b.setAttribute('aria-keyshortcuts', 'M');
    }
  });
}

function showPage(name, force = false) {
  if (name === 'company') name = 'home';
  const eventPage = S.recruiting ? 'recruit' : null;
  if (!force && (S.pending || eventPage) && name !== eventPage) return;
  ['town', 'home', 'jobs', 'assignment', 'employees', 'recruit', 'upgrades', 'invest-event'].forEach((p) => 
    $('page-' + p).classList.toggle('hidden', p !== name));
  document.querySelector('.bottom-nav').classList.toggle('hidden', name === 'town');
  $('timeline-container').classList.toggle('hidden', name === 'town');   // 街の画面では「会社の歩み」を隠す
  document.querySelectorAll('.nav').forEach((b) => {
    const active = b.dataset.go === name;
    b.classList.toggle('active', active);
    if (active) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  currentPage = name;
  tagTownButton();
  const hud = document.querySelector('.hud');
  if (hud) hud.classList.toggle('on-town', name === 'town');   // 街の画面ではヘッダーの太陽・月を隠す
  fitTownHeight();
}

function showPageFromShortcut(name) {
  showPage(name);
  if (currentPage !== name || S.pending || S.recruiting) return;
  document.querySelector(`.nav[data-go="${name}"]`)?.focus();
}

// 街の画面は下のメニューがないので、枠の下の余白が上と同じ細さになるまで枠を伸ばす
let currentPage = 'town';
function fitTownHeight() {
  const pc = $('page-container');
  pc.style.overflowY = '';   // 街の画面もスクロールできる(クリア・評価が隠れないように)
  if (currentPage !== 'town' || window.innerWidth <= 700) { pc.style.height = ''; return; }
  pc.style.height = '';
  const top = pc.getBoundingClientRect().top + window.scrollY;
  const gap = parseFloat(getComputedStyle(document.body).paddingTop) || 24;   // 上の余白と同じ
  pc.style.height = Math.max(300, window.innerHeight - top - gap - 3) + 'px';  // 3 = 枠線
}
window.addEventListener('resize', fitTownHeight);

function updateMobileHeaderHeight() {
  if (!window.matchMedia('(max-width: 700px)').matches) {
    document.documentElement.style.removeProperty('--mobile-hud-height');
    document.documentElement.style.removeProperty('--mobile-fixed-header-height');
    return;
  }
  const hud = document.querySelector('.hud');
  const timebar = document.querySelector('.timebar');
  if (!hud || !timebar) return;
  const hudHeight = Math.ceil(hud.getBoundingClientRect().height);
  const timebarHeight = Math.ceil(timebar.getBoundingClientRect().height);
  document.documentElement.style.setProperty('--mobile-hud-height', `${hudHeight}px`);
  document.documentElement.style.setProperty('--mobile-fixed-header-height', `${hudHeight + timebarHeight}px`);
}

window.addEventListener('resize', updateMobileHeaderHeight);
window.addEventListener('DOMContentLoaded', updateMobileHeaderHeight);
const hudForMobileHeader = document.querySelector('.hud');
if (hudForMobileHeader && 'ResizeObserver' in window) {
  const headerResizeObserver = new ResizeObserver(updateMobileHeaderHeight);
  headerResizeObserver.observe(hudForMobileHeader);
  const timebarForMobileHeader = document.querySelector('.timebar');
  if (timebarForMobileHeader) headerResizeObserver.observe(timebarForMobileHeader);
}
updateMobileHeaderHeight();

function toast(text, kind) {
  const el = document.createElement('div');
  el.className = 'toast ' + (kind || '');
  el.textContent = text;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 3800);
}
function flushNotices() {
  S.notices.splice(0).forEach((n) => toast(n.text, n.kind));
}

// ----- ホーム -----
const SEASONS = {
  spring: { name: '春', sky: '#ffdfe9', band: '#fff0f4', grass: '#b8e6a8', far1: '#f3c4d6', far2: '#d9c4f0', tree: '#f7a8c4', roof: '#ffb59e', page: '#ffe9f0', deco: ['#ffb6cf', '#ffd6e4'], n: 36, sz: 1.6 },
  summer: { name: '夏', sky: '#4fb6f0', band: '#9fdcf8', grass: '#5fcf8a', far1: '#8ec7ea', far2: '#a9b8ef', tree: '#1f9a62', roof: '#ff8f6e', page: '#d5f3ff', deco: [], n: 0, sz: 0 },
  autumn: { name: '秋', sky: '#ffc89a', band: '#ffe2c0', grass: '#d9c47a', far1: '#e8b49a', far2: '#caa0b8', tree: '#e0693a', roof: '#c2453a', page: '#ffe9d2', deco: ['#e0693a', '#f0a030'], n: 24, sz: 1.6 },
  winter: { name: '冬', sky: '#6f86b8', band: '#a9bde0', grass: '#f1f6fb', far1: '#8ea0c8', far2: '#9a94c8', tree: '#2f7f62', roof: '#e8f0ff', page: '#e3ecf8', deco: ['#ffffff'], n: 56, sz: 1.2 }
};
function seasonOf(day) {
  const month = dateOf(day).getMonth();
  return month >= 2 && month <= 4 ? 'spring' : month >= 5 && month <= 7 ? 'summer' : month >= 8 && month <= 10 ? 'autumn' : 'winter';
}
const SKILL_COLOR = { design: '#6dcfb2', dev: '#ffb59e', test: '#ffe08a', infra: '#ffe08a', security: '#cbbcf3', sales: '#ff8fb1' };
const SKILL_ORDER = ['design', 'dev', 'test', 'infra', 'security', 'sales'];   // 社員一覧の並び順(職種ごと)
const skillColor = (skill) => SKILL_COLOR[skill] || '#d5d5d5';
const bySkill = (list) => list.slice().sort((a, b) => (SKILL_ORDER.indexOf(a.skill) - SKILL_ORDER.indexOf(b.skill)) || (a.id - b.id));
const skillLegend = () => '<div class="chips">' + SKILL_ORDER.filter((k) => k !== 'infra').map((k) => `<span class="stag" style="background:${skillColor(k)}">${SKILLS[k]}</span>`).join('') + '</div>';
// ----- 街の背景(山・ビル街・木・街灯など) -----
const bgRect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const bgRnd = (i) => ((i * 9301 + 49297) % 233280) / 233280;   // 毎回同じ並びになる疑似乱数
function bgHills(color, base, amp, seed) {
  let out = '';
  for (let x = 0; x < 200; x += 4) {
    const h = Math.round(base + amp * (Math.sin(x / 23 + seed) + 0.6 * Math.sin(x / 9 + seed * 2)));
    out += bgRect(x, 72 - h, 4, h, color);
  }
  return out;
}
function bgSkyline(theme) {
  const blocks = [[2, 10, 26], [14, 12, 34], [28, 9, 22], [39, 13, 38], [53, 10, 28], [133, 11, 30], [146, 12, 40], [160, 9, 24], [171, 13, 36], [186, 11, 28]];
  return blocks.map(([x, w, h], i) => {
    let out = bgRect(x, 72 - h, w, h, i % 2 ? theme.far2 : theme.far1);
    for (let r = 0; r < Math.floor(h / 7); r++) {
      for (let k = 0; k < Math.floor(w / 4); k++) {
        if (bgRnd(i * 31 + r * 7 + k) > 0.35) out += bgRect(x + 1.5 + k * 4, 72 - h + 3 + r * 7, 2, 2.6, theme.win || theme.band);
      }
    }
    return out;
  }).join('');
}
// 動く背景のアニメーション(街の絵の中だけで使う)。再描画されても位置が飛ばないよう、開始位置は時刻から決める
const BG_ANIM_CSS = `
  .bg-cloud { animation: bg-drift var(--t) linear infinite; animation-delay: var(--delay); }
  .bg-fly { animation: bg-fly var(--t) linear infinite; animation-delay: var(--delay); }
  .bg-bob { animation: bg-bob 1.6s ease-in-out infinite; }
  .bg-wing-a { animation: bg-flap-a .5s steps(1, end) infinite; }
  .bg-wing-b { animation: bg-flap-b .5s steps(1, end) infinite; }
  .bg-tree { transform-box: fill-box; transform-origin: 50% 100%; animation: bg-sway 4s ease-in-out infinite; animation-delay: var(--delay); }
  @keyframes bg-drift { from { transform: translateX(-40px); } to { transform: translateX(230px); } }
  @keyframes bg-fly { from { transform: translateX(-20px); } to { transform: translateX(220px); } }
  @keyframes bg-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }
  @keyframes bg-flap-a { 0% { opacity: 1; } 50% { opacity: 0; } }
  @keyframes bg-flap-b { 0% { opacity: 0; } 50% { opacity: 1; } }
  @keyframes bg-sway { 0%, 100% { transform: rotate(-1.2deg); } 50% { transform: rotate(1.2deg); } }
  .bg-lane { animation: bg-lane-r var(--t) linear infinite; animation-delay: var(--delay); }
  .bg-lane-l { animation: bg-lane-l var(--t) linear infinite; animation-delay: var(--delay); }
  .bg-hop { animation: bg-hop 1.2s ease-in-out infinite; }
  .lw-run { transform-box: fill-box; transform-origin: 50% 50%; animation: lw-run var(--t, 24s) linear infinite; animation-delay: var(--d, 0s); }
  .bg-carp { transform-box: fill-box; transform-origin: 0% 50%; animation: bg-wave 2.4s ease-in-out infinite; animation-delay: var(--delay); }
  .bg-rise { animation: bg-rise 6s ease-in-out infinite; }
  .bg-flow { transform-box: fill-box; transform-origin: 0% 50%; animation: bg-flow 2.4s ease-in-out infinite; animation-delay: var(--delay, 0s); }
  .bg-tail { transform-box: fill-box; transform-origin: 0% 50%; animation: bg-tail 1.6s ease-in-out infinite; animation-delay: var(--delay, 0s); }
  .bg-glow { animation: bg-glow 1.8s ease-in-out infinite; }
  .bg-ghost { animation: bg-ghost 6s ease-in-out infinite; }
  @keyframes bg-lane-r { to { transform: translateX(var(--l)); } }
  @keyframes bg-lane-l { to { transform: translateX(calc(var(--l) * -1)); } }
  @keyframes lw-run { 0% { transform: translateX(0) scaleX(1); } 49.9% { transform: translateX(var(--w)) scaleX(1); } 50% { transform: translateX(var(--w)) scaleX(-1); } 99.9% { transform: translateX(0) scaleX(-1); } 100% { transform: translateX(0) scaleX(1); } }
  @keyframes bg-hop { 0%, 100% { transform: translateY(0); } 35%, 50% { transform: translateY(-3.5px); } 75% { transform: translateY(0); } }
  @keyframes bg-wave { 0%, 100% { transform: rotate(-3deg) translateY(0); } 50% { transform: rotate(3deg) translateY(-1px); } }
  @keyframes bg-flow { 0%, 100% { transform: rotate(-5deg); } 50% { transform: rotate(5deg); } }
  @keyframes bg-tail { 0%, 100% { transform: rotate(-9deg); } 50% { transform: rotate(9deg); } }
  @keyframes bg-rise { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
  @keyframes bg-glow { 0%, 100% { opacity: 1; } 50% { opacity: .55; } }
  @keyframes bg-ghost { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(6px, -3px); } }
  .bg-kite, .bg-strip { transform-box: fill-box; transform-origin: 50% 0%; animation: bg-swing 3s ease-in-out infinite; animation-delay: var(--delay, 0s); }
  .bg-burst { transform-origin: 0 0; animation: bg-burst 3.6s ease-out infinite; animation-delay: var(--delay); }
  .bg-rain { animation: bg-rain .7s linear infinite; }
  .bg-sleigh { animation: bg-sleigh var(--t) linear infinite; animation-delay: var(--delay); }
  @keyframes bg-swing { 0%, 100% { transform: rotate(-7deg); } 50% { transform: rotate(7deg); } }
  @keyframes bg-burst { 0% { transform: scale(.15); opacity: 1; } 55% { transform: scale(1); opacity: 1; } 100% { transform: scale(1.2); opacity: 0; } }
  @keyframes bg-rain { to { transform: translateY(20px); } }
  @keyframes bg-sleigh { from { transform: translateX(-26px); } to { transform: translateX(230px); } }
  .lw-sway { transform-box: fill-box; transform-origin: var(--o, 50% 100%); animation: lw-sway var(--p, 2s) ease-in-out infinite; animation-delay: var(--d, 0s); }
  .lw-gl { animation: lw-gl 1.7s steps(1) infinite; }
  .lw-tail { transform-box: fill-box; transform-origin: 0% 100%; animation: lw-tail 1.8s ease-in-out infinite; }
  .lw-blink { animation: lw-blink 4s steps(1) infinite; }
  .lw-tw { transform-box: fill-box; transform-origin: 50% 50%; animation: lw-tw 1.2s ease-in-out infinite; animation-delay: var(--d, 0s); }
  .lw-lfx { animation: lw-lfx var(--t) linear infinite; animation-delay: var(--delay); }
  .lw-lfy { animation: lw-lfy 1.9s ease-in-out infinite; animation-delay: var(--d, 0s); }
  .lw-lfr { transform-box: fill-box; transform-origin: 50% 50%; animation: lw-lfr 2.6s linear infinite; animation-delay: var(--d, 0s); }
  @keyframes lw-sway { 0%, 100% { transform: rotate(calc(var(--a, 5deg) * -1)); } 50% { transform: rotate(var(--a, 5deg)); } }
  @keyframes lw-gl { 0% { opacity: 1; } 30% { opacity: .35; } 45% { opacity: 1; } 75% { opacity: .6; } }
  @keyframes lw-tail { 0%, 100% { transform: rotate(-12deg); } 50% { transform: rotate(14deg); } }
  @keyframes lw-blink { 0%, 90% { opacity: 1; } 93%, 97% { opacity: 0; } }
  @keyframes lw-tw { 0%, 100% { transform: scale(.45) rotate(0deg); opacity: .4; } 50% { transform: scale(1.15) rotate(45deg); opacity: 1; } }
  @keyframes lw-lfx { from { transform: translateX(-10px); } to { transform: translateX(215px); } }
  @keyframes lw-lfy { 0%, 100% { transform: translateY(-4px); } 50% { transform: translateY(4px); } }
  @keyframes lw-lfr { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .lw-sway, .lw-gl, .lw-tail, .lw-blink, .lw-tw, .lw-lfx, .lw-lfy, .lw-lfr { animation: none; } }
  @media (prefers-reduced-motion: reduce) { .bg-cloud, .bg-fly, .bg-bob, .bg-wing-a, .bg-wing-b, .bg-tree, .bg-lane, .bg-lane-l, .bg-hop, .lw-run, .bg-carp, .bg-rise, .bg-glow, .bg-ghost, .bg-kite, .bg-strip, .bg-burst, .bg-rain, .bg-sleigh { animation: none; } }`;
const bgPhase = (frac, period) => -((Date.now() / 1000 + frac * period) % period).toFixed(2);   // frac = 最初の位置(0〜1)
const bgCloud = (y, s, period, seed, color = '#fff') => `<g class="bg-cloud" style="--t:${period}s;--delay:${bgPhase(seed, period)}s">${bgRect(0, y, 22 * s, 5 * s, color)}${bgRect(4 * s, y - 3 * s, 14 * s, 4 * s, color)}</g>`;
const bgBird = (y, period, frac, color = '#2e504a', wing = 2) => `<g class="bg-fly" style="--t:${period}s;--delay:${bgPhase(frac, period)}s"><g transform="translate(0 ${y})"><g class="bg-bob">`
  + bgRect(0, 0, 3, 1, color)
  + `<g class="bg-wing-a">${bgRect(-wing, -1, wing, 1, color)}${bgRect(3, -1, wing, 1, color)}</g>`
  + `<g class="bg-wing-b">${bgRect(-wing, 1, wing, 1, color)}${bgRect(3, 1, wing, 1, color)}</g></g></g></g>`;
const bgBirds = () => bgBird(38, 30, 0.15) + bgBird(45, 38, 0.55) + bgBird(33, 46, 0.85);
const bgBats = () => bgBird(30, 24, 0.1, '#2a1b3d', 3) + bgBird(40, 30, 0.45, '#2a1b3d', 3) + bgBird(26, 36, 0.8, '#2a1b3d', 3);
function bgTree(x, y, theme, snow, big) {
  const w = 16 * big;
  let out = bgRect(x + w / 2 - 1.5, y + 10 * big, 3, 14 * big, '#7a5a46')
    + bgRect(x, y + 4 * big, w, 9 * big, theme.tree) + bgRect(x + 3 * big, y, w - 6 * big, 6 * big, theme.tree) + bgRect(x + 2 * big, y + 2 * big, w - 4 * big, 3 * big, theme.tree);
  if (snow) out += bgRect(x + 3 * big, y - 1, w - 6 * big, 2.2, '#fff') + bgRect(x + 1, y + 3.5 * big, 3, 1.6, '#fff');
  return `<g class="bg-tree" style="--delay:${-(x % 4)}s">${out}</g>`;
}
const bgLamp = (x) => bgRect(x, 56, 1.6, 22, '#2e504a') + bgRect(x - 3, 54, 8, 3, '#2e504a') + bgRect(x - 2, 55, 6, 1.6, '#ffe08a') + bgRect(x - 1, 52.5, 4, 1.6, '#2e504a');
function bgFlowers(snow) {
  const colors = ['#ff8fb1', '#ffe08a', '#fff', '#cbbcf3'];
  let out = '';
  for (let i = 0; i < 26; i++) {
    const x = 6 + bgRnd(i + 3) * 188, y = 76 + bgRnd(i + 11) * 8;
    if (x > 66 && x < 134 && y > 70) continue;   // 会社の前は空けておく
    out += bgRect(x, y, 1.6, 1.6, snow ? '#cfe0ee' : colors[i % 4]);
  }
  return out;
}
function bgFence() {
  const post = (x) => bgRect(x, 74, 2, 7, '#fff7ea', 'stroke="#2e504a" stroke-width=".4"');
  let out = '';
  for (let x = 2; x < 68; x += 5) out += post(x);
  out += bgRect(2, 76, 66, 1.4, '#fff7ea', 'stroke="#2e504a" stroke-width=".3"');
  for (let x = 134; x < 198; x += 5) out += post(x);
  out += bgRect(134, 76, 64, 1.4, '#fff7ea', 'stroke="#2e504a" stroke-width=".3"');
  return out;
}
const bgRoadOne = () => bgRect(0, 85, 200, .8, '#fff') + bgRect(0, 96, 200, .8, '#fff');   // 1車線の道路(終了画面用)
const bgRoad = () => bgRect(0, 85, 200, .8, '#fff') + bgRect(0, 108, 200, .8, '#fff')   // 路側帯の白線(2車線の道路の上下のふち)
  + Array.from({ length: 17 }, (_, i) => bgRect(2 + i * 12, 96, 6, .8, '#fff')).join('');   // 真ん中の点線
// ----- 道路を走る乗り物 -----
// 同じ車線の乗り物は同じ速さで進むので、重なったり追い越したりしない。各スプライトは { w: 幅, svg: 絵 }
const bgCar = (c) => ({ w: 14, h: 5, svg: bgRect(0, 2, 14, 2.4, c) + bgRect(3, 0, 7, 2.2, c) + bgRect(4, .6, 2.2, 1.4, '#cfe8f5') + bgRect(7, .6, 2.2, 1.4, '#cfe8f5')
  + bgRect(2, 3.6, 2.8, 1.4, '#2e504a') + bgRect(9.4, 3.6, 2.8, 1.4, '#2e504a') + bgRect(13, 2.4, 1, 1, '#ffe08a') });
// 細かい絵は「ドット」で描く(1ドット = 0.5の大きさ)。x, y, w, h はドットの数
const bgDot = (x, y, w, h, fill) => bgRect(x / 2, y / 2, w / 2, h / 2, fill);
const bgWheel = (cx, cy) => bgDot(cx - 2, cy - 3, 4, 1, '#2e504a') + bgDot(cx - 3, cy - 2, 6, 4, '#2e504a') + bgDot(cx - 2, cy + 2, 4, 1, '#2e504a') + bgDot(cx - 1, cy - 1, 2, 2, '#c9d4d4');
const bgTruck = (c) => ({ w: 24, h: 9, svg: bgDot(0, 0, 32, 13, '#fffaf0') + bgDot(0, 0, 32, 1, '#2e504a') + bgDot(0, 12, 32, 1, '#2e504a') + bgDot(0, 0, 1, 13, '#2e504a') + bgDot(31, 0, 1, 13, '#2e504a')
  + bgDot(1, 1, 30, 1, '#e6dfd0') + bgDot(1, 5, 30, 3, c)
  + bgDot(33, 3, 9, 1, c) + bgDot(33, 4, 13, 9, c) + bgDot(41, 5, 4, 4, '#cfe8f5') + bgDot(37, 6, 1, 6, '#2e504a') + bgDot(45, 9, 1, 3, '#8a9a9a') + bgDot(46, 10, 1, 2, '#ffe08a')
  + bgDot(0, 13, 47, 2, '#2e504a') + bgWheel(6, 15) + bgWheel(14, 15) + bgWheel(38, 15) });
const bgMotorbike = (c, rider, helmet = '#fff') => ({ w: 12, h: 7, svg: bgDot(8, 0, 4, 3, helmet) + bgDot(11, 1, 1, 2, '#cfe8f5')
  + bgDot(6, 4, 2, 3, rider) + bgDot(7, 3, 4, 4, rider) + bgDot(10, 4, 6, 1, rider) + bgDot(16, 4, 2, 1, '#f8cdbb')
  + bgDot(7, 7, 5, 2, '#3a4a6a') + bgDot(11, 8, 2, 3, '#3a4a6a') + bgDot(11, 11, 3, 1, '#2e504a')
  + bgDot(5, 7, 7, 2, '#2e504a') + bgDot(10, 6, 5, 3, c) + bgDot(2, 8, 4, 1, c) + bgDot(5, 10, 10, 2, c) + bgDot(8, 11, 5, 2, '#5b6b6b')
  + bgDot(17, 6, 1, 6, '#5b6b6b') + bgDot(16, 7, 4, 1, c) + bgDot(16, 4, 3, 1, '#2e504a') + bgDot(19, 6, 2, 2, '#ffe08a')
  + bgWheel(4, 11) + bgWheel(19, 11) });
// 電動キックボード(立って乗る小さな乗り物。ロゴなどは入れない一般的な形)。accent = 板とヘルメットの色 / top = 上着の色
const bgKickboard = (accent, top = '#f4efe4') => {
  const skin = '#f8cdbb', dark = '#2e504a', pants = '#213852';
  const head = bgDot(8, 0, 5, 1, accent) + bgDot(7, 1, 7, 2, accent) + bgDot(7, 3, 4, 1, accent) + bgDot(11, 3, 3, 1, skin) + bgDot(12, 3, 1, 1, dark) + bgDot(8, 4, 5, 1, skin) + bgDot(7, 4, 1, 1, '#3a3a4a');
  const body = bgDot(8, 5, 5, 5, top) + bgDot(8, 9, 5, 1, '#d9d4c7') + bgDot(12, 5, 4, 2, top) + bgDot(16, 5, 2, 2, skin)
    + bgDot(7, 10, 3, 4, pants) + bgDot(10, 10, 3, 4, pants) + bgDot(6, 14, 4, 1, '#fff') + bgDot(10, 14, 4, 1, '#fff');
  const board = bgDot(4, 15, 15, 1, accent) + bgDot(4, 16, 15, 1, dark) + bgDot(1, 13, 5, 1, accent);
  const stem = bgDot(16, 7, 3, 1, dark) + bgDot(18, 8, 1, 2, dark) + bgDot(19, 10, 1, 2, dark) + bgDot(20, 12, 1, 2, accent) + bgDot(20, 13, 2, 2, accent) + bgDot(20, 9, 1, 1, '#ffe08a');
  const wheels = bgDot(1, 14, 4, 4, dark) + bgDot(2, 15, 2, 2, '#c9d4d4') + bgWheel(21, 15);
  return { w: 12, h: 9, svg: board + head + body + stem + wheels };
};

// 大きさを変える(社員の絵より小さく見えないように、車は大きめにする)
const bgScale = (s, k) => ({ w: s.w * k, h: s.h * k, svg: `<g transform="scale(${k})">${s.svg}</g>` });
// 右へ走り続ける一方通行。bottom = 乗り物の下の線(タイヤの下)の y。off は 200〜(length - 幅) の範囲で決める(出てくる順番と間隔になる)
function bgLane(vehicles, bottom, length, period, frac) {
  const items = vehicles.map(({ s, off }) => `<g transform="translate(${off - length} ${(bottom - s.h).toFixed(2)})">${s.svg}</g>`).join('');
  return `<g class="bg-lane" style="--l:${length}px;--t:${period}s;--delay:${bgPhase(frac, period)}s">${items}</g>`;
}
function bgTrafficOne() {
  const car = (c) => bgScale(bgCar(c), 1.4);
  // 走る順番(車・バイク・キックボードは3色ずつ)。間隔は少しずつ変えてある
  const queue = [
    car('#e0453a'), bgKickboard('#f0c040'), bgMotorbike('#7a5ac8', '#6dcfb2', '#ffe08a'), bgTruck('#4a8fd8'),
    car('#4a8fd8'), bgKickboard('#6dcfb2', '#ffd6e4'), bgMotorbike('#e0453a', '#fff7ea', '#3a4a6a'), car('#4fb583'),
    bgKickboard('#ff8fb1', '#e6f0ff'), bgMotorbike('#2e7fd0', '#ffb59e', '#fff'), bgTruck('#f0b840')
  ];
  let off = 210;
  const vehicles = queue.map((s, i) => { const v = { s, off }; off += s.w + 30 + (i * 17) % 40; return v; });
  const length = Math.ceil(off);
  return bgLane(vehicles, 96, length, Math.round(length / 26.7), 0.2);   // 速さは 約26.7 / 秒
}

function bgTraffic() {
  const car = (c) => bgScale(bgCar(c), 1.4);
  const lane = (queue, gap, step) => {   // 並べて、出てくる順番と間隔を決める
    let off = 210;
    const vehicles = queue.map((s, i) => { const v = { s, off }; off += s.w + gap + (i * step) % (step === 17 ? 40 : 36); return v; });
    return { vehicles, length: Math.ceil(off) };
  };
  // 上の車線(左→右)。車・バイク・キックボードは3色ずつ
  const up = lane([
    car('#e0453a'), bgKickboard('#f0c040'), bgMotorbike('#7a5ac8', '#6dcfb2', '#ffe08a'), bgTruck('#4a8fd8'),
    car('#4a8fd8'), bgKickboard('#6dcfb2', '#ffd6e4'), bgMotorbike('#e0453a', '#fff7ea', '#3a4a6a'), car('#4fb583'),
    bgKickboard('#ff8fb1', '#e6f0ff'), bgMotorbike('#2e7fd0', '#ffb59e', '#fff'), bgTruck('#f0b840')
  ], 30, 17);
  // 下の車線(右→左)。絵を左右反転させて、同じように走らせる
  const down = lane([
    bgTruck('#f0b840'), bgMotorbike('#2e7fd0', '#ffb59e', '#fff'), car('#4fb583'), bgKickboard('#ff8fb1', '#e6f0ff'),
    car('#4a8fd8'), bgMotorbike('#e0453a', '#fff7ea', '#3a4a6a'), bgKickboard('#6dcfb2', '#ffd6e4'), bgTruck('#4a8fd8')
  ], 34, 13);
  return bgLane(up.vehicles, 96, up.length, Math.round(up.length / 26.7), 0.2)   // 速さは 約26.7 / 秒
    + `<g transform="translate(200 0) scale(-1 1)">${bgLane(down.vehicles, 108, down.length, Math.round(down.length / 26.7), 0.55)}</g>`;
}

// ----- 月ごとの飾り(4月イースター / 5月こどもの日 / 10月ハロウィン) -----
function bgEggs() {
  const colors = ['#ff8fb1', '#ffe08a', '#9fd6f5', '#cbbcf3', '#b8e6a8', '#ffb59e'];
  return [[8, 76], [20, 77.2], [38, 75.6], [64, 76.6], [136, 76], [150, 77.2], [166, 76], [182, 77], [194, 77.4]].map(([x, y], i) => {
    const c = colors[i % colors.length];
    return `<g transform="translate(${x} ${y}) scale(1.6)">` + bgRect(.7, 0, 1.6, 1, c) + bgRect(0, 1, 3, 2, c) + bgRect(.5, 3, 2, 1, c) + bgRect(0, 1.8, 3, .5, '#fff') + bgRect(1.2, .3, .6, .5, '#fff') + '</g>';
  }).join('');
}
const bgBunny = (x, y) => `<g transform="translate(${x} ${y})"><g class="bg-hop">`
  + bgRect(-.8, 3.6, 1.6, 1.6, '#fff', 'stroke="#2e504a" stroke-width=".3"')
  + bgRect(0, 3, 6, 3.2, '#fff', 'stroke="#2e504a" stroke-width=".3"') + bgRect(4.6, 1.6, 3.2, 2.8, '#fff', 'stroke="#2e504a" stroke-width=".3"')
  + bgRect(5, -1.6, 1.1, 3.4, '#fff', 'stroke="#2e504a" stroke-width=".3"') + bgRect(6.6, -1.6, 1.1, 3.4, '#fff', 'stroke="#2e504a" stroke-width=".3"')
  + bgRect(5.3, -.8, .5, 2, '#ffb6cf') + bgRect(6.9, -.8, .5, 2, '#ffb6cf') + bgRect(6.6, 2.4, .7, .7, '#2e504a') + `</g></g>`;
function bgKoinobori() {
  const px = 34;
  // こい: 体は棒に固定。しっぽだけ風でゆれる
  const carp = (c, y, len, i) => `<g transform="translate(${px + 1.4} ${y})"><g class="bg-flow" style="--delay:${-i * .6}s">`
    + bgRect(0, 0, len, 4.4, c) + bgRect(1.2, 1, 1.2, 1.2, '#fff') + bgRect(1.6, 1.4, .6, .6, '#2e504a')
    + [.4, .6, .8].map((k) => bgRect(len * k, 0, .8, 4.4, '#fff', 'opacity=".35"')).join('')
    + bgRect(len - .1, .9, 3.2, 2.6, c) + bgRect(len + 2.6, 0, 1.6, 1.4, c) + bgRect(len + 2.6, 3, 1.6, 1.4, c) + '</g></g>';   // しっぽも胴体と一体
  // ふきながし: つけねは固定、先のほうだけゆれる
  const cols = ['#e0453a', '#f0c040', '#fff', '#4a8fd8', '#3a9a62'];
  const streamer = '<g class="bg-flow">' + cols.map((c, i) => bgRect(px + 1.4, 26 + i * 1.1, 9, .9, c)).join('') + '</g>';   // 継ぎ目のない一枚の旗
  return bgRect(px, 26, 1.4, 54, '#7a5a46') + bgRect(px - 1.2, 22.5, 3.8, 3.8, '#f0c040') + bgRect(px + .3, 20, .8, 2.6, '#f0c040')
    + streamer + carp('#3a3a4a', 34, 11, 0) + carp('#e0453a', 41.5, 10, 1) + carp('#4a8fd8', 49, 8, 2);
}
const bgPumpkins = () => [[60, 79, 1.1], [132, 79, 1.1], [14, 80, .9], [186, 80, .9]].map(([x, y, k]) => lwJack(x, y, 6 * k, 4 * k, '#f08a2a')).join('');
const bgMoon = () => bgRect(148, 6, 16, 16, '#ffd98a') + bgRect(151, 10, 3, 3, '#f0c070') + bgRect(157, 15, 4, 4, '#f0c070');
// 星: 十字の星(ゆっくりきらきら)と小さな点を、まばらに。few = true の月は、7月より少なめ
function bgStars(few) {
  const big = few ? [[48, 10], [180, 18]] : [[48, 10], [76, 15], [118, 6], [180, 18]];
  const dots = few ? [[14, 22], [104, 12], [192, 28]] : [[14, 22], [62, 4], [104, 12], [134, 26], [172, 6], [192, 28], [34, 28]];
  const plus = ([x, y], i) => `<g class="lw-tw" style="--d:${-i * .5}s">` + bgRect(x, y, 1, 1, '#fff6c8') + bgRect(x - 1, y, 1, 1, '#cfd8ff') + bgRect(x + 1, y, 1, 1, '#cfd8ff') + bgRect(x, y - 1, 1, 1, '#cfd8ff') + bgRect(x, y + 1, 1, 1, '#cfd8ff') + '</g>';
  return big.map(plus).join('') + dots.map(([x, y]) => bgRect(x, y, 1, 1, '#fff6c8')).join('');
}
const bgGhost = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><g class="bg-ghost" opacity=".92">`
  + bgRect(1, 0, 5, 1.4, '#fff') + bgRect(0, 1.4, 7, 5, '#fff') + bgRect(0, 6.4, 1.8, 1.2, '#fff') + bgRect(2.6, 6.4, 1.8, 1.2, '#fff') + bgRect(5.2, 6.4, 1.8, 1.2, '#fff')
  + bgRect(1.6, 2.4, 1.1, 1.6, '#2a1b3d') + bgRect(4.2, 2.4, 1.1, 1.6, '#2a1b3d') + bgRect(2.8, 4.6, 1.4, 1, '#2a1b3d') + `</g></g>`;

// ----- 月ごとの飾り(その他の月) -----
const bgSunrise = () => bgRect(147, 5, 18, 18, '#ff6a3c') + bgRect(149, 7, 14, 14, '#ff8a4c');   // 初日の出
const bgKite = (x, y, c) => `<g transform="translate(${x} ${y})"><g class="bg-kite">`
  + [1, 3, 5, 7, 5, 3, 1].map((w, i) => bgRect(-w / 2, i, w, 1, c)).join('')
  + bgRect(-.2, 0, .4, 7, '#fff') + bgRect(-3.5, 3, 7, .4, '#fff')
  + [0, 1, 2, 3, 4].map((k) => bgRect(k % 2 ? .6 : -1.4, 7.5 + k * 1.8, 1, .8, k % 2 ? '#fff' : '#e0453a')).join('') + '</g></g>';
const bgKites = () => bgKite(172, 24, '#e0453a') + bgKite(24, 32, '#4a8fd8');
function bgKadomatsu() {   // 門松(入り口の両側)
  return [84, 116].map((x) => bgRect(x - 4, 65, 8, 3, '#2f7f62') + bgRect(x - 2.2, 56, 1.6, 10, '#6dbf6a') + bgRect(x - .8, 52, 1.6, 14, '#6dbf6a') + bgRect(x + .6, 58, 1.6, 8, '#6dbf6a')
    + bgRect(x - 2.2, 60, 1.6, .4, '#2e504a') + bgRect(x - .8, 57, 1.6, .4, '#2e504a') + bgRect(x - .8, 62, 1.6, .4, '#2e504a') + bgRect(x + .6, 63, 1.6, .4, '#2e504a')
    + bgRect(x - 3, 66.5, 6, 5.5, '#c8a070') + bgRect(x - 3, 68.5, 6, 1, '#8a6a3a') + bgRect(x - 1, 65.5, 2, 1, '#e0453a')).join('');
}
const bgOni = () => `<g transform="translate(146 73)"><g class="bg-hop" style="animation-duration:2s">`
  + bgDot(5, 0, 1, 2, '#fff7ea') + bgDot(11, 0, 1, 2, '#fff7ea') + bgDot(4, 2, 9, 6, '#e0453a') + bgDot(5, 2, 7, 1, '#2e2e3a')
  + bgDot(6, 4, 2, 1, '#fff') + bgDot(10, 4, 2, 1, '#fff') + bgDot(7, 4, 1, 1, '#2e2e3a') + bgDot(11, 4, 1, 1, '#2e2e3a') + bgDot(6, 7, 5, 1, '#2e2e3a') + bgDot(7, 8, 1, 1, '#fff') + bgDot(10, 8, 1, 1, '#fff')
  + bgDot(3, 8, 11, 5, '#e0453a') + bgDot(3, 12, 11, 3, '#f0c040') + bgDot(5, 12, 1, 3, '#2e2e3a') + bgDot(8, 12, 1, 3, '#2e2e3a') + bgDot(11, 12, 1, 3, '#2e2e3a')
  + bgDot(4, 15, 3, 4, '#e0453a') + bgDot(10, 15, 3, 4, '#e0453a') + bgDot(3, 19, 4, 1, '#2e2e3a') + bgDot(10, 19, 4, 1, '#2e2e3a')
  + bgDot(1, 8, 2, 5, '#e0453a') + bgDot(14, 9, 2, 4, '#e0453a') + bgDot(-1, 3, 3, 8, '#8a5a3a') + bgDot(-1, 4, 1, 1, '#d0d0c0') + bgDot(1, 6, 1, 1, '#d0d0c0') + '</g></g>'
  + [[130, 82], [140, 80], [150, 83], [160, 82], [170, 80], [178, 84], [186, 81], [194, 83]].map(([x, y]) => bgRect(x, y, 1, .8, '#fff7ea')).join('');   // 豆
const bgHinaDan = () => `<g transform="translate(138 69) scale(2)">`
  + bgDot(0, 2, 2, 2, '#ffb6cf') + bgDot(1, 4, 2, 1, '#7a5a46') + bgDot(18, 3, 2, 2, '#ffb6cf') + bgDot(17, 5, 2, 1, '#7a5a46')
  + bgDot(7, 0, 2, 1, '#2e2e3a') + bgDot(7, 1, 2, 2, '#f8cdbb') + bgDot(6, 3, 4, 3, '#3a4a6a') + bgDot(12, 0, 2, 1, '#2e2e3a') + bgDot(12, 1, 2, 2, '#f8cdbb') + bgDot(11, 3, 4, 3, '#ff8fb1')
  + bgDot(5, 6, 10, 3, '#d94a4a') + bgDot(5, 6, 10, 1, '#f0c040') + bgDot(2, 9, 16, 3, '#d94a4a') + bgDot(2, 9, 16, 1, '#f0c040')
  + bgDot(4, 8, 2, 1, '#ffb6cf') + bgDot(6, 8, 2, 1, '#fff') + bgDot(8, 8, 2, 1, '#b8e6a8')
  + bgDot(0, 12, 20, 3, '#d94a4a') + bgDot(0, 12, 20, 1, '#f0c040') + bgDot(1, 15, 18, 1, '#7a5a46') + '</g>';
function bgTsurushi(geo) {   // つるし雛(風でゆれる)
  const cs = ['#ff8fb1', '#ffe08a', '#9fd6f5', '#b8e6a8', '#e0453a', '#cbbcf3'];
  return [3, 13.5, 27.5, 41.5, 55.5, 57].map((dx, i) => {
    const x = geo.bx + dx, y0 = geo.by - 3;
    let o = bgRect(x, y0, .3, 5 + (i % 3) * 2, '#7a5a46');
    for (let k = 0; k < 3 + (i % 2); k++) {
      const yy = y0 + 4 + k * 4.6 + (i % 3) * 1.2;
      o += bgRect(x - 1.4, yy, 2.8, 2.8, cs[(i + k) % 6], 'stroke="#2e504a" stroke-width=".25"') + bgRect(x - .2, yy + 2.8, .4, 1.4, cs[(i + k + 2) % 6]) + bgRect(x - .2, yy - 1.6, .4, 1.6, '#7a5a46');
    }
    return `<g class="bg-strip" style="--delay:${(-i * .7).toFixed(1)}s">${o}</g>`;
  }).join('');
}
const bgPeach = () => [30, 96, 170].map((x) => bgRect(x, 80, .8, 3, '#7a5a46') + [[0, -1], [-1.5, 0], [1.5, 0], [0, 1.2]].map(([a, b]) => bgRect(x + a - .3, 78 + b, 1.8, 1.8, '#ff8fb1')).join('')).join('');   // 桃の花
const bgHydrangea = () => [12, 28, 54, 138, 156, 176, 190].map((x, i) => {   // あじさい
  const cs = [['#8aa8e8', '#6a88d8'], ['#b69af0', '#9a7ad8'], ['#e69ac8', '#d67ab0']][i % 3];
  return bgRect(x, 79, 4, 3, cs[0]) + bgRect(x + 1, 78, 2, 1, cs[0]) + bgRect(x + .5, 79.5, 1, 1, cs[1]) + bgRect(x + 2.5, 80.5, 1, 1, cs[1]) + bgRect(x - 1, 81.5, 2, 1, '#4a9a5a') + bgRect(x + 3, 81.5, 2, 1, '#4a9a5a');
}).join('');
function bgRain() {   // 雨(20ずつ下がって繰り返す)
  let out = '';
  for (let i = 0; i < 34; i++) {
    const x = (i * 37.3) % 200, y0 = (i * 53.7) % 20;
    for (let k = 0; k < 6; k++) out += bgRect(x.toFixed(1), (y0 + k * 20 - 20).toFixed(1), .4, 3, '#dfeaf5');
  }
  return `<g class="bg-rain" opacity=".75">${out}</g>`;
}
const bgMoonSmall = () => bgRect(148, 6, 14, 14, '#fff3c0') + bgRect(151, 9, 2, 2, '#e8dca0');
function bgTanabata() {   // 笹と短冊
  const px = 34, strips = ['#ff8fb1', '#ffe08a', '#9fd6f5', '#fff', '#b8e6a8', '#cbbcf3'];
  const leaves = [[1, 30], [-1, 36], [1, 42], [-1, 48], [1, 54]].map(([d, y]) => bgRect(px + (d > 0 ? 1 : -4), y, 4, 1.2, '#4a9a5a') + bgRect(px + (d > 0 ? 4 : -6), y + 1, 3, 1, '#6dbf6a')).join('');
  const hung = strips.map((c, i) => {
    const hx = px + (i % 2 ? 4 : -3.2), hy = 33 + i * 4.5;   // 枝でつなげて、笹から下がっているように見せる
    const twig = i % 2 ? bgRect(px + 1.4, hy - .3, hx - px - 1.2, .6, '#4a9a5a') : bgRect(hx - .2, hy - .3, px - hx + .2, .6, '#4a9a5a');
    return twig + `<g transform="translate(${hx} ${hy})"><g class="bg-strip" style="--delay:${-i * .6}s">${bgRect(0, 0, .3, 1.5, '#7a5a46')}${bgRect(-.4, 1.5, 1.4, 3.6, c, 'stroke="#2e504a" stroke-width=".2"')}</g></g>`;
  }).join('');
  return bgRect(px, 26, 1.4, 54, '#8aa860') + bgRect(px - 3, 24, 8, 2, '#4a9a5a') + leaves + hung;
}
function bgFireworks() {   // 花火
  const burst = (x, y, colors, delay) => {
    let out = '';
    for (let a = 0; a < 12; a++) for (const r of [3, 5, 7]) {
      const ang = a * Math.PI / 6;
      out += bgRect((Math.round(Math.cos(ang) * r * 2) / 2).toFixed(1), (Math.round(Math.sin(ang) * r * 2) / 2).toFixed(1), 1, 1, colors[(a + (r > 4 ? 1 : 0)) % colors.length]);
    }
    return `<g transform="translate(${x} ${y})"><g class="bg-burst" style="--delay:${delay}s">${out}</g></g>`;
  };
  return burst(44, 24, ['#ff8fb1', '#ffe08a'], -0.2) + burst(104, 14, ['#9fd6f5', '#fff'], -1.6) + burst(168, 30, ['#ffb59e', '#b8e6a8'], -2.8);
}
const bgSunflowers = () => [10, 26, 50, 142, 160, 184].map((x) => bgRect(x, 77, .8, 7, '#4a9a5a') + bgRect(x - 2, 72, 4.8, 4.8, '#f0c040') + bgRect(x - .5, 73.5, 1.8, 1.8, '#7a4a2a') + bgRect(x - 2, 80, 2, 1, '#4a9a5a')).join('');
function bgLanterns() {   // 提灯
  const side = (x0, xs) => bgRect(x0, 55, 21, .4, '#2e504a') + xs.map((x) => bgRect(x, 56, 2.6, 3.4, '#e0453a') + bgRect(x + .3, 55.6, 2, .5, '#2e504a') + bgRect(x + .3, 59.4, 2, .5, '#2e504a') + `<g class="bg-glow">${bgRect(x + .8, 57, 1, 1.4, '#ffe08a')}</g>`).join('');
  return side(48, [52, 58, 64]) + side(132, [136, 142, 148]);
}
const bgBigMoon = () => bgRect(144, 4, 22, 22, '#ffe8a0') + bgRect(149, 9, 4, 4, '#f0d080') + bgRect(157, 15, 5, 5, '#f0d080') + bgRect(150, 18, 3, 3, '#f0d080');
const bgSusukiRow = () => {   // すすき(柵の後ろ)
  const susuki = (x, h) => bgRect(x, 80 - h, .6, h, '#c8a060') + bgRect(x - 1, 80 - h - 3, 2.6, 4, '#e8d29a') + bgRect(x - 2, 80 - h - 1, 1, 2, '#e8d29a') + bgRect(x + 1.6, 80 - h - 1, 1, 2, '#e8d29a');
  return [8, 14, 20, 172, 180, 188].map((x, i) => susuki(x, 10 + (i % 3) * 3)).join('');
};
function bgMoonViewing() {   // 月見団子・うさぎ
  const dango = [[59.3, 76], [62.5, 76], [65.7, 76], [60.9, 73], [64.1, 73], [62.5, 70]].map(([x, y]) => bgRect(x, y, 3, 3, '#fff', 'stroke="#2e504a" stroke-width=".3"')).join('');
  return bgRect(58, 79, 12, 4, '#c8a070') + bgRect(56, 83, 16, 1, '#8a6a3a') + dango + bgBunny(150, 79);
}
const bgLeaves = () => Array.from({ length: 34 }, (_, i) => bgRect((4 + bgRnd(i + 7) * 192).toFixed(1), (i % 4 === 0 ? 95 + bgRnd(i + 21) * 4 : 76 + bgRnd(i + 21) * 8).toFixed(1), 1.4, 1.2, ['#e0693a', '#f0b030', '#c2453a'][i % 3])).join('');   // 落ち葉
function bgXmasTree() {
  const tiers = [[2, [1, 3, 5, 7]], [6, [3, 5, 7, 9, 11]], [11, [5, 7, 9, 11, 13, 15]]];
  let out = '';
  tiers.forEach(([y, ws]) => ws.forEach((w, i) => { out += bgDot(7 - (w - 1) / 2, y + i, w, 1, i === 0 ? '#43a870' : '#2f8f62'); }));
  out += bgDot(6, 17, 3, 2, '#7a5a46') + bgDot(7, 0, 1, 2, '#ffe08a') + bgDot(6, 1, 3, 1, '#ffe08a')
    + bgDot(1, 19, 4, 3, '#e0453a') + bgDot(2, 19, 1, 3, '#ffe08a') + bgDot(10, 19, 4, 3, '#4a8fd8') + bgDot(11, 19, 1, 3, '#fff') + bgDot(5, 20, 3, 2, '#ffb6cf');
  [[7, 4, '#e0453a'], [5, 8, '#ffe08a'], [9, 8, '#4a8fd8'], [7, 12, '#fff'], [4, 14, '#e0453a'], [10, 14, '#ffe08a'], [7, 16, '#4a8fd8'], [3, 16, '#fff'], [11, 16, '#e0453a']]
    .forEach(([x, y, c], i) => { out += `<g class="bg-glow" style="animation-delay:${(i % 2) * -0.9}s">${bgDot(x, y, 1, 1, c)}</g>`; });
  return `<g transform="translate(131 48) scale(3.3)">${out}</g>`;
}
function bgSleigh() {   // サンタのそり
  const deer = (dx) => bgDot(dx, 5, 8, 3, '#8a5a3a') + bgDot(dx + 8, 3, 3, 3, '#8a5a3a') + bgDot(dx + 11, 4, 1, 1, '#e0453a') + bgDot(dx + 9, 0, 1, 3, '#5a3a2a') + bgDot(dx + 10, 1, 2, 1, '#5a3a2a')
    + bgDot(dx + 1, 8, 1, 3, '#5a3a2a') + bgDot(dx + 3, 9, 1, 2, '#5a3a2a') + bgDot(dx + 6, 8, 1, 3, '#5a3a2a') + bgDot(dx + 7, 9, 1, 2, '#5a3a2a');
  const body = bgDot(0, 10, 15, 1, '#c0a040') + bgDot(14, 8, 2, 3, '#c0a040') + bgDot(1, 6, 13, 4, '#e0453a') + bgDot(1, 6, 13, 1, '#fff7ea')
    + bgDot(5, 1, 3, 2, '#e0453a') + bgDot(8, 1, 1, 1, '#fff') + bgDot(5, 3, 3, 2, '#f8cdbb') + bgDot(5, 5, 3, 1, '#fff') + bgDot(10, 3, 3, 3, '#8a6a3a') + bgDot(15, 7, 9, 1, '#7a5a46');
  return `<g transform="translate(0 18)"><g class="bg-sleigh" style="--t:26s;--delay:${bgPhase(.3, 26)}s">${body}${deer(24)}${deer(38)}</g></g>`;
}
function bgRoofLights(geo) {   // 屋根のイルミネーション
  const y = geo.by - 5.5, colors = ['#e0453a', '#ffe08a', '#4a8fd8', '#6dcfb2'];
  let out = '';
  for (let x = geo.bx - 2, i = 0; x < geo.bx + geo.bw + 3; x += 3.2, i++) out += `<g class="bg-glow" style="animation-delay:${(i % 2) * -0.9}s">${bgRect(x.toFixed(1), (y + (i % 2 ? .6 : 0)).toFixed(1), 1.4, 1.4, colors[i % 4])}</g>`;
  return out;
}
// ----- 道路の下の芝生の、月ごとの飾り(風でゆれたり、光ったりする) -----
const lwO = 'stroke="#2e504a" stroke-width=".3"';
// ゆれる(a = 角度 / p = 1往復の秒数 / d = ずらす秒数 / o = ゆれの支点)
const lwSw = (inner, a, p, d, o) => `<g class="lw-sway" style="--a:${a}deg;--p:${p}s;--d:${-d}s${o ? ';--o:' + o : ''}">${inner}</g>`;
// カボチャ(顔はぜんぶ同じ。目と口がちらちら光る)
const lwJack = (x, y, w, h, col) => bgRect(x, y + 1, w, h, col, lwO) + bgRect(x + w * .17, y + .3, w * .66, 1, col) + bgRect(x + w * .43, y - .7, .9, 1.4, '#4a7a3a')
  + `<g class="lw-gl" style="animation-delay:${-((x * 7) % 5) * .3}s">${bgRect(x + w * .2, y + 1 + h * .26, w * .17, w * .17, '#ffe08a')}${bgRect(x + w * .62, y + 1 + h * .26, w * .17, w * .17, '#ffe08a')}${bgRect(x + w * .25, y + 1 + h * .62, w * .5, .8, '#ffe08a')}</g>`;

// 1月: 門松(動かない)
const lwKado = (x) => bgRect(x - 6, 112, 12, 3, '#2f7f62') + bgRect(x - 4, 109.5, 8, 3, '#2f7f62')
  + bgRect(x - 3.6, 100, 2.4, 13, '#6dbf6a') + bgRect(x - 1.2, 95, 2.4, 18, '#6dbf6a') + bgRect(x + 1.2, 103, 2.4, 10, '#6dbf6a') + bgRect(x - 1.2, 95, 2.4, 1, '#d8f0c0')
  + bgRect(x - 3.6, 104, 2.4, .4, '#2e504a') + bgRect(x - 1.2, 100, 2.4, .4, '#2e504a') + bgRect(x - 1.2, 106, 2.4, .4, '#2e504a') + bgRect(x + 1.2, 108, 2.4, .4, '#2e504a')
  + bgRect(x - 5, 113.5, 10, 8.5, '#c8a070') + bgRect(x - 5, 116.5, 10, 1, '#8a6a3a') + bgRect(x - 5, 119.5, 10, 1, '#8a6a3a') + bgRect(x - 1.5, 113, 3, 1.4, '#e0453a');

// 2月: 雪だるま(体は動かない。帽子・ポンポン・マフラー・腕だけ動く)
const lwSnow = (x, hat, scarf, band, i) => bgRect(x + 1, 112, 12, 10, '#fff', lwO) + bgRect(x + 3, 104, 8, 8.4, '#fff', lwO)
  + bgRect(x + 4.6, 106.6, 1, 1, '#2e504a') + bgRect(x + 8.4, 106.6, 1, 1, '#2e504a') + bgRect(x + 6.4, 108.2, 3, 1, '#f08a2a')
  + bgRect(x + 6.4, 115, 1, 1, '#2e504a') + bgRect(x + 6.4, 117.6, 1, 1, '#2e504a') + bgRect(x + 6.4, 120, 1, 1, '#2e504a')
  + lwSw(bgRect(x - 4, 113.4, 5.4, .9, '#7a5a46') + bgRect(x - 4, 112.4, .9, 1.4, '#7a5a46'), 12, 1.6, i, '100% 50%')
  + lwSw(bgRect(x + 12.6, 113.4, 5.4, .9, '#7a5a46') + bgRect(x + 17, 112.4, .9, 1.4, '#7a5a46'), 12, 1.6, i + .8, '0% 50%')
  + bgRect(x + 2.4, 111.6, 9.2, 2, scarf) + bgRect(x + 2.4, 112.4, 9.2, .5, band)
  + lwSw(bgRect(x + 9.6, 113.8, 2, 5.4, scarf) + bgRect(x + 9.6, 117.4, 2, .8, band), 10, 1.4, i + .3, '50% 0%')
  + lwSw(bgRect(x + 4, 99.4, 6, 5, hat) + bgRect(x + 2.6, 103.6, 8.8, 1.4, hat) + bgRect(x + 4, 102, 6, .8, band) + bgRect(x + 6.1, 97.6, 1.8, 1.8, '#fff', lwO), 5, 2, i, '50% 100%');

// 3〜5月: 花壇(花が風でゆれる)
const lwHead = {
  nano: (x, y, c) => bgRect(x - 1.2, y, 2.6, 2.6, c) + bgRect(x - .3, y + .8, 1, 1, '#e8a800'),
  tulip: (x, y, c) => bgRect(x - 1.3, y + .8, 2.8, 2.4, c) + bgRect(x - 1.3, y - .2, .9, 1.2, c) + bgRect(x - .2, y - .6, .9, 1.4, c) + bgRect(x + .7, y - .2, .8, 1.2, c),
  iris: (x, y, c) => bgRect(x - .6, y - 1.4, 1.4, 3.4, c) + bgRect(x - 1.8, y - .2, 3.8, 1.4, c) + bgRect(x - .4, y + 1.2, 1, 1.2, '#ffe08a')
};
function lwBed(x0, w, type, cols, seed) {
  // 花と茎を先に描き、花壇(土とレンガ)をその上にかさねる = 茎は花壇のうしろに入る
  let out = '';
  for (let k = 0, x = x0 + 3; x < x0 + w - 2; k++, x += 4) {
    const h = 6 + ((k * 7 + seed) % 3) * 2.2, y = 118.6 - h - 1;
    out += bgRect(x - .3, y + 2, .7, h + 1.2, '#4a9a5a') + (k % 2 ? bgRect(x - 2, y + h - .5, 1.8, .9, '#4a9a5a') : bgRect(x + .5, y + h - 1.5, 1.8, .9, '#4a9a5a'))
      + lwHead[type](x, y, cols[k % cols.length]);
  }
  out += bgRect(x0, 118.6, w, 2.2, '#8a6a46') + bgRect(x0, 118.6, w, .8, '#a98458');
  for (let k = 0; k < Math.floor(w / 4); k++) out += bgRect(x0 + k * 4 + .2, 120.6, 3.4, 1.4, '#c26a4a', lwO);
  return out;
}

// 6月: あじさい(小さな花が集まった丸い花を3つずつ)
function lwHyd(x0, i) {
  const pal = [['#8aa8e8', '#6a88d8', '#b4c8f4'], ['#b69af0', '#9a7ad8', '#d4c4f8'], ['#e69ac8', '#d67ab0', '#f4c4de']][i % 3];
  const head = (cx, cy) => {
    let o = bgRect(cx - .3, cy + 6, .7, 3, '#4a9a5a') + bgRect(cx - 4, cy + 6.4, 3.4, 1.2, '#4a9a5a') + bgRect(cx + .8, cy + 6.8, 3.4, 1.2, '#4a9a5a');
    [3, 5, 5, 5, 3].forEach((n, r) => { for (let k = 0; k < n; k++) o += bgRect((cx - n * 1.5 / 2 + k * 1.5).toFixed(2), (cy + r * 1.4).toFixed(2), 1.3, 1.3, pal[(r + k) % 3]); });
    return o;
  };
  return bgRect(x0, 121, 24, 1, '#4a9a5a') + head(x0 + 4, 113) + head(x0 + 11.5, 110.6) + head(x0 + 19, 113.6);
}

// 7月: 笹(笹は動かない。短冊だけゆれる)
function lwTanab(x, i) {
  const cs = ['#ff8fb1', '#ffe08a', '#9fd6f5', '#fff', '#b8e6a8', '#cbbcf3'];
  let o = bgRect(x, 94, 1.4, 28, '#8aa860') + bgRect(x - 3, 92, 8, 2, '#4a9a5a');
  [[1, 98], [-1, 103], [1, 108], [-1, 113], [1, 118]].forEach(([d, y]) => { o += bgRect(x + (d > 0 ? 1.4 : -4), y, 4, 1.2, '#4a9a5a') + bgRect(x + (d > 0 ? 4.4 : -6), y + 1, 3, 1, '#6dbf6a'); });
  for (let k = 0; k < 5; k++) {
    const hx = x + (k % 2 ? 4 : -2.8), hy = 96 + k * 5.2;
    o += k % 2 ? bgRect(x + 1.4, hy - .3, hx - x - 1.2, .6, '#4a9a5a') : bgRect(hx - .2, hy - .3, x - hx + .2, .6, '#4a9a5a');
    o += `<g transform="translate(${hx} ${hy})">` + `<g class="bg-strip" style="--delay:${-(k * .6)}s">${bgRect(0, 0, .3, 1.5, '#7a5a46')}${bgRect(-.5, 1.5, 1.5, 4, cs[(i + k) % 6], 'stroke="#2e504a" stroke-width=".2"')}</g>` + '</g>';
  }
  return `<g transform="translate(${x} 122) scale(.83) translate(${-x} -122)">${o}</g>`;   // 道路の中央線あたりまでの高さ
}

// 8月: ひまわり(風でゆれる)
const lwSun = (x, hh, i) => {
  const y = 106 + hh;
  return lwSw(bgRect(x - .4, y + 6, .9, 122 - y - 6, '#4a9a5a') + bgRect(x - 3.4, 116, 3.2, 1.2, '#4a9a5a') + bgRect(x + .6, 118, 3.2, 1.2, '#4a9a5a')
    + bgRect(x - 3.2, y + 1.2, 7, 4.2, '#f0c040') + bgRect(x - 1.6, y - .4, 3.8, 7.4, '#f0c040') + bgRect(x - 2.4, y + .4, 5.6, 6, '#f0c040')
    + bgRect(x - 1.4, y + 1.6, 3.4, 3.4, '#7a4a2a') + bgRect(x - .6, y + 2.2, 1, 1, '#9a6a3a'), 4, 1.9, i * .4, '50% 100%');
};

// 9月: すすき(風でゆれる)
function lwTsuki(x) {
  // ススキ: 金色の茎と、噴水みたいに広がって先がたれる穂(ドット絵)。穂だけ風でゆれる
  const cell = (cx, cy, c) => bgRect(Math.round(cx), Math.round(cy), 1, 1, c);
  const GD = '#b5883a', G = '#d9a441', L = '#f6e6b0', LW = '#fffbe8';
  const stalk = (sx, h, bend, size, i) => {
    let st = '', tx = sx, ty = 121 - h;
    for (let j = 0; j <= h; j++) {
      tx = sx + bend * Math.pow(j / h, 2);
      st += cell(tx, 121 - j, j % 4 === 1 ? '#8a6a2a' : GD);
    }
    let pl = '';
    const nb = 7;
    for (let b = 0; b < nb; b++) {                      // 穂の枝: 上へ出て、外へ広がり、先がたれる
      const th = (80 - b * (72 / (nb - 1))) * Math.PI / 180;
      const v = size * (0.8 + 0.25 * Math.sin(Math.PI * (b + 0.5) / nb)), steps = Math.floor(v * 1.9);
      for (let k = 0; k < steps; k++) {
        if (k % 2 && k <= steps - 4) continue;          // ひとつおきの点々
        const t = k / steps;
        pl += cell(tx + v * (0.15 + Math.cos(th)) * t * 0.85, ty - v * Math.sin(th) * t * 1.7 + 1.15 * v * t * t, k === 0 ? GD : k > steps - 3 ? LW : (Math.floor(k / 2) + b) % 2 ? L : G);
      }
    }
    return st + pl;   // 稲(ススキ)は動かさない
  };
  const blade = (bx, h, dir, c1, c2) => {              // 葉(根もとから斜めにのびる)
    let o = '';
    for (let j = 0; j < h; j++) o += cell(bx + Math.pow(j / h, 1.5) * h * .55 * dir, 121 - j, j > h * .6 ? c2 : c1) + (j < h * .7 ? cell(bx + 1 + Math.pow(j / h, 1.5) * h * .55 * dir, 121 - j, c1) : '');
    return o;
  };
  return bgRect(x - 1, 121, 21, 1, '#5a9a52')
    + blade(x + 1, 5, -1, '#2fa04f', '#6dbf6a') + blade(x + 6, 6, 1, '#8bc34a', '#d4e157') + blade(x + 11, 5, -1, '#d4e157', '#8bc34a') + blade(x + 16, 5, 1, '#2fa04f', '#6dbf6a')
    + stalk(x + 3, 8, -1, 5.5, 0) + stalk(x + 8, 13, -1, 7, 1) + stalk(x + 14, 7, 1, 5, 2);
}

// 下の芝生を左右にぴょんぴょん歩くウサギ(9月のお月見だけ)。うしろ向きのときは左右反転する
const lwRun = (x, y, w, t, d, hopDur) => `<g class="lw-run" style="--w:${w}px;--t:${t}s;--d:${-d}s">`
  + bgBunny(x, y).replace('class="bg-hop"', `class="bg-hop" style="animation-duration:${hopDur}s"`) + '</g>';
const lwBunnies = () => lwRun(26, 115.4, 70, 26, 4, 1.1) + lwRun(118, 116.4, 60, 21, 13, 1.3);

// 10月: ハロウィン
const lwStack = (x, flip) => lwJack(x, 116.8, 7, 4.2, flip ? '#3a3a4a' : '#f08a2a') + lwJack(x + 7.6, 117, 6, 4, flip ? '#f08a2a' : '#3a3a4a') + lwJack(x + 3, 112.6, 6, 4, '#f08a2a');
const lwCat = (x) => { const y = 114, c = '#2a1b3d';
  return lwSw(bgRect(x + 5, y + 6, 2, 1.2, c) + bgRect(x + 6.2, y + 3, 1.1, 4, c), 14, 1.8, 0, '0% 100%')
    + bgRect(x, y + 3, 5, 5, c) + bgRect(x + .5, y, 4.4, 3.4, c) + bgRect(x + .5, y - 1, 1, 1, c) + bgRect(x + 3.9, y - 1, 1, 1, c)
    + `<g class="lw-blink">${bgRect(x + 1.2, y + 1, .9, .9, '#ffe08a')}${bgRect(x + 3.2, y + 1, .9, .9, '#ffe08a')}</g>`;
};
const lwDeadT = (x) => bgRect(x, 100, 2.4, 22, '#5a3a2a') + bgRect(x - 1.4, 120.6, 5.2, 1.4, '#5a3a2a')
  + bgRect(x - 5, 104, 5, 1, '#5a3a2a') + bgRect(x - 5, 102.5, 1, 2, '#5a3a2a') + bgRect(x - 3, 110, 3, 1, '#5a3a2a') + bgRect(x - 3, 108.4, .9, 2, '#5a3a2a')
  + bgRect(x + 2.4, 107, 6, 1, '#5a3a2a') + bgRect(x + 7.4, 104.6, 1, 3, '#5a3a2a') + bgRect(x + 1, 98, 1, 2.4, '#5a3a2a')
  + `<g transform="translate(0 0)">` + lwSw(bgRect(x - 4.5, 105, .4, 4, '#7a5a46') + lwJack(x - 7.2, 108.6, 5.4, 3.6, '#f08a2a'), 7, 2.4, x % 3, '50% 0%') + '</g>';
const lwTomb = (x) => bgRect(x + 1, 112, 6, 10, '#b8bcc8', lwO) + bgRect(x + 2, 111, 4, 1, '#b8bcc8') + bgRect(x + 3.6, 114, .9, 4, '#6a6e7a') + bgRect(x + 2.6, 115, 2.9, .9, '#6a6e7a');
const lwCandy = (x) => bgRect(x + 1, 119, 2, 1, '#fff') + bgRect(x, 120, 4, 1, '#f0b030') + bgRect(x - .5, 121, 5, 1, '#f08a2a');
const lwLolly = (x, c) => bgRect(x + 1.2, 118.6, .5, 3.4, '#fff') + bgRect(x, 116.6, 2.4, 2.4, c, lwO) + bgRect(x + .8, 117.4, .8, .8, '#fff');

// 11月: 落ち葉・どんぐり・くり、風で舞う葉
const lwMaple = (x, y, c) => `<g transform="translate(${x} ${y})">` + bgDot(2, 0, 1, 1, c) + bgDot(1, 1, 3, 1, c) + bgDot(0, 2, 5, 1, c) + bgDot(1, 3, 3, 1, c) + bgDot(2, 4, 1, 2, '#7a4a2a') + '</g>';
const lwGinkgo = (x, y) => `<g transform="translate(${x} ${y})">` + bgDot(0, 0, 5, 1, '#f0c030') + bgDot(1, 1, 3, 1, '#f0c030') + bgDot(2, 2, 1, 1, '#d8a820') + bgDot(2, 3, 1, 1, '#7a5a2a') + '</g>';
const lwAcorn = (x, y) => `<g transform="translate(${x} ${y})">` + bgDot(0, 0, 4, 1, '#7a4a2a') + bgDot(0, 1, 4, 1, '#8a5a3a') + bgDot(0, 2, 4, 2, '#c8873a') + bgDot(1, 4, 2, 1, '#c8873a') + bgDot(2, -1, 1, 1, '#5a3a2a') + '</g>';
const lwKuri = (x, y) => `<g transform="translate(${x} ${y})">` + bgDot(1, 0, 4, 1, '#7a4a2a') + bgDot(0, 1, 6, 4, '#7a4a2a') + bgDot(1, 5, 4, 1, '#7a4a2a') + bgDot(1, 4, 4, 1, '#d8b878') + bgDot(2, 1, 2, 1, '#a06a3a') + '</g>';
const lwFly = (y, period, frac, leaf) => `<g class="lw-lfx" style="--t:${period}s;--delay:${bgPhase(frac, period)}s"><g transform="translate(0 ${y})"><g class="lw-lfy" style="--d:${-frac * 2}s"><g class="lw-lfr" style="--d:${-frac * 3}s">${leaf}</g></g></g></g>`;
function lwLeaves() {
  const cols = ['#e0693a', '#c2453a', '#f0b030'];
  let o = '';
  for (let i = 0; i < 26; i++) {
    const x = +(4 + bgRnd(i + 7) * 188).toFixed(1), y = +(110 + bgRnd(i + 21) * 10).toFixed(1);
    const t = i % 5;
    o += t === 3 ? lwAcorn(x, y) : t === 4 ? lwKuri(x, y) : t === 2 ? lwGinkgo(x, y) : lwMaple(x, y, cols[i % 3]);
  }
  return o + lwFly(100, 15, .1, lwMaple(0, 0, '#e0693a')) + lwFly(108, 19, .4, lwGinkgo(0, 0)) + lwFly(114, 13, .7, lwMaple(0, 0, '#f0b030'))
    + lwFly(97, 21, .85, lwMaple(0, 0, '#c2453a')) + lwFly(118, 17, .25, lwGinkgo(0, 0)) + lwFly(104, 24, .55, lwMaple(0, 0, '#e0693a'));
}

// 12月: プレゼントと、きらきら(大きくて金色)
const lwStar = (x, y, s0, i) => { const s = s0 * .65; return `<g transform="translate(${x} ${y})"><g class="lw-tw" style="--d:${-i * .4}s">`
  + bgRect(-.6 * s, -3.6 * s, 1.2 * s, 7.2 * s, '#ffbf1f', 'stroke="#c88a00" stroke-width=".2"') + bgRect(-3.6 * s, -.6 * s, 7.2 * s, 1.2 * s, '#ffbf1f', 'stroke="#c88a00" stroke-width=".2"')
  + bgRect(-1.2 * s, -1.2 * s, 2.4 * s, 2.4 * s, '#fff7c0') + '</g></g>'; };
const lwGift = (x) => `<g transform="translate(${x + 8} 122) scale(.65) translate(${-x - 8} -122)">` + bgRect(x - 9, 116, 8, 6, '#4fb583', lwO) + bgRect(x - 6, 116, 2, 6, '#fff')
  + bgRect(x, 109, 16, 13, '#e0453a', lwO) + bgRect(x - 1, 107, 18, 3.4, '#c8352c', lwO) + bgRect(x + 7, 107, 2, 15, '#ffe08a') + bgRect(x - 1, 108.2, 18, 1.2, '#ffe08a')
  + bgRect(x + 3, 104.4, 4.4, 3, '#ffe08a', lwO) + bgRect(x + 8.6, 104.4, 4.4, 3, '#ffe08a', lwO) + bgRect(x + 7, 105.6, 2, 2, '#e8a800')
  + bgRect(x + 17, 114, 9, 8, '#4a8fd8', lwO) + bgRect(x + 17, 114, 9, 2, '#3a7fc8') + bgRect(x + 20.6, 114, 1.8, 8, '#fff') + bgRect(x + 19.4, 112, 2.4, 2, '#fff') + bgRect(x + 22.4, 112, 2.4, 2, '#fff')
  + '</g>'   // プレゼントは、いちばん上が道路の白線より下になる大きさ
  + [[-6, 103, 1.1], [18, 101, 1.3], [27, 109, 1], [8, 98, 1.2], [-11, 112, .9], [31, 118, 1]].map(([dx, y, s], i) => lwStar(x + 8 + (dx - 8) * .65, 122 - (122 - y) * .65, s, i)).join('');   // 白線を越えてもOK

const BG_LOW = {
  0: () => lwKado(22) + lwKado(166),
  1: () => lwSnow(20, '#4a8fd8', '#ffd34a', '#fff', 0) + lwSnow(92, '#ff8fb1', '#fff', '#e0453a', 3) + lwSnow(166, '#4fb583', '#d6453a', '#fff', 6),
  2: () => lwBed(8, 56, 'nano', ['#ffd34a'], 0) + lwBed(78, 44, 'nano', ['#ff8fb1', '#ffb6cf', '#fff'], 2) + lwBed(136, 56, 'nano', ['#ffd34a'], 4),
  3: () => lwBed(8, 56, 'tulip', ['#e0453a', '#ffd34a', '#ff8fb1'], 0) + lwBed(78, 44, 'tulip', ['#fff', '#ff8fb1', '#cbbcf3'], 2) + lwBed(136, 56, 'tulip', ['#ffd34a', '#e0453a', '#fff'], 4),
  4: () => lwBed(8, 56, 'iris', ['#8a6ad8', '#b69af0', '#fff'], 0) + lwBed(78, 44, 'iris', ['#4a8fd8', '#cbbcf3', '#8a6ad8'], 2) + lwBed(136, 56, 'iris', ['#b69af0', '#8a6ad8', '#fff'], 4),
  5: () => [10, 50, 90, 130, 170].map((x, i) => lwHyd(x, i)).join(''),
  6: () => [22, 100, 172].map((x, i) => lwTanab(x, i)).join(''),
  7: () => [10, 34, 58, 82, 106, 130, 154, 178].map((x, i) => lwSun(x, [0, 1.5, .5, 2, 0, 1.5, .5, 2][i], i)).join(''),
  8: () => lwTsuki(22) + lwTsuki(160) + lwBunnies(),
  9: () => lwStack(8, false) + lwCat(30) + lwDeadT(52) + bgGhost(72, 103, 1.2) + lwTomb(84)
    + lwJack(98, 118, 6, 4.5, '#f08a2a') + lwJack(105, 119, 5, 4, '#3a3a4a') + lwJack(112, 117.5, 7, 5.5, '#f08a2a') + lwDeadT(148)
    + bgBird(100, 24, .2, '#2a1b3d', 3) + bgBird(104, 30, .55, '#2a1b3d', 3) + bgBird(98, 36, .85, '#2a1b3d', 3)
    + lwStack(168, true) + lwCandy(40) + lwCandy(124) + lwCandy(188) + lwLolly(64, '#ff8fb1') + lwLolly(134, '#6dcfb2'),
  10: lwLeaves,
  11: () => lwGift(18) + lwGift(150)
};

const MONTH_THEME = {   // 月ごとの空や街の色(書いていない月は、季節の色のまま)
  0: { sky: '#ffbf8f', band: '#ffe6bf' },   // 初日の出
  5: { sky: '#9aa8b8', band: '#c9d2dc', far1: '#8d9aa8', far2: '#9a9fb4', grass: '#86c795' },   // 梅雨
  6: { sky: '#2b3a7a', band: '#4a5aa0', far1: '#3d4a8a', far2: '#4a4f96', win: '#ffe08a' },   // 七夕の夜
  7: { sky: '#1c2552', band: '#33427f', far1: '#2d3a73', far2: '#3b3f80', win: '#ffe08a' },   // 夏祭りの夜
  8: { sky: '#4a4f8f', band: '#8a7fb8', far1: '#5f5a98', far2: '#6e5f9c', grass: '#cdbf7a', win: '#ffe08a' },   // お月見
  9: { sky: '#6a4f9c', band: '#f2a272', far1: '#8a5f8f', far2: '#a66a9c', grass: '#b3a35a' },   // ハロウィンの夕やけ
  10: { tree: '#e0693a', tree2: '#f0b030' }   // 紅葉(赤と黄色の木)
};
// 月ごとの飾り。pre = 空(山より奥) / sky = 空の動くもの / fore = 建物の後ろの地面 / front = 建物より手前 / night = 鳥を飛ばさない / cloud = 雲の色
const MONTH_DECOR = {
  0: { pre: bgSunrise, sky: () => bgKites() + bgBirds(), front: bgKadomatsu },
  1: { fore: bgOni },
  2: { fore: () => bgPeach() + bgHinaDan(), front: bgTsurushi },
  3: { fore: () => bgEggs() + bgBunny(55.5, 77) + bgBunny(156.5, 77) },
  4: { behind: bgKoinobori },
  5: { cloud: '#9aa4b2', fore: bgHydrangea, front: bgRain },
  6: { pre: () => bgMoonSmall() + bgStars(), night: true, behind: bgTanabata },
  7: { pre: () => bgMoonSmall() + bgStars(true), sky: bgFireworks, fore: bgSunflowers, front: bgLanterns },
  8: { pre: () => bgBigMoon() + bgStars(true), cloud: '#c9bde0', night: true, mid: bgSusukiRow, fore: bgMoonViewing },
  9: { pre: () => bgMoon() + bgStars(true), cloud: '#d7c3ea', sky: () => bgBats() + bgGhost(160, 38, 1.2) + bgGhost(22, 46, .9), fore: bgPumpkins },
  10: { fore: bgLeaves },
  11: { sky: bgSleigh, behind: bgXmasTree, front: bgRoofLights }
};
// back = 建物より奥(山・ビル・雲・鳥) / fore = 建物のそば(フェンス・街灯・木・花・道路) / front = 建物より手前
function townBackdrop(theme, season, monthIdx, geo) {
  const snow = season === 'winter';
  const m = MONTH_DECOR[monthIdx] || {};
  const rightTree = Object.assign({}, theme, { tree: theme.tree2 || theme.tree });
  return {
    back: (m.pre ? m.pre() : '') + bgHills(theme.far2, 16, 4, 1) + bgSkyline(theme) + bgHills(theme.far1, 5, 2, 2.3)
      + bgCloud(11, 1.2, 70, 0.1, m.cloud) + bgCloud(5, 1, 90, 0.45, m.cloud) + bgCloud(15, 1, 80, 0.8, m.cloud) + (m.sky ? m.sky() : m.night ? '' : bgBirds()),
    fore: (m.behind ? m.behind() : '') + bgLamp(48) + bgLamp(152) + bgTree(8, 52, theme, snow, 1) + bgTree(176, 52, rightTree, snow, 1) + (m.mid ? m.mid() : '') + bgFence() + bgFlowers(snow) + bgRoad() + bgTraffic() + (m.fore ? m.fore() : '') + (BG_LOW[monthIdx] ? BG_LOW[monthIdx]() : ''),
    front: m.front ? m.front(geo) : ''
  };
}

function townScene() {
  const monthIdx = dateOf(S.day).getMonth();
  const theme = Object.assign({}, SEASONS[seasonOf(S.day)], MONTH_THEME[monthIdx]);
  const rows = Math.min(4, Math.max(2, S.level + 1));
  const bx = 70, bw = 60, bh = 12 + rows * 10.5, by = 72 - bh;
  const backdrop = townBackdrop(theme, seasonOf(S.day), monthIdx, { bx, bw, by });
  const rawName = companyName;
  const nameSize = rawName.length > 8 ? 3.4 : 4.3;
  const month = dateOf(S.day).getMonth() + 1;
  const windows = Array.from({ length: rows * 4 }, (_, i) => {
    const row = Math.floor(i / 4), col = i % 4;
    if (row === rows - 1 && (col === 1 || col === 2)) return '';
    return `<rect x="${bx + 4 + col * 14}" y="${by + 6 + row * 10.5}" width="9" height="8" fill="#2e504a"/><rect x="${bx + 5 + col * 14}" y="${by + 7 + row * 10.5}" width="7" height="6" fill="${i < S.employees.length + 2 ? '#ffe08a' : '#9fd6f5'}"/>`;
  }).join('');
  const walkers = S.employees.filter((e) => !isAbsent(e)).map((e, i) => {
    const period = 28 + (i * 7) % 16;   // 片道にかかる秒数
    const delay = -((Date.now() / 1000 + i * 13) % (period * 2)).toFixed(2);   // 往復の途中から始める
    const label = `${e.name} ${SKILLS[e.skill]}`;
    return `<g class="walker" style="--t:${period}s;--w:${140 + (i * 17) % 40}px;--delay:${delay}s" transform="translate(4 0)">
      <title>${label}</title>
      <g class="emp-tip" aria-hidden="true">
        <rect x="-7" y="56" width="28" height="9" rx="1" fill="#fafffd" stroke="#2e504a" stroke-width=".7"/>
        <text x="7" y="60" text-anchor="middle" font-size="3.1" fill="#2e504a">${e.name}</text>
        <text x="7" y="63.5" text-anchor="middle" font-size="2.8" fill="#57756f">${SKILLS[e.skill]}</text>
      </g>
      <g class="bounce"><rect x="2" y="77" width="4" height="3" fill="#f8cdbb"/><rect x="2" y="77" width="4" height="1" fill="#2e504a"/><rect x="1" y="80" width="6" height="3" fill="${SKILL_COLOR[e.skill]}"/><rect x="2" y="83" width="1" height="2" fill="#2e504a"/><rect x="5" y="83" width="1" height="2" fill="#2e504a"/></g>
    </g>`;
  }).join('');
  const decor = theme.n ? Array.from({ length: theme.n }, (_, i) => `<rect x="${(i * 37) % 200}" y="${(i * 53) % 70}" width="${theme.sz}" height="${theme.sz}" fill="${theme.deco[i % theme.deco.length]}"/>`).join('') : '';
  // 画面の高さに合わせて街の絵を小さくし、下の「いまの会社」までスクロールなしで見えるようにする
  return `<svg class="town-scene" style="width:min(100%, max(320px, calc((100vh - 400px) * 200 / 124))); margin:0 auto" viewBox="0 0 200 124" role="img" aria-label="会社のある街"><style>${BG_ANIM_CSS}</style>
    <rect width="200" height="72" fill="${theme.sky}"/><rect y="40" width="200" height="32" fill="${theme.band}"/><rect x="150" y="8" width="12" height="12" fill="#fff3b0"/>
    ${backdrop.back}
    <rect y="72" width="200" height="52" fill="${theme.grass}"/><rect y="72" width="200" height="1.5" fill="#2e504a"/><rect y="85" width="200" height="24" fill="#d5d5d5"/>
    ${backdrop.fore}
    <g class="company" data-go="company"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="#2e504a"/><rect x="${bx + 1}" y="${by + 1}" width="${bw - 2}" height="${bh - 1}" fill="#fff7ea"/><rect class="roof" x="${bx - 3}" y="${by - 4}" width="${bw + 6}" height="5" fill="${theme.roof}"/><rect x="${bx + 8}" y="${by - 16}" width="${bw - 16}" height="11" fill="#fafffd" stroke="#2e504a" stroke-width=".8"/>${rawName ? `<text x="${bx + bw / 2}" y="${by - 8}" font-size="${nameSize}" text-anchor="middle" fill="#2e504a">${esc(rawName)}</text>` : ''}${windows}<rect x="${bx + 24}" y="58" width="12" height="14" fill="#2e504a"/><rect x="${bx + 25}" y="59" width="10" height="13" fill="#6dcfb2"/><rect x="${bx + 33}" y="65" width="1" height="1" fill="#2e504a"/></g>
    ${backdrop.front}${decor}${walkers}<rect x="3" y="3" width="27" height="8" fill="#fafffd" stroke="#2e504a" stroke-width=".6"/><text x="16.5" y="9" font-size="4.4" text-anchor="middle" fill="#2e504a">${theme.name}・${month}月</text>
  </svg><div class="small muted" style="text-align:center;margin-top:4px">▲ 会社を${isTouchDevice() ? 'タップ' : 'クリック'}すると、社内画面を開けます。</div>`;
}
let townSceneSig = null;
function renderTown() {
  if (S.over) { renderEndTown(); return; }
  const theme = SEASONS[seasonOf(S.day)];
  document.documentElement.style.setProperty('--page', theme.page);
  const alerts = [];
  const hint = hintText();
  if (hint) alerts.push(`<div class="hint">${hint}</div>`);
  if (S.money < monthlyCost() * 1.5) alerts.push('<div class="alert"><span>資金が少なくなっています。このままでは、来月の給与を支払えない可能性があります。</span></div>');
  S.jobs.filter((j) => j.late).forEach((j) => alerts.push(`<div class="alert"><span>「${j.name}」は納期を過ぎています。早めに完成させましょう。</span></div>`));
  const tile = (cls, k, v, live) => `<div class="tile ${cls}"><div class="k">${k}</div><div class="v"${live ? ` data-live="${live}"` : ''}>${v}</div></div>`;
  const gridHtml = `<div class="town-grid"><div>${alerts.join('')}<div class="panel"><div class="panel-title">いまの会社</div><div class="tiles">`
    + tile('t1', '資金', yen(S.money), 'money') + tile('t2', '評判', `${S.rep} / ${getGoalReputation(S.difficulty)}`, 'rep') + tile('t3', '社員', `${S.employees.length} / ${levelInfo().slots}人`, 'staff')
    + tile('t4', '社員の平均士気', `${averageEmployeeMorale()} / 100`) + tile('t5', '会社Lv', `Lv.${S.level}`)
    + '</div></div></div></div>';
  // 街の絵が前と同じなら作り直さず、下の表だけ入れかえる(作り直すとアニメーションが途切れてカクつく)
  const scene = townScene();
  const sig = scene.replace(/(--delay|--d|animation-delay):\s*-?[\d.]+s/g, '');
  const body = $('town-body'), oldGrid = body.querySelector('.town-grid');
  if (sig === townSceneSig && oldGrid && body.querySelector('svg.town-scene')) {
    oldGrid.outerHTML = gridHtml;
    return;
  }
  townSceneSig = sig;
  body.innerHTML = scene + gridHtml;
}

// ===== ゲーム終了画面(クリア / ゲームオーバー / タイムアップ) =====
// 街の画面を使って、上に「結果の街」、下に「結果のパネル」を出す。
const END_THEME = {
  clear: Object.assign({}, SEASONS.spring, { page: '#ffe9f0' }),
  bankrupt: { sky: '#aeb8c0', band: '#cdd4da', grass: '#9db0a2', far1: '#a0aab3', far2: '#959cac', roof: '#868f96', win: '#7f8890', page: '#dde2e6', cloud: '#8a939d' },
  timeout: { sky: '#6a628e', band: '#a496b4', grass: '#c6cbd6', far1: '#7b759d', far2: '#6b678f', roof: '#9893b2', win: '#55506f', page: '#e4e1ee', cloud: '#8a83a8' }
};
const END_LABEL = { clear: '★ クリア', bankrupt: '× ゲームオーバー', timeout: '◆ タイムアップ' };
const END_WIND = { gusts: `<g class="eg-gusts" fill="#8a93ad"><g transform="translate(110 2)"><rect x="27" y="0" width="1" height="1" style="animation-delay:0.00s"/><rect x="26" y="1" width="1" height="1" style="animation-delay:0.02s"/><rect x="26" y="2" width="1" height="1" style="animation-delay:0.04s"/><rect x="25" y="2" width="1" height="1" style="animation-delay:0.06s"/><rect x="25" y="3" width="1" height="1" style="animation-delay:0.08s"/><rect x="24" y="3" width="1" height="1" style="animation-delay:0.10s"/><rect x="24" y="4" width="1" height="1" style="animation-delay:0.12s"/><rect x="23" y="4" width="1" height="1" style="animation-delay:0.14s"/><rect x="23" y="5" width="1" height="1" style="animation-delay:0.16s"/><rect x="22" y="5" width="1" height="1" style="animation-delay:0.18s"/><rect x="21" y="5" width="1" height="1" style="animation-delay:0.20s"/><rect x="21" y="6" width="1" height="1" style="animation-delay:0.22s"/><rect x="20" y="6" width="1" height="1" style="animation-delay:0.24s"/><rect x="19" y="6" width="1" height="1" style="animation-delay:0.26s"/><rect x="19" y="7" width="1" height="1" style="animation-delay:0.28s"/><rect x="18" y="7" width="1" height="1" style="animation-delay:0.30s"/><rect x="17" y="7" width="1" height="1" style="animation-delay:0.32s"/><rect x="16" y="7" width="1" height="1" style="animation-delay:0.34s"/><rect x="15" y="7" width="1" height="1" style="animation-delay:0.36s"/><rect x="13" y="6" width="1" height="1" style="animation-delay:0.38s"/><rect x="12" y="6" width="1" height="1" style="animation-delay:0.40s"/><rect x="12" y="5" width="1" height="1" style="animation-delay:0.42s"/><rect x="12" y="4" width="1" height="1" style="animation-delay:0.44s"/><rect x="12" y="3" width="1" height="1" style="animation-delay:0.46s"/><rect x="13" y="3" width="1" height="1" style="animation-delay:0.48s"/><rect x="13" y="2" width="1" height="1" style="animation-delay:0.50s"/><rect x="14" y="2" width="1" height="1" style="animation-delay:0.52s"/><rect x="15" y="2" width="1" height="1" style="animation-delay:0.54s"/><rect x="15" y="3" width="1" height="1" style="animation-delay:0.56s"/><rect x="15" y="4" width="1" height="1" style="animation-delay:0.58s"/><rect x="15" y="5" width="1" height="1" style="animation-delay:0.60s"/><rect x="15" y="6" width="1" height="1" style="animation-delay:0.62s"/><rect x="14" y="6" width="1" height="1" style="animation-delay:0.64s"/><rect x="14" y="7" width="1" height="1" style="animation-delay:0.66s"/><rect x="13" y="7" width="1" height="1" style="animation-delay:0.68s"/><rect x="13" y="8" width="1" height="1" style="animation-delay:0.70s"/><rect x="12" y="8" width="1" height="1" style="animation-delay:0.72s"/><rect x="12" y="9" width="1" height="1" style="animation-delay:0.74s"/><rect x="11" y="9" width="1" height="1" style="animation-delay:0.76s"/><rect x="11" y="10" width="1" height="1" style="animation-delay:0.78s"/><rect x="10" y="10" width="1" height="1" style="animation-delay:0.80s"/><rect x="9" y="10" width="1" height="1" style="animation-delay:0.82s"/><rect x="9" y="11" width="1" height="1" style="animation-delay:0.84s"/><rect x="8" y="11" width="1" height="1" style="animation-delay:0.86s"/><rect x="7" y="11" width="1" height="1" style="animation-delay:0.88s"/><rect x="7" y="12" width="1" height="1" style="animation-delay:0.90s"/><rect x="6" y="12" width="1" height="1" style="animation-delay:0.92s"/><rect x="5" y="12" width="1" height="1" style="animation-delay:0.94s"/><rect x="4" y="12" width="1" height="1" style="animation-delay:0.96s"/><rect x="3" y="12" width="1" height="1" style="animation-delay:0.98s"/><rect x="2" y="12" width="1" height="1" style="animation-delay:1.00s"/><rect x="1" y="12" width="1" height="1" style="animation-delay:1.02s"/><rect x="1" y="11" width="1" height="1" style="animation-delay:1.04s"/><rect x="0" y="11" width="1" height="1" style="animation-delay:1.06s"/><rect x="0" y="10" width="1" height="1" style="animation-delay:1.08s"/><rect x="0" y="9" width="1" height="1" style="animation-delay:1.10s"/><rect x="0" y="8" width="1" height="1" style="animation-delay:1.12s"/></g><g transform="translate(150 8)"><rect x="28" y="0" width="1" height="1" style="animation-delay:0.30s"/><rect x="27" y="1" width="1" height="1" style="animation-delay:0.32s"/><rect x="26" y="1" width="1" height="1" style="animation-delay:0.34s"/><rect x="26" y="2" width="1" height="1" style="animation-delay:0.36s"/><rect x="25" y="2" width="1" height="1" style="animation-delay:0.38s"/><rect x="24" y="3" width="1" height="1" style="animation-delay:0.40s"/><rect x="23" y="3" width="1" height="1" style="animation-delay:0.42s"/><rect x="23" y="4" width="1" height="1" style="animation-delay:0.44s"/><rect x="22" y="4" width="1" height="1" style="animation-delay:0.46s"/><rect x="21" y="5" width="1" height="1" style="animation-delay:0.48s"/><rect x="20" y="6" width="1" height="1" style="animation-delay:0.50s"/><rect x="19" y="6" width="1" height="1" style="animation-delay:0.52s"/><rect x="19" y="7" width="1" height="1" style="animation-delay:0.54s"/><rect x="18" y="7" width="1" height="1" style="animation-delay:0.56s"/><rect x="17" y="8" width="1" height="1" style="animation-delay:0.58s"/><rect x="16" y="8" width="1" height="1" style="animation-delay:0.60s"/><rect x="15" y="9" width="1" height="1" style="animation-delay:0.62s"/><rect x="14" y="9" width="1" height="1" style="animation-delay:0.64s"/><rect x="14" y="10" width="1" height="1" style="animation-delay:0.66s"/><rect x="13" y="10" width="1" height="1" style="animation-delay:0.68s"/><rect x="12" y="11" width="1" height="1" style="animation-delay:0.70s"/><rect x="11" y="11" width="1" height="1" style="animation-delay:0.72s"/><rect x="10" y="12" width="1" height="1" style="animation-delay:0.74s"/><rect x="9" y="12" width="1" height="1" style="animation-delay:0.76s"/><rect x="8" y="12" width="1" height="1" style="animation-delay:0.78s"/><rect x="8" y="13" width="1" height="1" style="animation-delay:0.80s"/><rect x="7" y="13" width="1" height="1" style="animation-delay:0.82s"/><rect x="6" y="14" width="1" height="1" style="animation-delay:0.84s"/><rect x="5" y="14" width="1" height="1" style="animation-delay:0.86s"/><rect x="4" y="14" width="1" height="1" style="animation-delay:0.88s"/><rect x="4" y="15" width="1" height="1" style="animation-delay:0.90s"/><rect x="3" y="15" width="1" height="1" style="animation-delay:0.92s"/><rect x="2" y="15" width="1" height="1" style="animation-delay:0.94s"/><rect x="1" y="15" width="1" height="1" style="animation-delay:0.96s"/><rect x="1" y="16" width="1" height="1" style="animation-delay:0.98s"/><rect x="0" y="16" width="1" height="1" style="animation-delay:1.00s"/></g><g transform="translate(150 40)"><rect x="21" y="0" width="1" height="1" style="animation-delay:1.20s"/><rect x="20" y="0" width="1" height="1" style="animation-delay:1.22s"/><rect x="20" y="1" width="1" height="1" style="animation-delay:1.24s"/><rect x="19" y="1" width="1" height="1" style="animation-delay:1.26s"/><rect x="19" y="2" width="1" height="1" style="animation-delay:1.28s"/><rect x="18" y="2" width="1" height="1" style="animation-delay:1.30s"/><rect x="18" y="3" width="1" height="1" style="animation-delay:1.32s"/><rect x="17" y="3" width="1" height="1" style="animation-delay:1.34s"/><rect x="17" y="4" width="1" height="1" style="animation-delay:1.36s"/><rect x="16" y="4" width="1" height="1" style="animation-delay:1.38s"/><rect x="15" y="4" width="1" height="1" style="animation-delay:1.40s"/><rect x="14" y="4" width="1" height="1" style="animation-delay:1.42s"/><rect x="14" y="5" width="1" height="1" style="animation-delay:1.44s"/><rect x="13" y="5" width="1" height="1" style="animation-delay:1.46s"/><rect x="12" y="5" width="1" height="1" style="animation-delay:1.48s"/><rect x="10" y="4" width="1" height="1" style="animation-delay:1.50s"/><rect x="10" y="3" width="1" height="1" style="animation-delay:1.52s"/><rect x="9" y="3" width="1" height="1" style="animation-delay:1.54s"/><rect x="9" y="2" width="1" height="1" style="animation-delay:1.56s"/><rect x="10" y="2" width="1" height="1" style="animation-delay:1.58s"/><rect x="10" y="1" width="1" height="1" style="animation-delay:1.60s"/><rect x="11" y="1" width="1" height="1" style="animation-delay:1.62s"/><rect x="11" y="0" width="1" height="1" style="animation-delay:1.64s"/><rect x="12" y="0" width="1" height="1" style="animation-delay:1.66s"/><rect x="12" y="1" width="1" height="1" style="animation-delay:1.68s"/><rect x="12" y="2" width="1" height="1" style="animation-delay:1.70s"/><rect x="12" y="3" width="1" height="1" style="animation-delay:1.72s"/><rect x="11" y="4" width="1" height="1" style="animation-delay:1.74s"/><rect x="11" y="5" width="1" height="1" style="animation-delay:1.76s"/><rect x="10" y="5" width="1" height="1" style="animation-delay:1.78s"/><rect x="10" y="6" width="1" height="1" style="animation-delay:1.80s"/><rect x="9" y="6" width="1" height="1" style="animation-delay:1.82s"/><rect x="9" y="7" width="1" height="1" style="animation-delay:1.84s"/><rect x="8" y="7" width="1" height="1" style="animation-delay:1.86s"/><rect x="7" y="7" width="1" height="1" style="animation-delay:1.88s"/><rect x="7" y="8" width="1" height="1" style="animation-delay:1.90s"/><rect x="6" y="8" width="1" height="1" style="animation-delay:1.92s"/><rect x="5" y="8" width="1" height="1" style="animation-delay:1.94s"/><rect x="5" y="9" width="1" height="1" style="animation-delay:1.96s"/><rect x="4" y="9" width="1" height="1" style="animation-delay:1.98s"/><rect x="3" y="9" width="1" height="1" style="animation-delay:2.00s"/><rect x="2" y="9" width="1" height="1" style="animation-delay:2.02s"/><rect x="1" y="8" width="1" height="1" style="animation-delay:2.04s"/><rect x="0" y="8" width="1" height="1" style="animation-delay:2.06s"/><rect x="0" y="7" width="1" height="1" style="animation-delay:2.08s"/><rect x="0" y="6" width="1" height="1" style="animation-delay:2.10s"/></g><g transform="translate(92 26)"><rect x="24" y="0" width="1" height="1" style="animation-delay:1.50s"/><rect x="23" y="1" width="1" height="1" style="animation-delay:1.52s"/><rect x="22" y="1" width="1" height="1" style="animation-delay:1.54s"/><rect x="22" y="2" width="1" height="1" style="animation-delay:1.56s"/><rect x="21" y="2" width="1" height="1" style="animation-delay:1.58s"/><rect x="20" y="3" width="1" height="1" style="animation-delay:1.60s"/><rect x="19" y="3" width="1" height="1" style="animation-delay:1.62s"/><rect x="19" y="4" width="1" height="1" style="animation-delay:1.64s"/><rect x="18" y="4" width="1" height="1" style="animation-delay:1.66s"/><rect x="17" y="5" width="1" height="1" style="animation-delay:1.68s"/><rect x="16" y="5" width="1" height="1" style="animation-delay:1.70s"/><rect x="16" y="6" width="1" height="1" style="animation-delay:1.72s"/><rect x="15" y="6" width="1" height="1" style="animation-delay:1.74s"/><rect x="14" y="6" width="1" height="1" style="animation-delay:1.76s"/><rect x="14" y="7" width="1" height="1" style="animation-delay:1.78s"/><rect x="13" y="7" width="1" height="1" style="animation-delay:1.80s"/><rect x="12" y="8" width="1" height="1" style="animation-delay:1.82s"/><rect x="11" y="8" width="1" height="1" style="animation-delay:1.84s"/><rect x="10" y="9" width="1" height="1" style="animation-delay:1.86s"/><rect x="9" y="9" width="1" height="1" style="animation-delay:1.88s"/><rect x="8" y="10" width="1" height="1" style="animation-delay:1.90s"/><rect x="7" y="10" width="1" height="1" style="animation-delay:1.92s"/><rect x="6" y="11" width="1" height="1" style="animation-delay:1.94s"/><rect x="5" y="11" width="1" height="1" style="animation-delay:1.96s"/><rect x="4" y="11" width="1" height="1" style="animation-delay:1.98s"/><rect x="4" y="12" width="1" height="1" style="animation-delay:2.00s"/><rect x="3" y="12" width="1" height="1" style="animation-delay:2.02s"/><rect x="2" y="12" width="1" height="1" style="animation-delay:2.04s"/><rect x="1" y="13" width="1" height="1" style="animation-delay:2.06s"/><rect x="0" y="13" width="1" height="1" style="animation-delay:2.08s"/></g><g transform="translate(52 34)"><rect x="27" y="0" width="1" height="1" style="animation-delay:2.00s"/><rect x="26" y="1" width="1" height="1" style="animation-delay:2.02s"/><rect x="26" y="2" width="1" height="1" style="animation-delay:2.04s"/><rect x="25" y="2" width="1" height="1" style="animation-delay:2.06s"/><rect x="25" y="3" width="1" height="1" style="animation-delay:2.08s"/><rect x="24" y="3" width="1" height="1" style="animation-delay:2.10s"/><rect x="24" y="4" width="1" height="1" style="animation-delay:2.12s"/><rect x="23" y="4" width="1" height="1" style="animation-delay:2.14s"/><rect x="23" y="5" width="1" height="1" style="animation-delay:2.16s"/><rect x="22" y="5" width="1" height="1" style="animation-delay:2.18s"/><rect x="21" y="5" width="1" height="1" style="animation-delay:2.20s"/><rect x="21" y="6" width="1" height="1" style="animation-delay:2.22s"/><rect x="20" y="6" width="1" height="1" style="animation-delay:2.24s"/><rect x="19" y="6" width="1" height="1" style="animation-delay:2.26s"/><rect x="19" y="7" width="1" height="1" style="animation-delay:2.28s"/><rect x="18" y="7" width="1" height="1" style="animation-delay:2.30s"/><rect x="17" y="7" width="1" height="1" style="animation-delay:2.32s"/><rect x="16" y="7" width="1" height="1" style="animation-delay:2.34s"/><rect x="15" y="7" width="1" height="1" style="animation-delay:2.36s"/><rect x="13" y="6" width="1" height="1" style="animation-delay:2.38s"/><rect x="12" y="6" width="1" height="1" style="animation-delay:2.40s"/><rect x="12" y="5" width="1" height="1" style="animation-delay:2.42s"/><rect x="12" y="4" width="1" height="1" style="animation-delay:2.44s"/><rect x="12" y="3" width="1" height="1" style="animation-delay:2.46s"/><rect x="13" y="3" width="1" height="1" style="animation-delay:2.48s"/><rect x="13" y="2" width="1" height="1" style="animation-delay:2.50s"/><rect x="14" y="2" width="1" height="1" style="animation-delay:2.52s"/><rect x="15" y="2" width="1" height="1" style="animation-delay:2.54s"/><rect x="15" y="3" width="1" height="1" style="animation-delay:2.56s"/><rect x="15" y="4" width="1" height="1" style="animation-delay:2.58s"/><rect x="15" y="5" width="1" height="1" style="animation-delay:2.60s"/><rect x="15" y="6" width="1" height="1" style="animation-delay:2.62s"/><rect x="14" y="6" width="1" height="1" style="animation-delay:2.64s"/><rect x="14" y="7" width="1" height="1" style="animation-delay:2.66s"/><rect x="13" y="7" width="1" height="1" style="animation-delay:2.68s"/><rect x="13" y="8" width="1" height="1" style="animation-delay:2.70s"/><rect x="12" y="8" width="1" height="1" style="animation-delay:2.72s"/><rect x="12" y="9" width="1" height="1" style="animation-delay:2.74s"/><rect x="11" y="9" width="1" height="1" style="animation-delay:2.76s"/><rect x="11" y="10" width="1" height="1" style="animation-delay:2.78s"/><rect x="10" y="10" width="1" height="1" style="animation-delay:2.80s"/><rect x="9" y="10" width="1" height="1" style="animation-delay:2.82s"/><rect x="9" y="11" width="1" height="1" style="animation-delay:2.84s"/><rect x="8" y="11" width="1" height="1" style="animation-delay:2.86s"/><rect x="7" y="11" width="1" height="1" style="animation-delay:2.88s"/><rect x="7" y="12" width="1" height="1" style="animation-delay:2.90s"/><rect x="6" y="12" width="1" height="1" style="animation-delay:2.92s"/><rect x="5" y="12" width="1" height="1" style="animation-delay:2.94s"/><rect x="4" y="12" width="1" height="1" style="animation-delay:2.96s"/><rect x="3" y="12" width="1" height="1" style="animation-delay:2.98s"/><rect x="2" y="12" width="1" height="1" style="animation-delay:3.00s"/><rect x="1" y="12" width="1" height="1" style="animation-delay:3.02s"/><rect x="1" y="11" width="1" height="1" style="animation-delay:3.04s"/><rect x="0" y="11" width="1" height="1" style="animation-delay:3.06s"/><rect x="0" y="10" width="1" height="1" style="animation-delay:3.08s"/><rect x="0" y="9" width="1" height="1" style="animation-delay:3.10s"/><rect x="0" y="8" width="1" height="1" style="animation-delay:3.12s"/></g><g transform="translate(16 8)"><rect x="21" y="0" width="1" height="1" style="animation-delay:0.60s"/><rect x="20" y="0" width="1" height="1" style="animation-delay:0.62s"/><rect x="20" y="1" width="1" height="1" style="animation-delay:0.64s"/><rect x="19" y="1" width="1" height="1" style="animation-delay:0.66s"/><rect x="19" y="2" width="1" height="1" style="animation-delay:0.68s"/><rect x="18" y="2" width="1" height="1" style="animation-delay:0.70s"/><rect x="18" y="3" width="1" height="1" style="animation-delay:0.72s"/><rect x="17" y="3" width="1" height="1" style="animation-delay:0.74s"/><rect x="17" y="4" width="1" height="1" style="animation-delay:0.76s"/><rect x="16" y="4" width="1" height="1" style="animation-delay:0.78s"/><rect x="15" y="4" width="1" height="1" style="animation-delay:0.80s"/><rect x="14" y="4" width="1" height="1" style="animation-delay:0.82s"/><rect x="14" y="5" width="1" height="1" style="animation-delay:0.84s"/><rect x="13" y="5" width="1" height="1" style="animation-delay:0.86s"/><rect x="12" y="5" width="1" height="1" style="animation-delay:0.88s"/><rect x="10" y="4" width="1" height="1" style="animation-delay:0.90s"/><rect x="10" y="3" width="1" height="1" style="animation-delay:0.92s"/><rect x="9" y="3" width="1" height="1" style="animation-delay:0.94s"/><rect x="9" y="2" width="1" height="1" style="animation-delay:0.96s"/><rect x="10" y="2" width="1" height="1" style="animation-delay:0.98s"/><rect x="10" y="1" width="1" height="1" style="animation-delay:1.00s"/><rect x="11" y="1" width="1" height="1" style="animation-delay:1.02s"/><rect x="11" y="0" width="1" height="1" style="animation-delay:1.04s"/><rect x="12" y="0" width="1" height="1" style="animation-delay:1.06s"/><rect x="12" y="1" width="1" height="1" style="animation-delay:1.08s"/><rect x="12" y="2" width="1" height="1" style="animation-delay:1.10s"/><rect x="12" y="3" width="1" height="1" style="animation-delay:1.12s"/><rect x="11" y="4" width="1" height="1" style="animation-delay:1.14s"/><rect x="11" y="5" width="1" height="1" style="animation-delay:1.16s"/><rect x="10" y="5" width="1" height="1" style="animation-delay:1.18s"/><rect x="10" y="6" width="1" height="1" style="animation-delay:1.20s"/><rect x="9" y="6" width="1" height="1" style="animation-delay:1.22s"/><rect x="9" y="7" width="1" height="1" style="animation-delay:1.24s"/><rect x="8" y="7" width="1" height="1" style="animation-delay:1.26s"/><rect x="7" y="7" width="1" height="1" style="animation-delay:1.28s"/><rect x="7" y="8" width="1" height="1" style="animation-delay:1.30s"/><rect x="6" y="8" width="1" height="1" style="animation-delay:1.32s"/><rect x="5" y="8" width="1" height="1" style="animation-delay:1.34s"/><rect x="5" y="9" width="1" height="1" style="animation-delay:1.36s"/><rect x="4" y="9" width="1" height="1" style="animation-delay:1.38s"/><rect x="3" y="9" width="1" height="1" style="animation-delay:1.40s"/><rect x="2" y="9" width="1" height="1" style="animation-delay:1.42s"/><rect x="1" y="8" width="1" height="1" style="animation-delay:1.44s"/><rect x="0" y="8" width="1" height="1" style="animation-delay:1.46s"/><rect x="0" y="7" width="1" height="1" style="animation-delay:1.48s"/><rect x="0" y="6" width="1" height="1" style="animation-delay:1.50s"/></g><g transform="translate(112 50)"><rect x="21" y="0" width="1" height="1" style="animation-delay:1.70s"/><rect x="20" y="0" width="1" height="1" style="animation-delay:1.72s"/><rect x="20" y="1" width="1" height="1" style="animation-delay:1.74s"/><rect x="19" y="1" width="1" height="1" style="animation-delay:1.76s"/><rect x="19" y="2" width="1" height="1" style="animation-delay:1.78s"/><rect x="18" y="2" width="1" height="1" style="animation-delay:1.80s"/><rect x="18" y="3" width="1" height="1" style="animation-delay:1.82s"/><rect x="17" y="3" width="1" height="1" style="animation-delay:1.84s"/><rect x="17" y="4" width="1" height="1" style="animation-delay:1.86s"/><rect x="16" y="4" width="1" height="1" style="animation-delay:1.88s"/><rect x="15" y="4" width="1" height="1" style="animation-delay:1.90s"/><rect x="14" y="4" width="1" height="1" style="animation-delay:1.92s"/><rect x="14" y="5" width="1" height="1" style="animation-delay:1.94s"/><rect x="13" y="5" width="1" height="1" style="animation-delay:1.96s"/><rect x="12" y="5" width="1" height="1" style="animation-delay:1.98s"/><rect x="10" y="4" width="1" height="1" style="animation-delay:2.00s"/><rect x="10" y="3" width="1" height="1" style="animation-delay:2.02s"/><rect x="9" y="3" width="1" height="1" style="animation-delay:2.04s"/><rect x="9" y="2" width="1" height="1" style="animation-delay:2.06s"/><rect x="10" y="2" width="1" height="1" style="animation-delay:2.08s"/><rect x="10" y="1" width="1" height="1" style="animation-delay:2.10s"/><rect x="11" y="1" width="1" height="1" style="animation-delay:2.12s"/><rect x="11" y="0" width="1" height="1" style="animation-delay:2.14s"/><rect x="12" y="0" width="1" height="1" style="animation-delay:2.16s"/><rect x="12" y="1" width="1" height="1" style="animation-delay:2.18s"/><rect x="12" y="2" width="1" height="1" style="animation-delay:2.20s"/><rect x="12" y="3" width="1" height="1" style="animation-delay:2.22s"/><rect x="11" y="4" width="1" height="1" style="animation-delay:2.24s"/><rect x="11" y="5" width="1" height="1" style="animation-delay:2.26s"/><rect x="10" y="5" width="1" height="1" style="animation-delay:2.28s"/><rect x="10" y="6" width="1" height="1" style="animation-delay:2.30s"/><rect x="9" y="6" width="1" height="1" style="animation-delay:2.32s"/><rect x="9" y="7" width="1" height="1" style="animation-delay:2.34s"/><rect x="8" y="7" width="1" height="1" style="animation-delay:2.36s"/><rect x="7" y="7" width="1" height="1" style="animation-delay:2.38s"/><rect x="7" y="8" width="1" height="1" style="animation-delay:2.40s"/><rect x="6" y="8" width="1" height="1" style="animation-delay:2.42s"/><rect x="5" y="8" width="1" height="1" style="animation-delay:2.44s"/><rect x="5" y="9" width="1" height="1" style="animation-delay:2.46s"/><rect x="4" y="9" width="1" height="1" style="animation-delay:2.48s"/><rect x="3" y="9" width="1" height="1" style="animation-delay:2.50s"/><rect x="2" y="9" width="1" height="1" style="animation-delay:2.52s"/><rect x="1" y="8" width="1" height="1" style="animation-delay:2.54s"/><rect x="0" y="8" width="1" height="1" style="animation-delay:2.56s"/><rect x="0" y="7" width="1" height="1" style="animation-delay:2.58s"/><rect x="0" y="6" width="1" height="1" style="animation-delay:2.60s"/></g><g transform="translate(168 56)"><rect x="28" y="0" width="1" height="1" style="animation-delay:2.20s"/><rect x="27" y="1" width="1" height="1" style="animation-delay:2.22s"/><rect x="26" y="1" width="1" height="1" style="animation-delay:2.24s"/><rect x="26" y="2" width="1" height="1" style="animation-delay:2.26s"/><rect x="25" y="2" width="1" height="1" style="animation-delay:2.28s"/><rect x="24" y="3" width="1" height="1" style="animation-delay:2.30s"/><rect x="23" y="3" width="1" height="1" style="animation-delay:2.32s"/><rect x="23" y="4" width="1" height="1" style="animation-delay:2.34s"/><rect x="22" y="4" width="1" height="1" style="animation-delay:2.36s"/><rect x="21" y="5" width="1" height="1" style="animation-delay:2.38s"/><rect x="20" y="6" width="1" height="1" style="animation-delay:2.40s"/><rect x="19" y="6" width="1" height="1" style="animation-delay:2.42s"/><rect x="19" y="7" width="1" height="1" style="animation-delay:2.44s"/><rect x="18" y="7" width="1" height="1" style="animation-delay:2.46s"/><rect x="17" y="8" width="1" height="1" style="animation-delay:2.48s"/><rect x="16" y="8" width="1" height="1" style="animation-delay:2.50s"/><rect x="15" y="9" width="1" height="1" style="animation-delay:2.52s"/><rect x="14" y="9" width="1" height="1" style="animation-delay:2.54s"/><rect x="14" y="10" width="1" height="1" style="animation-delay:2.56s"/><rect x="13" y="10" width="1" height="1" style="animation-delay:2.58s"/><rect x="12" y="11" width="1" height="1" style="animation-delay:2.60s"/><rect x="11" y="11" width="1" height="1" style="animation-delay:2.62s"/><rect x="10" y="12" width="1" height="1" style="animation-delay:2.64s"/><rect x="9" y="12" width="1" height="1" style="animation-delay:2.66s"/><rect x="8" y="12" width="1" height="1" style="animation-delay:2.68s"/><rect x="8" y="13" width="1" height="1" style="animation-delay:2.70s"/><rect x="7" y="13" width="1" height="1" style="animation-delay:2.72s"/><rect x="6" y="14" width="1" height="1" style="animation-delay:2.74s"/><rect x="5" y="14" width="1" height="1" style="animation-delay:2.76s"/><rect x="4" y="14" width="1" height="1" style="animation-delay:2.78s"/><rect x="4" y="15" width="1" height="1" style="animation-delay:2.80s"/><rect x="3" y="15" width="1" height="1" style="animation-delay:2.82s"/><rect x="2" y="15" width="1" height="1" style="animation-delay:2.84s"/><rect x="1" y="15" width="1" height="1" style="animation-delay:2.86s"/><rect x="1" y="16" width="1" height="1" style="animation-delay:2.88s"/><rect x="0" y="16" width="1" height="1" style="animation-delay:2.90s"/></g></g>` };

function elapsedTimeLabel(day) {
  const elapsedMonths = Math.floor(day / 30);
  const years = Math.floor(elapsedMonths / 12);
  const months = elapsedMonths % 12;
  return `${years}年${months}か月`;
}

function endChipText(end) {
  if (end === 'clear') return `${elapsedTimeLabel(S.over.day)}で、すべての目標を達成した！`;
  if (end === 'bankrupt') return '資金がマイナスになり、会社は倒産した';
  return '5年が過ぎた。あと一歩、届かなかった';
}

// 社員(clap = 拍手 / plain = ふだんの四角い体 / box = 段ボールを抱える)。足元は街の社員と同じ高さ
function endPerson(x, skill, pose, i) {
  const col = skillColor(skill);
  const delay = `animation-delay:${(-(i % 5) * 0.13).toFixed(2)}s`;
  const body = '<rect x="2" y="77" width="4" height="3" fill="#f8cdbb"/><rect x="2" y="77" width="4" height="1" fill="#2e504a"/>'
    + `<rect x="1" y="80" width="6" height="3" fill="${col}"/><rect x="2" y="83" width="1" height="2" fill="#2e504a"/><rect x="5" y="83" width="1" height="2" fill="#2e504a"/>`;
  if (pose === 'clap') {
    return `<g transform="translate(${x} 0)"><g class="bounce" style="${delay}">${body}
      <g class="clap-a" style="${delay}"><rect x="-0.5" y="78" width="1.5" height="3" fill="${col}"/><rect x="7" y="78" width="1.5" height="3" fill="${col}"/></g>
      <g class="clap-b" style="${delay}"><rect x="0" y="80" width="1" height="2" fill="${col}"/><rect x="7" y="80" width="1" height="2" fill="${col}"/><rect x="2.5" y="79.5" width="3" height="1.5" fill="#f8cdbb"/></g>
    </g></g>`;
  }
  // 段ボールは体より小さくして、両手で抱えて見えるようにする
  const box = pose === 'box' ? '<rect x="1.8" y="80.6" width="4.4" height="3.2" fill="#c8a06a" stroke="#2e504a" stroke-width=".4"/><rect x="3.4" y="80.6" width="1.2" height="1" fill="#e6c892"/><rect x="1" y="81.6" width="1" height="1.4" fill="#f8cdbb"/><rect x="6" y="81.6" width="1" height="1.4" fill="#f8cdbb"/>' : '';
  return `<g transform="translate(${x} 0)" style="filter:saturate(.55) brightness(.95)">${body}${box}</g>`;
}

// 旗ひも(なめらかにたるむ曲線)
function endGarland(x1, y1, x2, y2, sag) {
  const flags = ['#ff8fb1', '#ffe08a', '#6dcfb2', '#9fd6f5', '#cbbcf3', '#ffb59e'];
  let out = '', k = 0;
  for (let x = x1; x < x2; x += 1.5, k++) {
    const t = (x - x1) / (x2 - x1);
    const y = Math.round((y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * sag) * 2) / 2;
    out += bgRect(x, y, 1.7, 1, '#2e504a');
    if (k % 4 === 2) { const c = flags[(k / 4 | 0) % flags.length]; out += bgRect(x - .3, y + 1, 2.4, 2.4, c); }
  }
  return out;
}

function endBareTree(x, delay) {
  const c = '#5b4a44';
  return `<g class="e-sway" style="animation-delay:${delay}s">${bgRect(x + 3, 50, 2.4, 28, c)}${bgRect(x - 2, 57, 5.2, 1.2, c)}${bgRect(x - 2, 54, 1.2, 4, c)}${bgRect(x + 1, 52, 2.4, 1.2, c)}${bgRect(x + 1, 48, 1.2, 5, c)}${bgRect(x + 5, 53, 4.4, 1.2, c)}${bgRect(x + 8.2, 49, 1.2, 5, c)}${bgRect(x + 3.6, 46, 1.2, 5, c)}</g>`;
}

function endScene(end) {
  const theme = END_THEME[end];
  const rows = Math.min(4, Math.max(2, S.level + 1));
  const bx = 70, bw = 60, bh = 12 + rows * 10.5, by = 72 - bh;
  const rawName = S.companyName || companyName;
  const nameSize = rawName.length > 8 ? 3.4 : 4.3;
  const cloud = theme.cloud;
  // 背景
  let back, fore;
  if (end === 'clear') {
    const bd = townBackdrop(theme, 'spring', null, { bx, bw, by });
    back = bd.back;
    fore = bgLamp(48) + bgLamp(152) + bgFence() + bgTree(8, 52, theme, false, 1) + bgTree(176, 52, theme, false, 1) + bgFlowers(false) + bgRoadOne() + bgTrafficOne();
  } else {
    back = bgHills(theme.far2, 16, 4, 1) + bgSkyline(theme) + bgHills(theme.far1, 5, 2, 2.3)
      + bgCloud(11, 1.2, 70, 0.1, cloud) + bgCloud(5, 1, 90, 0.45, cloud) + bgCloud(15, 1, 80, 0.8, cloud);
    fore = bgLamp(48) + bgLamp(152) + endBareTree(6, 0) + endBareTree(176, -1.7) + bgFence() + bgRoadOne() + bgTrafficOne();
  }
  // 会社
  const wall = end === 'clear' ? '#fff7ea' : end === 'bankrupt' ? '#d6d6d2' : '#cbc5d6';
  const signFill = end === 'clear' ? '#fafffd' : '#b9bdc1';
  const signInk = end === 'clear' ? '#2e504a' : '#6c767c';
  const lit = (i) => end === 'clear' ? '#ffe08a' : end === 'timeout' && i === 2 ? '#ffe08a' : end === 'timeout' ? '#443f5e' : '#3b4248';
  const windows = Array.from({ length: rows * 4 }, (_, i) => {
    const row = Math.floor(i / 4), col = i % 4;
    if (row === rows - 1 && (col === 1 || col === 2)) return '';
    return `<rect x="${bx + 4 + col * 14}" y="${by + 6 + row * 10.5}" width="9" height="8" fill="#2e504a"/><rect x="${bx + 5 + col * 14}" y="${by + 7 + row * 10.5}" width="7" height="6" fill="${lit(i)}"/>`;
  }).join('');
  const door = end === 'clear' ? '#6dcfb2' : '#59615f';
  const poster = end === 'bankrupt' ? `<rect x="${bx + 23}" y="59" width="14" height="9" fill="#fafffd" stroke="#2e504a" stroke-width=".4"/><text x="${bx + 30}" y="63" font-size="3" text-anchor="middle" fill="#c2453a">テナント</text><text x="${bx + 30}" y="66.6" font-size="3" text-anchor="middle" fill="#c2453a">募集</text>` : '';
  const company = `<g class="company" data-go="company"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="#2e504a"/><rect x="${bx + 1}" y="${by + 1}" width="${bw - 2}" height="${bh - 1}" fill="${wall}"/><rect class="roof" x="${bx - 3}" y="${by - 4}" width="${bw + 6}" height="5" fill="${theme.roof}"/><rect x="${bx + 8}" y="${by - 16}" width="${bw - 16}" height="11" fill="${signFill}" stroke="#2e504a" stroke-width=".8"/>${rawName ? `<text x="${bx + bw / 2}" y="${by - 8}" font-size="${nameSize}" text-anchor="middle" fill="${signInk}">${esc(rawName)}</text>` : ''}${windows}<rect x="${bx + 24}" y="58" width="12" height="14" fill="#2e504a"/><rect x="${bx + 25}" y="59" width="10" height="13" fill="${door}"/><rect x="${bx + 33}" y="65" width="1" height="1" fill="#2e504a"/>${poster}</g>`;
  // 社員
  const list = S.employees.filter((e) => !isAbsent(e)).slice(0, 10);
  const n = Math.max(1, list.length);
  const people = list.map((e, i) => {
    const x = Math.round(8 + (i + 0.5) * (184 / n) - 4);
    const pose = end === 'clear' ? 'clap' : end === 'bankrupt' && i % 2 === 0 ? 'box' : 'plain';
    const shadow = end === 'timeout' ? `<rect x="${x + 1}" y="84.8" width="10" height="1" fill="#1d1a33" opacity=".25"/>` : '';
    return shadow + `<g><title>${esc(e.name)} ${SKILLS[e.skill]}</title>${endPerson(x, e.skill, pose, i)}</g>`;
  }).join('');
  // 演出
  let fx = '', extra = '', banner = '';
  if (end === 'clear') {
    extra = endGarland(4, 24, bx - 3, by - 2, 8) + endGarland(bx + bw + 3, by - 2, 196, 24, 8);
    const cc = ['#ff8fb1', '#ffe08a', '#6dcfb2', '#9fd6f5', '#cbbcf3', '#ffb59e'];
    fx = Array.from({ length: 34 }, (_, i) => `<rect class="e-conf" x="${(i * 47) % 200}" y="-12" width="1.6" height="1.6" fill="${cc[i % 6]}" style="--dx:${((i % 5) - 2) * 3}px;--d:${3.4 + (i % 4) * 0.6}s;animation-delay:${(-(i * 0.37) % 4).toFixed(2)}s"/>`).join('');
    banner = `<g class="bg-bob"><rect x="38" y="-12" width="124" height="11" fill="#ffe08a" stroke="#2e504a" stroke-width="1.4"/><text x="100" y="-4" font-size="6.5" text-anchor="middle" fill="#2e504a">★ GAME CLEAR! ★</text></g>`;
  } else if (end === 'bankrupt') {
    fx = Array.from({ length: 18 }, (_, i) => `<rect class="e-rain" x="${Math.round(bgRnd(i * 7 + 3) * 200)}" y="${Math.round(bgRnd(i * 11 + 5) * 20) - 8}" width=".8" height="3" fill="#6f8fb0" style="--d:${1.1 + bgRnd(i + 40) * 0.5}s;animation-delay:${(-bgRnd(i * 13 + 9) * 1.6).toFixed(2)}s"/>`).join('');
    banner = `<g><rect x="50" y="-12" width="100" height="11" fill="#c2453a" stroke="#2e504a" stroke-width="1.4"/><text x="100" y="-4" font-size="6.5" text-anchor="middle" fill="#fff">GAME OVER</text></g>`;
  } else {
    // 横なぐりの雪(右から左へ)+提案の風と枯れ葉
    const snow = Array.from({ length: 44 }, (_, i) => `<rect class="e-snow" x="${110 + (i * 37) % 110}" y="${(i * 17) % 76}" width="1.1" height="1.1" fill="#fff" style="--d:${2.2 + (i % 4) * 0.5}s;animation-delay:${(-(i * 0.29) % 3).toFixed(2)}s"/>`).join('');
    const leaves = Array.from({ length: 5 }, (_, i) => `<rect class="e-leaf" x="${120 + (i * 23) % 90}" y="${(i * 19) % 40}" width="1.6" height="1.6" fill="${['#b0793a', '#8a5a2a', '#c9923f'][i % 3]}" style="--d:${4.5 + (i % 3) * 0.8}s;animation-delay:${(-(i * 0.9) % 4).toFixed(2)}s"/>`).join('');
    const gusts = END_WIND.gusts.replace(/<g transform="translate\(([\d.]+ [\d.]+)\)">/g, '<g transform="translate($1) scale(.55)">');   // 風のサイズ
    fx = snow + gusts + leaves;
    banner = `<g><rect x="55" y="-12" width="90" height="11" fill="#b9b2d3" stroke="#2e504a" stroke-width="1.4"/><text x="100" y="-4" font-size="6.5" text-anchor="middle" fill="#2e504a">TIME UP</text></g>`;
  }
  const sun = end === 'clear' ? '<rect x="150" y="8" width="12" height="12" fill="#fff3b0"/>' : end === 'timeout' ? '<rect x="150" y="34" width="12" height="12" fill="#d8a47e" opacity=".6"/>' : '';
  return `<div class="end-scene end-scene-${end}"><svg class="town-scene" viewBox="0 -14 200 114" role="img" aria-label="${END_LABEL[end]}の街"><style>${BG_ANIM_CSS}</style>
    <rect y="-14" width="200" height="14" fill="${theme.sky}"/><rect width="200" height="72" fill="${theme.sky}"/><rect y="40" width="200" height="32" fill="${theme.band}"/>${sun}
    ${back}
    <rect y="72" width="200" height="28" fill="${theme.grass}"/><rect y="72" width="200" height="1.5" fill="#2e504a"/><rect y="85" width="200" height="12" fill="${end === 'clear' ? '#d5d5d5' : '#b9bcc0'}"/>
    ${fore}${extra}${company}${people}${fx}${banner}
  </svg></div>`;
}

function endGoalBars(end) {
  const rows = goalList().map((g) => {
    const met = end === 'clear' || g.met;
    const ratio = end === 'clear' ? 1 : g.ratio;
    const pct = Math.round(ratio * 100);
    let val;
    if (end === 'clear') val = `${g.fmt(g.cur)} / ${g.fmt(g.target)} ✓`;
    else if (end === 'timeout') val = met ? `${g.fmt(g.cur)} ✓ 達成` : `あと ${g.fmt(Math.max(0, g.target - g.cur))}`;
    else val = `${g.fmt(g.cur)} / ${g.fmt(g.target)}`;
    const cls = end === 'clear' ? '' : met ? '' : 'neg';
    const fill = end === 'bankrupt' && !met ? 'background:#ffb59e;' : '';
    return `<div class="end-goal"><div class="goal-row"><span>${g.label}</span><span class="${cls}">${val}</span></div><div class="bar"><div class="fill" style="width:${pct}%;${fill}"></div></div></div>`;
  }).join('');
  return rows;
}

function endStatsTable(title) {
  return `<table class="stats"><tr><td>完成させた案件</td><td>${S.done}件</td></tr>
    <tr><td>会社Lv</td><td>Lv.${S.level}</td></tr></table>`;
}

function highlightType(text) {
  if (text.includes('すべての目標を達成した')) {
    return 'clear';
  }
  if (text.includes('設立した')) {
    return 'founding';
  }
  if (text.includes('会社が Lv.')) {
    return 'level';
  }
  if (text.includes('採用した')) {
    return 'hire';
  }
  if (text.includes('大規模')) {
    return 'big';
  }
  return 'normal';
}
function highlightSymbol(type) {
  switch (type) {
    case 'founding':
      return '創';
    case 'level':
      return 'Lv';
    case 'hire':
      return '採';
    case 'big':
      return '大';
    case 'clear':
      return '★';
    default:
      return '・';
  }
}
  
function renderCompanyHighlights() {
  if (!S.monthlyHighlights?.length) {
    return '';
  }

  return `
    <div class="panel">
      <div class="panel-title">
        会社ヒストリーマップ
      </div>
      <div class="history-grid">
        ${S.monthlyHighlights.map((h) => {
          const type = highlightType(h.text);
          return `
            <div
              class="history-cell ${type}"
              title="${esc(`${h.year}年目${h.month}月\n${h.text}`)}"
            >
              ${highlightSymbol(type)}
            </div>
          `;
        }).join('')}
      </div>
      <div class="small muted" style="margin-top:8px;">
        創:設立 / 採:採用 / Lv:レベルアップ / 大:大規模案件 / ★:クリア
      </div>
    </div>
  `;
}

function endPanels(end) {
  const o = S.over;
  const elapsedTime = elapsedTimeLabel(o.day);
  let left, right;
  if (end === 'clear') {
    const score = getClearScore();
    const rank = getClearRank(score.total);
    const tags = ['S', 'A', 'B', 'C', 'D'].map((r) => `<span class="stag ${r === rank ? 'ok' : ''}">${r}</span>`).join('');
    left = `<div class="panel panel-hl"><div class="panel-title">クリア評価</div>
      <div class="medal-wrap"><div class="medal medal-${rank}"><b>${rank}</b></div><div class="medal-lead">${elapsedTime}で、すべての目標を達成した。<br>会社は大きく成長した。</div></div>
      <div class="chips" style="justify-content:center">${tags}</div>
      <div class="small muted" style="text-align:center;margin-top:4px">評価点: ${score.total}点</div>
      <div class="small muted" style="text-align:center;margin-top:4px">S:95点以上 / A:85点以上 / B:78点以上 / C:73点以上 / D:70点以上</div>
      </div>
      <div class="lesson"><div class="small muted">会社の実績</div>
        <div>対応したイベント: ${S.counts.handled}件</div>
        <div>成功させた案件: ${S.totalSuccessfulJobs}件</div>
      </div>`;
    right = `<div class="panel"><div class="panel-title">達成した目標</div>${endGoalBars(end)}</div>
      <div class="panel"><div class="panel-title">会社の記録</div>${endStatsTable()}</div>
      ${renderCompanyHighlights()}`;
  } else if (end === 'bankrupt') {
    const events = S.log.slice(0, 4).reverse().map((l) => `<div class="end-log"><span class="small muted">${dateLabel(l.day)}</span> ${esc(l.text)}</div>`).join('') || '<div class="small muted">記録はない。</div>';
    left = `<div class="panel"><div class="panel-title">結果</div>
      <div class="medal-wrap"><div class="medal medal-E medal-word"><b>倒産</b></div><div class="medal-lead">${dateLabel(o.day)}、資金が尽きて、<br>会社を続けられなくなった。</div></div></div>
      <div class="panel"><div class="panel-title">倒産までのできごと</div>${events}</div>
      <div class="hint">次にためすこと: 給料日(毎月${CONFIG.paydayOfMonth}日)の前に、資金に余裕があるか確認しよう。人を増やす前に、お金を貯めておくと安心。</div>`;
    right = `<div class="panel"><div class="panel-title">目標の進み具合</div>${endGoalBars(end)}</div>
      <div class="panel"><div class="panel-title">会社の記録</div>${endStatsTable()}</div>
      ${renderCompanyHighlights()}`;
  } else {
    left = `<div class="panel"><div class="panel-title">結果</div>
      <div class="medal-wrap"><div class="medal medal-E medal-word"><b>終</b></div><div class="medal-lead">5年以内に、すべての目標を<br>達成できなかった。</div></div></div>
      <div class="hint">次にためすこと: 大規模案件は、会社Lv.3まで育て、中規模案件を3件成功させると受けられるようになる。早めに会社を大きくしよう。</div>`;
    right = `<div class="panel"><div class="panel-title">目標の進み具合</div>${endGoalBars(end)}</div>
      <div class="panel"><div class="panel-title">5年の記録</div>${endStatsTable()}</div>`;
  }
  const dbg = debugPreviewMode ? '<button class="btn-small" data-act="debug-preview-back">デバッグ画面へ戻る</button>' : '';
  const again = `<button class="btn-main" data-act="restart" ${debugPreviewMode ? 'disabled' : ''}>もう一度あそぶ</button>`;
  const review = `<button class="btn-main btn-sub" data-act="end-town">街の画面で${end === 'clear' ? '余韻にひたる' : '振り返る'}</button>`;
  const chartButton = end === 'clear'
    ? '<div class="end-chart-action"><button class="btn-small" data-act="toggle-reports">グラフを見る</button></div>'
    : '';
  return `<div class="town-grid end-grid"><div>${left}</div><div>${right}</div></div>${chartButton}<div class="end-btns">${again}${review}</div>${dbg}`;
}

function renderEndingScene() {
  const text = `創業から${elapsedTimeLabel(S.day)}`;
  return `
    <divclass="ending-screen" data-act="ending-skip" style=" background:rgba(0,0,0,${endingFade});">
      <button class="act ending-skip" >結果へ
      </button>
      ${
        endingStep === 0 ?
        `<div class="act ending-center">
          <div class="ending-title">
            <div class="ending-big">事業目標達成</div>
            <div class="ending-sub">${text}</div>
          </div>
        </div>`
        :
        `<div class = "act ending-center">
          <div class = "act ending-group">
            ${S.employees
              .map( (e) => avatar(e.skill,e.name) )
              .join('')}
          </div>
          <p>${S.companyName}は目標を達成しました。</p>
          <div class="small muted">クリックで結果画面へ</div>
        </div>`
      }
    </div>
  `;
}

function renderEndTown() {
  if (endingPlaying) {
    $('town-body').innerHTML = renderEndingScene();
    return;
  }
  const end = S.over.type;
  document.documentElement.style.setProperty('--page', END_THEME[end].page);
  document.body.dataset.end = end;
  let below;
  if (endView === 'town') {
    below = `<div class="panel end-mini"><div class="small">${endChipText(end)}</div><div class="end-btns"><button class="btn-main btn-sub" data-act="end-result">結果を見る</button><button class="btn-main" data-act="restart" ${debugPreviewMode ? 'disabled' : ''}>もう一度あそぶ</button></div></div>
      <div class="small muted" style="text-align:center;margin-top:4px">▲ 会社を${isTouchDevice() ? 'タップ' : 'クリック'}すると、中が見られる</div>`;
  } else {
    below = `<div class="end-chip end-chip-${end}">${endChipText(end)}</div>` + endPanels(end);
  }
  townSceneSig = null;
  $('town-body').innerHTML = endScene(end) + below;
}

function renderHome() {
  // お知らせ
  const alerts = [];
  const hint = hintText();
  if (hint) alerts.push(`<div class="hint">${hint}</div>`);
  if (S.money < monthlyCost() * 1.5) alerts.push('<div class="alert"><span>資金が少なくなっています。このままでは、来月の給与を支払えない可能性があります。</span></div>');
  S.jobs.filter((j) => j.late).forEach((j) => alerts.push(`<div class="alert"><span>「${j.name}」は納期を過ぎています。早めに完成させましょう。</span></div>`));
  $('home-alerts').innerHTML = alerts.join('');

  // 進行中の案件
  const projects = S.jobs.length ? S.jobs.map(projectCard).join('') :
    '<div class="card muted">まだ案件がありません。「案件」ページから受注しよう。</div>';
  $('home-projects').innerHTML = projects
    +     '<div class="town-menu"><button class="btn-small" data-act="auto">自動で割り当て</button></div>';

  // 右パネル
  const unlockedMissionTiers = ['中級', '上級']
    .filter(isMissionTierUnlocked);
  const missionUnlockStatus = unlockedMissionTiers.length
    ? `<div class="mission-unlock-status">${unlockedMissionTiers.map((tier) => `${tier}：解放済み`).join('<br>')}</div>`
    : '';
  $('home-side').innerHTML = levelPanel() + goalPanel()
    + '<button class="btn-small mission-toggle" data-act="toggle-missions">ミッションを見る</button>'
    + '<button class="btn-small report-toggle" data-act="toggle-reports">グラフを見る</button>'
    + missionUnlockStatus;
}

function renderTimeline() {
  const timeline = $('event-timeline');
  const timelineScrollTop = timeline ? timeline.scrollTop : 0;
  const kindLabels = { good: '達成', bad: '注意', warn: '警告' };
  const entries = S.log.map((entry, index) => {
    const kind = entry.kind || 'info';
    const d = dateOf(entry.day);
    const dateText = `${Math.min(5, Math.floor(entry.day / 365) + 1)}年目 ${d.getMonth() + 1}/${d.getDate()}`;
    const tagText = index === 0 ? 'NEW' : (kindLabels[kind] || '記録');
    return `<li class="tl-item tl-${kind}">
      <span class="tl-dot"></span>
      <div class="tl-card${index === 0 ? ' tl-new' : ''}">
        <div class="tl-date"><span>${dateText}</span><span class="tl-tag">${tagText}</span></div>
        <div class="tl-text">${esc(entry.text)}</div>
      </div>
    </li>`;
  }).join('');
  $('timeline-container').innerHTML = `<div class="timeline-panel${mobileTimelineCollapsed ? ' is-collapsed' : ''}">
    <div class="tl-head"><b>会社の歩み</b><div class="tl-actions"><button class="timeline-latest" data-act="timeline-latest" title="最新の歩みに移動" aria-label="最新の歩みに移動">↑</button><button class="timeline-toggle" data-act="timeline-toggle" aria-expanded="${!mobileTimelineCollapsed}" aria-label="${mobileTimelineCollapsed ? '会社の歩みを開く' : '会社の歩みを閉じる'}">${mobileTimelineCollapsed ? '開く' : '閉じる'}</button></div></div>
    <ol id="event-timeline" class="event-timeline">${entries || '<li class="timeline-empty">まだ記録がありません。</li>'}</ol>
  </div>`;
  const updatedTimeline = $('event-timeline');
  updatedTimeline.scrollTop = timelineScrollTop;
}

window.matchMedia('(max-width: 700px)').addEventListener('change', (event) => {
  mobileTimelineCollapsed = event.matches;
  if (S) renderTimeline();
});

function hintText() {
  if (S.counts.accepted === 0) return 'まずは「案件」ページで案件を受注しましょう。';
  if (S.jobs.length === 0) return '案件がない間も給与は発生します。「案件」ページで次の案件を受注しましょう。';
  if (S.jobs.some((j) => j.staff.length === 0)) return '担当者が決まっていない案件があります。「担当」で社員を割り当てましょう。';
  if (!S.playing && S.day === 0) return '準備ができたら、上の「再生」ボタンを押して時間を進めましょう。';
  return '';
}

function projectCard(job) {
  const pct = progressPct(job);
  const left = remainDays(job);
  const assigned = job.staff.map(empById).filter(Boolean);
  const req = requirementSkills(job).map((sk) => skillTag(sk,
    meetsRequirement(job, sk, assigned) ? 'ok' : 'ng'
  )).join('');
  const chips = S.employees.filter((e) => !e.sales).map((e) => {
    const mine = e.job === job.id, otherJob = Boolean(e.job && !mine), busy = otherJob, away = isAbsent(e);
    return `<button class="chip ${mine ? 'on' : ''} ${busy ? 'busy' : ''} ${otherJob ? 'other-job' : ''} ${away ? 'away' : ''}" data-act="assign" data-job="${job.id}" data-emp="${e.id}" title="${SKILLS[e.skill]}">${e.name}<span class="small">${SKILLS[e.skill]}</span></button>`;
  }).join('');
  return `<div class="card proj project-detail">
    <div class="row"><strong>${job.name}</strong><span class="small ${left <= 7 ? 'neg' : 'muted'}" data-left="${job.id}">${leftText(job)}</span></div>
    <div class="bar"><div class="fill ${left <= 7 ? 'fill-warn' : ''}" data-bar="${job.id}" style="width:${pct}%"></div></div>
    <div class="small"><span data-pct="${job.id}">進捗 ${pct}%</span> / 報酬 ${yen(job.reward)}</div>
    <div class="req small">必要能力値: ${requirementProgressText(job, assigned)}</div>
    <div class="req small">要求役職: ${req}</div>
    <hr class="project-staff-divider">
    <div class="project-assigned">
      <span>担当:</span>
      <div class="chips">${chips}</div>
    </div>
  </div>`;
}

function levelPanel() {
  const next = LEVELS[S.level];
  if (!next) {
    const current = levelInfo();
    return `    <div class="panel"><div class="panel-title">会社レベル${current.lv}</div><div class="small">社員枠は${current.slots}人、同時に受注できる案件は${current.jobs}件です。</div></div>`;
  }
  const requiredExp = getLevelNeedExp(next.lv, S.difficulty);
  const successMet = S.successes >= next.needSuccess;
  const experienceMet = S.experience >= requiredExp;
  return `<div class="panel"><div class="panel-title">会社レベル${next.lv}までの条件</div>
    <div class="goal-row ${successMet ? 'met' : 'not-met'}"><span>案件成功${successMet ? '（達成）' : '（未達成）'}</span><span>${S.successes} / ${next.needSuccess}</span></div>${seg(S.successes, next.needSuccess, next.needSuccess)}
    <div class="goal-row ${experienceMet ? 'met' : 'not-met'}"><span>会社経験値${experienceMet ? '（達成）' : '（未達成）'}</span><span>${S.experience} / ${requiredExp}</span></div>${seg(S.experience, requiredExp, 10)}</div>`;
}

function goalPanel() {
  const rows = goalList().map((g) => `<div class="goal-row"><span>${g.met ? '■' : '□'} ${g.label}</span><span>${g.fmt(g.cur)} / ${g.fmt(g.target)}</span></div>${seg(g.cur, g.target, 10)}`).join('');
  return `<div class="panel"><div class="panel-title">クリア条件</div>${rows}</div>`;
  
}


function missionPanel() {
  const tierNames = ['初級', '中級', '上級'];
  const tiers = tierNames.filter((tier, index) =>
    !MISSIONS.filter((mission) => mission.tier === tier)
      .every((mission) => mission.met(S) || S.debugMissions?.[mission.id])
      && isMissionTierUnlocked(tier)
  );
  const challengeMissions = MISSIONS.filter((mission) => mission.tier === 'チャレンジ');
  let lists = tiers.map((tier) => {
    const missions = MISSIONS.filter((mission) => mission.tier === tier);
    return `<li class="mission-tier"><div class="mission-tier-title">${tier}</div><ul>${missions.map((mission) => {
      const done = mission.met(S) || S.debugMissions?.[mission.id];
      return `<li class="${done ? 'done' : ''}">${mission.label}<span class="mission-exp">${mission.rewardType === 'money' ? `+${yen(mission.rewardAmount)}` : 
        mission.rewardType === 'reputation' ? `+${mission.rewardAmount}評判` : `+${mission.rewardAmount}EXP`}</span></li>`;
    }).join('')}</ul></li>`;
  }).join('');
  if (challengeMissions.length) {
    lists += `<li class="mission-tier">チャレンジ<ul>${challengeMissions.map((mission) => {
      const done = mission.met(S) || S.debugMissions?.[mission.id];
      return `<li class="${done ? 'done' : ''}">${mission.label}<span class="mission-exp">${mission.rewardType === 'money' ? `+${yen(mission.rewardAmount)}` :
        mission.rewardType === 'reputation' ? `+${mission.rewardAmount}評判` : `+${mission.rewardAmount}EXP`}</span></li>`;
    }).join('')}</ul></li>`;
  }
  if (!lists) return '<div class="panel panel-hl"><div class="panel-title">ミッション</div><div class="small">すべてのミッションを達成しました。</div></div>';
  return `<div class="panel panel-hl"><div class="panel-title">ミッション</div><ul class="mission">${lists}</ul></div>`;
}

function reportRows(period) {
  const rows = [
    ...S.monthlyReports,
    {
      monthIndex: S.reportMonthIndex,
      sales: S.reportSales,
      expenses: S.reportExpenses,
      profit: S.reportSales - S.reportExpenses,
      money: S.money,
      reputation: S.rep,
      employees: S.employees.length
    }
  ];
  if (period === 'monthly') return rows;

  const years = new Map();
  rows.forEach((row) => {
    const yearIndex = Math.floor(row.monthIndex / 12);
    let year = years.get(yearIndex);
    if (!year) {
      year = {
        yearIndex,
        sales: 0,
        expenses: 0,
        profit: 0,
        money: row.money,
        reputation: row.reputation,
        employees: row.employees
      };
      years.set(yearIndex, year);
    }
    year.sales += row.sales;
    year.expenses += row.expenses;
    year.profit += row.profit;
    year.money = row.money;
    year.reputation = row.reputation;
    year.employees = row.employees;
  });
  return [...years.values()];
}

function reportLabel(row, period) {
  if (period === 'yearly') return `${row.yearIndex + 1}年目`;
  const date = new Date(CONFIG.startYear, CONFIG.startMonth + row.monthIndex, 1);
  return `${date.getFullYear()}/${date.getMonth() + 1}`;
}

function reportChart(title, rows, series, period) {
  const width = Math.max(640, rows.length * 52 + 64);
  const height = 220;
  const left = 64;
  const right = 16;
  const top = 18;
  const bottom = 42;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const values = rows.flatMap((row) => series.map((item) => row[item.key]));
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const hasRange = max !== min;
  const range = hasRange ? max - min : 1;
  const formatAxis = series.length === 1
    ? series[0].format
    : (value) => Math.abs(value) >= 10000 ? `${Math.round(value / 10000)}万円` : yen(value);
  const x = (index) => left + (rows.length === 1 ? plotWidth / 2 : index * plotWidth / (rows.length - 1));
  const y = (value) => hasRange
    ? top + (max - value) / range * plotHeight
    : top + plotHeight / 2;
  const labelStep = Math.max(1, Math.ceil(rows.length / 12));
  const grid = (hasRange ? [0, 0.5, 1] : [0.5]).map((ratio) => {
    const value = hasRange ? max - range * ratio : min;
    const yPos = top + plotHeight * ratio;
    return `<line x1="${left}" y1="${yPos}" x2="${width - right}" y2="${yPos}" class="report-grid-line"/>
      <text x="${left - 8}" y="${yPos + 4}" text-anchor="end" class="report-axis-label">${formatAxis(value)}</text>`;
  }).join('');
  const lines = series.map((item) => {
    const points = rows.map((row, index) => `${x(index)},${y(row[item.key])}`).join(' ');
    const dots = rows.map((row, index) =>
      `<circle cx="${x(index)}" cy="${y(row[item.key])}" r="3" fill="${item.color}"><title>${reportLabel(row, period)} ${item.label}: ${item.format(row[item.key])}</title></circle>`
    ).join('');
    return `<polyline points="${points}" fill="none" stroke="${item.color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${dots}`;
  }).join('');
  const labels = rows.map((row, index) => index % labelStep === 0 || index === rows.length - 1
    ? `<text x="${x(index)}" y="${height - 12}" text-anchor="middle" class="report-axis-label">${reportLabel(row, period)}</text>`
    : '').join('');
  const legend = series.map((item) =>
    `<span class="report-legend-item"><i style="background:${item.color}"></i>${item.label}</span>`
  ).join('');
  return `<section class="report-section">
    <h3>${title}</h3>
    <div class="report-chart-wrap"><svg class="report-chart" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}の推移">
      ${grid}${lines}${labels}
    </svg></div>
    <div class="report-legend">${legend}</div>
  </section>`;
}

function reportPanel() {
  const rows = reportRows(reportPeriod);
  const periodLabel = reportPeriod === 'monthly' ? '月次' : '年次';
  const salesSeries = [
    { key: 'sales', label: '売上・収入', color: '#2f7d63', format: yen },
    { key: 'expenses', label: '支出', color: '#c2453a', format: yen },
    { key: 'profit', label: '利益', color: '#5965b3', format: yen }
  ];
  const metrics = [
    { key: 'reputation', label: '評判', color: '#d59b18', format: (value) => `${Math.round(value)}` },
    { key: 'employees', label: '社員数', color: '#4188b5', format: (value) => `${Math.round(value)}人` }
  ];
  const tableRows = [...rows].reverse().map((row) =>
    `<tr><th scope="row">${reportLabel(row, reportPeriod)}</th><td>${yen(row.sales)}</td><td>${yen(row.expenses)}</td><td>${yen(row.profit)}</td><td>${row.reputation}</td><td>${row.employees}人</td></tr>`
  ).join('');
  return `<div class="modal-head report-head">
      <span class="badge badge-low">${periodLabel}レポート</span>
      <div class="report-period">
        <button class="btn-small ${reportPeriod === 'monthly' ? 'selected' : ''}" data-act="report-period" data-period="monthly" aria-pressed="${reportPeriod === 'monthly'}">月次</button>
        <button class="btn-small ${reportPeriod === 'yearly' ? 'selected' : ''}" data-act="report-period" data-period="yearly" aria-pressed="${reportPeriod === 'yearly'}">年次</button>
      </div>
      <button class="btn-small" data-act="toggle-reports">閉じる</button>
    </div>
    <p class="small muted">売上・収入には案件報酬やイベント等の収入、支出には給与・運営費や投資等を含みます。利益は売上・収入 − 支出です。今月は進行中の累計です。</p>
    ${reportChart('売上・支出・利益', rows, salesSeries, reportPeriod)}
    ${metrics.map((metric) => reportChart(metric.label, rows, [metric], reportPeriod)).join('')}
    <div class="report-table-wrap"><table class="report-table">
      <thead><tr><th>期間</th><th>売上・収入</th><th>支出</th><th>利益</th><th>評判</th><th>社員数</th></tr></thead>
      <tbody>${tableRows}</tbody>
    </table></div>`;
}

// ----- 案件 -----
// 次の難易度の解放条件（難易度のはしご）
function unlockLadder(gate) {
  const stars = (n) => [1, 2, 3].map((i) => `<span class="${i <= n ? '' : 'dim'}">${pxiSvg('starF', 24)}</span>`).join('');
  const done = Math.min(gate.target, Math.max(0, S[gate.successField]));
  const lv = Math.min(S.level, gate.requiredLevel);
  const tiers = [1, 2, 3].map((d) => {
    const state = d < gate.difficulty ? 'done' : d === gate.difficulty ? 'next' : 'far';
    const sub = state === 'done' ? '解放済み'
      : state === 'next' ? '解放条件未達'
      : 'まだ先';
    return `<div class="ul-tier ${state}" title="難易度${DIFF_LABEL[d]}">
      <div class="ul-stars">${stars(d)}</div>
      <div class="ul-name">案件${DIFF_LABEL[d]}${state === 'next' ? `<span class="ul-lock">${pxiSvg('lock', 18)}</span>` : ''}</div><div class="ul-sub">${sub}</div></div>`;
  });
  const bar = (icon, label, cur, max) => {
    const met = cur >= max;
    return `<div class="ul-cond${met ? ' met' : ''}"><span class="ul-cond-label">${pxiSvg(icon, 20)}<span>${label}</span>${met ? '<span class="ul-cond-check" title="達成">✓</span>' : ''}</span>
      <span class="ul-bar"><i style="width:${max ? Math.round(cur / max * 100) : 0}%"></i></span><b>${cur}/${max}</b></div>`;
  };
  return `<div class="unlock-box" title="次の難易度（${gate.label}）の解放条件">
    <div class="ul-ladder">${tiers.join('<span class="ul-arrow">▶</span>')}</div>
    <div class="ul-conds">${bar('clip', `${gate.successLabel}成功`, done, gate.target)}${bar('house', '会社レベル', lv, gate.requiredLevel)}</div>
  </div>`;
}

const helpChip = (inner, gold) => `<span class="help-chip${gold ? ' gold' : ''}">${inner}</span>`;

// 採用ハンコの演出（道具が落ちて「採用！」をドン、紙吹雪）
function playHireStamp() {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const old = document.querySelector('.hs-wrap');
  if (old) old.remove();
  const colors = ['#ffd34a', '#e0584a', '#6dcfb2', '#9fd6f5', '#cbbcf3', '#ffb59e'];
  const confetti = Array.from({ length: 26 }, (_, i) => {
    const ang = Math.random() * Math.PI * 2;
    const r = 70 + Math.random() * 130;
    return `<i style="--x:${Math.round(Math.cos(ang) * r)}px;--y:${Math.round(Math.sin(ang) * r + 60)}px;background:${colors[i % 6]};animation-delay:${(Math.random() * 0.12).toFixed(2)}s"></i>`;
  }).join('');
  const wrap = document.createElement('div');
  wrap.className = 'hs-wrap';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = `<div class="hs-dim"></div><div class="hs-cf">${confetti}</div>
    <div class="hs-stamp">採用！</div>
    <div class="hs-tool">${hireStampToolSvg()}</div>`;
  document.body.appendChild(wrap);
  setTimeout(() => wrap.remove(), 2800);
}
function hireStampToolSvg() {
  return '<svg class="px-ico" width="64" height="80" viewBox="0 0 16 20" aria-hidden="true">'
    + '<rect x="5" y="0" width="6" height="2" fill="#2e504a"/><rect x="4" y="2" width="8" height="6" fill="#2e504a"/>'
    + '<rect x="5" y="3" width="6" height="4" fill="#ffb59e"/><rect x="6" y="8" width="4" height="3" fill="#2e504a"/>'
    + '<rect x="2" y="11" width="12" height="2" fill="#2e504a"/><rect x="3" y="12" width="10" height="5" fill="#2e504a"/>'
    + '<rect x="4" y="13" width="8" height="3" fill="#d6453a"/></svg>';
}

function renderJobs() {
  const info = levelInfo();
  const list = S.offers.map(offerCard).join('') || '<div class="card muted">現在、募集中の案件はありません。しばらくお待ちください。</div>';
  const gate = nextProjectDifficultyGate();
  const gateProgress = gate ? unlockLadder(gate) : '<p class="small muted">すべての難易度が解放されています</p>';
  $('jobs-body').innerHTML = `<div class="row"><div class="row-title"><h2>案件を選ぶ <span class="muted small">同時進行 ${S.jobs.length}/${info.jobs}件</span></h2>
    <button class="help-toggle" type="button" data-act="toggle-jobs-help" aria-label="${jobsHelpOpen ? '案件の説明を閉じる' : '案件の説明を表示'}" aria-expanded="${jobsHelpOpen}" aria-controls="modal" title="案件の説明">?</button></div></div>
    ${gateProgress}
    <div class="offer-grid">${list}</div>`;
}

function offerCard(o) {
  const unlockReason = projectUnlockReason(o);
  const locked = S.rep < o.minRep || Boolean(unlockReason);
  const req = requirementSkills(o).map((sk) => skillTag(sk,
    meetsRequirement(o, sk, S.employees) ? 'ok' : 'ng'
  )).join('');
  const kind = o.diff >= 3 ? 'big' : o.skills.length <= 2 ? 'web' : 'sys';
  const difficultyClass = `offer-diff-${Number(o.diff)}`;
  const lockReason = unlockReason || `評判が${o.minRep}以上で解放`;
  const right = locked ? `<span class="offer-lock">${lockReason}</span>` :
    `<button class="act" data-act="accept" data-id="${o.id}">受注する</button>`;
  return `<div class="offer offer-${kind} ${difficultyClass} ${locked ? 'locked' : ''}">
    <div class="offer-head"><strong>${o.name}</strong><span class="offer-tag">${o.diff >= 3 ? '大規模' : '案件'}</span></div>
    ${o.diff >= 3 ? '<div class="offer-big">★ 大規模案件 ★</div>' : ''}
    <div class="offer-meta">
      <span class="meta-chip" title="難易度${DIFF_LABEL[o.diff]}">${[1, 2, 3].map((i) => `<span class="${i <= o.diff ? '' : 'dim'}">${pxiSvg('starF', 24)}</span>`).join('')}<span class="small">${DIFF_LABEL[o.diff]}</span></span>
      <span class="meta-chip meta-reward" title="報酬">${pxiSvg('bag', 28)}<span class="offer-reward">${yen(o.reward)}</span></span>
      <span class="meta-chip" title="納期まで">${pxiSvg('clock', 24)}${o.days}日</span>
      <span class="meta-chip" title="作業量">${pxiSvg('clip', 24)}${o.work}</span>
    </div>
    <div class="req small muted">必要能力値: ${requirementText(o)}${unlockSkillText(o)}</div><div class="req">${req}</div>
    <div class="offer-foot"><span class="small muted" data-expire="${o.expires}">募集終了まであと${o.expires - S.day}日</span>${right}</div>
  </div>`;
}

// ----- 案件の担当決定 -----
function renderAssignment() {
  const job = S.assignmentJobId ? jobById(S.assignmentJobId) : null;
  if (!job) {
    $('assignment-body').innerHTML = '<div class="card muted">担当を決める案件がありません。</div>';
    return;
  }
  const chips = S.employees.map((e) => {
    const mine = e.job === job.id;
    const otherJob = Boolean(e.job && !mine);
    const busy = e.sales || otherJob;
    const away = isAbsent(e);
    if (e.sales) return `<span class="chip busy" title="営業担当中">${e.name}<span class="small">営業担当</span></span>`;
    return `<button class="chip ${mine ? 'on' : ''} ${busy ? 'busy' : ''} ${otherJob ? 'other-job' : ''} ${away ? 'away' : ''}" data-act="assign" data-job="${job.id}" data-emp="${e.id}" title="${SKILLS[e.skill]}">${e.name}<span class="small">${SKILLS[e.skill]}</span></button>`;
  }).join('');
  const assigned = job.staff.map(empById).filter(Boolean);
  const req = requirementSkills(job).map((sk) => skillTag(sk,
    meetsRequirement(job, sk, assigned) ? 'ok' : 'ng'
  )).join('');
  $('assignment-body').innerHTML = `<h2>担当を決める</h2>
    <div class="card job project-detail"><strong>${job.name}</strong>
      <div class="small">報酬 ${yen(job.reward)} / 納期まで${job.deadline - S.day}日 / 作業量 ${job.work}</div>
      <div class="req small">必要能力値（担当/必要）: ${requirementProgressText(job, assigned)}</div>
      <div class="req small">要求職種: ${req}</div>
      <hr class="project-staff-divider">
      <div class="project-assigned">
        <span>担当:</span>
        <div class="chips">${chips || '<span class="muted">社員がいません</span>'}</div>
      </div>
    </div>
    <p class="small muted legend">社員を選ぶと、この案件に割り当てられます。担当中の社員を選ぶと、割り当てが解除されます。</p>
    <button class="btn-small" data-act="auto-assignment">自動で割り当て</button>
    <button class="btn-main" data-act="finish-assignment">割り当てを完了</button>`;
}

// ----- 社員一覧 -----
function renderEmployees() {
  const fireButton = (e) => S.employees.length <= 1
    ? '<span class="small muted">社員は最低1人必要です</span>'
    : `<button class="btn-small" data-act="arm-fire-employee" data-id="${e.id}">解雇する</button>`;
  const viewButton = (view) => `<button class="btn-small" data-act="employee-view" data-view="${view}">${view === 'sales' ? '営業担当を見る' : '社員一覧に戻る'}</button>`;
  if (S.employeeView === 'sales') {
    const sales = bySkill(S.employees.filter((e) => e.sales)).map((e) => {
      const resting = e.salesCooldownUntil > S.day;
      const status = resting ? `営業休止中（あと${e.salesCooldownUntil - S.day}日）` : '営業活動中';
      return `<div class="employee-card">
        <div class="employee-card-head" style="background:${skillColor(e.skill)}"><div class="employee-avatar">${avatar(e.skill, e.name + 'のドット絵')}</div><div><div class="small muted">社員 / 営業担当</div><strong class="employee-name">${e.name}</strong><span class="employee-skill">${SKILLS[e.skill]}</span></div></div>
        ${isAbsent(e) ? employeeStatusMarkup(e) : `<div class="employee-status">${status}</div>`}${employeeMoraleMarkup(e)}<div class="employee-info"><span>営業力</span><strong>${e.salesSkill}/100</strong></div>
        <div class="small">${employeeStats(e)}</div>        <div class="small muted">案件獲得率 ${salesSuccessRate(e.salesSkill)}%（基礎30%） / 獲得後1〜3か月休止</div>
        <div class="small muted">案件の規模は、開放済みの最高難易度に連動（小型・中型・大型）</div>
        <div class="employee-actions">${fireButton(e)}</div></div>`;
    }).join('') || '<div class="card muted">営業担当がいません。社員一覧から担当者を設定してください。</div>';
    $('employees-body').innerHTML = `<div class="row"><div class="row-title"><h2>社員一覧</h2>
      <button class="help-toggle" type="button" data-act="toggle-employee-help" aria-label="${employeeHelpOpen ? '社員の説明を閉じる' : '社員の説明を表示'}" aria-expanded="${employeeHelpOpen}" aria-controls="modal" title="社員の説明">?</button></div><div>${viewButton('staff')} <button class="btn-small" data-go="upgrades">社員強化</button></div></div>
      <p class="small muted">社員カードの色は職種を表します。</p>${skillLegend()}
      <div class="employee-morale-summary">全社員の平均士気 <strong>${averageEmployeeMorale()} / 100</strong></div>
      <h3>営業担当</h3><div class="employee-grid">${sales}</div>`;
    return;
  }
  const cards = bySkill(S.employees.filter((e) => !e.sales)).map((e) => {
    return `<div class="employee-card">
      <div class="employee-card-head" style="background:${skillColor(e.skill)}"><div class="employee-avatar">${avatar(e.skill, e.name + 'のドット絵')}</div><div><div class="small muted">社員</div><strong class="employee-name">${e.name}</strong><span class="employee-skill">${SKILLS[e.skill]}</span></div></div>
      <div class="small employee-help">${SKILL_HELP[e.skill]}</div>${employeeStatusMarkup(e)}${employeeMoraleMarkup(e)}
      <div class="employee-info"><span>月給</span><strong>${yen(e.salary)}</strong></div><div class="small">${employeeStats(e)}</div>
      <div class="employee-actions">${fireButton(e)}</div></div>`;
  }).join('') || '<div class="card muted">営業担当以外の社員はいません。「営業担当を見る」から確認できます。</div>';
  $('employees-body').innerHTML = `<div class="row"><div class="row-title"><h2>社員一覧</h2>
    <button class="help-toggle" type="button" data-act="toggle-employee-help" aria-label="${employeeHelpOpen ? '社員の説明を閉じる' : '社員の説明を表示'}" aria-expanded="${employeeHelpOpen}" aria-controls="modal" title="社員の説明">?</button></div><div>${viewButton('sales')} <button class="btn-small" data-go="upgrades">社員強化</button></div></div>
    <p class="small muted">社員カードの色は職種を表します。</p>${skillLegend()}
    <div class="employee-morale-summary">全社員の平均士気 <strong>${averageEmployeeMorale()} / 100</strong></div>
    <div class="employee-grid">${cards}</div>`;
}

// ----- 採用イベント -----
function renderRecruit() {
  const priorityRecruiting = S.recruitContractActive;
  const eventTitle = priorityRecruiting ? '優先採用イベント' : '採用イベント';
  if (S.recruitStage === 'confirm') {
    $('recruit-body').innerHTML = `<div class="card recruit-event">
      <div class="modal-head"><span class="badge badge-high">${eventTitle}</span><span class="small muted">ゲーム一時停止中</span></div>
      <h3>${eventTitle}</h3>
      <p class="muted">${priorityRecruiting ? `${SKILLS[S.recruitContractJobType]}の求職者が紹介されました。` : '新しい求職者が来ました。候補者を確認して、採用活動を行いますか？'}</p>
      <p class="small muted">採用する場合は候補者一覧から採用者を選択できます。</p>
      <div class="choices">
        <button class="choice has-letter" data-act="open-recruit"><span class="ch-letter">1</span><span class="ch-body"><strong>採用する</strong></span></button>
        <button class="choice has-letter is-hide" data-act="finish-recruit"><span class="ch-letter">2</span><span class="ch-body"><strong>見送る</strong></span></button>
      </div>
    </div>`;
    return;
  }
  const slots = levelInfo().slots;
  const free = slots - S.employees.length;
  const staff = bySkill(S.employees).map((e) => {
    return `<div class="employee-card">
      <div class="employee-card-head" style="background:${skillColor(e.skill)}"><div class="employee-avatar">${avatar(e.skill, e.name + 'のドット絵')}</div><div><div class="small muted">社員</div><strong class="employee-name">${e.name}</strong><span class="employee-skill">${SKILLS[e.skill]}</span></div></div>
      <div class="small employee-help">${SKILL_HELP[e.skill]}</div>${employeeStatusMarkup(e)}
      <div class="employee-info"><span>月給</span><strong>${yen(e.salary)}</strong></div>${e.sales ? `<div class="small">営業力 ${e.salesSkill}/100</div>` : ''}<div class="small">${employeeStats(e)}</div>
    </div>`;
  }).join('');
  if (S.recruitStage === 'staff') {
    $('recruit-body').innerHTML = `<h2>在籍社員 <span class="muted small">${S.employees.length} / ${slots}人</span></h2>
      <p class="small muted legend">社員のスキルや担当案件を確認できます。</p><div class="employee-grid">${staff || '<div class="card muted">社員がいません。</div>'}</div>
      <div class="recruit-actions"><button class="btn-small" data-act="back-recruit">求職者一覧に戻る</button></div>`;
    return;
  }
  const selectedIds = new Set(S.selectedRecruitCandidateIds);
  const selectedCount = selectedIds.size;
  const cards = S.candidates.map((c) => {
    const selected = selectedIds.has(c.id);
    const selectionDisabled = free <= 0 || (!selected && selectedCount >= free);
    return `<div class="resume${selected ? ' resume-selected' : ''}">
      <div class="resume-head">履 歴 書</div><div class="resume-top"><div class="resume-photo">${avatar(c.skill, c.name + 'のドット絵')}</div>
        <div><div class="small muted">名前</div><strong class="resume-name">${c.name}</strong><div class="small muted">スキル</div><div>${SKILLS[c.skill]}</div></div></div>
      <div class="small resume-help">${SKILL_HELP[c.skill]}</div><div class="resume-row"><span class="muted small">月給</span><b>${yen(c.salary)}</b></div>
      <div class="small muted">採用後の月間支出 ${yen(monthlyCost())} → ${yen(monthlyCost() + c.salary)}</div>
      <label class="resume-select"><input type="checkbox" data-act="toggle-recruit-candidate" data-id="${c.id}" ${selected ? 'checked' : ''} ${selectionDisabled ? 'disabled' : ''}><span>採用候補に選択</span></label>
    </div>`;
  }).join('') || '<div class="card muted">現在、求職者はいません。しばらくお待ちください。</div>';
  $('recruit-body').innerHTML = `<h2>${eventTitle} <span class="muted small">空き枠 ${free} / 社員枠 ${slots}人</span></h2>
    <p class="small muted legend">採用したい候補者を複数選択し、まとめて採用できます。採用すると毎月の支出が増えます。</p>
    <h3>求職者</h3><div class="resume-grid">${cards}</div>
    <div class="recruit-actions">
      <button class="btn-small" data-act="open-staff">在籍社員を見る</button>
      <button class="btn-main" data-act="hire-selected" ${selectedCount ? '' : 'disabled'}>選択した候補を採用（${selectedCount}人）</button>
      <button class="btn-main" data-act="finish-recruit">採用を終える</button>
    </div>`;
}

// ----- 社員強化一覧 -----
function renderUpgrades() {
  const cards = bySkill(S.employees).map((e) => {
    const isSales = Boolean(e.sales);
    const statKey = isSales ? null : EMPLOYEE_SPECIALTY_STATS[e.skill];
    const currentStat = isSales ? (e.salesSkill ?? 0) : statKey ? (e.stats?.[statKey] ?? 0) : 0;
    const maxed = currentStat >= 100;
    const chance = Math.round(Math.min(1,employeeUpgradeChance(currentStat) +
      (S.upgradeSuccessBonus / 100)) * 100);
    const statLabel = isSales ? '営業力' : statKey ? EMPLOYEE_STAT_LABELS[statKey] : '';
    const statText = statLabel
      ? `${statLabel} ${currentStat}${maxed ? '' :
        ` → ${Math.min(100,currentStat + EMPLOYEE_STAT_UPGRADE_AMOUNT + S.upgradeGrowthBonus)}`}`
      : '';
    const button = !statLabel ? '<span class="small">強化対象外</span>' : maxed ? '<span class="small">最大値</span>' : `
      <button class="act" data-act="upgrade-employee" data-id="${e.id}">強化する ${yen(Math.floor(EMPLOYEE_STAT_UPGRADE_COST * S.upgradeCostRate))}</button>`;
    return `<div class="card job"><div class="row"><div class="who">${avatar(e.skill, e.name + 'のドット絵')}
      <div><strong>${e.name}</strong> <span class="small muted">${SKILLS[e.skill]}</span></div></div>${button}</div>
      <div class="small">月給 ${yen(e.salary)} / 強化成功率 ${chance}%</div>
      ${statText ? `<div class="small">得意分野：${statText}</div>` : ''}</div>`;
  }).join('') || '<div class="card muted">社員がいません。</div>';
  const backButton = offerSkillGateNavigationMode && offerSkillGateOfferId !== null
    ? '<button class="btn-small" data-act="return-to-offer-skill-modal">案件の受注画面に戻る</button>'
    : '<button class="btn-small" data-go="employees">← 社員一覧に戻る</button>';
  const offer = offerSkillGateNavigationMode
    ? S.offers.find((item) => item.id === offerSkillGateOfferId)
    : null;
  const status = offer ? unlockSkillStatus(offer) : null;
  const skillGapPanel = status
    ? `<aside class="panel offer-skill-gap">
        <div class="panel-title">「${esc(offer.name)}」の必要能力</div>
        <p class="small muted">各職種で、必要能力以上の社員が1人必要です。</p>
        <ul class="lines">${status.skills.map((skill) => {
          if (skill.value === null) {
            return `<li><strong>${esc(skill.label)}:</strong> 社員なし（採用が必要）</li>`;
          }
          const gap = Math.max(0, status.required - skill.value);
          return `<li><strong>${esc(skill.label)}:</strong> ${skill.value}/${status.required}${gap ? ` <span class="neg">あと${gap}</span>` : ' <span class="pos">達成</span>'}</li>`;
        }).join('')}</ul>
        ${status.meets ? '<p class="small pos">受注条件を満たしました。</p>' : ''}
      </aside>`
    : '';
  const upgradeCards = `<p class="small muted legend">資金を使って社員の能力を強化できます。営業担当は営業力のみが上がり、その他の能力値は変わりません。</p>${cards}`;
  $('upgrades-body').innerHTML = `<div class="row"><h2>社員強化</h2>${backButton}</div>
    ${status ? `<div class="offer-skill-upgrade-layout">${skillGapPanel}<div>${upgradeCards}</div></div>` : upgradeCards}`;
}

// ----- 投資イベント -----
function renderInvestEvent() {
  const backButton = offerSkillGateNavigationMode && offerSkillGateOfferId !== null
    ? '<button class="btn-small" data-act="return-to-offer-skill-modal">案件の受注画面に戻る</button>'
    : '';
  const INVEST_VIEW = {
    backup: { icon: 'backup', color: 'var(--sky)', short: '障害が起きにくくなり、被害も小さくなる' },
    security: { icon: 'shield', color: 'var(--lav)', short: '情報漏えいを防ぐ' },
    qa: { icon: 'qa', color: 'var(--main)', short: 'ミスが減り、完成品の質が上がる' },
    recruitContract: { icon: 'contract', color: 'var(--hl)', short: '次の採用で、選んだ職種だけ紹介される' },
    trainingProgram: { icon: 'train', color: 'var(--lav)', short: '会社の経験値が増える' },
    trainingSupport: { icon: 'up', color: 'var(--main)', short: '社員の強化が有利になる' }
  };
  const shortTag = (text) => `<span class="inv-short-note">${text}</span>`;
  const detailBox = (k, rows) => investDetailOpen[k]
    ? `<div class="inv-detail">${rows.map(([t, v]) => `<div><b>${t}</b>${v}</div>`).join('')}</div>` : '';
  const card = (k, { title, pipsHtml = '', short, note = '', action = '', extra = '', rows, ng = false, maxed = false }) => {
    const view = INVEST_VIEW[k];
    return `<div class="inv-card ${ng ? 'ng' : ''} ${maxed ? 'maxed' : ''}">
      <div class="inv-main"><div class="inv-tile" style="background:${view.color}">${pxiSvg(view.icon, 36)}</div>
        <div class="inv-body"><div class="inv-title">${title} ${pipsHtml}</div><div class="inv-short">${short}</div>${note}</div>
        <button class="help-toggle inv-q ${investDetailOpen[k] ? 'open' : ''}" type="button" data-act="toggle-invest-detail" data-key="${k}" aria-expanded="${Boolean(investDetailOpen[k])}" title="くわしく見る">?</button>
        ${action}</div>${extra}${detailBox(k, rows)}</div>`;
  };
  const cards = Object.keys(INVEST).map((k) => {
    const inv = INVEST[k];
    const view = INVEST_VIEW[k];
    if (k === 'recruitContract') {
      const disabled = S.recruitContractCount >= inv.maxCount || S.recruitContractActive;
      const ng = !disabled && S.rep < inv.repCost;
      const action = disabled
        ? '<span class="small muted">利用できません</span>'
        : `<button class="act ${ng ? 'ng' : ''}" data-act="recruit-contract">契約する 評判${inv.repCost}</button>`;
      const status = inv.now(S.recruitContractCount, S.recruitContractActive, S.recruitContractJobType);
      return card(k, {
        title: inv.name, action, ng, maxed: disabled,
        short: S.recruitContractActive ? status : view.short,
        note: ng ? shortTag(`あと評判${inv.repCost - S.rep}`) : '',
        rows: [['くわしく', inv.help], ['いまの状態', status]]
      });
    }
    if (k === 'trainingProgram') {
      const selected = S.trainingSupportChoices.length;
      const cost = (selected + 1) * 20;
      const disabled = selected >= 3;
      const ng = !disabled && S.rep < cost;
      const action = disabled
        ? '<span class="small muted">全取得済み</span>'
        : `<button class="act ${ng ? 'ng' : ''}" data-act="training-program">契約する 評判${cost}</button>`;
      return card(k, {
        title: inv.name, action, ng, maxed: disabled, short: view.short,
        note: ng ? shortTag(`あと評判${cost - S.rep}`) : '',
        rows: [['くわしく', inv.help], ['いまの状態', inv.now(S.trainingProgramCount)]]
      });
    }
    if (k === 'trainingSupport') {
      const taken = S.trainingSupportChoices;
      const cost = (taken.length + 1) * 20;
      const opts = [
        { key: 'probability', ico: 'pc', name: '強化成功率向上', eff: '成功率 +15%' },
        { key: 'cost', ico: 'bag', name: '強化費用削減', eff: '費用 ×0.5' },
        { key: 'growth', ico: 'up', name: '能力上昇量増加', eff: '上昇量 +10' }
      ];
      const lacking = S.rep < cost;
      const extra = '<div class="inv-opts">' + opts.map((o) => taken.includes(o.key)
        ? `<span class="inv-opt done">${pxiSvg(o.ico, 24)}<span>${o.name}<small>契約済み</small></span></span>`
        : `<button class="inv-opt ${lacking ? 'ng' : ''}" data-act="training-support" data-key="${o.key}">${pxiSvg(o.ico, 24)}<span>${o.name}<small>${lacking ? `あと評判${cost - S.rep}` : o.eff}</small></span><em>評判 ${cost}</em></button>`
      ).join('') + '</div>';
      return card(k, {
        title: inv.name, pipsHtml: pips(taken.length, 3), short: view.short, extra,
        ng: lacking && taken.length < 3, maxed: taken.length >= 3,
        rows: [['くわしく', inv.help], ['いまの状態', inv.now(taken)]]
      });
    }
    const lv = S.invest[k];
    const max = inv.costs.length;
    const cost = inv.costs[lv];
    const maxed = lv >= max;
    const ng = !maxed && S.money < cost;
    const action = maxed
      ? '<span class="small muted">最大</span>'
      : `<button class="act ${ng ? 'ng' : ''}" data-act="invest" data-key="${k}">強化する ${yen(cost)}</button>`;
    const rows = [['くわしく', inv.help], ['現在の効果', inv.now(lv)]];
    if (!maxed) rows.push(['つぎのレベル', inv.now(lv + 1)]);
    return card(k, {
      title: inv.name, pipsHtml: pips(lv, max), short: view.short, action, ng, maxed, rows,
      note: ng ? shortTag(`あと ${yen(cost - S.money)}`) : ''
    });
  }).join('');
  $('invest-event-body').innerHTML = `<div class="row"><div class="row-title"><h2>投資</h2></div>
    ${backButton ? `<div>${backButton}</div>` : ''}</div>
    <p class="small muted legend">資金を使って会社設備を強化できます。</p>${cards}`;
}


// ----- 時間バーとHUD -----
function renderTrack() {
  $('track-marks').innerHTML = S.marks.map((m) => `<span class="marker marker-${m.kind}" style="left:${(m.day / CONFIG.totalDays * 100).toFixed(2)}%"></span>`).join('');
}

// ----- 上のバー(HUD)の空: 街の画面の空と同じ色・同じ動きにする -----
const HD_CSS = `
  .hud { position: relative; overflow: hidden; background: var(--hd-sky, var(--main)); }
  @media (max-width: 700px) { .hud { position: fixed; } }
  .hud.on-town .hd-lum, .hud.on-town .hd-sleigh { display: none; }
  .hud-sky { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
  .hud > *:not(.hud-sky) { position: relative; z-index: 1; }
  .hud-title { color: var(--hd-ink, var(--ink)); }
  .hud .tag, .hud-items { color: var(--ink); }
  .timebar { background: var(--hd-band, var(--bg)); }
  .timebar .years { color: var(--hd-years, var(--ink-sub)); }
  .hd-cl { animation: hd-drift var(--t, 80s) linear infinite; animation-delay: var(--d, 0s); }
  .hd-fly { animation: hd-fly var(--t, 40s) linear infinite; animation-delay: var(--d, 0s); }
  .hd-bob { animation: hd-bob 1.6s ease-in-out infinite; }
  .hd-wa { animation: hd-wa .5s steps(1, end) infinite; }
  .hd-wb { animation: hd-wb .5s steps(1, end) infinite; }
  .hd-tw { transform-box: fill-box; transform-origin: 50% 50%; animation: hd-tw 1.2s ease-in-out infinite; animation-delay: var(--d, 0s); }
  .hd-burst { transform-origin: 0 0; animation: hd-burst 3.6s ease-out infinite; animation-delay: var(--d, 0s); }
  .hd-kite { transform-box: fill-box; transform-origin: 50% 0%; animation: hd-swing 3s ease-in-out infinite; animation-delay: var(--d, 0s); }
  .hd-ghost { animation: hd-ghost 6s ease-in-out infinite; animation-delay: var(--d, 0s); }
  .hd-sleigh { animation: hd-sleigh 26s linear infinite; animation-delay: var(--d, 0s); }
  .hd-rain { animation: hd-rain .7s linear infinite; }
  @keyframes hd-drift { from { transform: translateX(-60px); } to { transform: translateX(960px); } }
  @keyframes hd-fly { from { transform: translateX(-60px); } to { transform: translateX(980px); } }
  @keyframes hd-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }
  @keyframes hd-wa { 0% { opacity: 1; } 50% { opacity: 0; } }
  @keyframes hd-wb { 0% { opacity: 0; } 50% { opacity: 1; } }
  @keyframes hd-tw { 0%, 100% { transform: scale(.45) rotate(0deg); opacity: .4; } 50% { transform: scale(1.15) rotate(45deg); opacity: 1; } }
  @keyframes hd-burst { 0% { transform: scale(.15); opacity: 1; } 55% { transform: scale(1); opacity: 1; } 100% { transform: scale(1.2); opacity: 0; } }
  @keyframes hd-swing { 0%, 100% { transform: rotate(-7deg); } 50% { transform: rotate(7deg); } }
  @keyframes hd-ghost { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(6px, -3px); } }
  @keyframes hd-sleigh { from { transform: translateX(-120px); } to { transform: translateX(1000px); } }
  @keyframes hd-rain { to { transform: translateY(93.4px); } }
  @media (prefers-reduced-motion: reduce) { .hd-cl, .hd-fly, .hd-bob, .hd-wa, .hd-wb, .hd-tw, .hd-burst, .hd-kite, .hd-ghost, .hd-sleigh, .hd-rain { animation: none; } }`;
// 月ごとの空の飾り(街の画面の MONTH_DECOR と同じ内容)
const HD_FX = {
  0: { sunrise: 1, kites: 1, birds: 1 },
  1: { sun: 1, birds: 1 }, 2: { sun: 1, birds: 1 }, 3: { sun: 1, birds: 1 }, 4: { sun: 1, birds: 1 },
  5: { sun: 1, birds: 1, rain: 1 },
  6: { moon: 1, stars: 'full' },
  7: { moon: 1, stars: 'few', bursts: 1 },
  8: { moon: 2, stars: 'few' },
  9: { moon: 3, stars: 'few', bats: 1, ghosts: 1 },
  10: { sun: 1, birds: 1 },
  11: { sun: 1, sleigh: 1 }
};
const HD_DARK = new Set([1, 6, 7, 8, 9, 11]);   // 空が暗い月は、タイトルの文字を白にする
const HD_YEARS = { 5: '#3f5560', 6: '#fafffd', 7: '#fafffd', 8: '#fafffd', 1: '#2e504a', 9: '#2e504a', 11: '#2e504a' };
function hdSky(idx, theme) {
  const f = HD_FX[idx] || {};
  const R = bgRect;
  const cloudCol = (MONTH_DECOR[idx] && MONTH_DECOR[idx].cloud) || '#fff';
  let a = ((idx + 3) * 2654435761) >>> 0;
  const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  let out = R(0, 0, 934, 64, theme.sky);   // 上は空の色だけ。薄い帯の色は下の時間バー側
  let lum = '';
  if (f.sun) lum += R(330, 8, 22, 22, '#fff3b0');
  if (f.sunrise) lum += R(344, 34, 26, 26, '#ff6a3c') + R(348, 38, 18, 18, '#ff8a4c');
  if (f.moon === 1) lum += R(340, 8, 20, 20, '#fff3c0') + R(344, 12, 4, 4, '#e8dca0');
  if (f.moon === 2) lum += R(336, 4, 28, 28, '#ffe8a0') + R(342, 10, 6, 6, '#f0d080') + R(352, 18, 8, 8, '#f0d080') + R(343, 23, 5, 5, '#f0d080');
  if (f.moon === 3) lum += R(338, 6, 22, 22, '#ffd98a') + R(342, 11, 5, 5, '#f0c070') + R(350, 17, 6, 6, '#f0c070');
  out += `<g class="hd-lum">${lum}</g>`;
  if (f.stars) {
    const full = f.stars === 'full';
    const big = full ? [[224, 14], [355, 22], [551, 10], [841, 26]] : [[224, 14], [841, 26]];
    big.forEach(([x, y], i) => {
      out += `<g class="hd-tw" style="--d:${-i * .5}s">` + R(x, y, 4, 4, '#fff6c8') + R(x - 4, y, 4, 4, '#cfd8ff') + R(x + 4, y, 4, 4, '#cfd8ff') + R(x, y - 4, 4, 4, '#cfd8ff') + R(x, y + 4, 4, 4, '#cfd8ff') + '</g>';
    });
    (full ? [[65, 24], [290, 8], [486, 18], [626, 30], [803, 8], [897, 34], [159, 34]] : [[65, 24], [486, 18], [897, 34]])
      .forEach(([x, y]) => { out += R(x, y, 4, 4, '#fff6c8'); });
  }
  [[36, 70, -15], [8, 90, -50], [38, 80, -62], [6, 70, -33]].forEach(([y, t, d]) => {
    out += `<g transform="translate(0 ${y})"><g class="hd-cl" style="--t:${t}s;--d:${d}s">` + R(0, 6, 40, 6, cloudCol) + R(6, 2, 16, 6, cloudCol) + R(18, 0, 14, 4, cloudCol) + '</g></g>';
  });
  if (theme.n) {   // 花びら・葉・雪(街の画面と同じ色)
    for (let k = 0; k < Math.round(theme.n * .6); k++) out += R(Math.floor(rnd() * 230) * 4, Math.floor(rnd() * 14) * 4, 4, 4, theme.deco[k % theme.deco.length]);
  }
  if (f.rain) {   // 街の雨と同じ(位置・粒の大きさ・落ちる速さ)。街の幅200を934に広げた大きさ
    const K = 934 / 200;
    let d = '';
    for (let n = 0; n < 34; n++) {
      const x = (n * 37.3) % 200, y0 = (n * 53.7) % 20;
      for (let k = 0; k < 6; k++) d += R((x * K).toFixed(1), ((y0 + k * 20 - 20) * K).toFixed(1), (.4 * K).toFixed(1), (3 * K).toFixed(1), '#dfeaf5');
    }
    out += `<g class="hd-rain" opacity=".75">${d}</g>`;
  }
  if (f.bursts) {
    const cols = [['#ff8fb1', '#ffe08a'], ['#9fd6f5', '#fff'], ['#ffb59e', '#b8e6a8']];
    [[380, 28, 0, -.2], [300, 40, 1, -1.6], [190, 36, 2, -2.8]].forEach(([x, y, ci, d]) => {
      let pts = '';
      for (let k = 0; k < 12; k++) for (const r of [3, 5, 7]) {
        const ang = k * Math.PI / 6;
        pts += R(Math.round(Math.cos(ang) * r * 2) / 2, Math.round(Math.sin(ang) * r * 2) / 2, 1, 1, cols[ci][(k + (r > 4 ? 1 : 0)) % 2]);
      }
      out += `<g transform="translate(${x} ${y}) scale(2)"><g class="hd-burst" style="--d:${d}s">${pts}</g></g>`;
    });
  }
  const bird = (y, t, fr, c, w) => `<g class="hd-fly" style="--t:${t}s;--d:${-(fr * t).toFixed(1)}s"><g transform="translate(0 ${y}) scale(2)"><g class="hd-bob">`
    + R(0, 0, 3, 1, c) + `<g class="hd-wa">${R(-w, -1, w, 1, c)}${R(3, -1, w, 1, c)}</g><g class="hd-wb">${R(-w, 1, w, 1, c)}${R(3, 1, w, 1, c)}</g></g></g></g>`;
  if (f.birds) out += bird(8, 30, .15, '#2e504a', 2) + bird(14, 38, .55, '#2e504a', 2) + bird(21, 46, .85, '#2e504a', 2);
  if (f.bats) out += bird(8, 24, .1, '#2a1b3d', 3) + bird(15, 30, .45, '#2a1b3d', 3) + bird(21, 36, .8, '#2a1b3d', 3);
  const kite = (x, y, c, d) => `<g transform="translate(${x} ${y}) scale(2)"><g class="hd-kite" style="--d:${d}s">`
    + [1, 3, 5, 7, 5, 3, 1].map((w, i) => R(-w / 2, i, w, 1, c)).join('') + R(-.2, 0, .4, 7, '#fff') + R(-3.5, 3, 7, .4, '#fff')
    + [0, 1, 2, 3].map((k) => R(k % 2 ? .6 : -1.4, 7.5 + k * 1.8, 1, .8, k % 2 ? '#fff' : '#e0453a')).join('') + '</g></g>';
  if (f.kites) out += kite(430, 4, '#e0453a', 0) + kite(300, 12, '#4a8fd8', -1.2);
  const ghost = (x, y, k, d) => `<g transform="translate(${x} ${y}) scale(${k})"><g class="hd-ghost" style="--d:${d}s">`
    + R(1, 0, 5, 1.4, '#fff') + R(0, 1.4, 7, 5, '#fff') + R(0, 6.4, 1.8, 1.2, '#fff') + R(2.6, 6.4, 1.8, 1.2, '#fff') + R(5.2, 6.4, 1.8, 1.2, '#fff')
    + R(1.6, 2.4, 1.1, 1.6, '#2a1b3d') + R(4.2, 2.4, 1.1, 1.6, '#2a1b3d') + R(2.8, 4.6, 1.4, 1, '#2a1b3d') + '</g></g>';
  if (f.ghosts) out += ghost(400, 22, 2, 0) + ghost(250, 30, 1.6, -2);
  if (f.sleigh) {
    const deer = (dx) => R(dx, 5, 8, 3, '#8a5a3a') + R(dx + 8, 3, 3, 3, '#8a5a3a') + R(dx + 11, 4, 1, 1, '#e0453a') + R(dx + 9, 0, 1, 3, '#5a3a2a') + R(dx + 10, 1, 2, 1, '#5a3a2a')
      + R(dx + 1, 8, 1, 3, '#5a3a2a') + R(dx + 3, 9, 1, 2, '#5a3a2a') + R(dx + 6, 8, 1, 3, '#5a3a2a') + R(dx + 7, 9, 1, 2, '#5a3a2a');
    const body = R(0, 10, 15, 1, '#c0a040') + R(14, 8, 2, 3, '#c0a040') + R(1, 6, 13, 4, '#e0453a') + R(1, 6, 13, 1, '#fff7ea')
      + R(5, 1, 3, 2, '#e0453a') + R(8, 1, 1, 1, '#fff') + R(5, 3, 3, 2, '#f8cdbb') + R(5, 5, 3, 1, '#fff') + R(10, 3, 3, 3, '#8a6a3a') + R(15, 7, 9, 1, '#7a5a46');
    out += `<g class="hd-sleigh" style="--d:-9s"><g transform="translate(0 6) scale(2)">${body}${deer(24)}${deer(38)}</g></g>`;
  }
  return out + R(0, 61, 934, 3, '#2e504a');
}
let hdKey = null;
function updateHeaderSky() {
  const hud = document.querySelector('.hud');
  if (!hud) return;
  const over = S && S.over ? S.over.type : null;
  const idx = S ? dateOf(S.day).getMonth() : 3;   // ゲーム開始前は4月の空
  const key = over || String(idx);
  if (key === hdKey) return;
  hdKey = key;
  if (!document.getElementById('hud-sky-css')) {
    const st = document.createElement('style');
    st.id = 'hud-sky-css';
    st.textContent = HD_CSS;
    document.head.appendChild(st);
  }
  let svg = document.getElementById('hud-sky');
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'hud-sky';
    svg.setAttribute('class', 'hud-sky');
    svg.setAttribute('viewBox', '0 0 934 64');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    hud.prepend(svg);
  }
  const theme = over ? END_THEME[over] : Object.assign({}, SEASONS[S ? seasonOf(S.day) : 'spring'], MONTH_THEME[idx]);
  const dark = over ? over === 'timeout' : HD_DARK.has(idx);
  const root = document.documentElement.style;
  root.setProperty('--hd-sky', theme.sky);
  root.setProperty('--hd-band', theme.band);
  root.setProperty('--hd-ink', dark ? '#fafffd' : '#2e504a');
  root.setProperty('--hd-years', over ? '#57756f' : (HD_YEARS[idx] || '#57756f'));
  svg.innerHTML = hdSky(over ? -1 : idx, theme);
}

let townMonthKey = null;
// 評判のハート: 評判が目標のどれくらいかで、表情と色がかわる
let lastRepHeart = 0;
function repHeartStage(rep) {
  const goal = (typeof getGoalReputation === 'function' ? getGoalReputation(S.difficulty) : 200) || 200;
  const r = rep / goal;
  if (r < 0.05) return 1;   // ないちゃう
  if (r < 0.12) return 2;   // しょんぼり
  if (r < 0.4) return 3;    // ふつう
  if (r < 0.7) return 4;    // にっこり
  if (r < 1) return 5;      // だいすき！
  return 6;                 // きんのハート(目標達成)
}
function updateRepHeart() {
  const st = repHeartStage(S.rep);
  if (st === lastRepHeart) return;
  lastRepHeart = st;
  const el = $('h-rep');
  const ico = el && el.previousElementSibling;
  if (ico) ico.innerHTML = pxiSvg('heartR' + st, 28);
}

function updateLive() {
  updateHeaderSky();
  const mk = dateOf(S.day).getFullYear() * 12 + dateOf(S.day).getMonth();
  if (townMonthKey !== null && mk !== townMonthKey && !S.over) renderTown();   // 月が変わったら、1日に街の背景も切りかえる
  townMonthKey = mk;
  $('h-money').textContent = yen(S.money);
  $('h-money').className = S.money < monthlyCost() * 1.5 ? 'neg' : '';
  $('h-cost').textContent = `▼ 月 ${yen(monthlyCost())}`;
  $('h-rep').textContent = S.rep;
  updateRepHeart();
  $('h-staff').textContent = `${S.employees.length}/${levelInfo().slots}人`;
  $('h-level').textContent = `会社レベル${S.level}`;
  $('h-difficulty').textContent = `難易度: ${DIFFICULTY_NAME[S.difficulty] || 'Normal'}`;
  const hName = $('h-name'); if (hName) hName.textContent = S.companyName;
  $('h-date').textContent = dateLabel(S.day);
  $('track-fill').style.width = (S.day / CONFIG.totalDays * 100) + '%';
  const eventActive = S.pending || S.recruiting;
  $('play-btn').textContent = S.over ? END_LABEL[S.over.type] : eventActive ? 'イベント中' : S.playing && !S.pending ? '❚❚ 一時停止' : '▶ 再生';
  $('play-btn').disabled = eventActive || !!S.over;
  $('speed-btn').disabled = eventActive || !!S.over;
  $('speed-btn').textContent = CONFIG.speeds[S.speedIdx].label;

  S.jobs.forEach((job) => {
    const pct = progressPct(job), left = remainDays(job);
    document.querySelectorAll(`[data-bar="${job.id}"]`).forEach((bar) => {
      bar.style.width = pct + '%';
      bar.classList.toggle('fill-warn', left <= 7);
    });
    document.querySelectorAll(`[data-pct="${job.id}"]`).forEach((p) => {
      p.textContent = `進捗 ${pct}%`;
    });
    document.querySelectorAll(`[data-left="${job.id}"]`).forEach((l) => {
      l.textContent = leftText(job);
      l.className = 'small ' + (left <= 7 ? 'neg' : 'muted');
    });
  });
  document.querySelectorAll('[data-expire]').forEach((el) => { el.textContent = `募集終了まであと${Math.max(0, Number(el.dataset.expire) - S.day)}日`; });
  document.querySelectorAll('[data-employee-away]').forEach((el) => { el.textContent = `休職中（あと${Math.max(0, Number(el.dataset.employeeAway) - S.day)}日）`; });
}

function render() {
  renderTown();
  renderHome();
  renderJobs();
  renderAssignment();
  renderEmployees();
  renderRecruit();
  renderUpgrades();
  renderInvestEvent();
  renderTimeline();
  renderTrack();
  updateLive();
  renderModal();
  S.dirty = false;
}

async function loadEmployeeDatabase() {
  const apiUrl = '/api/employees';
  const records = await fetchJson(apiUrl);
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error('社員データが空、または配列ではありません');
  }
  return records;
}

async function loadPageTemplates() {
  const pages = ['town', 'home', 'jobs', 'assignment', 'employees', 'recruit', 'upgrades', 'invest-event'];
  const templates = await Promise.all(pages.map(async (page) => {
    const url = `pages/${page}.html`;
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`${url} の読み込みに失敗しました (${response.status})`);
    return response.text();
  }));
  $('page-container').innerHTML = templates.join('');
}

async function loadEventDatabase() {
  const apiUrl = '/api/events';
  const records = await fetchJson(apiUrl);
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error('DBイベントが空、または配列ではありません');
  }
  return records;
}

async function loadProjectDatabase() {
  const apiUrl = '/api/projects';
  const records = await fetchJson(apiUrl);
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error('案件データが空、または配列ではありません');
  }
  return records;
}

async function loadMissionDatabase() {
  const records = await fetchJson('/api/missions');
  if (!Array.isArray(records)) {
    throw new Error('DBミッションが配列ではありません');
  }
  return records;
}

async function initializeGame() {
  try {
    if (location.protocol === 'file:') {
      throw new Error('index.htmlを直接開かず、ターミナルで「npm start」を実行して http://localhost:3000 を開いてください');
    }
    const [, employeeDatabase, eventDatabase, projectDatabase, missionDatabase] = await Promise.all([
      loadPageTemplates(),
      loadEmployeeDatabase(),
      loadEventDatabase(),
      loadProjectDatabase(),
      loadMissionDatabase()
    ]);
    newGame(employeeDatabase, eventDatabase, projectDatabase, missionDatabase);
    render();
    showGameIntro();
  } catch (error) {
    console.error('ゲーム画面またはDBデータを読み込めないためゲームを開始できません。', error);
    const message = error instanceof Error ? error.message : String(error);
    document.body.innerHTML = `<main class="app"><section class="page"><h1>ゲームを開始できません</h1><p>ゲーム画面またはデータベースの読み込みに失敗しました。</p><p class="small">${message}</p><p>サーバーとデータベースの接続を確認してください。</p></section></main>`;
  }
}

// ----- 決断画面 -----
function renderModal() {
  const p = S && S.pending;
  const body = $('modal-body');
  const showOfferSkillGate = Boolean(
    offerSkillGateOfferId !== null &&
    !offerSkillGateNavigationMode &&
    S &&
    !p &&
    !S.recruiting &&
    screenMode === null
  );
  const showMission = S && S.missionsOpen && !p && screenMode === null;
  const showRecruitment = S && S.recruiting && S.recruitStage === 'confirm' && !p && screenMode === null;
  const showDebugEvent = debugEventSelecting && S && !p && !S.recruiting && screenMode === null;
  const showEmployeeFire = S && S.employeeFiringArmed !== null && !p && !S.recruiting && screenMode === null;
  const showJobsHelp = jobsHelpOpen && S && !p && !S.recruiting && screenMode === null;
  const showEmployeeHelp = employeeHelpOpen && S && !p && !S.recruiting && screenMode === null;
  const canShowEndReport = screenMode === 'end' && S.over?.type === 'clear';
  const showReports = reportsOpen && S && !p && !S.recruiting && (screenMode === null || canShowEndReport);
  const modal = $('modal');
  modal.classList.toggle('overlay-centered', Boolean(showJobsHelp || showEmployeeHelp || showReports || showOfferSkillGate));
  modal.classList.toggle('hidden', (!p && !showMission && !showRecruitment && !showDebugEvent && !showEmployeeFire && !showJobsHelp && !showEmployeeHelp && !showReports && !showOfferSkillGate) || (screenMode !== null && !showReports));
  body.classList.toggle('modal-wide', Boolean(showDebugEvent || showJobsHelp || showEmployeeHelp || showReports));
  body.classList.toggle('report-modal', Boolean(showReports));
  if (showOfferSkillGate) {
    const offer = S.offers.find((item) => item.id === offerSkillGateOfferId);
    if (!offer) {
      offerSkillGateOfferId = null;
      offerSkillGateNavigationMode = false;
      modal.classList.add('hidden');
      return;
    }
    const status = unlockSkillStatus(offer);
    const gaps = [
      ...status.missingSkills.map((skill) => `<li>${skill.label}: 社員がいません（採用が必要）</li>`),
      ...status.deficiencies.map((skill) =>
        `<li>${skill.label}: ${skill.value}/${status.required}（あと${status.required - skill.value}）</li>`
      )
    ];
    const gapList = gaps.length
      ? `<ul class="lines">${gaps.join('')}</ul>`
      : '';
    const contract = INVEST.recruitContract;
    const contractStatus = S.recruitContractActive
      ? `優先契約中：${SKILLS[S.recruitContractJobType] || S.recruitContractJobType}の社員を次回の採用イベントで紹介予定です。`
      : S.recruitContractCount >= contract.maxCount
        ? '優先契約の利用上限に達しています。'
        : S.rep < contract.repCost
          ? `優先契約には評判${contract.repCost}が必要です。`
          : '';
    body.innerHTML = `<div class="modal-head"><span class="badge ${status.meets ? 'badge-low' : 'badge-high'}">${status.meets ? '受注可能' : '能力不足'}</span></div>
      <h3>${esc(offer.name)}</h3>
      ${status.meets
        ? '<p class="muted">最低能力値を満たしました。この画面から案件を受注できます。</p>'
        : `<p class="muted">受注条件を満たしていません。必要な職種の採用、または社員の能力強化が必要です.${status.difficulty > 1 ? ` ${'★'.repeat(status.difficulty)}案件の能力基準は${status.required}です。` : ''}</p>${gapList}${status.missingSkills.length && contractStatus ? `<p class="small muted">${contractStatus}</p>` : ''}`}
      <div class="choices">
        ${status.missingSkills.length ? '<button class="choice" data-act="open-offer-skill-contract"><span class="ch-body"><strong>投資タブで優先契約</strong></span></button>' : ''}
        ${status.deficiencies.length ? '<button class="choice" data-act="open-offer-skill-upgrades"><span class="ch-body"><strong>社員強化へ</strong></span></button>' : ''}
        ${status.meets ? `<button class="choice" data-act="accept" data-id="${offer.id}"><span class="ch-body"><strong>この案件を受注する</strong></span></button>` : ''}
        <button class="btn-small" data-act="close-offer-skill-modal">閉じる</button>
      </div>`;
    return;
  }
  if (showJobsHelp) {
    const star2Gate = getProjectUnlockGate(S.difficulty, 2);
    const star3Gate = getProjectUnlockGate(S.difficulty, 3);
    body.innerHTML = `<h1 class="big-title end-title">案件の説明</h1>
      <div class="help-secs">
        <div class="help-sec"><div class="help-sec-ic hs-sky">${pxiSvg('starF', 34)}</div><div class="help-sec-tx"><b>案件の開放${helpChip(pxiSvg('starF', 18) + '難易度')}</b>
          ★2：会社レベル${star2Gate.requiredLevel}かつ★1案件を${star2Gate.target}件成功、社員能力値${getMidUnlockSkill(S.difficulty)}以上が必要<br>
          ★3：会社レベル${star3Gate.requiredLevel}かつ★2案件を${star3Gate.target}件成功、社員能力値${getHighUnlockSkill(S.difficulty)}以上が必要</div></div>
        <div class="help-sec"><div class="help-sec-ic hs-peach">${pxiSvg('people', 34)}</div><div class="help-sec-tx"><b>社員の割り当て${helpChip(pxiSvg('pc', 18) + pxiSvg('pen', 18) + '能力値')}</b>
          割り当てた社員の能力値が合算される<br>
          職種が一致する社員を割り当てると品質や案件進行速度が向上する</div></div>
        <div class="help-sec"><div class="help-sec-ic hs-lav">${pxiSvg('clip', 34)}</div><div class="help-sec-tx"><b>案件の完成${helpChip(pxiSvg('clip', 18) + '作業量')}${helpChip(pxiSvg('clock', 18) + '納期')}${helpChip(pxiSvg('bag', 20) + '報酬', true)}</b>
          品質60点以上で完成すると成功<br>
          納期遅れや品質不足の場合は報酬や評判が減る可能性がある</div></div>
      </div>
      <div class="help-modal-footer">
        <button class="btn-main" data-act="close-jobs-help">閉じる</button>
        <svg class="help-modal-art project-help-art" viewBox="0 0 96 72" role="img" aria-label="進行計画とチェックリストが描かれたプロジェクト資料のドット絵">
          <rect x="12" y="63" width="72" height="3" fill="var(--ink)"/>
          <rect x="18" y="20" width="52" height="40" fill="var(--ink)"/>
          <rect x="22" y="24" width="44" height="32" fill="var(--sky)"/>
          <rect x="24" y="15" width="20" height="9" fill="var(--ink)"/>
          <rect x="28" y="18" width="12" height="6" fill="var(--sky)"/>
          <rect x="31" y="9" width="44" height="51" fill="var(--ink)"/>
          <rect x="35" y="13" width="36" height="43" fill="var(--paper)"/>
          <rect x="46" y="7" width="14" height="7" fill="var(--ink)"/>
          <rect x="49" y="9" width="8" height="3" fill="var(--hl)"/>
          <rect x="39" y="18" width="8" height="7" fill="var(--main)"/>
          <rect x="51" y="19" width="15" height="2" fill="var(--ink)"/>
          <rect x="51" y="23" width="11" height="2" fill="var(--muted)"/>
          <rect x="39" y="29" width="27" height="2" fill="var(--ink)"/>
          <rect x="39" y="34" width="5" height="5" fill="var(--main)"/>
          <rect x="40" y="36" width="2" height="1" fill="var(--ink)"/>
          <rect x="42" y="37" width="1" height="1" fill="var(--ink)"/>
          <rect x="48" y="35" width="18" height="2" fill="var(--muted)"/>
          <rect x="39" y="42" width="5" height="5" fill="var(--hl)"/>
          <rect x="48" y="43" width="15" height="2" fill="var(--muted)"/>
          <rect x="39" y="50" width="5" height="5" fill="var(--sky)"/>
          <rect x="48" y="51" width="18" height="2" fill="var(--muted)"/>
        </svg>
      </div>`;                                                          
    return;
  }
  if (showEmployeeHelp) {
    body.innerHTML = `<h1 class="big-title end-title">社員の説明</h1>
      <div class="help-secs">
        <div class="help-sec"><div class="help-sec-ic hs-sky">${pxiSvg('people', 34)}</div><div class="help-sec-tx"><b>社員のスキルと担当</b>
          社員のスキルや担当案件を確認できる<br>
          営業担当は毎月案件を確率で獲得し、獲得後は一定期間休職。</div></div>
        <div class="help-sec"><div class="help-sec-ic hs-peach">${pxiSvg('heartF', 34)}</div><div class="help-sec-tx"><b>士気</b>
          給与を支払えると上がり、案件や営業の担当中は下がる<br>
          納期遅れ中はさらに下がり、待機中は回復する<br>
          60未満では作業効率が下がり、20未満では退職しやすくなる</div></div>
        <div class="help-sec"><div class="help-sec-ic hs-lav">${pxiSvg('contract', 34)}</div><div class="help-sec-tx"><b>解雇</b>
          解雇には月給の${EMPLOYEE_SEVERANCE_MONTHS}か月分の退職金が必要<br>
          解雇すると評判が${EMPLOYEE_FIRE_REPUTATION_PENALTY}下がる</div></div>
        <div class="help-sec"><div class="help-sec-ic hs-mint">${pxiSvg('up', 34)}</div><div class="help-sec-tx"><b>社員強化</b>
          社員一覧の「社員強化」から得意分野を強化できる<br>
          投資タブの社員強化支援で、成功率や費用、能力上昇量を改善できます。</div></div>
      </div>
      <div class="help-modal-footer">
        <button class="btn-main" data-act="close-employee-help">閉じる</button>
        <div class="help-modal-art employee-help-art">
          <div class="employee-group-member employee-group-small">${avatar('test', '小さな社員のドット絵')}</div>
          <div class="employee-group-member employee-group-medium">${avatar('dev', '中くらいの社員のドット絵')}</div>
          <div class="employee-group-member employee-group-large">${avatar('design', '社員のドット絵')}</div>
        </div>
      </div>`;
    return;
  }
  if (showEmployeeFire) {
    const employee = empById(S.employeeFiringArmed);
    if (!employee) {
      S.employeeFiringArmed = null;
      $('modal').classList.add('hidden');
      return;
    }
    const severance = employee.salary * EMPLOYEE_SEVERANCE_MONTHS;
    const canFire = S.employees.length > 1 && S.money >= severance;
    body.innerHTML = `<div class="modal-head"><span class="badge badge-high">解雇確認</span></div>
      <h3>${esc(employee.name)}を解雇しますか？</h3>
      <p class="muted">退職金として資金を${yen(severance)}支払います。</p>
      <p class="small ${canFire ? 'muted' : 'neg'}">現在の資金 ${yen(S.money)} / 評判 -${EMPLOYEE_FIRE_REPUTATION_PENALTY}</p>
      ${S.employees.length <= 1 ? '<p class="small neg">社員が1人しかいないため、これ以上解雇できません。</p>' : (S.money < severance ? '<p class="small neg">退職金が不足しているため解雇できません。</p>' : '')}
      <button class="choice has-letter" data-act="confirm-fire-employee" data-id="${employee.id}" ${canFire ? '' : 'disabled'}>
        <span class="ch-letter">1</span><span class="ch-body"><strong>解雇する</strong></span>
      </button>
      <button class="choice has-letter is-hide" data-act="cancel-fire-employee">
        <span class="ch-letter">2</span><span class="ch-body"><strong>キャンセル</strong></span>
      </button>`;
    return;
  }
  if (showMission) {
    $('modal-body').innerHTML = `<div class="modal-head"><span class="badge badge-low">ミッション</span><button class="btn-small" data-act="toggle-missions">閉じる</button></div>${missionPanel()}`;
    return;
  }
  if (showReports) {
    body.innerHTML = reportPanel();
    return;
  }
  if (showDebugEvent) {
    const events = S.eventDatabase.filter((event) => event?.id && event?.name);
    const investFields = ['backup', 'security', 'qa'].map((key) =>
      `<label class="debug-field">${esc(INVEST[key].name)}<input type="number" data-debug="invest.${key}" min="0" max="${INVEST[key].costs.length}" value="${S.invest[key]}"></label>`
    ).join('');
    const missionFields = MISSIONS.map((mission) =>
      `<label class="debug-field">
        <input type="checkbox" data-debug-mission="${esc(mission.id)}" ${S.debugMissions?.[mission.id] ? 'checked' : ''} ${isMissionTierUnlocked(mission.tier) ? '' : 'disabled'}>
        ${esc(mission.label)}
      </label>`
    ).join('');
    const employeeFields = S.employees.map((employee) => {
      const stats = Object.keys(DEFAULT_EMPLOYEE_STATS).map((key) =>
        `<label class="debug-field">${esc(EMPLOYEE_STAT_LABELS[key])}<input type="number" data-debug="employee.${employee.id}.stats.${key}" min="0" max="100" value="${Number(employee.stats[key]) || 0}"></label>`
      ).join('');
      return `<div class="debug-group"><strong>${esc(employee.name)} (ID ${employee.id})</strong>
        <div class="debug-grid">
          <label class="debug-field">月給<input type="number" data-debug="employee.${employee.id}.salary" min="0" value="${employee.salary}"></label>
          ${employee.sales ? `<label class="debug-field">営業力<input type="number" data-debug="employee.${employee.id}.salesSkill" min="0" max="100" value="${employee.salesSkill}"></label>` : ''}
          ${stats}
        </div>
        <button class="btn-small" data-act="debug-remove-employee" data-id="${employee.id}">この社員を削除</button></div>`;
    }).join('');
    const employeeOptions = S.employeeDatabase.map((record) =>
      `<option value="${esc(record.id)}">${esc(record.name)} / ${esc(SKILLS[record.skill] || record.skill)} / 月給 ${yen(record.salary)}</option>`
    ).join('');
    const jobFields = S.jobs.map((job) =>
      `<div class="debug-group"><strong>${esc(job.name)} (ID ${job.id})</strong>
        <div class="debug-grid">
          <label class="debug-field">進捗<input type="number" data-debug="job.${job.id}.progress" min="0" max="${job.work}" value="${Math.round(job.progress)}"></label>
          <label class="debug-field">仕事量<input type="number" data-debug="job.${job.id}.work" min="1" value="${job.work}"></label>
          <label class="debug-field">品質ボーナス<input type="number" data-debug="job.${job.id}.qBonus" value="${job.qBonus}"></label>
          <label class="debug-field">バグ減点<input type="number" data-debug="job.${job.id}.qDebt" min="0" value="${job.qDebt}"></label>
        </div></div>`
    ).join('') || '<p class="small muted">進行中の案件はありません。</p>';
    body.innerHTML = `<div class="modal-head"><span class="badge badge-low">デバッグ</span><button class="btn-small" data-act="close-debug-event">閉じる</button></div>
      <h3>ゲームパラメータ</h3>
      <p class="small muted">F4で開くデバッグ画面です。変更後は「適用」を押してください。</p>
      <button class="btn-small" data-act="debug-refresh-databases" ${debugDatabaseRefreshing ? 'disabled' : ''}>${debugDatabaseRefreshing ? 'データベースを読み込み中...' : 'データベースを再読み込み'}</button>
      <div class="debug-grid">
        <label class="debug-field">経過日
          <input type="range" data-debug="day" data-debug-range-label="day-value" min="0" max="${CONFIG.totalDays}" value="${S.day}">
          <span id="day-value" class="small muted">${S.day}日目（${Math.min(5, Math.floor(S.day / 365) + 1)}年目）</span>
        </label>
        <label class="debug-field">資金<input type="number" data-debug="money" value="${S.money}"></label>
        <label class="debug-field">評判<input type="number" data-debug="rep" min="0" max="${getGoalReputation(S.difficulty)}" value="${S.rep}"></label>
        <label class="debug-field">会社レベル<input type="number" data-debug="level" min="1" max="${LEVELS.length}" value="${S.level}"></label>
        <label class="debug-field">会社経験値<input type="number" data-debug="experience" min="0" value="${S.experience}"></label>
        <label class="debug-field">社員数を指定<input type="number" data-debug="employeesCount" min="0" value="${S.employees.length}"></label>
        <label class="debug-field">完成案件数<input type="number" data-debug="done" min="0" value="${S.done}"></label>
        <label class="debug-field">レベル進行用成功案件数<input type="number" data-debug="successes" min="0" value="${S.successes}"></label>
        <label class="debug-field">累計成功案件数<input type="number" data-debug="totalSuccessfulJobs" min="0" value="${S.totalSuccessfulJobs}"></label>
        <label class="debug-field">上級成功案件数<input type="number" data-debug="advancedSuccesses" min="0" value="${S.advancedSuccesses}"></label>
        <label class="debug-field">受注案件数<input type="number" data-debug="counts.accepted" min="0" value="${S.counts.accepted}"></label>
        <label class="debug-field">採用人数<input type="number" data-debug="counts.hired" min="0" value="${S.counts.hired}"></label>
        <label class="debug-field">対応障害数<input type="number" data-debug="counts.handled" min="0" value="${S.counts.handled}"></label>
        <label class="debug-field">低難度成功<input type="number" data-debug="lowDifficultySuccesses" min="0" value="${S.lowDifficultySuccesses}"></label>
        <label class="debug-field">中難度成功<input type="number" data-debug="mediumDifficultySuccesses" min="0" value="${S.mediumDifficultySuccesses}"></label>
        <label class="debug-field">高難度成功<input type="number" data-debug="big" min="0" value="${S.big}"></label>
        <label class="debug-field">次の障害日<input type="number" data-debug="nextIncidentDay" min="0" value="${S.nextIncidentDay}"></label>
        <label class="debug-field">再生速度<input type="number" data-debug="speedIdx" min="0" max="${CONFIG.speeds.length - 1}" value="${S.speedIdx}"></label>
        ${investFields}
      </div>
      <h3>ミッション達成</h3>
      <div class="debug-grid">${missionFields}</div>
      <button class="btn-main" data-act="apply-debug-state">パラメータを適用</button>
      <h3>画面を表示</h3>
      <div class="debug-grid">
        <button class="btn-main" data-act="debug-show-screen" data-screen="title">開始画面</button>
        <button class="btn-main" data-act="debug-show-screen" data-screen="town">街画面</button>
        <button class="btn-main" data-act="debug-show-screen" data-screen="dashboard">ダッシュボード</button>
        <button class="btn-main" data-act="debug-show-screen" data-screen="jobs">案件一覧</button>
        <button class="btn-main" data-act="debug-show-screen" data-screen="assignment">担当割り当て</button>
        <button class="btn-main" data-act="debug-show-screen" data-screen="employees">社員一覧</button>
        <button class="btn-main" data-act="debug-show-screen" data-screen="investment">投資画面</button>
        <button class="btn-main" data-act="debug-show-screen" data-screen="recruit">採用画面</button>
        <button class="btn-main" data-act="debug-show-screen" data-screen="clear">クリア画面</button>
        <button class="btn-main" data-act="debug-show-screen" data-screen="bankrupt">ゲームオーバー画面</button>
        <button class="btn-main" data-act="debug-show-screen" data-screen="timeout">タイムアウト画面</button>
        <button class="btn-main" data-act="debug-show-screen" data-screen="level">レベルアップ画面</button>
        <button class="btn-main" data-act="debug-show-screen" data-screen="job-report">案件完了画面</button>
        <button class="btn-main" data-act="debug-show-screen" data-screen="mission">ミッション画面</button>
      </div>
      <h3>社員を追加・削除</h3>
      <div class="debug-group">
        <label class="debug-field">追加する社員
          <select id="debug-employee-select">${employeeOptions}</select>
        </label>
        <button class="btn-main" data-act="debug-add-employee">選択した社員を追加</button>
      </div>
      ${employeeFields ? `<h3>在籍社員</h3>${employeeFields}` : '<p class="small muted">在籍社員はいません。</p>'}
      <h3>進行中の案件</h3>${jobFields}
      <h3>発生させるイベント</h3>
      ${events.map((event, index) => `<button class="choice" data-act="debug-select-event" data-id="${esc(event.id)}"><span class="ch-body"><strong>${index + 1}. ${esc(event.name)}</strong></span></button>`).join('')}`;
    return;
  }
  if (showRecruitment) {
    const priorityRecruiting = S.recruitContractActive;
    const eventTitle = priorityRecruiting ? '優先採用イベント' : '採用イベント';
    body.innerHTML = `<div class="inc-head"><span class="inc-title">⚠ ${eventTitle}が発生!</span><span class="small">ゲーム一時停止中</span></div>
      <div class="inc-status"><h3>${eventTitle}</h3>
        <p class="muted">${priorityRecruiting ? `${SKILLS[S.recruitContractJobType]}の求職者が紹介されました。` : '新しい求職者が来ました。候補者を確認して、採用活動を行いますか?'}</p>
        <p class="small muted">採用する場合は候補者一覧から採用者を選択できます。</p>
      </div>
      <button class="choice has-letter" data-act="open-recruit"><span class="ch-letter">1</span><span class="ch-body"><strong>採用する</strong></span></button>
      <button class="choice has-letter is-hide" data-act="finish-recruit"><span class="ch-letter">2</span><span class="ch-body"><strong>見送る</strong></span></button>`;
    return;
  }
  if (S.recruitSelectingJob) {
    const offer = offerSkillGateNavigationMode
      ? S.offers.find((item) => item.id === offerSkillGateOfferId)
      : null;
    const requiredSkills = offer
      ? unlockSkillStatus(offer).missingSkills
      : [
        { key: 'dev', label: '開発' },
        { key: 'design', label: '設計' },
        { key: 'sales', label: '営業' },
        { key: 'security', label: 'セキュリティ' },
        { key: 'infra', label: 'インフラ・運用保守' }
      ];
    body.innerHTML = `
      <div class="modal-head">
        <span class="badge badge-low">人材紹介会社との特別契約</span>
      </div>
      <h3>職種選択</h3>
      <p class="small muted">
        ${offer
          ? `「${esc(offer.name)}」に不足している職種を選択してください。次回の採用イベントで優先的に紹介されます。`
          : '次回の採用イベントで優先的に紹介してほしい職種を選択してください。'}
      </p>
      <div class="choices">
        ${requiredSkills.map((skill) => `<button class="choice" data-act="select-recruit-job" data-job="${skill.key}">${skill.label}</button>`).join('')}
      </div>
      <button class="btn-small" data-act="cancel-recruit-contract">キャンセル</button>
    `;
    $('modal').classList.remove('hidden');
    return;
  }
  if (S.trainingSelecting) {
    body.innerHTML = `
      <div class="modal-head">
        <span class="badge badge-low">
          特別研修プログラム
        </span>
      </div>
      <h3>研修規模選択</h3>
      <p class="small muted">
        評判を消費して会社経験値を上昇させます。
      </p>
      <div class="choices">
        <button class="choice" data-act="training-level" data-level="1">
          小規模研修（会社経験値+5・評判20）
        </button>
        <button class="choice" data-act="training-level" data-level="2">
          中規模研修（会社経験値+10・評判40）
        </button>
        <button class="choice" data-act="training-level" data-level="3">
          大規模研修（会社経験値+15・評判60）
        </button>
      </div>
      <button class="btn-small" data-act="cancel-training">
        キャンセル
      </button>
    `;
    $('modal').classList.remove('hidden');
    return;
  }
  if (!p || screenMode !== null) return;

  if (p.autoConfirm && p.result) {
    const text = p.lines ? `<ul class="lines">${p.lines.map((line) => `<li>${line}</li>`).join('')}</ul>` : `<p class="muted">${p.body}</p>`;
    const targets = p.targets
      ? `<div class="small muted">${p.targets.job !== null ? `<strong>対象案件:</strong> ${esc(p.targets.job)}<br>` : ''}<strong>対象社員:</strong> ${p.targets.employees.length ? p.targets.employees.map(esc).join('、') : 'なし'}</div>`
      : '';
    const chips = p.chips ? `<div class="chips">${p.chips.map((chip) => `<span class="stag">${chip}</span>`).join('')}</div>` : '';
    body.innerHTML = `<div class="inc-head"><span class="inc-title">⚠ ${p.badge}が発生!</span><span class="small">ゲーム一時停止中</span></div>
      <div class="inc-status"><h3>${p.title}</h3>${chips}${targets}${text}
        <div class="auto-event-result"><div class="modal-head"><span class="badge badge-low">結果</span></div>${p.result.text}</div>
      </div>
      <button class="choice has-letter" data-act="continue"><span class="ch-letter space-key">Space</span><span class="ch-body"><strong>確認してつづける</strong></span></button>`;
    return;
  }

  if (stage === 2 && lastResult) {
    body.innerHTML = `<div class="modal-head"><span class="badge badge-low">結果</span></div><h3>${lastResult.title}</h3>
      <div class="result">${lastResult.text}</div>
      ${lastResult.lesson ? `<div class="lesson"><div class="small muted">ひとこと解説</div>${lastResult.lesson}</div>` : ''}
      <button class="choice has-letter" data-act="continue"><span class="ch-letter space-key">Space</span><span class="ch-body"><strong>つづける</strong></span></button>
      ${debugPreviewMode ? '<button class="btn-small" data-act="debug-preview-back">デバッグ画面へ戻る</button>' : ''}`;
    return;
  }

  const badgeClass = p.kind === 'report' ? 'low' : p.kind === 'notice' && !p.id ? 'mid' : 'high';
  const head = p.kind === 'incident'
    ? `<div class="inc-head"><span class="inc-title">⚠ ${p.badge}が発生!</span><span class="small">ゲーム一時停止中</span></div>`
    : `<div class="modal-head"><span class="badge badge-${badgeClass}">${p.badge}</span><span class="small muted">ゲーム一時停止中</span></div>`;
  const text = p.lines ? `<ul class="lines">${p.lines.map((l) => `<li>${l}</li>`).join('')}</ul>` : `<p class="muted">${p.body}</p>`;
  const targets = p.targets
    ? `<div class="small muted">${p.targets.job !== null ? `<strong>対象案件:</strong> ${esc(p.targets.job)}<br>` : ''}<strong>対象社員:</strong> ${p.targets.employees.length ? p.targets.employees.map(esc).join('、') : 'なし'}</div>`
    : '';
  const chips = p.chips ? `<div class="chips">${p.chips.map((c) => `<span class="stag">${c}</span>`).join('')}</div>` : '';
  const choices = p.choices.map((c, i) => {
    const keyLabel = p.choices.length === 1 ? 'Space' : i + 1;
    const keyClass = p.choices.length === 1 ? 'space-key' : '';
    return `<button class="choice has-letter ${c.tag === 'hide' ? 'is-hide' : ''}" data-act="choice" data-i="${i}"><span class="ch-letter ${keyClass}">${keyLabel}</span><span class="ch-body"><strong>${c.label}</strong>${c.desc ? `<span class="small ${c.tag === 'hide' ? 'neg' : 'muted'}">${c.desc}</span>` : ''}</span></button>`;
  }).join('');
  body.innerHTML = head + (p.kind === 'incident' ? `<div class="inc-status"><h3>${p.title}</h3>${chips}${targets}${text}</div>` : `<h3>${p.title}</h3>${chips}${targets}${text}`) + choices
    + (debugPreviewMode ? '<button class="btn-small" data-act="debug-preview-back">デバッグ画面へ戻る</button>' : '');
}

function onChoice(i) {
  const res = resolve(i);
  if (!res) return;
  flushNotices();
  showPage('home', true);
  if (S.over) { render(); afterTick(); return; }
  if (res.text || res.lesson) { lastResult = res; stage = 2; renderModal(); updateLive(); render(); return; }
  nextPending();
}

function nextPending() {
  stage = 1; lastResult = null;
  advance();
  render();
  loop();
}

// ----- 開始画面と終了画面 -----
function showTitle() {
  screenMode = 'title';
  updateHeaderSky();
  showPage('town', true);   // タイトル画面の裏では、下のメニューや「会社の歩み」を出さない
  const g = CONFIG.goals;
  $('screen-body').innerHTML = `<h1 class="big-title end-title">IT会社経営シミュレーター（仮）</h1>
    <p>設立したばかりのIT会社の社長として、5年間で会社を成長させましょう。</p>
    <div class="panel"><div class="panel-title">会社名</div><input id="company-name" type="text" maxlength="10" value="${esc(companyName)}" placeholder="会社名を入力（10文字まで）例：PEACE株式会社" style="width:100%;padding:8px;font:inherit;border:2px solid #2e504a;box-sizing:border-box"></div>
    <div class="panel">
    <div class="panel-title">難易度を選択</div>
    <div class="row">
      <button class="difficulty-btn normal selected" data-act="difficulty-normal">Normal</button>
      <button class="difficulty-btn hard" data-act="difficulty-hard">Hard</button>
      <button class="difficulty-btn expert" data-act="difficulty-expert">Expert</button>
    </div>
    <div class="panel-title gap-top">クリア条件 </div>
    <div class="goal-row"><span>目標資金</span><span id="goal-money">${yen(g.money)}</span></div>
    <div class="goal-row"><span>目標評判</span><span id="goal-rep">${getGoalReputation(selectedDifficulty)}</span></div>
    <div class="goal-row"><span>大規模案件（星３）の成功</span><span id="goal-big">${getGoalBigSuccess(selectedDifficulty)}件</span></div>
    <div class="goal-row"><span>開始資金</span><span id="start-money"></span></div></div>
    <div class="row">
      <button class="btn-sub" data-act="back-to-intro">戻る</button>
      <button class="btn-main" id="start-btn" data-act="start" ${companyName ? '' : 'disabled'} ${debugPreviewMode ? 'disabled' : ''}>ゲームスタート</button>
    </div>
    ${debugPreviewMode ? '<button class="btn-small" data-act="debug-preview-back">デバッグ画面へ戻る</button>' : ''}`;
  updateDifficultyPreview();
  $('screen').classList.remove('hidden');
  $('modal').classList.add('hidden');
}

function showGameIntro() {
  screenMode = 'intro';
  updateHeaderSky();
  showPage('town', true);   // 説明画面の裏では、「会社の歩み」や下のメニューを出さない
  $('screen-body').innerHTML = `<h1 class="big-title end-title">ゲームの説明（基本ルール）</h1>
    <ol class="steps">
      <li>「案件タブ」から案件を確認し、必要スキルを確認して受注する</li>
      <li>受注した案件に社員を割り当て、「再生ボタン」で時間を進めて案件を成功させる</li>
      <li>障害が発生したら、その場で対応を選ぶ</li>
      <li>資金や評判を使って「採用」や「投資」をして会社を育成する</li>
    </ol>
    <div class="panel">
      <div class="panel-title">ゲームの目的</div>
      <p>5年以内に資金、評判、大規模案件の成功をすべて達成</p>
      <p class="small muted">資金が0円未満になるか、5年以内に目標を達成できないとゲームオーバーです。</p>
    </div>
    <div class="row">
      <button class="btn-sub" data-act="show-detailed-rules">詳細説明を見る</button>
      <button class="btn-main" data-act="show-settings" ${debugPreviewMode ? 'disabled' : ''}>次へ</button>
    </div>`;
  $('screen').classList.remove('hidden');
  $('modal').classList.add('hidden');
}

function showDetailedRules() {
  screenMode = 'details';
  $('screen-body').innerHTML = `<h1 class="big-title end-title">ゲームの説明（詳細）</h1>
    <div class="panel">
      <div class="panel-title">各機能の詳しい説明</div>
      <p>案件・社員・その他の機能については、それぞれのタブにある「?」を押すと詳しく確認できます。</p>
    </div>
    <div class="panel">
      <div class="panel-title">障害への対応</div>
      <p>インシデントの選択で資金、評判、士気、案件進行が変わる。</p>
    </div>
    <div class="panel">
      <div class="panel-title">経費と社員の士気</div>
      <p>毎月、運営費と給与がかかります。納期遅れや忙しさで士気が下がると退職することがあります。</p>
    </div>
    <div class="panel">
      <div class="panel-title">成長とクリア</div>
      <p>採用・投資・研修で会社を強化します。資金、評判、大規模案件の成功をすべて達成するとクリア。</p>
    </div>
    <div class="row">
      <button class="btn-sub" data-act="back-to-intro">基本ルールへ戻る</button>
      <button class="btn-main" data-act="show-settings" ${debugPreviewMode ? 'disabled' : ''}>次へ</button>
    </div>`;
  $('screen').classList.remove('hidden');
  $('modal').classList.add('hidden');
}

function updateDifficultyPreview() {
  const g = CONFIG.goals;
  const money = getGoalMoney(g.money, selectedDifficulty);
  const rep = getGoalReputation(selectedDifficulty);
  const bigSuccess = getGoalBigSuccess(selectedDifficulty);
  document.getElementById('start-money').textContent =
    yen(getStartMoney(CONFIG.startMoney, selectedDifficulty));
  document.getElementById('goal-money').textContent =
    yen(money);
  document.getElementById('goal-rep').textContent =
    rep;
  document.getElementById('goal-big').textContent =
    `${bigSuccess}件`;
  document.querySelectorAll('.difficulty-btn').forEach((button) => {
    button.classList.toggle('selected', button.dataset.act === `difficulty-${selectedDifficulty}`);
  });
}

function showEnd() {
  // 終了画面は、街の画面を使って表示する(上: 街の様子 / 下: 結果のパネル)
  reportsOpen = false;
  screenMode = 'end';
  endView = 'result';
  S.pending = null;
  S.recruiting = false;
  $('screen').classList.add('hidden');
  $('modal').classList.add('hidden');
  showPage('town', true);
  render();
  window.scrollTo(0, 0);
}

// クリア演出
function startEndingSequence() {
  endingPlaying = true;
  endingStep = 0;
  endingFade = 0;
  if (endingTimer) {
    clearTimeout(endingTimer);
  }
  const fadeInterval = setInterval(() => {
    endingFade += 0.02;
    if (endingFade >= 1) {
      endingFade = 1;
      clearInterval(fadeInterval);
    }
    render();
  }, 50);
  endingTimer = setTimeout(() => {
    endingStep = 1;
    render();
  }, 6000);
  render();
}
function endingEmployeeGroup() {
  return `
    <div class="ending-group">
      ${S.employees
        .map((e) =>
          avatar(
            e.skill,
            e.name
          )
        )
        .join('')}
    </div>
  `;
}
function renderEndingSequence() {
  const elapsedTime = elapsedTimeLabel(S.day);
  const latestHighlight = S.monthlyHighlights?.at(-1);
  let text = '事業目標を達成しました。';
  if (latestHighlight) {
    text = latestHighlight.text;
  }
  return `
    <divclass = "act ending-screen" data-act = "ending-skip">
      <button class="ending-skip" onclick = "screenMode='end'; render();">
        結果へ
      </button>
      ${
        endingSequenceStep === 0
        ? `
          <div class="ending-message">
            <h1>
              事業目標達成
            </h1>
            <p>
              創業から
              ${elapsedTime}
            </p>
            <p>
              社員数 ${S.employees.length}名
            </p>
            <p>
              会社Lv ${S.level}
            </p>
          </div>
        `
        : `
          <div
            class="ending-card"
            onclick="
              screenMode='end';
              render();
            "
          >
            ${endingEmployeeGroup()}
            <div class="ending-text">
              ${esc(text)}
            </div>
            <div class="small muted">
              クリックで結果画面へ
            </div>
          </div>
        `
      }
    </div>
  `;
}

function startGame() {
  offerSkillGateOfferId = null;
  offerSkillGateNavigationMode = false;
  reportsOpen = false;
  const difficulty = selectedDifficulty;
  newGame(S.employeeDatabase, S.eventDatabase, S.projectDatabase, S.missionDatabase, companyName, difficulty);
  console.log('難易度', difficulty);
  console.log('開始資金', S.money);
  screenMode = null;
  $('screen').classList.add('hidden');
  stage = 1;
  lastResult = null;
  showPage('town');
  render();
}

function restart() {
  clearTimeout(timer);
  offerSkillGateOfferId = null;
  offerSkillGateNavigationMode = false;
  reportsOpen = false;
  delete document.body.dataset.end;
  endView = 'result';
  newGame(S.employeeDatabase, S.eventDatabase, S.projectDatabase, S.missionDatabase, companyName, S.difficulty);
  showPage('town');
  render();
  showGameIntro();
}
S





//デバッグ用コード(完成後コメントアウト)
///////////////////////////////////////////////////////////////////////////
// DEBUG EVENT HOTKEY: remove this function to remove debugging.
async function debugEventPrompt() {
  if (!S || !['localhost', '127.0.0.1'].includes(location.hostname)) return;
  if (screenMode !== null || S.pending || S.recruiting) return;
  if (debugDatabaseRefreshing) return;
  await refreshDebugDatabases();
  if (!S.eventDatabase.some((event) => event?.id && event?.name)) {
    toast('イベントデータがありません', 'bad');
    return;
  }
  debugEventSelecting = true;
  renderModal();
}

async function refreshDebugDatabases() {
  if (!S || debugDatabaseRefreshing) return false;
  debugDatabaseRefreshing = true;
  if (debugEventSelecting) renderModal();
  try {
    const [employeeDatabase, eventDatabase, projectDatabase, missionDatabase] = await Promise.all([
      loadEmployeeDatabase(),
      loadEventDatabase(),
      loadProjectDatabase(),
      loadMissionDatabase()
    ]);
    S.employeeDatabase = employeeDatabase;
    S.eventDatabase = eventDatabase;
    S.projectDatabase = projectDatabase;
    S.missionDatabase = missionDatabase;
    MISSIONS = buildMissions(missionDatabase);
    checkMissionRewards();
    toast(`DBデータを再読み込みしました（社員${employeeDatabase.length}件 / イベント${eventDatabase.length}件 / 案件${projectDatabase.length}件 / ミッション${missionDatabase.length}件）。チャレンジは3件を選出しました`, 'good');
    return true;
  } catch (error) {
    console.error('デバッグ画面用のDBデータを再読み込みできませんでした。', error);
    const message = error instanceof Error ? error.message : String(error);
    toast(`DBデータの再読み込みに失敗しました: ${message}`, 'bad');
    return false;
  } finally {
    debugDatabaseRefreshing = false;
    if (debugEventSelecting) renderModal();
  }
}

function showDebugScreen(type) {
  clearTimeout(timer);
  S.playing = false;
  debugEventSelecting = false;
  S.pending = null;
  stage = 1;
  lastResult = null;
  debugPreviewMode = true;

  if (type === 'title') {
    $('modal').classList.add('hidden');
    showGameIntro();
    return;
  }
  const pageTypes = {
    town: 'town',
    dashboard: 'home',
    jobs: 'jobs',
    assignment: 'assignment',
    employees: 'employees',
    investment: 'invest-event',
    recruit: 'recruit'
  };
  if (pageTypes[type]) {
    debugPreviewMode = false;
    S.over = null;
    delete document.body.dataset.end;
    screenMode = null;
    $('screen').classList.add('hidden');
    if (type === 'recruit') {
      S.recruiting = true;
      S.recruitmentEvent = true;
      S.recruitStage = 'confirm';
    }
    showPage(pageTypes[type], true);
    render();
    return;
  }
  if (type === 'clear' || type === 'bankrupt' || type === 'timeout') {
    S.over = { type, day: type === 'bankrupt' ? S.day : CONFIG.totalDays };
    showEnd();
    return;
  }
  if (type === 'level') {
    screenMode = null;
    S.pending = {
      kind: 'notice',
      badge: 'レベルアップ',
      title: '会社が Lv.2 に成長した',
      body: '案件の成功と経験が認められ、社員枠と同時に受注できる案件数が増えました。',
      choices: [{ label: 'OK', tag: 'other', apply() { return ''; } }]
    };
    stage = 1;
    render();
    return;
  }
  if (type === 'job-report') {
    screenMode = null;
    S.pending = {
      kind: 'report',
      badge: '案件完了',
      title: '「デバッグ案件」が完成した',
      lines: [
        '納期: 間に合った',
        '品質: 85点(良い)',
        '報酬: ¥2,000,000',
        '評判: +16',
        '案件成功: 会社経験値 +30'
      ],
      choices: [{ label: 'OK', tag: 'other', apply() { return ''; } }]
    };
    stage = 1;
    render();
    return;
  }
  if (type === 'mission') {
    debugPreviewMode = false;
    S.missionsOpen = true;
    screenMode = null;
    renderModal();
  }
}
/////////////////////////////////////////////////////////////////////////







// ----- 時間を進める -----
function loop() {
  clearTimeout(timer);
  if (!S.playing || S.pending || S.over || S.recruiting || screenMode !== null) return;
  timer = setTimeout(() => { tick(); afterTick(); loop(); }, CONFIG.speeds[S.speedIdx].ms);
}

function afterTick() {
  flushNotices();
  if (S.over) { S.playing = false; render(); showEnd(); return; }
  if (S.recruitmentEvent) {
    S.recruitmentEvent = false;
    if (S.pending) {
      S.queue.unshift(S.pending);
      S.pending = null;
    }
    S.playing = false;
  }
  if (S.dirty) render(); else updateLive();
}

// ----- 操作 -----
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act],[data-go]');
  if (!el || !S) return;
  if (el.dataset.go) {
    if (S.pending || S.recruiting ) return;
    const go = el.dataset.go;
    showPage(go);
    return;
  }
  const a = el.dataset.act;
  const done = (r) => {
    if (r) toast(r.msg, r.ok ? 'good' : 'bad');
    flushNotices();
    render();
  };

  if (a === 'difficulty-normal') {
    selectedDifficulty = 'normal';
    updateDifficultyPreview();
    return;
  }
  if (a === 'difficulty-hard') {
    selectedDifficulty = 'hard';
    updateDifficultyPreview();
    return;
  }
  if (a === 'difficulty-expert') {
    selectedDifficulty = 'expert';
    updateDifficultyPreview();
    return;
  }
  if (a === 'show-settings') {
    showTitle();
    return;
  }
  if (a === 'show-detailed-rules') {
    showDetailedRules();
    return;
  }
  if (a === 'back-to-intro') {
    showGameIntro();
    return;
  }
  if (a === 'start') { 
    S.difficulty = selectedDifficulty;
    console.log('選択難易度', S.difficulty);
    startGame();
    return;
  }
  if (a === 'restart') { restart(); return; }
  if (a === 'reset') {
    // 押し間違いを防ぐため、3秒以内にもう一度押したときだけ、最初からにする
    if (resetArmed) { resetArmed = false; el.textContent = '最初から'; restart(); return; }
    resetArmed = true; el.textContent = '本当に?';
    setTimeout(() => { resetArmed = false; el.textContent = '最初から'; }, 3000);
    return;
  }
  if (a === 'debug-preview-back') {
    debugPreviewMode = false;
    S.over = null;
    delete document.body.dataset.end;
    screenMode = null;
    S.pending = null;
    stage = 1;
    lastResult = null;
    $('screen').classList.add('hidden');
    debugEventSelecting = true;
    render();
    renderModal();
    return;
  }
  if (a === 'timeline-latest') {
    $('event-timeline').scrollTop = 0;
    return;
  }
  if (a === 'timeline-toggle') {
    mobileTimelineCollapsed = !mobileTimelineCollapsed;
    renderTimeline();
    return;
  }
  if (a === 'end-town') { endView = 'town'; renderTown(); return; }
  if (a === 'end-result') { endView = 'result'; renderTown(); return; }
  const endReportAction = screenMode === 'end'
    && S.over?.type === 'clear'
    && ['toggle-reports', 'report-period'].includes(a);
  if (a === 'ending-skip') {
    endingPlaying = false; screenMode = 'end'; endView = 'result'; renderTown(); return;
  }
  if (screenMode !== null && !endReportAction) return;

  if (a === 'play') {
    if (S.pending || S.recruiting ) return;
    S.playing = !S.playing;
    updateLive();
    loop();
  }
  else if (a === 'speed') {
    if (S.pending || S.recruiting ) return;
    S.speedIdx = (S.speedIdx + 1) % CONFIG.speeds.length;
    updateLive();
    loop();
  }
  else if (a === 'auto') {
    autoAssign();
    toast(S.jobs.length ? '手が空いている社員を案件に割り振った' : '進行中の案件がない', 'good');
    render();
  }
  else if (a === 'auto-assignment') {
    const job = S.assignmentJobId ? jobById(S.assignmentJobId) : null;
    if (job) {
      autoAssign(job);
      toast('手が空いている社員を、この案件に割り振った', 'good');
      render();
    }
  }
  else if (a === 'toggle-missions') { S.missionsOpen = !S.missionsOpen; render(); }
  else if (a === 'toggle-reports') {
    reportsOpen = !reportsOpen;
    if (reportsOpen) S.missionsOpen = false;
    render();
  }
  else if (a === 'report-period') {
    if (['monthly', 'yearly'].includes(el.dataset.period)) {
      reportPeriod = el.dataset.period;
      renderModal();
    }
  }
  else if (a === 'toggle-jobs-help') { jobsHelpOpen = true; render(); }
  else if (a === 'close-jobs-help') { jobsHelpOpen = false; render(); }
  else if (a === 'toggle-employee-help') { employeeHelpOpen = true; render(); }
  else if (a === 'close-employee-help') { employeeHelpOpen = false; render(); }
  else if (a === 'close-offer-skill-modal') {
    offerSkillGateOfferId = null;
    offerSkillGateNavigationMode = false;
    render();
  }
  else if (a === 'open-offer-skill-contract') {
    const offer = S.offers.find((item) => item.id === offerSkillGateOfferId);
    if (!offer) return;
    const missingSkills = unlockSkillStatus(offer).missingSkills;
    if (!missingSkills.length) return;
    offerSkillGateNavigationMode = true;
    S.playing = false;
    showPage('invest-event', true);
    const contract = INVEST.recruitContract;
    if (
      !S.recruitContractActive &&
      S.recruitContractCount < contract.maxCount &&
      S.rep >= contract.repCost
    ) {
      S.recruitSelectingJob = true;
    }
    render();
  }
  else if (a === 'open-offer-skill-upgrades') {
    if (offerSkillGateOfferId === null) return;
    offerSkillGateNavigationMode = true;
    S.playing = false;
    showPage('upgrades', true);
    render();
  }
  else if (a === 'return-to-offer-skill-modal') {
    const offerExists = S.offers.some((offer) => offer.id === offerSkillGateOfferId);
    offerSkillGateNavigationMode = false;
    if (!offerExists) {
      offerSkillGateOfferId = null;
      showPage('jobs', true);
      toast('案件の募集は終了しました。', 'bad');
      render();
      return;
    }
    showPage('jobs', true);
    render();
  }
  else if (a === 'employee-view') { S.employeeView = el.dataset.view; render(); }
  else if (a === 'assign') { toggleAssign(Number(el.dataset.job), Number(el.dataset.emp)); render(); }
  else if (a === 'arm-fire-employee') {
    if (S.employees.length <= 1) {
      toast('社員が1人しかいないため、これ以上解雇できません。', 'bad');
      render();
      return;
    }
    S.employeeFiringArmed = Number(el.dataset.id);
    render();
  }
  else if (a === 'cancel-fire-employee') {
    S.employeeFiringArmed = null;
    render();
  }
  else if (a === 'confirm-fire-employee') {
    done(fireEmployee(Number(el.dataset.id)));
  }
  else if (a === 'accept') {
    const offerId = Number(el.dataset.id);
    const offer = S.offers.find((item) => item.id === offerId);
    if (offer && !meetsUnlockSkill(offer)) {
      S.playing = false;
      offerSkillGateOfferId = offer.id;
      offerSkillGateNavigationMode = false;
      render();
      return;
    }
    if (offerSkillGateOfferId === offerId) {
      offerSkillGateOfferId = null;
      offerSkillGateNavigationMode = false;
    }
    const r = acceptOffer(offerId);
    done(r);
    if (r.ok) {
      S.assignmentJobId = S.jobs[S.jobs.length - 1].id;
      S.playing = false;
      showPage('assignment');
      render();
    }
  }
  else if (a === 'finish-assignment') { S.assignmentJobId = null; showPage('home', true); render(); }
  else if (a === 'toggle-recruit-candidate') {
    const id = Number(el.dataset.id);
    if (!S.candidates.some((candidate) => candidate.id === id)) {
      toast('この候補者は一覧にいません。', 'bad');
      render();
      return;
    }
    const selected = new Set(S.selectedRecruitCandidateIds);
    if (selected.has(id)) {
      selected.delete(id);
    } else {
      const freeSlots = levelInfo().slots - S.employees.length;
      if (selected.size >= freeSlots) {
        toast('社員枠を超えて候補者を選択できません。', 'bad');
        render();
        return;
      }
      selected.add(id);
    }
    S.selectedRecruitCandidateIds = [...selected];
    render();
  }
  else if (a === 'hire-selected') {
    const r = hireMany(S.selectedRecruitCandidateIds);
    if (r.ok) {
      S.selectedRecruitCandidateIds = [];
      playHireStamp();
    }
    done(r);
  }
  else if (a === 'open-recruit') { S.recruitStage = 'candidates'; showPage('recruit', true); render(); }
  else if (a === 'open-staff') { S.recruitStage = 'staff'; render(); }
  else if (a === 'back-recruit') { S.recruitStage = 'candidates'; render(); }
  else if (a === 'finish-recruit') {
    S.recruiting = false;
    S.recruitmentEvent = false;
    S.selectedRecruitCandidateIds = [];
    if (S.recruitContractActive) {
      S.recruitContractActive = false;
      S.recruitContractJobType = null;
    }
    if (!S.pending && S.queue.length) {
      stage = 1;
      lastResult = null;
      advance();
      showPage('home', true);
      render();
      return;
    }
    showPage('home', true);
    render();
  }
  else if (a === 'upgrade-employee') { done(strengthenEmployee(Number(el.dataset.id))); }
  else if (a === 'toggle-invest-detail') { investDetailOpen[el.dataset.key] = !investDetailOpen[el.dataset.key]; render(); }
  else if (a === 'invest') { done(buyInvest(el.dataset.key)); }
  else if (a === 'finish-invest') {
    showPage('home', true);
    render();
  }
  else if (a === 'debug-refresh-databases') {
    refreshDebugDatabases();
  }
  else if (a === 'debug-select-event') {
    debugEventSelecting = false;
    if (!triggerDebugEvent(el.dataset.id)) {
      toast('イベントを発生できません', 'bad');
      render();
      return;
    }
    showPage('home', true);
    render();
  }
  else if (a === 'close-debug-event') {
    debugEventSelecting = false;
    renderModal();
  }
  else if (a === 'debug-show-screen') {
    showDebugScreen(el.dataset.screen);
  }
  else if (a === 'apply-debug-state') {
    let debugLevelChanged = false;
    document.querySelectorAll('[data-debug]').forEach((input) => {
      const path = input.dataset.debug;
      const value = Number(input.value);
      if (!path || !Number.isFinite(value)) return;
      if (path === 'level') debugLevelChanged = true;
      if (path.includes('.')) {
        const parts = path.split('.');
        if (parts[0] === 'invest') {
          const key = parts[1];
          if (S.invest[key] !== undefined) S.invest[key] = clamp(Math.floor(value), 0, INVEST[key].costs.length);
        } else if (parts[0] === 'counts') {
          if (S.counts[parts[1]] !== undefined) S.counts[parts[1]] = Math.max(0, Math.floor(value));
        } else if (parts[0] === 'employee') {
          const employee = empById(Number(parts[1]));
          if (!employee) return;
          if (parts[2] === 'stats') employee.stats[parts[3]] = clamp(Math.floor(value), 0, 100);
          else if (parts[2] === 'salary') employee.salary = Math.max(0, Math.floor(value));
          else if (parts[2] === 'salesSkill') employee.salesSkill = clamp(Math.floor(value), 0, 100);
        } else if (parts[0] === 'job') {
          const job = jobById(Number(parts[1]));
          if (!job) return;
          if (parts[2] === 'progress') job.progress = clamp(value, 0, job.work);
          else if (parts[2] === 'work') job.work = Math.max(1, Math.floor(value));
          else if (parts[2] === 'qBonus') job.qBonus = Math.floor(value);
          else if (parts[2] === 'qDebt') job.qDebt = Math.max(0, Math.floor(value));
        }
      } else if (path === 'employeesCount') {
        const desiredCount = Math.max(0, Math.floor(value));
        while (S.employees.length > desiredCount) {
          const employee = S.employees[S.employees.length - 1];
          unassign(employee);
          S.employees.pop();
        }
        while (S.employees.length < desiredCount) {
          const record = S.employeeDatabase[S.employees.length % S.employeeDatabase.length];
          if (!record) break;
          addEmployee(
            record.name,
            record.skill,
            record.salesSkill,
            record.stats,
            record.id,
            record.salary,
            record.sales
          );
        }
      } else if (Object.prototype.hasOwnProperty.call(S, path)) {
        if (path === 'day') S.day = clamp(Math.floor(value), 0, CONFIG.totalDays);
        else if (path === 'level') S.level = clamp(Math.floor(value), 1, LEVELS.length);
        else if (path === 'rep') S.rep = clamp(Math.floor(value), 0, getGoalReputation(S.difficulty));
        else if (path === 'speedIdx') S.speedIdx = clamp(Math.floor(value), 0, CONFIG.speeds.length - 1);
        else if (path === 'money') S.money = Math.floor(value);
        else S[path] = Math.max(0, Math.floor(value));
      }
    });
    S.jobs.slice()
      .filter((job) => job.progress >= job.work)
      .forEach((job) => completeJob(job));
    document.querySelectorAll('[data-debug-mission]').forEach((checkbox) => {
      const missionId = checkbox.dataset.debugMission;
      const mission = MISSIONS.find((item) => item.id === missionId);
      if (!mission || !isMissionTierUnlocked(mission.tier)) return;
      if (checkbox.checked) {
        S.debugMissions ||= {};
        S.debugMissions[missionId] = true;
        if (!S.missionRewards[missionId]) {
          S.missionRewards[missionId] = true;
          if (mission.rewardType === 'money') S.money += mission.rewardAmount;
          else if (mission.rewardType === 'reputation') addRep(mission.rewardAmount);
          else S.experience += mission.rewardAmount;
        }
      } else if (S.debugMissions?.[missionId]) {
        S.debugMissions[missionId] = false;
      }
    });
    checkMissionRewards();
    if (!debugLevelChanged) checkLevel();
    S.dirty = true;
    S.playing = false;
    render();
    toast('デバッグパラメータを適用しました', 'good');
  }
  else if (a === 'debug-add-employee') {
    const select = $('debug-employee-select');
    const record = S.employeeDatabase.find((item) => String(item.id) === String(select?.value));
    if (!record) {
      toast('追加する社員を選択してください', 'bad');
      return;
    }
    const employee = addEmployee(
      record.name,
      record.skill,
      record.salesSkill,
      record.stats,
      record.id,
      record.salary,
      record.sales
    );
    S.counts.hired++;
    S.dirty = true;
    render();
    toast(`${employee.name}をデバッグで追加しました`, 'good');
  }
  else if (a === 'debug-remove-employee') {
    const employee = empById(Number(el.dataset.id));
    if (!employee) return;
    unassign(employee);
    S.employees = S.employees.filter((item) => item.id !== employee.id);
    S.dirty = true;
    render();
    toast(`${employee.name}をデバッグで削除しました`, 'good');
  }
  else if (a === 'choice') { onChoice(Number(el.dataset.i)); }
  else if (a === 'continue') { nextPending(); }
  else if (a === 'recruit-contract') {
    if (
      S.recruitContractCount >=
      INVEST.recruitContract.maxCount
    ) {
      toast('利用回数の上限です', 'bad');
      return;
    }
    if (S.recruitContractActive) {
      toast('契約実行待ちです', 'bad');
      return;
    }
    if (S.rep < INVEST.recruitContract.repCost) {
      toast('評判が足りません', 'bad');
      return;
    }
    S.recruitSelectingJob = true;
    renderModal();
    return;
  }
  else if (a === 'select-recruit-job') {
    const jobType = el.dataset.job;
    const contract = INVEST.recruitContract;
    const hasJobType = S.employeeDatabase.some((candidate) => candidate.skill === jobType);
    if (!hasJobType) {
      toast('その職種の候補者データがありません', 'bad');
      return;
    }
    if (S.recruitContractCount >= contract.maxCount || S.recruitContractActive) {
      toast('この契約は利用できません', 'bad');
      return;
    }
    if (S.rep < contract.repCost) {
      toast('評判が足りません', 'bad');
      return;
    }
    S.rep -= contract.repCost;
    S.recruitContractCount++;
    S.recruitContractActive = true;
    S.recruitContractJobType = jobType;
    S.recruitSelectingJob = false;
    log(`${SKILLS[jobType]}の優先採用契約を結んだ`);
    $('modal').classList.add('hidden');
    render();
    return;
  }
  else if (a === 'cancel-recruit-contract') {
    S.recruitSelectingJob = false;
    $('modal').classList.add('hidden');
    return;
  }
  else if (a === 'training-program') {
    if (
      S.trainingSupportChoices.length >= 3
    ) {
      toast(
        '全て習得済みです',
        'bad'
      );
      return;
    }
    S.trainingSelecting = true;
    renderModal();
    return;
  }
  else if (a === 'training-level') {
    if (
      S.trainingProgramCount >=
      INVEST.trainingProgram.maxCount
    ) {
      toast(
        '利用回数の上限です',
        'bad'
      );
      return;
    }
    const level = Number(el.dataset.level);
    const cost = level * 20;
    if (S.rep < cost) {
      toast('評判が足りません', 'bad');
      return;
    }
    S.rep -= cost;
    S.experience += level * 5;
    S.trainingProgramCount += 1;
    S.trainingSelecting = false;
    $('modal').classList.add('hidden');
    toast(
      `会社経験値が${level * 5}上昇しました`,
      'good'
    );
    render();
    return;
  }
  else if (a === 'cancel-training') {
    S.trainingSelecting = false;
    $('modal').classList.add('hidden');
    return;
  }
  else if (a === 'training-support') {
    const key = el.dataset.key;
    const cost =
      (S.trainingSupportChoices.length + 1) * 20;
    if (S.rep < cost) {
    toast('評判が足りません', 'bad');
    return;
    }
    S.rep -= cost;
    S.trainingSupportChoices.push(key);
    if (key === 'probability') {
      S.upgradeSuccessBonus += 15;
    }
    if (key === 'cost') {
      S.upgradeCostRate *= 0.5;
    }
    if (key === 'growth') {
      S.upgradeGrowthBonus += 10;
    }
    S.trainingSelecting = false;
    $('modal').classList.add('hidden');
    toast('強化支援プログラムを契約しました', 'good');
    render();
    return;
  }
});

// ----- 会社名の入力 -----
document.addEventListener('input', (ev) => {
  if (ev.target.dataset?.debugRangeLabel === 'day-value') {
    const day = Number(ev.target.value);
    const label = $('day-value');
    if (label) {
      label.textContent = `${day}日目（${Math.min(5, Math.floor(day / 365) + 1)}年目）`;
    }
  }
  if (ev.target.id !== 'company-name') return;
  companyName = ev.target.value.trim();
  const btn = $('start-btn');
  if (btn) btn.disabled = !companyName;
});

// ----- キーボード操作 -----
document.addEventListener('keydown', (ev) => {
  if (screenMode === 'title' || screenMode === 'intro') return;

  // DEBUG EVENT HOTKEY: remove this block and debugEventPrompt to remove debugging.
  if (ev.code === 'F4') {
    ev.preventDefault();
    debugEventPrompt();
    return;
  }
  if (ev.code === 'Enter' && debugEventSelecting) {
    ev.preventDefault();
    document.querySelector('[data-act="apply-debug-state"]')?.click();
    return;
  }
  const activeTag = document.activeElement?.tagName;
  if (
    activeTag === 'INPUT' ||
    activeTag === 'TEXTAREA' ||
    activeTag === 'SELECT'
  ) {
    return;
  }
  if (ev.code === 'Escape') {
    ev.preventDefault();
    if (debugPreviewMode) {
      debugPreviewMode = false;
      S.over = null;
      delete document.body.dataset.end;
      screenMode = null;
      S.pending = null;
      stage = 1;
      lastResult = null;
      $('screen').classList.add('hidden');
      debugEventSelecting = true;
      render();
      renderModal();
      return;
    }
    if (S && S.employeeFiringArmed !== null) {
      S.employeeFiringArmed = null;
      render();
      return;
    }
    if (debugEventSelecting) {
      debugEventSelecting = false;
      renderModal();
      return;
    }
    if (S?.recruitSelectingJob) {
      S.recruitSelectingJob = false;
      renderModal();
      return;
    }
    if (S?.missionsOpen) {
      S.missionsOpen = false;
      renderModal();
      return;
    }
    if (reportsOpen) {
      reportsOpen = false;
      renderModal();
      return;
    }
    showPage('home');
    return;
  }
  if (S?.recruiting && S.recruitStage === 'confirm') {
    if (ev.code === 'Digit1') {
      ev.preventDefault();
      document.querySelector('[data-act="open-recruit"]')?.click();
      return;
    }
    if (ev.code === 'Digit2') {
      ev.preventDefault();
      document.querySelector('[data-act="finish-recruit"]')?.click();
      return;
    }
  }
  if (S?.pending && stage === 1 && Array.isArray(S.pending.choices)) {
    const choiceIndex = {
      Digit1: 0,
      Digit2: 1,
      Digit3: 2
    }[ev.code];
    if (choiceIndex !== undefined && choiceIndex < S.pending.choices.length) {
      ev.preventDefault();
      onChoice(choiceIndex);
      return;
    }
  }
  if (S?.pending && ev.code === 'Space') {
    if (S.pending.autoConfirm && S.pending.result) {
      ev.preventDefault();
      nextPending();
      return;
    }
    if (stage === 2 && lastResult) {
      ev.preventDefault();
      nextPending();
      return;
    }
    if (stage === 1 && S.pending.choices?.length === 1) {
      ev.preventDefault();
      onChoice(0);
      return;
    }
  }
  if (ev.code === 'Space') {
    ev.preventDefault();
    document.getElementById('play-btn')?.click();
    return;
  }
  if (ev.code === 'KeyM') {   // マップ(街)へ。どの画面からでも、街へ戻る
    ev.preventDefault();
    showPageFromShortcut('town');
    return;
  }
  if (ev.code === 'Digit1') {
    ev.preventDefault();
    showPageFromShortcut('home');
    return;
  }
  if (ev.code === 'Digit2') {
    ev.preventDefault();
    showPageFromShortcut('jobs');
    return;
  }
  if (ev.code === 'Digit3') {
    ev.preventDefault();
    showPageFromShortcut('employees');
    return;
  }
  if (ev.code === 'Digit4') {
    ev.preventDefault();
    showPageFromShortcut('invest-event');
    return;
  }
    if (ev.code === 'KeyS') {
    ev.preventDefault();
    document.getElementById('speed-btn')?.click();
    return;
  }
  if (ev.code === 'KeyR') {
    ev.preventDefault();
    const resetBtn =
      document.querySelector('[data-act="reset"]');
    resetBtn?.click();
    return;
  }
});

// ----- ドット絵アイコン(上のバー・下のメニュー) -----
const PXI_COLORS = { k: '#2e504a', y: '#ffd34a', Y: '#e8a020', w: '#fafffd', W: '#fff7c8', g: '#6dcfb2', b: '#9fd6f5', B: '#4a90d0', G: '#2f9a78', l: '#cbbcf3', s: '#c8d0d0', S: '#8a9a9a', r: '#e0584a', R: '#a03028', p: '#ffb59e', P: '#f08a8a', n: '#c8935a', N: '#7a5230' };
const PXI = {
  bag: ['....kkkk....', '...kyyyyk...', '....kRRk....', '...kkkkkk...', '..kyWyyyyk..', '.kyWyNyyNyYk', 'kyyyyyNNyyYk', 'kyyyNNNNNNYk', 'kyyyyyNNyyYk', 'kyyyNNNNNNYk', '.kYYYYYYYYk.', '..kkkkkkkk..'],
  // 評判のハート（評判のたかさで表情がかわる）
  heartR1: ['............', '..kkk..kkk..', '.kbbbkkbbbk.', 'kbWbbbbbbbbk', 'kbbbbbbbbbbk', 'kbkkkbbkkkbk', 'kbbwbbbbwbbk', '.kbwbkkbwbk.', '..kBbbbbBk..', '...kbbbbk...', '....kbbk....', '.....kk.....'],
  heartR2: ['............', '..kkk..kkk..', '.kpppkkpppk.', 'kpWppppppppk', 'kppppppppppk', 'kppkppppkppk', 'kppppkkppppk', '.kppkppkppk.', '..kppppppk..', '...kppppk...', '....kppk....', '.....kk.....'],
  heartR3: ['............', '..kkk..kkk..', '.krrrkkrrrk.', 'krWrrrrrrrrk', 'krrrrrrrrrrk', 'krrkrrrrkrrk', 'krrrkkkkrrrk', '.krrrrrrrrk.', '..krrrrrrk..', '...krrrrk...', '....krrk....', '.....kk.....'],
  heartR4: ['............', '..kkk..kkk..', '.krrrkkrrrk.', 'krWrrrrrrrrk', 'krrkrrrrkrrk', 'krrkrrrrkrrk', 'kPPrrrrrrPPk', '.krrkrrkrrk.', '..krrkkrrk..', '...krrrrk...', '....krrk....', '.....kk.....'],
  heartR5: ['y....y......', '..kkk..kkk.y', '.krrrkkrrrk.', 'krWrrrrrrrrk', 'krrkrrrrkrrk', 'krkrkrrkrkrk', 'kPPrkkkkrPPk', '.krrkRRkrrk.', '..krrkkrrk..', '.y.krrrrk.y.', '....krrk....', '.....kk.....'],
  heartR6: ['y....y......', '..kkk..kkk.y', '.kyyykkyyyk.', 'kywyyyyyyyyk', 'kyykyyyykyyk', 'kykykyykykyk', 'kPPykkkkyPPk', '.kyykRRkyyk.', '..kyykkyyk..', '.y.kyyyyk.y.', '....kyyk....', '.....kk.....'],
  heartF: ['............', '..kkk..kkk..', '.krrrkkrrrk.', 'krWrrrrrrrrk', 'krrkrrrrkrrk', 'krrkrrrrkrrk', 'kPPrrkkrrPPk', '.krrrrrrrrk.', '..krrrrrrk..', '...krrrrk...', '....krrk....', '.....kk.....'],
  lock: ['...kkkk.....', '..k....k....', '..k....k....', '.kkkkkkkk...', '.kYYYYYYk...', '.kYYkkYYk...', '.kYYkkYYk...', '.kYYYYYYk...', '.kkkkkkkk...', '............', '............', '............'],
  starF: ['.....kk.....', '....kyyk....', '...kyyyyk...', 'kkkkyyyykkkk', 'kyWyyyyyyyyk', '.kyykyykyyk.', '.kyykyykyyk.', '.kypykkypyk.', '.kyyyyyyyyk.', '.kyyyyyyyyk.', '.kyyk..kyyk.', '.kkk....kkk.'],
  people: ['...kkkkkk...', '..kNNNNNNk..', '.kNNNNNNNNk.', '.kNppppppNk.', '.kppppppppk.', '.kppppppppk.', '..kppppppk..', '...kkkkkk...', '.kbbbbbbbbk.', 'kbbbbbbbbbbk', 'kbbbbbbbbbbk', 'kkkkkkkkkkkk'],
  peopleF: ['...kkkkkk...', '..kNNNNNNk..', '.kNNNNNNNNk.', '.kNppppppNk.', '.kpkppppkpk.', '.kpPppppPpk.', '..kppkkppk..', '...kkkkkk...', '.kbbbbbbbbk.', 'kbbbbbbbbbbk', 'kbbbbbbbbbbk', 'kkkkkkkkkkkk'],
  cal: ['..kk....kk..', '.kkkkkkkkkk.', '.kRRRRRRRRk.', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '.kwkwkwkwwk.', '.kwwwwwwwwk.', '.kwkwkwkwwk.', '.kwwwwwwwwk.', '.kwkwwwwrwk.', '.kkkkkkkkkk.', '............'],
  house: ['.....kk.....', '....kRRk....', '...kRRRRk...', '..kRRRRRRk..', '.kRRRRRRRRk.', 'kkkkkkkkkkkk', '.kwwwwwwwwk.', '.kwbbwwnnwk.', '.kwbbwwnnwk.', '.kwwwwwnnwk.', '.kkkkkkkkkk.', '............'],
  clip: ['....kkkk....', '...knnnnk...', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '.kwkkkkkkwk.', '.kwwwwwwwwk.', '.kwkkkkkkwk.', '.kwwwwwwwwk.', '.kwkkkkwwwk.', '.kwwwwwwwwk.', '.kkkkkkkkkk.', '............'],
  clock: ['...kkkkkk...', '..kbbbbbbk..', '.kbwwwwwwbk.', 'kbwwwwkwwwbk', 'kbwwwwkwwwbk', 'kbwwwwkwwwbk', 'kbwwwwkkkwbk', 'kbwwwwwwwwbk', 'kbwwwwwwwwbk', '.kbwwwwwwbk.', '..kbbbbbbk..', '...kkkkkk...'],
  pen: ['.........kk.', '........kppk', '.......kppkk', '......kyyyk.', '.....kyyYk..', '....kyyYk...', '...kyyYk....', '..kyyYk.....', '.knnYk......', '.knnk.......', '.kkk........', '............'],
  pc: ['kkkkkkkkkkkk', 'kBBBBBBBBBBk', 'kBwBBBBBBBBk', 'kBBwBBBBBBBk', 'kBwBBBBBBBBk', 'kBBBBBwwwBBk', 'kBBBBBBBBBBk', 'kkkkkkkkkkkk', '.....kk.....', '....kssk....', '..kkkkkkkk..', '..kSSSSSSk..'],
  bug: ['..k......k..', '...k.kk.k...', '....kggk....', '..kkggggkk..', 'kkkgGggGgkkk', '..kggggggk..', 'kkkgGggGgkkk', '..kggggggk..', 'kkkkggggkkk.', '...kkggkk...', '....kkkk....', '............'],
  shield: ['.kkkkkkkkkk.', 'kllllllllllk', 'kllllllllllk', 'kllllllllwlk', 'klllllllwllk', 'kllwlllwlllk', 'klllwlwllllk', 'kllllwlllllk', '.kllllllllk.', '..kllllllk..', '...kllllk...', '....kkkk....'],
  backup: ['..kkkkkkkk..', '.kbbbbbbbbk.', '.kbbbbbbggk.', '.kkkkkkkkkk.', '.kbbbbbbbbk.', '.kbbbbbbggk.', '.kkkkkkkkkk.', '.kbbbbbbbbk.', '.kbbbbbbggk.', '.kkkkkkkkkk.', '............', '............'],
  qa: ['..kkkkkk....', '.kbwwwwbk...', 'kbwwwwGwbk..', 'kbwwwGGwbk..', 'kbGwGGwwbk..', 'kbwGGwwwbk..', '.kbwwwwbk...', '..kkkkkNk...', '......kNNk..', '.......kNNk.', '........kkk.', '............'],
  contract: ['....kkkk....', '...knnnnk...', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '.kwkkkkkkwk.', '.kwwwwwwwwk.', '.kwkkkkkkwk.', '.kwwwwwwwwk.', '.kwkkwwrrwk.', '.kwwwwwrrwk.', '.kkkkkkkkkk.', '............'],
  train: ['............', '.....kk.....', '...kkllkk...', '.kkllllllkk.', 'kllllllllllk', '.kkllllllkk.', '...kllllk..y', '...kllllk..y', '....kkkk...y', '...........y', '............', '............'],
  up: ['............', '.....kk.....', '....kggk....', '...kggggk...', '..kggggggk..', '.kkkkggkkkk.', '....kggk....', '....kggk....', '....kggk....', '....kkkk....', '............', '............'],
  chart: ['............', '............', '.........kkk', '.........kgk', '.........kgk', '.....kkk.kgk', '.....kgk.kgk', '.kkk.kgk.kgk', '.kgk.kgk.kgk', '.kgk.kgk.kgk', '.kgk.kgk.kgk', 'kkkkkkkkkkkk']
};
function pxiSvg(name, size) {
  let r = '';
  PXI[name].forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch !== '.') r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${PXI_COLORS[ch]}"/>`;
  }));
  return `<svg class="px-ico" width="　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　０．．．．．．．．．．．．０００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００００0000000000000000000000000000000000000000000000000000000000000000000000　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　　${size}" height="${size}" viewBox="0 0 12 12" aria-hidden="true">${r}</svg>`;
}
function fillPxIcons() {
  document.querySelectorAll('[data-pxi]').forEach((el) => {
    el.innerHTML = pxiSvg(el.dataset.pxi, Number(el.dataset.size) || 28);
  });
}

// ----- 起動 -----
fillPxIcons();
initializeGame();
