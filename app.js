'use strict';

/* ============================================================
   轻记 · 应用逻辑
   纯原生 JavaScript，无第三方依赖，数据保存在本机 localStorage
   ============================================================ */

/* ==================== 基础工具 ==================== */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const STORAGE_KEY = 'qingji.data.v1';
const CURRENT_YEAR = new Date().getFullYear();

function dateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDate(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function todayKey() {
  return dateKey(new Date());
}

function addDays(key, n) {
  const d = parseDate(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

function isToday(key) {
  return key === todayKey();
}

function fmtCN(key) {
  const d = parseDate(key);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function fmtDateLabel(key) {
  const d = parseDate(key);
  const y = d.getFullYear();
  const prefix = y === CURRENT_YEAR ? '' : `${y}年`;
  return `${prefix}${d.getMonth() + 1}月${d.getDate()}日`;
}

function weekdayCN(key) {
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][parseDate(key).getDay()];
}

function fmtShort(key) {
  const d = parseDate(key);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function round1(n) {
  const v = Number(n);
  return Number.isFinite(v) ? Math.round(v * 10) / 10 : 0;
}

function fmt1(n) {
  const v = Number(n);
  return Number.isFinite(v) ? round1(v).toFixed(1) : '—';
}

function fmtInt(n) {
  const v = Number(n);
  return Number.isFinite(v) ? Math.round(v).toLocaleString('zh-CN') : '—';
}

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function icon(name, cls = '') {
  return `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function signed(n, digits = 1) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  const sign = v > 0 ? '+' : v < 0 ? '−' : '±';
  return sign + Math.abs(v).toFixed(digits);
}

/* ==================== 数据存储 ==================== */

function emptyDB() {
  return {
    profile: null,
    weights: [],
    measurements: [],
    customFoods: [],
    log: {},
    meta: { createdAt: Date.now() }
  };
}

function normalizeDB(raw) {
  const data = Object.assign(emptyDB(), raw || {});
  data.weights = Array.isArray(data.weights) ? data.weights : [];
  data.measurements = Array.isArray(data.measurements) ? data.measurements : [];
  data.customFoods = Array.isArray(data.customFoods) ? data.customFoods : [];
  data.log = data.log && typeof data.log === 'object' ? data.log : {};
  data.meta = data.meta && typeof data.meta === 'object' ? data.meta : { createdAt: Date.now() };

  data.weights.forEach(w => {
    if (!w.id) w.id = uid();
    w.weight = Number(w.weight) || 0;
  });
  data.measurements.forEach(m => {
    if (!m.id) m.id = uid();
  });
  Object.values(data.log).forEach(day => {
    if (!day) return;
    day.meals = day.meals || {};
    MEALS.forEach(m => {
      if (!Array.isArray(day.meals[m.key])) day.meals[m.key] = [];
      day.meals[m.key].forEach(e => { if (!e.id) e.id = uid(); });
    });
    day.exercises = Array.isArray(day.exercises) ? day.exercises : [];
    day.exercises.forEach(e => { if (!e.id) e.id = uid(); });
  });

  if (data.profile) {
    const p = data.profile;
    p.activity = p.activity || 'light';
    p.pace = Number.isFinite(Number(p.pace)) ? Number(p.pace) : 0.5;
    p.macroSplit = p.macroSplit || { p: 30, c: 40, f: 30 };
    p.goalWater = Number(p.goalWater) || 2000;
    p.goalSleep = Number(p.goalSleep) || 7.5;
    p.goalSteps = Number(p.goalSteps) || 8000;
    if (!p.birthYear && p.age) p.birthYear = CURRENT_YEAR - Number(p.age);
    if (!p.initialWeight) {
      const sorted = [...data.weights].sort((a, b) => String(a.date).localeCompare(String(b.date)));
      p.initialWeight = sorted.length ? sorted[0].weight : Number(p.targetWeight) || 0;
    }
  }
  return data;
}

function loadDB() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyDB();
    return normalizeDB(JSON.parse(raw));
  } catch (err) {
    console.warn('读取本地数据失败', err);
    return emptyDB();
  }
}

let db = loadDB();
let ui = {
  view: 'today',
  date: todayKey(),
  weightRange: 30,
  food: null,
  exercise: null
};

function saveDB() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (err) {
    console.warn('保存失败', err);
    toast('保存失败，请检查浏览器存储权限');
  }
}

/* ==================== 日常记录读取 ==================== */

function getDay(date, create = false) {
  if (!db.log[date] && create) {
    db.log[date] = {
      meals: { breakfast: [], lunch: [], dinner: [], snack: [] },
      exercises: [],
      water: 0,
      sleep: null,
      sleepQuality: null,
      steps: null,
      mood: null,
      note: ''
    };
  }
  const day = db.log[date];
  if (day) {
    day.meals = day.meals || { breakfast: [], lunch: [], dinner: [], snack: [] };
    MEALS.forEach(m => { if (!Array.isArray(day.meals[m.key])) day.meals[m.key] = []; });
    day.exercises = Array.isArray(day.exercises) ? day.exercises : [];
  }
  return day || null;
}

function dayTotals(date) {
  const total = { kcal: 0, p: 0, c: 0, f: 0, burned: 0, items: 0, exercises: 0 };
  const day = getDay(date);
  if (!day) return total;
  MEALS.forEach(m => {
    (day.meals[m.key] || []).forEach(e => {
      total.kcal += Number(e.kcal) || 0;
      total.p += Number(e.p) || 0;
      total.c += Number(e.c) || 0;
      total.f += Number(e.f) || 0;
      total.items += 1;
    });
  });
  (day.exercises || []).forEach(e => {
    total.burned += Number(e.kcal) || 0;
    total.exercises += 1;
  });
  return total;
}

function dayHasContent(date) {
  if (db.weights.some(w => w.date === date)) return true;
  if (db.measurements.some(m => m.date === date)) return true;
  const day = getDay(date);
  if (!day) return false;
  if (day.water > 0 || day.sleep != null || day.steps != null || day.note || day.mood) return true;
  if ((day.exercises || []).length) return true;
  return MEALS.some(m => (day.meals[m.key] || []).length > 0);
}

function calcStreak() {
  let key = todayKey();
  if (!dayHasContent(key)) key = addDays(key, -1);
  let n = 0;
  while (dayHasContent(key) && n < 3660) {
    n += 1;
    key = addDays(key, -1);
  }
  return n;
}

/* ==================== 身体与营养计算 ==================== */

function ageOf(p = db.profile) {
  if (!p) return 30;
  if (p.birthYear) return Math.max(10, CURRENT_YEAR - Number(p.birthYear));
  return Number(p.age) || 30;
}

function activityOf(p = db.profile) {
  return ACTIVITIES.find(a => a.id === (p && p.activity)) || ACTIVITIES[1];
}

function latestWeightsAsc() {
  return [...db.weights]
    .filter(w => w.date <= todayKey())
    .sort((a, b) => a.date.localeCompare(b.date));
}

function latestWeightEntry() {
  const list = latestWeightsAsc();
  return list.length ? list[list.length - 1] : null;
}

function latestWeight() {
  const entry = latestWeightEntry();
  if (entry) return Number(entry.weight) || 0;
  return Number(db.profile && db.profile.initialWeight) || 0;
}

function weightEntryOn(date) {
  return db.weights.find(w => w.date === date) || null;
}

function weightAt(date) {
  const list = [...db.weights]
    .filter(w => w.date <= date)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (list.length) return Number(list[list.length - 1].weight) || 0;
  return Number(db.profile && db.profile.initialWeight) || 0;
}

function calcBMR(p = db.profile, weight = latestWeight()) {
  if (!p || !p.height) return 0;
  const base = 10 * Number(weight) + 6.25 * Number(p.height) - 5 * ageOf(p);
  return base + (p.sex === 'male' ? 5 : -161);
}

function calcTDEE(p = db.profile, weight = latestWeight()) {
  const bmr = calcBMR(p, weight);
  return bmr > 0 ? bmr * activityOf(p).factor : 0;
}

function goalCalories(p = db.profile, weight = latestWeight()) {
  if (!p) return 0;
  const tdee = calcTDEE(p, weight);
  if (!tdee) return 0;
  const deficit = (Number(p.pace) || 0) * 7700 / 7;
  const minimum = p.sex === 'male' ? 1500 : 1200;
  return Math.round(Math.max(Math.min(tdee - deficit, tdee), Math.min(minimum, tdee)));
}

function macroTargets(p = db.profile) {
  if (!p) return { p: 0, c: 0, f: 0 };
  const calories = goalCalories(p);
  const split = p.macroSplit || { p: 30, c: 40, f: 30 };
  return {
    p: Math.round(calories * split.p / 100 / 4),
    c: Math.round(calories * split.c / 100 / 4),
    f: Math.round(calories * split.f / 100 / 9)
  };
}

function bmiInfo(weight = latestWeight(), p = db.profile) {
  if (!p || !p.height || !weight) return null;
  const h = Number(p.height) / 100;
  const bmi = weight / (h * h);
  let label = '正常';
  let cls = 'ok';
  if (bmi < 18.5) { label = '偏瘦'; cls = 'low'; }
  else if (bmi < 24) { label = '正常'; cls = 'ok'; }
  else if (bmi < 28) { label = '超重'; cls = 'high'; }
  else { label = '肥胖'; cls = 'high'; }
  return { value: bmi, label, cls };
}

function bodyFatEstimate() {
  const info = bmiInfo();
  if (!info || !db.profile) return null;
  const sex = db.profile.sex === 'male' ? 1 : 0;
  const bf = 1.2 * info.value + 0.23 * ageOf() - 10.8 * sex - 5.4;
  return clamp(bf, 3, 60);
}

function latestCompEntry() {
  const list = db.weights
    .filter(w => w.bodyFat != null || w.muscle != null || w.water != null || w.visceral != null)
    .sort((a, b) => a.date.localeCompare(b.date));
  return list.length ? list[list.length - 1] : null;
}

function projectedGoalDate() {
  const p = db.profile;
  if (!p || !p.pace || p.targetWeight == null) return null;
  const diff = latestWeight() - Number(p.targetWeight);
  if (diff <= 0) return null;
  const days = Math.round(diff / Number(p.pace) * 7);
  if (!(days > 0)) return null;
  return addDays(todayKey(), days);
}

function exerciseBurn(typeId, minutes, weight) {
  const item = EXERCISES.find(x => x.id === typeId) || EXERCISES[EXERCISES.length - 1];
  const w = Number(weight) || 60;
  const mins = Number(minutes) || 0;
  return Math.max(1, Math.round(item.met * 3.5 * w / 200 * mins));
}

function macroSums7() {
  const sums = { p: 0, c: 0, f: 0 };
  for (let i = 0; i < 7; i += 1) {
    const t = dayTotals(addDays(todayKey(), -i));
    sums.p += t.p;
    sums.c += t.c;
    sums.f += t.f;
  }
  return sums;
}

function weekStats() {
  const keys = [];
  for (let i = 6; i >= 0; i -= 1) keys.push(addDays(todayKey(), -i));
  const s = {
    intakeSum: 0, intakeDays: 0,
    burnSum: 0, burnDays: 0,
    waterSum: 0, waterDays: 0,
    sleepSum: 0, sleepDays: 0,
    stepsSum: 0, stepsDays: 0,
    logDays: 0,
    weightChange: null
  };
  const weightEntries = [];
  keys.forEach(k => {
    const t = dayTotals(k);
    if (t.items > 0) { s.intakeSum += t.kcal; s.intakeDays += 1; }
    if (t.burned > 0) { s.burnSum += t.burned; s.burnDays += 1; }
    const day = getDay(k);
    if (day) {
      if (day.water > 0) { s.waterSum += day.water; s.waterDays += 1; }
      if (day.sleep != null) { s.sleepSum += Number(day.sleep); s.sleepDays += 1; }
      if (day.steps != null) { s.stepsSum += Number(day.steps); s.stepsDays += 1; }
    }
    if (dayHasContent(k)) s.logDays += 1;
    const w = weightEntryOn(k);
    if (w) weightEntries.push(w);
  });
  weightEntries.sort((a, b) => a.date.localeCompare(b.date));
  if (weightEntries.length >= 2) {
    s.weightChange = weightEntries[weightEntries.length - 1].weight - weightEntries[0].weight;
  }
  return s;
}

/* ==================== 通用 UI ==================== */

let lastFocused = null;

function toast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('show'), 2400);
}

function openModal(html, opts = {}) {
  const root = $('#modal-root');
  lastFocused = document.activeElement;
  root.innerHTML = `<div class="modal-backdrop"><div class="modal ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  document.body.classList.add('modal-open');
}

function closeModal() {
  const root = $('#modal-root');
  if (!root || !root.innerHTML) return;
  root.innerHTML = '';
  document.body.classList.remove('modal-open');
  ui.food = null;
  ui.exercise = null;
  if (lastFocused && typeof lastFocused.focus === 'function') {
    try { lastFocused.focus(); } catch (err) { /* ignore */ }
  }
}

function setView(view) {
  ui.view = view;
  renderAll();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function setDate(key) {
  const value = key > todayKey() ? todayKey() : key;
  if (!value) return;
  ui.date = value;
  renderAll();
}

/* ==================== 渲染：今日 ==================== */

function renderAll() {
  const hasProfile = !!db.profile;
  const overlay = $('#onboarding');
  if (overlay) {
    overlay.classList.toggle('hidden', hasProfile);
    if (!hasProfile) {
      populateOnboarding();
      updateOnboardPreview();
    }
  }

  $$('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === ui.view);
  });
  $$('.view').forEach(view => view.classList.add('hidden'));
  const current = $(`#view-${ui.view}`);
  if (current) current.classList.remove('hidden');

  if (!hasProfile) return;

  renderToday();
  renderWeight();
  renderTrends();
  renderSettings();
}

function renderToday() {
  if (!db.profile) return;
  const date = ui.date;
  const isT = isToday(date);
  const label = fmtCN(date);

  $('#today-title').textContent = isT ? '今天' : label;
  $('#today-sub').textContent = isT ? `${label} · ${weekdayCN(date)}` : `${weekdayCN(date)} · 历史记录`;
  $('#date-btn').textContent = label;

  const nextBtn = $('#next-day-btn');
  if (nextBtn) nextBtn.disabled = isT;
  const backBtn = $('#back-today-btn');
  if (backBtn) backBtn.classList.toggle('hidden', isT);

  const streak = calcStreak();
  const pill = $('#streak-pill');
  if (pill) pill.innerHTML = `${icon('flame')}<span>连续 <b>${streak}</b> 天</span>`;

  renderCalorieCard(date);
  renderMetricsCard(date);
  renderMealsCard(date);
  renderExerciseCard(date);
  renderNoteCard(date);
}

function renderCalorieCard(date) {
  const el = $('#calorie-card');
  if (!el) return;
  const totals = dayTotals(date);
  const budget = goalCalories();
  const targets = macroTargets();
  const circumference = 2 * Math.PI * 76;
  const ratio = budget > 0 ? totals.kcal / budget : 0;
  const over = totals.kcal > budget;
  const dash = Math.min(ratio, 1) * circumference;
  const remaining = Math.round(budget - totals.kcal);

  const macros = [
    { label: '蛋白质', color: 'var(--macro-p)', value: totals.p, goal: targets.p },
    { label: '碳水', color: 'var(--macro-c)', value: totals.c, goal: targets.c },
    { label: '脂肪', color: 'var(--macro-f)', value: totals.f, goal: targets.f }
  ];

  el.innerHTML = `
    <div class="card-head">
      <div><h2>热量</h2><p class="card-sub">每日预算 ${fmtInt(budget)} kcal</p></div>
      <span class="tag ${over ? 'tag-danger' : 'tag-accent'}">${over ? '超出预算' : '预算内'}</span>
    </div>
    <div class="calorie-main">
      <div class="ring-wrap">
        <svg viewBox="0 0 180 180" class="ring" role="img" aria-label="热量进度">
          <circle class="ring-track" cx="90" cy="90" r="76"></circle>
          <circle class="ring-progress ${over ? 'over' : ''}" cx="90" cy="90" r="76"
            stroke-dasharray="${dash.toFixed(1)} ${(circumference - dash).toFixed(1)}" opacity="${dash < 0.5 ? 0 : 1}"></circle>
        </svg>
        <div class="ring-center">
          <span class="ring-num">${Math.abs(remaining)}</span>
          <span class="ring-label">${over ? '超出千卡' : '剩余千卡'}</span>
        </div>
      </div>
      <div class="calorie-side">
        <div class="cal-row"><span>已摄入</span><b>${fmtInt(totals.kcal)} kcal</b></div>
        <div class="cal-row"><span>运动消耗</span><b>${fmtInt(totals.burned)} kcal</b></div>
        <div class="cal-row"><span>每日目标</span><b>${fmtInt(budget)} kcal</b></div>
        <p class="cal-hint">${calorieHint(totals, budget, remaining)}</p>
      </div>
    </div>
    <div class="divider"></div>
    <div class="macro-list">
      ${macros.map(macroHTML).join('')}
    </div>
  `;
}

function calorieHint(totals, budget, remaining) {
  if (!budget) return '先完善个人资料，才能计算每日预算。';
  if (totals.items === 0) return '记录今天吃下的食物，热量会自动汇总。';
  if (totals.kcal > budget) return `今天超出预算约 ${Math.abs(remaining)} kcal。不必焦虑，明天继续就好。`;
  return `还可以摄入约 ${remaining} kcal，注意蛋白质摄入。`;
}

function macroHTML(m) {
  const pct = m.goal > 0 ? clamp(m.value / m.goal * 100, 0, 100) : 0;
  return `
    <div class="macro">
      <div class="macro-head"><span>${m.label}</span><b>${Math.round(m.value)} / ${m.goal} g</b></div>
      <div class="macro-track"><div class="macro-fill" style="width:${pct.toFixed(1)}%;background:${m.color}"></div></div>
    </div>
  `;
}

function renderMetricsCard(date) {
  const el = $('#metrics-card');
  if (!el) return;
  const p = db.profile;
  const day = getDay(date);
  const entry = weightEntryOn(date);
  const weight = weightAt(date);
  const water = Number(day && day.water) || 0;
  const waterPct = p.goalWater ? clamp(water / p.goalWater * 100, 0, 100) : 0;
  const sleep = day && day.sleep != null ? Number(day.sleep) : null;
  const quality = day && day.sleepQuality ? (SLEEP_QUALITY.find(q => q.value === Number(day.sleepQuality)) || {}).label : '';
  const steps = day && day.steps != null ? Number(day.steps) : null;

  el.innerHTML = `
    <div class="card-head"><div><h2>身体与生活</h2><p class="card-sub">${isToday(date) ? '今天的记录' : '这一天的记录'}</p></div></div>
    <div class="metric-list">
      <div class="metric-row" data-action="open-weight">
        <div class="metric-icon">${icon('scale')}</div>
        <div class="metric-main">
          <div class="metric-label">体重</div>
          <div class="metric-value">${weight ? fmt1(weight) : '—'} <span>kg</span></div>
        </div>
        <span class="metric-action">${entry ? '更新' : '记录'}</span>
      </div>
      <div class="metric-row" data-action="open-metric" data-metric="water">
        <div class="metric-icon water">${icon('drop')}</div>
        <div class="metric-main">
          <div class="metric-label">饮水</div>
          <div class="metric-value">${fmtInt(water)} <span>/ ${fmtInt(p.goalWater)} ml</span></div>
          <div class="mini-track"><div class="mini-fill" style="width:${waterPct.toFixed(1)}%"></div></div>
        </div>
        <button class="btn-sm" data-action="add-water" data-ml="250">+250</button>
      </div>
      <div class="metric-row" data-action="open-metric" data-metric="sleep">
        <div class="metric-icon sleep">${icon('moon')}</div>
        <div class="metric-main">
          <div class="metric-label">睡眠</div>
          <div class="metric-value">${sleep != null ? fmt1(sleep) : '—'} <span>${sleep != null ? '小时' : '未记录'}</span></div>
          ${quality ? `<div class="metric-note">${quality}</div>` : ''}
        </div>
        <span class="metric-action">${sleep != null ? '编辑' : '记录'}</span>
      </div>
      <div class="metric-row" data-action="open-metric" data-metric="steps">
        <div class="metric-icon steps">${icon('activity')}</div>
        <div class="metric-main">
          <div class="metric-label">步数</div>
          <div class="metric-value">${steps != null ? fmtInt(steps) : '—'} <span>${steps != null ? `/ ${fmtInt(p.goalSteps)} 步` : '未记录'}</span></div>
        </div>
        <span class="metric-action">${steps != null ? '编辑' : '记录'}</span>
      </div>
    </div>
  `;
}

function renderMealsCard(date) {
  const el = $('#meals-card');
  if (!el) return;
  const day = getDay(date);
  const totals = dayTotals(date);

  el.innerHTML = `
    <div class="card-head"><div><h2>饮食</h2><p class="card-sub">${totals.items ? `${totals.items} 项 · ${fmtInt(totals.kcal)} kcal` : '还没有记录'}</p></div></div>
    <div class="meal-list">
      ${MEALS.map(m => {
        const entries = (day && day.meals[m.key]) || [];
        const kcal = entries.reduce((sum, e) => sum + (Number(e.kcal) || 0), 0);
        return `
          <div class="meal">
            <div class="meal-head">
              <div class="meal-title">
                <span class="meal-name">${m.label}</span>
                <span class="meal-sum">${kcal ? `${fmtInt(kcal)} kcal` : ''}</span>
              </div>
              <button class="btn-sm" data-action="open-food" data-meal="${m.key}">＋ 添加</button>
            </div>
            ${entries.length ? `<div class="meal-entries">${entries.map(e => `
              <div class="entry">
                <div class="entry-main">
                  <span class="entry-name">${esc(e.name)}</span>
                  <span class="entry-meta">${e.grams ? `${e.grams} g · ` : ''}蛋白 ${round1(e.p)} g</span>
                </div>
                <div class="entry-right">
                  <span class="entry-kcal">${fmtInt(e.kcal)} kcal</span>
                  <button class="entry-del" data-action="del-food" data-meal="${m.key}" data-id="${e.id}" aria-label="删除">${icon('close')}</button>
                </div>
              </div>`).join('')}</div>` : '<p class="empty-line">还没有记录 · 点击右上角添加</p>'}
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderExerciseCard(date) {
  const el = $('#exercise-card');
  if (!el) return;
  const day = getDay(date);
  const list = (day && day.exercises) || [];
  const burned = dayTotals(date).burned;

  el.innerHTML = `
    <div class="card-head">
      <div><h2>运动</h2><p class="card-sub">${list.length ? `${list.length} 项` : '散步也算运动'}</p></div>
      <button class="btn-sm" data-action="open-exercise">＋ 记录</button>
    </div>
    ${list.length ? `<div class="exercise-list">${list.map(x => `
      <div class="exercise-item">
        <div class="exercise-main">
          <span class="exercise-name">${esc(x.name)}</span>
          <span class="exercise-meta">${x.minutes} 分钟</span>
        </div>
        <div class="entry-right">
          <span class="entry-kcal">${fmtInt(x.kcal)} kcal</span>
          <button class="entry-del" data-action="del-exercise" data-id="${x.id}" aria-label="删除">${icon('close')}</button>
        </div>
      </div>`).join('')}</div>` : '<p class="empty-line">今天还没有运动记录</p>'}
    <div class="card-foot"><span>运动消耗</span><b>${fmtInt(burned)} kcal</b></div>
  `;
}

function renderNoteCard(date) {
  const el = $('#note-card');
  if (!el) return;
  const day = getDay(date);
  el.innerHTML = `
    <div class="card-head"><div><h2>状态</h2></div><span class="auto-label">自动保存</span></div>
    <div class="mood-row">
      ${MOODS.map(m => `<button class="mood-chip ${day && day.mood === m.id ? 'active' : ''}" data-action="set-mood" data-mood="${m.id}">${m.label}</button>`).join('')}
    </div>
    <textarea id="day-note" name="note" class="note-input" aria-label="今日备注" placeholder="今天感觉怎么样？有什么想记下的…">${esc(day && day.note ? day.note : '')}</textarea>
  `;
}

/* ==================== 渲染：体重 ==================== */

function renderWeight() {
  if (!db.profile) return;
  renderWeightMain();
  renderBioCard();
  renderMeasureCard();
  renderWeightHistory();
}

function renderWeightMain() {
  const el = $('#weight-main-card');
  if (!el) return;
  const entries = [...db.weights].sort((a, b) => a.date.localeCompare(b.date));
  const latest = latestWeightEntry();
  const current = latest ? Number(latest.weight) : Number(db.profile.initialWeight) || 0;
  const initial = Number(db.profile.initialWeight) || (entries.length ? entries[0].weight : current);
  const change = current - initial;
  const weekKeys = [];
  for (let i = 6; i >= 0; i -= 1) weekKeys.push(addDays(todayKey(), -i));
  const weekEntries = entries.filter(e => weekKeys.includes(e.date));
  const avg7 = weekEntries.length ? weekEntries.reduce((s, e) => s + Number(e.weight), 0) / weekEntries.length : current;
  const target = db.profile.targetWeight != null ? Number(db.profile.targetWeight) : null;
  const toGoal = target != null ? current - target : null;

  el.innerHTML = `
    <div class="card-head">
      <div><h2>体重趋势</h2><p class="card-sub">晨起空腹测量更有可比性</p></div>
      <div class="seg">
        ${[{ v: 30, l: '30 天' }, { v: 90, l: '90 天' }, { v: 0, l: '全部' }].map(r =>
          `<button class="${ui.weightRange === r.v ? 'active' : ''}" data-action="weight-range" data-range="${r.v}">${r.l}</button>`
        ).join('')}
      </div>
    </div>
    <div class="stat-strip">
      <div class="stat">
        <div class="stat-label">当前体重</div>
        <div class="stat-value">${fmt1(current)}<small> kg</small></div>
        <div class="stat-note">${latest ? fmtCN(latest.date) : '暂无记录'}</div>
      </div>
      <div class="stat">
        <div class="stat-label">较初始</div>
        <div class="stat-value ${change < 0 ? 'down' : change > 0 ? 'up' : ''}">${change === 0 ? '0.0' : signed(change)}<small> kg</small></div>
        <div class="stat-note">初始 ${fmt1(initial)} kg</div>
      </div>
      <div class="stat">
        <div class="stat-label">近 7 天均值</div>
        <div class="stat-value">${fmt1(avg7)}<small> kg</small></div>
        <div class="stat-note">${weekEntries.length} 条记录</div>
      </div>
      <div class="stat">
        <div class="stat-label">距目标</div>
        <div class="stat-value">${toGoal == null ? '—' : toGoal <= 0 ? '已达成' : fmt1(toGoal)}${toGoal != null && toGoal > 0 ? '<small> kg</small>' : ''}</div>
        <div class="stat-note">${target != null ? `目标 ${fmt1(target)} kg` : '未设置目标'}</div>
      </div>
    </div>
    <div class="chart-box" id="weight-chart"></div>
  `;
  renderWeightChart($('#weight-chart'));
}

function bioItem(label, value, unit = '', tag = '') {
  return `<div class="bio-item">
    <div class="bio-label">${label}</div>
    <div class="bio-value">${value}${unit ? `<small>${unit}</small>` : ''}${tag ? `<span class="bio-tag">${tag}</span>` : ''}</div>
  </div>`;
}

function renderBioCard() {
  const el = $('#bio-card');
  if (!el) return;
  const comp = latestCompEntry();
  const bmi = bmiInfo();
  const estimate = bodyFatEstimate();
  const bodyFat = comp && comp.bodyFat != null ? Number(comp.bodyFat) : (estimate != null ? round1(estimate) : null);
  const bodyFatTag = comp && comp.bodyFat != null ? '' : (estimate != null ? '参考' : '');

  el.innerHTML = `
    <div class="card-head">
      <div><h2>身体数据</h2><p class="card-sub">${comp ? `来自 ${fmtCN(comp.date)} 的记录` : '记录体重时可补充'}</p></div>
      <button class="btn-sm" data-action="open-weight">记录</button>
    </div>
    <div class="bio-grid">
      ${bioItem('BMI', bmi ? bmi.value.toFixed(1) : '—', '', bmi ? bmi.label : '')}
      ${bioItem('体脂率', bodyFat != null ? fmt1(bodyFat) : '—', '%', bodyFatTag)}
      ${bioItem('肌肉量', comp && comp.muscle != null ? fmt1(comp.muscle) : '—', 'kg')}
      ${bioItem('体水分', comp && comp.water != null ? fmt1(comp.water) : '—', '%')}
      ${bioItem('内脏脂肪', comp && comp.visceral != null ? String(comp.visceral) : '—', '级')}
      ${bioItem('基础代谢', fmtInt(calcBMR()), 'kcal')}
    </div>
    ${!comp ? '<p class="measure-note">体脂率为 BMI 与年龄的估算值，添加体脂、肌肉量等数据会更准确。</p>' : ''}
  `;
}

function renderMeasureCard() {
  const el = $('#measure-card');
  if (!el) return;
  const list = [...db.measurements].sort((a, b) => a.date.localeCompare(b.date));
  const latest = list[list.length - 1];
  const prev = list[list.length - 2];
  let body = '';

  if (latest) {
    const items = MEASURE_FIELDS.filter(f => latest[f.key] != null).map(f => {
      const delta = prev && prev[f.key] != null ? Number(latest[f.key]) - Number(prev[f.key]) : null;
      return `<div class="bio-item">
        <div class="bio-label">${f.label}</div>
        <div class="bio-value">${fmt1(latest[f.key])}<small>cm</small>${delta != null && Math.abs(delta) >= 0.05 ? `<span class="delta ${delta < 0 ? 'good' : ''}">${signed(delta)}</span>` : ''}</div>
      </div>`;
    }).join('');
    const whr = latest.waist != null && latest.hip != null && Number(latest.hip) > 0
      ? `腰臀比 ${(Number(latest.waist) / Number(latest.hip)).toFixed(2)}`
      : '';
    body = `<div class="bio-grid">${items}</div>${whr ? `<p class="measure-note">${whr} · 参考范围：男性 &lt; 0.9，女性 &lt; 0.85</p>` : ''}
      <div class="mhistory">
        ${list.slice(-3).reverse().map(m => `
          <div class="mhistory-row">
            <span>${fmtDateLabel(m.date)}</span>
            <span>${m.waist != null ? `腰 ${fmt1(m.waist)}` : ''}${m.waist != null && m.hip != null ? ' · ' : ''}${m.hip != null ? `臀 ${fmt1(m.hip)}` : ''}${m.waist == null && m.hip == null ? '围度记录' : ''}</span>
            <button class="entry-del" data-action="del-measure" data-date="${m.date}" aria-label="删除">${icon('close')}</button>
          </div>`).join('')}
      </div>`;
  } else {
    body = '<div class="empty"><b>还没有围度记录</b>腰围、臀围等数据能更全面地反映身体变化</div>';
  }

  el.innerHTML = `
    <div class="card-head">
      <div><h2>围度</h2><p class="card-sub">${latest ? `${fmtCN(latest.date)} 记录` : '可选记录'}</p></div>
      <button class="btn-sm" data-action="open-measure">记录</button>
    </div>
    ${body}
  `;
}

function renderWeightHistory() {
  const el = $('#weight-history-card');
  if (!el) return;
  const entries = [...db.weights].sort((a, b) => a.date.localeCompare(b.date));
  let body = '';

  if (!entries.length) {
    body = '<div class="empty"><b>还没有体重记录</b>从今天开始，记录第一笔体重</div>';
  } else {
    const withChange = entries.map((e, i) => ({
      ...e,
      change: i > 0 ? Number(e.weight) - Number(entries[i - 1].weight) : null
    }));
    const rows = withChange.slice(-15).reverse();
    body = `<div class="table-wrap"><table>
      <thead><tr><th>日期</th><th>体重</th><th>变化</th><th>体脂率</th><th>备注</th><th></th></tr></thead>
      <tbody>
        ${rows.map(r => `
          <tr>
            <td>${fmtDateLabel(r.date)}</td>
            <td class="num">${fmt1(r.weight)} kg</td>
            <td class="${r.change != null && r.change < 0 ? 'cell-down' : r.change != null && r.change > 0 ? 'cell-up' : ''}">${r.change != null ? `${signed(r.change)} kg` : '—'}</td>
            <td>${r.bodyFat != null ? `${fmt1(r.bodyFat)}%` : '—'}</td>
            <td class="note-cell">${esc(r.note || '—')}</td>
            <td><button class="entry-del" data-action="del-weight" data-date="${r.date}" aria-label="删除">${icon('trash')}</button></td>
          </tr>`).join('')}
      </tbody>
    </table></div>`;
  }

  el.innerHTML = `
    <div class="card-head">
      <div><h2>体重历史</h2><p class="card-sub">共 ${entries.length} 条</p></div>
      <button class="btn-sm" data-action="open-weight">＋ 记录</button>
    </div>
    ${body}
  `;
}

/* ==================== 图表 ==================== */

const CHART = {
  accent: '#2E6B4F',
  danger: '#B4553B',
  line: '#EDEDE7',
  text: '#8C8C85',
  ink: '#1A1A18',
  amber: '#C08A3E',
  track: '#F1F1EC'
};

function chartDims() {
  const narrow = window.innerWidth <= 820;
  if (narrow) {
    return { W: 440, H: 250, pl: 44, pr: 14, pt: 16, pb: 28, font: 14, labelStep: 3 };
  }
  return { W: 820, H: 280, pl: 46, pr: 20, pt: 18, pb: 32, font: 10.5, labelStep: 2 };
}

function renderWeightChart(el) {
  if (!el) return;
  const today = todayKey();
  const all = [...db.weights]
    .filter(w => w.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const range = Number(ui.weightRange) || 0;
  let start;
  if (range === 0) {
    start = all.length ? all[0].date : addDays(today, -29);
    if (start > addDays(today, -6)) start = addDays(today, -6);
  } else {
    start = addDays(today, -(range - 1));
  }
  const data = all.filter(w => w.date >= start);
  const target = db.profile && db.profile.targetWeight != null ? Number(db.profile.targetWeight) : null;

  if (!data.length) {
    el.innerHTML = `<div class="chart-empty"><b>暂无可视数据</b><span>${range === 0 ? '' : '所选时间范围内没有体重记录 · '}点击“记录体重”开始</span></div>`;
    return;
  }

  const dims = chartDims();
  const W = dims.W;
  const H = dims.H;
  const pl = dims.pl;
  const pr = dims.pr;
  const pt = dims.pt;
  const pb = dims.pb;
  const chartFont = dims.font;
  const startD = parseDate(start);
  const endD = parseDate(today);
  const spanDays = Math.max(1, Math.round((endD - startD) / 86400000));
  const X = key => pl + ((parseDate(key) - startD) / 86400000) / spanDays * (W - pl - pr);

  const values = data.map(d => Number(d.weight));
  if (target != null) values.push(target);
  let yMin = Math.min(...values);
  let yMax = Math.max(...values);
  const valueSpan = Math.max(1, yMax - yMin);
  yMin -= valueSpan * 0.18;
  yMax += valueSpan * 0.18;
  const Y = v => pt + (1 - (v - yMin) / (yMax - yMin)) * (H - pt - pb);

  let grid = '';
  for (let i = 0; i <= 4; i += 1) {
    const v = yMin + (yMax - yMin) * i / 4;
    const y = Y(v);
    grid += `<line x1="${pl}" y1="${y.toFixed(1)}" x2="${W - pr}" y2="${y.toFixed(1)}" stroke="${CHART.line}" stroke-width="1"/>`;
    grid += `<text x="${pl - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${CHART.text}" font-size="${chartFont}">${v.toFixed(1)}</text>`;
  }

  let xLabels = '';
  const seen = new Set();
  const xLabelCount = window.innerWidth <= 820 ? 3 : 4;
  for (let i = 0; i < xLabelCount; i += 1) {
    const offset = Math.round(spanDays * i / (xLabelCount - 1));
    const key = addDays(start, offset);
    if (seen.has(key)) continue;
    seen.add(key);
    const x = pl + offset / spanDays * (W - pl - pr);
    const anchor = i === 0 ? 'start' : i === xLabelCount - 1 ? 'end' : 'middle';
    xLabels += `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="${anchor}" fill="${CHART.text}" font-size="${chartFont}">${fmtShort(key)}</text>`;
  }

  let goalLine = '';
  if (target != null) {
    const gy = Y(target);
    goalLine = `
      <line x1="${pl}" y1="${gy.toFixed(1)}" x2="${W - pr}" y2="${gy.toFixed(1)}" stroke="${CHART.amber}" stroke-width="1.2" stroke-dasharray="4 5" opacity=".8"/>
      <text x="${W - pr}" y="${(gy - 6).toFixed(1)}" text-anchor="end" fill="${CHART.amber}" font-size="${chartFont}">目标 ${fmt1(target)}</text>
    `;
  }

  const points = data.map(d => [X(d.date), Y(Number(d.weight)), d]);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const gid = `wg${Math.random().toString(36).slice(2, 8)}`;
  let area = '';
  if (points.length >= 2) {
    area = `<path d="${line} L ${points[points.length - 1][0].toFixed(1)} ${H - pb} L ${points[0][0].toFixed(1)} ${H - pb} Z" fill="url(#${gid})"/>`;
  }

  let dots = '';
  if (points.length <= 60) {
    dots = points.map((p, i) => {
      const last = i === points.length - 1;
      return `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${last ? 4 : 2.6}" fill="${last ? CHART.accent : '#fff'}" stroke="${CHART.accent}" stroke-width="1.4"><title>${fmtCN(p[2].date)} · ${fmt1(p[2].weight)} kg</title></circle>`;
    }).join('');
  }

  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="体重趋势图">
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${CHART.accent}" stop-opacity=".16"/>
          <stop offset="1" stop-color="${CHART.accent}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${grid}
      ${goalLine}
      ${area}
      <path d="${line}" fill="none" stroke="${CHART.accent}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      ${dots}
      ${xLabels}
    </svg>
  `;
}

/* ==================== 渲染：趋势 ==================== */

function renderTrends() {
  if (!db.profile) return;
  renderTrendCalorieCard();
  renderTrendWeightCard();
  renderWeekCard();
  renderMacroCard();
}

function renderTrendCalorieCard() {
  const el = $('#trend-calorie-card');
  if (!el) return;
  const days = 14;
  let sum = 0;
  let logged = 0;
  for (let i = 0; i < days; i += 1) {
    const t = dayTotals(addDays(todayKey(), -i));
    if (t.items > 0) { sum += t.kcal; logged += 1; }
  }
  const avg = logged ? Math.round(sum / logged) : null;
  const budget = goalCalories();

  el.innerHTML = `
    <div class="card-head">
      <div>
        <h2>热量收支</h2>
        <p class="card-sub">近 14 天 · ${logged ? `${logged} 天有饮食记录，日均 ${fmtInt(avg)} kcal` : '还没有饮食记录'}</p>
      </div>
      <div class="legend">
        <span><i style="background:${CHART.accent}"></i>摄入</span>
        <span><i style="background:#D9D9D1"></i>预算 ${fmtInt(budget)}</span>
      </div>
    </div>
    <div class="chart-box" id="calorie-chart"></div>
  `;
  renderCalorieChart($('#calorie-chart'));
}

function renderCalorieChart(el) {
  if (!el) return;
  const days = 14;
  const budget = goalCalories();
  const keys = [];
  for (let i = days - 1; i >= 0; i -= 1) keys.push(addDays(todayKey(), -i));
  const vals = keys.map(k => dayTotals(k).kcal);
  const maxVal = Math.max(budget || 0, ...vals, 500);
  const top = maxVal * 1.15;
  const dims = chartDims();
  const W = dims.W;
  const H = dims.H - 10;
  const pl = dims.pl;
  const pr = dims.pr;
  const pt = dims.pt;
  const pb = dims.pb;
  const chartFont = dims.font;
  const Y = v => pt + (1 - v / top) * (H - pt - pb);

  let grid = '';
  for (let i = 0; i <= 3; i += 1) {
    const v = top * i / 3;
    const y = Y(v);
    grid += `<line x1="${pl}" y1="${y.toFixed(1)}" x2="${W - pr}" y2="${y.toFixed(1)}" stroke="${CHART.line}" stroke-width="1"/>`;
    grid += `<text x="${pl - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${CHART.text}" font-size="${chartFont}">${Math.round(v)}</text>`;
  }

  const band = (W - pl - pr) / days;
  const barW = Math.min(28, band * 0.52);
  let bars = '';
  let labels = '';

  keys.forEach((k, i) => {
    const v = vals[i];
    const x = pl + band * i + band / 2;
    const h = Math.max(2, v / top * (H - pt - pb));
    const y = H - pb - h;
    const color = v === 0 ? '#EFEFEA' : v > budget ? CHART.danger : CHART.accent;
    bars += `<rect x="${(x - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${color}" opacity="${v === 0 ? 1 : 0.92}"><title>${fmtCN(k)} · ${v} kcal</title></rect>`;
    if (i % dims.labelStep === 0) {
      labels += `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${CHART.text}" font-size="${chartFont - 1}">${fmtShort(k)}</text>`;
    }
  });

  let goalLine = '';
  if (budget) {
    const y = Y(budget);
    goalLine = `
      <line x1="${pl}" y1="${y.toFixed(1)}" x2="${W - pr}" y2="${y.toFixed(1)}" stroke="${CHART.ink}" stroke-width="1" stroke-dasharray="4 4" opacity=".3"/>
      <text x="${W - pr}" y="${(y - 5).toFixed(1)}" text-anchor="end" fill="${CHART.text}" font-size="${chartFont - 0.5}">目标 ${budget}</text>
    `;
  }

  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="近 14 天热量摄入图">
      ${grid}${bars}${goalLine}${labels}
    </svg>
  `;
}

function renderTrendWeightCard() {
  const el = $('#trend-weight-card');
  if (!el) return;
  el.innerHTML = `
    <div class="card-head">
      <div><h2>体重趋势</h2><p class="card-sub">长期趋势比单日波动更可靠</p></div>
      <div class="seg">
        ${[{ v: 30, l: '30 天' }, { v: 90, l: '90 天' }, { v: 0, l: '全部' }].map(r =>
          `<button class="${ui.weightRange === r.v ? 'active' : ''}" data-action="weight-range" data-range="${r.v}">${r.l}</button>`
        ).join('')}
      </div>
    </div>
    <div class="chart-box" id="trend-weight-chart"></div>
  `;
  renderWeightChart($('#trend-weight-chart'));
}

function weekStat(label, value, unit, note, cls = '') {
  return `<div class="stat week-item">
    <div class="stat-label">${label}</div>
    <div class="stat-value ${cls}">${value}${unit ? `<small>${unit}</small>` : ''}</div>
    ${note ? `<div class="stat-note">${note}</div>` : ''}
  </div>`;
}

function renderWeekCard() {
  const el = $('#week-card');
  if (!el) return;
  const s = weekStats();
  const waterAvg = s.waterDays ? (s.waterSum / s.waterDays / 1000).toFixed(1) : null;
  const sleepAvg = s.sleepDays ? s.sleepSum / s.sleepDays : null;
  const stepsAvg = s.stepsDays ? Math.round(s.stepsSum / s.stepsDays) : null;
  const change = s.weightChange;

  el.innerHTML = `
    <div class="card-head">
      <div><h2>近 7 天概览</h2><p class="card-sub">共记录 ${s.logDays} 天</p></div>
    </div>
    <div class="week-grid">
      ${weekStat('平均摄入', s.intakeDays ? fmtInt(s.intakeSum / s.intakeDays) : '—', s.intakeDays ? 'kcal' : '', s.intakeDays ? `${s.intakeDays} 天有饮食` : '暂无数据')}
      ${weekStat('平均运动', s.burnDays ? fmtInt(s.burnSum / s.burnDays) : '—', s.burnDays ? 'kcal' : '', s.burnDays ? `${s.burnDays} 天运动` : '暂无数据')}
      ${weekStat('平均饮水', waterAvg != null ? waterAvg : '—', waterAvg != null ? 'L' : '', s.waterDays ? `${s.waterDays} 天有记录` : '暂无数据')}
      ${weekStat('平均睡眠', sleepAvg != null ? fmt1(sleepAvg) : '—', sleepAvg != null ? '小时' : '', s.sleepDays ? `${s.sleepDays} 天有记录` : '暂无数据')}
      ${weekStat('平均步数', stepsAvg != null ? fmtInt(stepsAvg) : '—', stepsAvg != null ? '步' : '', s.stepsDays ? `${s.stepsDays} 天有记录` : '暂无数据')}
      ${weekStat('体重变化', change != null ? signed(change) : '—', change != null ? 'kg' : '', change != null ? '本周首尾记录对比' : '至少需要 2 条记录', change != null && change < 0 ? 'down' : change != null && change > 0 ? 'up' : '')}
    </div>
  `;
}

function renderMacroCard() {
  const el = $('#macro-card');
  if (!el) return;
  const sums = macroSums7();
  const s = weekStats();
  const avgKcal = s.intakeDays ? s.intakeSum / s.intakeDays : 0;

  el.innerHTML = `
    <div class="card-head">
      <div><h2>营养素构成</h2><p class="card-sub">近 7 天摄入热量占比</p></div>
    </div>
    <div id="macro-donut"></div>
  `;
  renderMacroDonut($('#macro-donut'), sums, avgKcal);
}

function renderMacroDonut(el, sums, avgKcal) {
  if (!el) return;
  const segments = [
    { label: '蛋白质', color: CHART.accent, grams: sums.p, kcal: sums.p * 4 },
    { label: '碳水', color: CHART.amber, grams: sums.c, kcal: sums.c * 4 },
    { label: '脂肪', color: CHART.text, grams: sums.f, kcal: sums.f * 9 }
  ];
  const total = segments.reduce((sum, x) => sum + x.kcal, 0);

  if (total <= 0) {
    el.innerHTML = '<div class="empty"><b>还没有营养数据</b>记录饮食后，这里会显示三大营养素构成</div>';
    return;
  }

  const r = 56;
  const circumference = 2 * Math.PI * r;
  let offset = 0;
  const circles = segments.map(seg => {
    const len = Math.max(0, seg.kcal / total * circumference);
    const circle = `<circle cx="80" cy="80" r="${r}" fill="none" stroke="${seg.color}" stroke-width="17"
      stroke-dasharray="${len.toFixed(1)} ${(circumference - len).toFixed(1)}"
      stroke-dashoffset="${(-offset).toFixed(1)}" transform="rotate(-90 80 80)"/>`;
    offset += len;
    return circle;
  }).join('');

  el.innerHTML = `
    <div class="donut-wrap">
      <div class="donut-box">
        <svg viewBox="0 0 160 160" class="donut" role="img" aria-label="营养素构成环形图">${circles}</svg>
        <div class="donut-center">
          <b>${fmtInt(avgKcal)}</b>
          <span>日均 kcal</span>
        </div>
      </div>
      <div class="macro-legend">
        ${segments.map(seg => `
          <div class="macro-leg">
            <span class="ml-name"><i class="dot" style="background:${seg.color}"></i>${seg.label}</span>
            <b>${Math.round(seg.grams)}g · ${Math.round(seg.kcal / total * 100)}%</b>
          </div>`).join('')}
      </div>
    </div>
  `;
}

/* ==================== 渲染：设置 ==================== */

function yearOptions(selected) {
  const years = [];
  for (let y = CURRENT_YEAR - 80; y <= CURRENT_YEAR - 12; y += 1) years.push(y);
  years.reverse();
  return years.map(y => `<option value="${y}" ${Number(selected) === y ? 'selected' : ''}>${y} 年</option>`).join('');
}

function renderSettings() {
  if (!db.profile) return;
  const p = db.profile;
  const bmi = bmiInfo();

  const profileEl = $('#settings-profile');
  if (profileEl) {
    profileEl.innerHTML = `
      <div class="card-head"><div><h2>个人资料</h2><p class="card-sub">用于计算基础代谢与预算</p></div></div>
      <form id="profile-form" class="form-grid" novalidate>
        <div class="field full">
          <label>性别</label>
          <div class="segmented">
            <label><input type="radio" name="sex" value="male" aria-label="男" ${p.sex === 'male' ? 'checked' : ''}><span>男</span></label>
            <label><input type="radio" name="sex" value="female" aria-label="女" ${p.sex === 'female' ? 'checked' : ''}><span>女</span></label>
          </div>
        </div>
        <div class="field"><label for="set-year">出生年份</label><select id="set-year" name="birthYear">${yearOptions(p.birthYear)}</select></div>
        <div class="field"><label for="set-height">身高（cm）</label><input id="set-height" name="height" type="number" min="120" max="230" step="0.5" value="${esc(p.height)}" required></div>
        <div class="field full"><label for="set-activity">日常活动量</label><select id="set-activity" name="activity">${ACTIVITIES.map(a => `<option value="${a.id}" ${p.activity === a.id ? 'selected' : ''}>${a.label} · ${a.desc}</option>`).join('')}</select></div>
        <div class="form-hint full">BMI ${bmi ? bmi.value.toFixed(1) : '—'} · ${bmi ? bmi.label : '待计算'}</div>
        <div class="form-actions"><button class="btn btn-primary" type="submit">保存资料</button></div>
      </form>
    `;
  }

  const goalEl = $('#settings-goal');
  if (goalEl) {
    const projected = projectedGoalDate();
    let projectionText = '';
    if (!p.pace) projectionText = '当前为保持体重节奏，不设热量缺口。';
    else if (Number(p.targetWeight) >= latestWeight()) projectionText = '已达到目标体重，可以切换到保持节奏。';
    else if (projected) projectionText = `按每周 −${p.pace} kg 的节奏，预计 ${fmtDateLabel(projected)} 达到目标。`;
    goalEl.innerHTML = `
      <div class="card-head"><div><h2>减重目标</h2><p class="card-sub">节奏越稳健，越容易坚持</p></div></div>
      <form id="goal-form" class="form-grid" novalidate>
        <div class="field"><label for="set-current">当前体重</label><input id="set-current" type="text" value="${fmt1(latestWeight())} kg" disabled></div>
        <div class="field"><label for="set-target">目标体重（kg）</label><input id="set-target" name="targetWeight" type="number" min="25" max="250" step="0.1" value="${esc(p.targetWeight)}" required></div>
        <div class="field full"><label>减重节奏</label>
          <div class="pace-grid">
            ${PACES.map(o => `<label class="pace-opt"><input type="radio" name="pace" value="${o.value}" aria-label="${o.label}，${o.desc}" ${Number(p.pace) === o.value ? 'checked' : ''}><span><b>${o.label}</b><em>${o.desc}</em></span></label>`).join('')}
          </div>
        </div>
        <div class="form-hint full">${projectionText}</div>
        <div class="field"><label for="set-water">饮水目标（ml）</label><input id="set-water" name="goalWater" type="number" min="500" max="8000" step="100" value="${esc(p.goalWater)}"></div>
        <div class="field"><label for="set-sleep">睡眠目标（小时）</label><input id="set-sleep" name="goalSleep" type="number" min="4" max="12" step="0.5" value="${esc(p.goalSleep)}"></div>
        <div class="field"><label for="set-steps">步数目标</label><input id="set-steps" name="goalSteps" type="number" min="1000" max="50000" step="500" value="${esc(p.goalSteps)}"></div>
        <div class="form-actions"><button class="btn btn-primary" type="submit">保存目标</button></div>
      </form>
    `;
  }

  const nutritionEl = $('#settings-nutrition');
  if (nutritionEl) {
    const split = p.macroSplit || { p: 30, c: 40, f: 30 };
    const mt = macroTargets();
    nutritionEl.innerHTML = `
      <div class="card-head"><div><h2>营养目标</h2><p class="card-sub">Mifflin-St Jeor 公式估算</p></div></div>
      <div class="calc-strip">
        <div class="calc-item"><div class="calc-label">基础代谢 BMR</div><div class="calc-value">${fmtInt(calcBMR())}<small>kcal</small></div></div>
        <div class="calc-item"><div class="calc-label">总消耗 TDEE</div><div class="calc-value">${fmtInt(calcTDEE())}<small>kcal</small></div></div>
        <div class="calc-item"><div class="calc-label">每日预算</div><div class="calc-value">${fmtInt(goalCalories())}<small>kcal</small></div></div>
      </div>
      <form id="macro-form" class="form-grid" novalidate>
        <div class="macro-inputs">
          <div class="field"><label for="macro-p">蛋白质占比 %</label><input id="macro-p" name="p" type="number" min="5" max="80" step="1" value="${esc(split.p)}"></div>
          <div class="field"><label for="macro-c">碳水占比 %</label><input id="macro-c" name="c" type="number" min="5" max="80" step="1" value="${esc(split.c)}"></div>
          <div class="field"><label for="macro-f">脂肪占比 %</label><input id="macro-f" name="f" type="number" min="5" max="80" step="1" value="${esc(split.f)}"></div>
        </div>
        <div class="form-hint full" id="macro-hint">约 蛋白质 ${mt.p}g · 碳水 ${mt.c}g · 脂肪 ${mt.f}g</div>
        <div class="form-actions"><button class="btn btn-primary" type="submit">保存营养目标</button></div>
      </form>
      <p class="form-hint" style="margin-top:12px">TDEE 已包含日常活动水平；运动消耗仅作记录，不额外增加热量预算。</p>
    `;
  }

  renderDataCard();
}

function renderDataCard() {
  const el = $('#settings-data');
  if (!el) return;
  let size = 0;
  try {
    size = new Blob([JSON.stringify(db)]).size;
  } catch (err) {
    size = JSON.stringify(db).length;
  }
  const days = Object.keys(db.log).filter(k => dayHasContent(k)).length;
  el.innerHTML = `
    <div class="card-head"><div><h2>数据管理</h2><p class="card-sub">${db.weights.length} 条体重 · ${days} 天记录 · 约 ${(size / 1024).toFixed(1)} KB</p></div></div>
    <div class="data-actions">
      <button class="btn btn-ghost" data-action="export">${icon('download')} 导出备份</button>
      <button class="btn btn-ghost" data-action="import-trigger">${icon('upload')} 导入备份</button>
      <button class="btn btn-danger-ghost" data-action="clear-data">清空所有数据</button>
    </div>
    <p class="form-hint">数据只保存在本机浏览器中，不上传服务器。清理浏览器数据前，请先导出备份。</p>
    <p class="form-hint about-line">轻记 v1.0 · 所有计算仅供参考，不构成医疗建议。</p>
  `;
}

/* ==================== 首次引导 ==================== */

function populateOnboarding() {
  const year = $('#ob-year');
  if (year && !year.options.length) {
    year.innerHTML = yearOptions(CURRENT_YEAR - 30);
    year.value = String(CURRENT_YEAR - 30);
  }
  const activity = $('#ob-activity');
  if (activity && !activity.options.length) {
    activity.innerHTML = ACTIVITIES.map(a => `<option value="${a.id}">${a.label} · ${a.desc}</option>`).join('');
    activity.value = 'light';
  }
}

function updateOnboardPreview() {
  const form = $('#onboarding-form');
  const preview = $('#onboard-preview');
  if (!form || !preview) return;
  const fd = new FormData(form);
  const height = Number(fd.get('height'));
  const weight = Number(fd.get('weight'));
  const target = Number(fd.get('targetWeight'));
  const birthYear = Number(fd.get('birthYear'));
  const activity = String(fd.get('activity') || 'light');
  const sex = fd.get('sex') === 'female' ? 'female' : 'male';
  const pace = Number(fd.get('pace') || 0);

  if (!(height > 0 && weight > 0 && target > 0)) {
    preview.textContent = '填写身高、体重与目标后，这里会显示每日热量预算。';
    return;
  }

  const pseudo = { sex, birthYear, height, activity, pace };
  const budget = goalCalories(pseudo, weight);
  const weeks = pace > 0 && target < weight ? (weight - target) / pace : null;
  preview.innerHTML = `每日热量目标约 <b>${fmtInt(budget)} kcal</b>${weeks ? ` · 预计 <b>${Math.ceil(weeks)} 周</b>达到目标` : ''}`;
}

function handleOnboarding(form) {
  const fd = new FormData(form);
  const err = $('#onboard-error');
  const fail = msg => {
    if (err) {
      err.textContent = msg;
      err.classList.remove('hidden');
    }
  };

  const sex = fd.get('sex') === 'female' ? 'female' : 'male';
  const birthYear = Number(fd.get('birthYear'));
  const height = Number(fd.get('height'));
  const weight = Number(fd.get('weight'));
  const targetWeight = Number(fd.get('targetWeight'));
  const activity = String(fd.get('activity') || 'light');
  const pace = Number(fd.get('pace') || 0);

  if (!(height >= 120 && height <= 230)) return fail('请输入有效的身高（120–230 cm）');
  if (!(weight >= 30 && weight <= 250)) return fail('请输入有效的当前体重（30–250 kg）');
  if (!(targetWeight >= 30 && targetWeight <= 250)) return fail('请输入有效的目标体重（30–250 kg）');
  if (targetWeight > weight) return fail('目标体重不应高于当前体重');
  if (!(birthYear >= CURRENT_YEAR - 100 && birthYear <= CURRENT_YEAR - 10)) return fail('请选择有效的出生年份');
  if (err) err.classList.add('hidden');

  db.profile = {
    sex,
    birthYear,
    height: round1(height),
    targetWeight: round1(targetWeight),
    initialWeight: round1(weight),
    activity,
    pace,
    macroSplit: { p: 30, c: 40, f: 30 },
    goalWater: 2000,
    goalSleep: 7.5,
    goalSteps: 8000,
    createdAt: Date.now()
  };

  const existing = weightEntryOn(todayKey());
  if (existing) existing.weight = round1(weight);
  else db.weights.push({ id: uid(), date: todayKey(), weight: round1(weight), note: '初始记录' });

  saveDB();
  ui.view = 'today';
  ui.date = todayKey();
  renderAll();
  toast('欢迎使用轻记');
}

/* ==================== 体重弹窗 ==================== */

function openWeightModal(date) {
  const entry = weightEntryOn(date);
  const initialValue = entry ? entry.weight : (latestWeight() || '');
  openModal(`
    <div class="modal-head">
      <h3>记录体重 <span class="modal-date">${fmtCN(date)}</span></h3>
      <button class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('close')}</button>
    </div>
    <form id="weight-form" class="modal-body" novalidate>
      <div class="form-grid">
        <div class="field full">
          <label for="w-date">日期</label>
          <input type="date" id="w-date" name="date" value="${date}" max="${todayKey()}" required>
        </div>
        <div class="field full">
          <label for="w-weight">体重（kg）</label>
          <input type="number" id="w-weight" name="weight" min="25" max="300" step="0.1" value="${initialValue !== '' ? fmt1(initialValue) : ''}" placeholder="例如 62.5" required>
        </div>
        <details class="more full">
          <summary>身体成分与备注（可选）</summary>
          <div class="form-grid">
            <div class="field"><label for="w-fat">体脂率（%）</label><input type="number" id="w-fat" name="bodyFat" min="3" max="70" step="0.1" value="${entry && entry.bodyFat != null ? entry.bodyFat : ''}" placeholder="例如 22.5"></div>
            <div class="field"><label for="w-muscle">肌肉量（kg）</label><input type="number" id="w-muscle" name="muscle" min="1" max="120" step="0.1" value="${entry && entry.muscle != null ? entry.muscle : ''}" placeholder="例如 30.2"></div>
            <div class="field"><label for="w-water">体水分（%）</label><input type="number" id="w-water" name="bodyWater" min="10" max="80" step="0.1" value="${entry && entry.water != null ? entry.water : ''}" placeholder="例如 55"></div>
            <div class="field"><label for="w-visceral">内脏脂肪（级）</label><input type="number" id="w-visceral" name="visceral" min="1" max="60" step="1" value="${entry && entry.visceral != null ? entry.visceral : ''}" placeholder="例如 8"></div>
            <div class="field full"><label for="w-note">备注</label><input type="text" id="w-note" name="note" maxlength="60" value="${esc(entry && entry.note ? entry.note : '')}" placeholder="例如 晨起空腹"></div>
          </div>
        </details>
        <div class="form-actions">
          <button type="button" class="btn" data-action="close-modal">取消</button>
          <button class="btn btn-primary" type="submit">保存</button>
        </div>
      </div>
    </form>
  `);
  setTimeout(() => {
    const input = $('#w-weight');
    if (input) { input.focus(); input.select(); }
  }, 60);
}

function saveWeight(form) {
  const fd = new FormData(form);
  const date = String(fd.get('date') || '');
  const weight = Number(fd.get('weight'));
  if (!date || date > todayKey()) return toast('请选择有效日期');
  if (!(weight >= 25 && weight <= 300)) return toast('请输入有效体重（25–300 kg）');

  const limits = {
    bodyFat: [3, 70, '体脂率'],
    muscle: [1, 120, '肌肉量'],
    bodyWater: [10, 80, '体水分'],
    visceral: [1, 60, '内脏脂肪']
  };
  const values = {};
  for (const key of Object.keys(limits)) {
    const raw = fd.get(key);
    if (raw !== null && raw !== '') {
      const v = Number(raw);
      const [min, max, label] = limits[key];
      if (!(v >= min && v <= max)) return toast(`${label}需在 ${min}–${max} 之间`);
      values[key] = key === 'visceral' ? Math.round(v) : round1(v);
    }
  }

  const existing = weightEntryOn(date);
  const entry = {
    id: existing ? existing.id : uid(),
    date,
    weight: round1(weight)
  };
  if (values.bodyFat != null) entry.bodyFat = values.bodyFat;
  if (values.muscle != null) entry.muscle = values.muscle;
  if (values.bodyWater != null) entry.water = values.bodyWater;
  if (values.visceral != null) entry.visceral = values.visceral;
  const note = String(fd.get('note') || '').trim();
  if (note) entry.note = note;

  if (existing) {
    const idx = db.weights.findIndex(w => w.date === date);
    db.weights[idx] = entry;
  } else {
    db.weights.push(entry);
  }

  saveDB();
  closeModal();
  renderAll();
  toast(`已记录 ${fmt1(entry.weight)} kg`);
}

function deleteWeight(date) {
  if (!confirm(`删除 ${fmtCN(date)} 的体重记录？`)) return;
  db.weights = db.weights.filter(w => w.date !== date);
  saveDB();
  renderAll();
  toast('已删除');
}

/* ==================== 围度弹窗 ==================== */

function openMeasureModal(date) {
  const existing = db.measurements.find(m => m.date === date);
  const fields = MEASURE_FIELDS.map(f => `
    <div class="field">
      <label for="ms-${f.key}">${f.label}（cm）</label>
      <input type="number" id="ms-${f.key}" name="${f.key}" min="20" max="200" step="0.1" value="${existing && existing[f.key] != null ? existing[f.key] : ''}" placeholder="—">
    </div>`).join('');

  openModal(`
    <div class="modal-head">
      <h3>记录围度 <span class="modal-date">${fmtCN(date)}</span></h3>
      <button class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('close')}</button>
    </div>
    <form id="measure-form" class="modal-body" novalidate>
      <div class="form-grid">
        <div class="field full"><label for="ms-date">日期</label><input type="date" id="ms-date" name="date" value="${date}" max="${todayKey()}" required></div>
        ${fields}
        <div class="form-actions">
          <button type="button" class="btn" data-action="close-modal">取消</button>
          <button class="btn btn-primary" type="submit">保存</button>
        </div>
      </div>
    </form>
  `);
  setTimeout(() => {
    const input = $('#ms-waist');
    if (input) input.focus();
  }, 60);
}

function saveMeasure(form) {
  const fd = new FormData(form);
  const date = String(fd.get('date') || '');
  if (!date || date > todayKey()) return toast('请选择有效日期');

  const payload = {};
  let hasValue = false;
  for (const field of MEASURE_FIELDS) {
    const raw = fd.get(field.key);
    if (raw !== null && raw !== '') {
      const value = Number(raw);
      if (!(value >= 20 && value <= 200)) return toast(`${field.label}需在 20–200 cm 之间`);
      payload[field.key] = round1(value);
      hasValue = true;
    }
  }
  if (!hasValue) return toast('请至少填写一项围度');

  const existing = db.measurements.find(m => m.date === date);
  if (existing) Object.assign(existing, payload);
  else db.measurements.push({ id: uid(), date, ...payload });

  saveDB();
  closeModal();
  renderAll();
  toast('围度已记录');
}

function deleteMeasure(date) {
  if (!confirm(`删除 ${fmtCN(date)} 的围度记录？`)) return;
  db.measurements = db.measurements.filter(m => m.date !== date);
  saveDB();
  renderAll();
  toast('已删除');
}

/* ==================== 食物弹窗 ==================== */

function allFoods() {
  return [...FOODS, ...db.customFoods];
}

function findFood(id) {
  return allFoods().find(f => f.id === id);
}

function searchFoods(query, cat) {
  let list = allFoods();
  if (cat === '常吃') {
    const counts = {};
    Object.values(db.log).forEach(day => {
      if (!day || !day.meals) return;
      MEALS.forEach(m => {
        (day.meals[m.key] || []).forEach(entry => {
          if (entry.foodId) counts[entry.foodId] = (counts[entry.foodId] || 0) + 1;
        });
      });
    });
    list = Object.keys(counts)
      .sort((a, b) => counts[b] - counts[a])
      .map(findFood)
      .filter(Boolean)
      .slice(0, 10);
  } else if (cat && cat !== '全部') {
    list = list.filter(f => f.cat === cat);
  }
  const q = String(query || '').trim();
  if (q) list = list.filter(f => f.name.includes(q));
  return list;
}

function openFoodModal(meal) {
  const date = ui.date;
  ui.food = {
    date,
    meal,
    query: '',
    cat: '全部',
    selected: null,
    grams: null,
    custom: false
  };
  openModal(`
    <div class="modal-head">
      <h3>添加食物 <span class="modal-date">${fmtCN(date)} · ${(MEALS.find(m => m.key === meal) || {}).label || ''}</span></h3>
      <button class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('close')}</button>
    </div>
    <div class="modal-body food-body">
      <div class="food-left">
        <div class="search-box">
          ${icon('search')}
          <input id="food-search" type="search" placeholder="搜索食物，如 鸡蛋、米饭" aria-label="搜索食物" autocomplete="off">
        </div>
        <div class="chips" id="food-cats">
          ${FOOD_CATEGORIES.map(c => `<button class="chip ${c === '全部' ? 'active' : ''}" data-action="food-cat" data-cat="${c}">${c}</button>`).join('')}
        </div>
        <div class="food-list" id="food-list"></div>
        <div class="food-custom-row"><button class="text-btn" data-action="custom-food">＋ 创建自定义食物</button></div>
      </div>
      <div class="food-right" id="food-detail"></div>
    </div>
  `, { wide: true });
  renderFoodList();
  renderFoodDetail();
  setTimeout(() => {
    const input = $('#food-search');
    if (input) input.focus();
  }, 80);
}

function renderFoodList() {
  const el = $('#food-list');
  const fm = ui.food;
  if (!el || !fm) return;
  const list = searchFoods(fm.query, fm.cat);
  if (!list.length) {
    el.innerHTML = `<div class="food-empty">${fm.query ? '没有找到匹配的食物' : '这个分类还没有食物，试试创建自定义食物'}</div>`;
    return;
  }
  el.innerHTML = list.map(f => `
    <button class="food-item" data-action="pick-food" data-id="${f.id}">
      <span class="fi-name">${esc(f.name)}${f.custom ? '<span class="fi-tag">自定义</span>' : ''}</span>
      <span class="fi-meta">${Math.round(f.kcal)} kcal / 100g</span>
    </button>
  `).join('');
}

function foodPreviewHTML(food, grams) {
  const factor = Math.max(0, Number(grams) || 0) / 100;
  const kcal = Math.round(food.kcal * factor);
  return `
    <div class="preview-kcal">${kcal}<span>kcal</span></div>
    <div class="preview-macros">蛋白 ${round1(food.p * factor)}g · 碳水 ${round1(food.c * factor)}g · 脂肪 ${round1(food.f * factor)}g</div>
  `;
}

function renderFoodDetail() {
  const el = $('#food-detail');
  const fm = ui.food;
  if (!el || !fm) return;

  if (fm.custom) {
    el.innerHTML = `
      <div>
        <h4>自定义食物</h4>
        <div class="food-detail-meta">按每 100 克填写营养值，保存后可重复使用。</div>
      </div>
      <form id="custom-food-form" class="custom-food-form" novalidate>
        <div class="field"><label for="cf-name">名称</label><input id="cf-name" name="name" maxlength="20" placeholder="例如 自制鸡胸沙拉" required></div>
        <div class="form-grid">
          <div class="field"><label for="cf-kcal">热量 kcal</label><input id="cf-kcal" name="kcal" type="number" min="0" max="900" step="1" placeholder="120" required></div>
          <div class="field"><label for="cf-p">蛋白质 g</label><input id="cf-p" name="p" type="number" min="0" max="100" step="0.1" value="0"></div>
          <div class="field"><label for="cf-c">碳水 g</label><input id="cf-c" name="c" type="number" min="0" max="100" step="0.1" value="0"></div>
          <div class="field"><label for="cf-f">脂肪 g</label><input id="cf-f" name="f" type="number" min="0" max="100" step="0.1" value="0"></div>
        </div>
        <div class="custom-actions">
          <button type="button" class="btn" data-action="custom-cancel">取消</button>
          <button class="btn btn-primary" type="submit">保存并选择</button>
        </div>
      </form>
    `;
    setTimeout(() => { const input = $('#cf-name'); if (input) input.focus(); }, 40);
    return;
  }

  const food = fm.selected;
  if (!food) {
    el.innerHTML = '<div class="food-detail-empty">从左侧选择食物<br>添加后会自动计算热量与营养素。</div>';
    return;
  }

  const grams = fm.grams != null ? fm.grams : (food.servingGrams || 100);
  el.innerHTML = `
    <div>
      <h4>${esc(food.name)}</h4>
      <div class="food-detail-meta">${Math.round(food.kcal)} kcal / 100g · 蛋白 ${round1(food.p)}g · 碳水 ${round1(food.c)}g · 脂肪 ${round1(food.f)}g</div>
    </div>
    <form id="add-food-form" novalidate>
      <div class="field">
        <label for="food-grams">份量（克）</label>
        <input type="number" id="food-grams" name="grams" min="1" max="3000" step="1" value="${grams}">
        <div class="quick-grams">
          ${[50, 100, 150, 200].map(g => `<button type="button" class="chip" data-action="food-grams" data-grams="${g}">${g}g</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label for="food-meal">餐次</label>
        <select id="food-meal" name="meal">
          ${MEALS.map(m => `<option value="${m.key}" ${m.key === fm.meal ? 'selected' : ''}>${m.label}</option>`).join('')}
        </select>
      </div>
      <div class="food-preview" id="food-preview">${foodPreviewHTML(food, grams)}</div>
      <button class="btn btn-primary btn-block" type="submit">添加</button>
    </form>
  `;
  setTimeout(() => {
    const input = $('#food-grams');
    if (input) { input.focus(); input.select(); }
  }, 40);
}

function updateFoodPreview() {
  const fm = ui.food;
  const input = $('#food-grams');
  const box = $('#food-preview');
  if (!fm || !fm.selected || !input || !box) return;
  box.innerHTML = foodPreviewHTML(fm.selected, input.value);
}

function pickFood(id) {
  const food = findFood(id);
  if (!food || !ui.food) return;
  ui.food.selected = food;
  ui.food.grams = food.servingGrams || 100;
  ui.food.custom = false;
  renderFoodDetail();
  if (window.innerWidth <= 820) {
    const detail = $('#food-detail');
    if (detail) setTimeout(() => detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 40);
  }
}

function setFoodCat(cat) {
  if (!ui.food) return;
  ui.food.cat = cat;
  ui.food.selected = null;
  ui.food.custom = false;
  ui.food.grams = null;
  $$('#food-cats .chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.cat === cat);
  });
  renderFoodList();
  renderFoodDetail();
}

function addFoodEntry(form) {
  const fm = ui.food;
  if (!fm || !fm.selected) return;
  const fd = new FormData(form);
  const grams = Number(fd.get('grams'));
  const meal = String(fd.get('meal') || fm.meal);
  if (!(grams > 0 && grams <= 3000)) return toast('请输入有效份量（1–3000 g）');
  if (!MEALS.some(m => m.key === meal)) return toast('请选择餐次');

  const food = fm.selected;
  const factor = grams / 100;
  const entry = {
    id: uid(),
    foodId: food.id,
    name: food.name,
    grams: Math.round(grams),
    kcal: Math.round(food.kcal * factor),
    p: round1(food.p * factor),
    c: round1(food.c * factor),
    f: round1(food.f * factor)
  };

  const day = getDay(fm.date, true);
  day.meals[meal].push(entry);
  saveDB();
  renderAll();
  toast(`已添加 ${food.name} ${entry.grams}g`);

  ui.food.selected = null;
  ui.food.grams = null;
  renderFoodList();
  renderFoodDetail();
  const input = $('#food-search');
  if (input) input.focus();
}

function saveCustomFood(form) {
  const fd = new FormData(form);
  const name = String(fd.get('name') || '').trim();
  const kcal = Number(fd.get('kcal'));
  const p = Number(fd.get('p') || 0);
  const c = Number(fd.get('c') || 0);
  const f = Number(fd.get('f') || 0);

  if (!name) return toast('请输入食物名称');
  if (!(kcal >= 0 && kcal <= 900)) return toast('热量需在 0–900 kcal / 100g 之间');
  if ([p, c, f].some(v => !(v >= 0 && v <= 100))) return toast('营养素需在 0–100 g / 100g 之间');

  const food = {
    id: `c_${uid()}`,
    name,
    cat: '其他',
    kcal: Math.round(kcal),
    p: round1(p),
    c: round1(c),
    f: round1(f),
    serving: '1 份',
    servingGrams: 100,
    custom: true
  };
  db.customFoods.push(food);
  saveDB();
  ui.food.custom = false;
  ui.food.selected = food;
  ui.food.grams = 100;
  renderFoodList();
  renderFoodDetail();
  toast('已创建自定义食物');
}

/* ==================== 运动弹窗 ==================== */

function openExerciseModal() {
  const date = ui.date;
  const weight = weightAt(date) || latestWeight() || 60;
  ui.exercise = { date, selected: EXERCISES[0].id, weight };

  openModal(`
    <div class="modal-head">
      <h3>记录运动 <span class="modal-date">${fmtCN(date)}</span></h3>
      <button class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('close')}</button>
    </div>
    <form id="exercise-form" class="modal-body" novalidate>
      <div class="ex-grid" id="ex-grid">
        ${EXERCISES.map(x => `<button type="button" class="ex-item ${x.id === ui.exercise.selected ? 'active' : ''}" data-action="pick-exercise" data-id="${x.id}">${x.name}</button>`).join('')}
      </div>
      <div class="form-grid">
        <div class="field"><label for="ex-duration">时长（分钟）</label><input type="number" id="ex-duration" name="minutes" min="1" max="600" step="5" value="30"></div>
        <div class="field"><label for="ex-kcal">消耗（kcal）</label><input type="number" id="ex-kcal" name="kcal" min="1" max="3000" step="1" value="${exerciseBurn(ui.exercise.selected, 30, weight)}"></div>
        <div class="form-actions">
          <button type="button" class="btn" data-action="close-modal">取消</button>
          <button class="btn btn-primary" type="submit">记录</button>
        </div>
      </div>
    </form>
  `);
}

function updateExercisePreview() {
  if (!ui.exercise) return;
  const minutes = Number($('#ex-duration') && $('#ex-duration').value);
  const input = $('#ex-kcal');
  if (!input || !(minutes > 0)) return;
  const weight = weightAt(ui.exercise.date) || latestWeight() || 60;
  input.value = exerciseBurn(ui.exercise.selected, minutes, weight);
}

function pickExercise(id) {
  if (!ui.exercise) return;
  ui.exercise.selected = id;
  $$('#ex-grid .ex-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.id === id);
  });
  updateExercisePreview();
}

function saveExercise(form) {
  if (!ui.exercise) return;
  const fd = new FormData(form);
  const minutes = Number(fd.get('minutes'));
  const kcal = Number(fd.get('kcal'));
  if (!(minutes >= 1 && minutes <= 600)) return toast('时长需在 1–600 分钟之间');
  if (!(kcal >= 1 && kcal <= 3000)) return toast('消耗需在 1–3000 kcal 之间');

  const type = EXERCISES.find(x => x.id === ui.exercise.selected) || EXERCISES[EXERCISES.length - 1];
  const day = getDay(ui.exercise.date, true);
  day.exercises.push({
    id: uid(),
    typeId: type.id,
    name: type.name,
    minutes: Math.round(minutes),
    kcal: Math.round(kcal)
  });

  saveDB();
  closeModal();
  renderAll();
  toast('运动已记录');
}

function deleteExercise(id) {
  const day = getDay(ui.date);
  if (!day) return;
  day.exercises = day.exercises.filter(x => x.id !== id);
  saveDB();
  renderAll();
  toast('已删除');
}

/* ==================== 生活指标弹窗 ==================== */

function openMetricModal(kind) {
  const date = ui.date;
  const day = getDay(date);
  const titles = { water: '饮水', sleep: '睡眠', steps: '步数' };
  let body = '';

  if (kind === 'water') {
    body = `
      <div class="field">
        <label for="metric-value">今日饮水（ml）</label>
        <input id="metric-value" name="value" type="number" min="0" max="10000" step="50" value="${day ? Number(day.water) || 0 : 0}">
        <div class="quick-grams">
          <button type="button" class="chip" data-action="water-preset" data-add="250">+250 ml</button>
          <button type="button" class="chip" data-action="water-preset" data-add="500">+500 ml</button>
        </div>
      </div>`;
  } else if (kind === 'sleep') {
    body = `
      <div class="form-grid">
        <div class="field">
          <label for="metric-value">睡眠时长（小时）</label>
          <input id="metric-value" name="value" type="number" min="0" max="24" step="0.5" value="${day && day.sleep != null ? day.sleep : ''}" placeholder="例如 7.5">
        </div>
        <div class="field">
          <label for="metric-quality">睡眠质量</label>
          <select id="metric-quality" name="quality">
            ${SLEEP_QUALITY.map(q => `<option value="${q.value}" ${day && Number(day.sleepQuality) === q.value ? 'selected' : ''}>${q.label}</option>`).join('')}
          </select>
        </div>
      </div>`;
  } else {
    body = `
      <div class="field">
        <label for="metric-value">今日步数</label>
        <input id="metric-value" name="value" type="number" min="0" max="100000" step="100" value="${day && day.steps != null ? day.steps : ''}" placeholder="例如 8000">
      </div>`;
  }

  openModal(`
    <div class="modal-head">
      <h3>记录${titles[kind] || '数据'} <span class="modal-date">${fmtCN(date)}</span></h3>
      <button class="icon-btn" data-action="close-modal" aria-label="关闭">${icon('close')}</button>
    </div>
    <form id="metric-form" data-kind="${kind}" class="modal-body" novalidate>
      ${body}
      <div class="form-actions" style="margin-top:16px">
        <button type="button" class="btn" data-action="close-modal">取消</button>
        <button class="btn btn-primary" type="submit">保存</button>
      </div>
    </form>
  `);
  setTimeout(() => {
    const input = $('#metric-value');
    if (input) { input.focus(); input.select(); }
  }, 60);
}

function saveMetric(form) {
  const kind = form.dataset.kind;
  const fd = new FormData(form);
  const raw = fd.get('value');
  const day = getDay(ui.date, true);

  if (kind === 'water') {
    const value = Number(raw);
    if (!(value >= 0 && value <= 10000)) return toast('饮水需在 0–10000 ml 之间');
    day.water = Math.round(value);
  } else if (kind === 'sleep') {
    if (raw === null || raw === '') {
      day.sleep = null;
      day.sleepQuality = null;
    } else {
      const value = Number(raw);
      if (!(value >= 0 && value <= 24)) return toast('睡眠时长需在 0–24 小时之间');
      day.sleep = round1(value);
      day.sleepQuality = fd.get('quality') ? Number(fd.get('quality')) : null;
    }
  } else {
    if (raw === null || raw === '') {
      day.steps = null;
    } else {
      const value = Number(raw);
      if (!(value >= 0 && value <= 100000)) return toast('步数需在 0–100000 之间');
      day.steps = Math.round(value);
    }
  }

  saveDB();
  closeModal();
  renderAll();
  toast('已保存');
}

function addWater(ml) {
  const day = getDay(ui.date, true);
  day.water = Math.max(0, (Number(day.water) || 0) + (Number(ml) || 250));
  saveDB();
  renderAll();
  toast(`+${ml} ml`);
}

function setMood(mood) {
  const day = getDay(ui.date, true);
  day.mood = day.mood === mood ? null : mood;
  saveDB();
  renderToday();
}

/* ==================== 设置保存 ==================== */

function saveProfile(form) {
  const fd = new FormData(form);
  const sex = fd.get('sex') === 'female' ? 'female' : 'male';
  const birthYear = Number(fd.get('birthYear'));
  const height = Number(fd.get('height'));
  const activity = String(fd.get('activity') || 'light');

  if (!(height >= 120 && height <= 230)) return toast('请输入有效身高（120–230 cm）');
  if (!(birthYear >= CURRENT_YEAR - 100 && birthYear <= CURRENT_YEAR - 10)) return toast('请选择有效的出生年份');
  if (!ACTIVITIES.some(a => a.id === activity)) return toast('请选择活动量');

  db.profile = { ...db.profile, sex, birthYear, height: round1(height), activity };
  saveDB();
  renderAll();
  toast('个人资料已保存');
}

function saveGoal(form) {
  const fd = new FormData(form);
  const targetWeight = Number(fd.get('targetWeight'));
  const pace = Number(fd.get('pace') || 0);
  const goalWater = Number(fd.get('goalWater'));
  const goalSleep = Number(fd.get('goalSleep'));
  const goalSteps = Number(fd.get('goalSteps'));

  if (!(targetWeight >= 25 && targetWeight <= 250)) return toast('目标体重需在 25–250 kg 之间');
  if (!PACES.some(p => p.value === pace)) return toast('请选择减重节奏');
  if (!(goalWater >= 500 && goalWater <= 8000)) return toast('饮水目标需在 500–8000 ml 之间');
  if (!(goalSleep >= 4 && goalSleep <= 12)) return toast('睡眠目标需在 4–12 小时之间');
  if (!(goalSteps >= 1000 && goalSteps <= 50000)) return toast('步数目标需在 1000–50000 之间');

  db.profile = {
    ...db.profile,
    targetWeight: round1(targetWeight),
    pace,
    goalWater: Math.round(goalWater),
    goalSleep: round1(goalSleep),
    goalSteps: Math.round(goalSteps)
  };
  saveDB();
  renderAll();
  toast('目标已保存');
}

function saveMacro(form) {
  const fd = new FormData(form);
  const p = Number(fd.get('p'));
  const c = Number(fd.get('c'));
  const f = Number(fd.get('f'));
  if ([p, c, f].some(v => !(v >= 5 && v <= 80))) return toast('每项占比需在 5–80% 之间');
  if (Math.abs(p + c + f - 100) > 0.5) return toast('三项占比之和需要等于 100%');

  db.profile.macroSplit = { p, c, f };
  saveDB();
  renderAll();
  toast('营养目标已保存');
}

function updateMacroHint() {
  const form = $('#macro-form');
  const hint = $('#macro-hint');
  if (!form || !hint) return;
  const p = Number(form.elements.p.value) || 0;
  const c = Number(form.elements.c.value) || 0;
  const f = Number(form.elements.f.value) || 0;
  const sum = p + c + f;
  const calories = goalCalories();

  if (Math.abs(sum - 100) > 0.5) {
    hint.innerHTML = `当前合计 <b>${round1(sum)}%</b>，三项之和需要正好 100%`;
    hint.classList.add('warn');
  } else {
    hint.innerHTML = `约 蛋白质 ${Math.round(calories * p / 100 / 4)}g · 碳水 ${Math.round(calories * c / 100 / 4)}g · 脂肪 ${Math.round(calories * f / 100 / 9)}g`;
    hint.classList.remove('warn');
  }
}

/* ==================== 数据备份 ==================== */

function exportData() {
  const payload = {
    app: 'qingji',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: db
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `轻记备份-${todayKey()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast('备份已导出');
}

function importData(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ''));
      const data = parsed && parsed.data ? parsed.data : parsed;
      if (!data || typeof data !== 'object' || (!Array.isArray(data.weights) && !data.log && !data.profile)) {
        throw new Error('invalid');
      }
      if (!confirm('导入备份会覆盖当前所有数据，确定继续吗？')) return;

      db = normalizeDB(data);
      saveDB();
      ui = { view: 'today', date: todayKey(), weightRange: 30, food: null, exercise: null };
      renderAll();
      toast('备份已导入');
    } catch (err) {
      console.warn(err);
      toast('文件格式不正确，无法导入');
    }
  };
  reader.onerror = () => toast('读取文件失败');
  reader.readAsText(file);
}

function clearAllData() {
  if (!confirm('确定要清空所有健康数据吗？此操作无法撤销。')) return;
  if (!confirm('再次确认：体重、饮食、运动与所有记录都会被删除。')) return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    console.warn(err);
  }
  db = emptyDB();
  ui = { view: 'today', date: todayKey(), weightRange: 30, food: null, exercise: null };
  renderAll();
  toast('数据已清空');
}

/* ==================== 事件处理 ==================== */

function onClick(e) {
  if (e.target.classList && e.target.classList.contains('modal-backdrop')) {
    closeModal();
    return;
  }
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;
  handleAction(actionEl.dataset.action, actionEl, e);
}

function handleAction(action, el, event) {
  switch (action) {
    case 'nav':
      if (el.dataset.view) setView(el.dataset.view);
      break;
    case 'prev-day':
      setDate(addDays(ui.date, -1));
      break;
    case 'next-day':
      if (ui.date < todayKey()) setDate(addDays(ui.date, 1));
      break;
    case 'go-today':
      setDate(todayKey());
      break;
    case 'pick-day': {
      const input = $('#date-jump');
      if (!input) break;
      input.value = ui.date;
      try {
        if (typeof input.showPicker === 'function') input.showPicker();
        else input.click();
      } catch (err) {
        input.click();
      }
      break;
    }
    case 'open-food':
      openFoodModal(el.dataset.meal || 'breakfast');
      break;
    case 'open-exercise':
      openExerciseModal();
      break;
    case 'open-weight':
      openWeightModal(ui.view === 'weight' ? todayKey() : ui.date);
      break;
    case 'open-measure':
      openMeasureModal(ui.view === 'weight' ? todayKey() : ui.date);
      break;
    case 'open-metric':
      openMetricModal(el.dataset.metric || 'water');
      break;
    case 'add-water':
      addWater(Number(el.dataset.ml) || 250);
      break;
    case 'del-food':
      if (el.dataset.meal) deleteFood(el.dataset.meal, el.dataset.id);
      break;
    case 'del-exercise':
      deleteExercise(el.dataset.id);
      break;
    case 'del-weight':
      deleteWeight(el.dataset.date);
      break;
    case 'del-measure':
      deleteMeasure(el.dataset.date);
      break;
    case 'weight-range':
      ui.weightRange = Number(el.dataset.range) || 0;
      renderWeight();
      renderTrends();
      break;
    case 'set-mood':
      setMood(el.dataset.mood);
      break;
    case 'pick-food':
      pickFood(el.dataset.id);
      break;
    case 'food-cat':
      setFoodCat(el.dataset.cat);
      break;
    case 'food-grams': {
      const input = $('#food-grams');
      if (input) input.value = el.dataset.grams;
      updateFoodPreview();
      break;
    }
    case 'custom-food':
      if (ui.food) {
        ui.food.custom = true;
        ui.food.selected = null;
      }
      renderFoodDetail();
      break;
    case 'custom-cancel':
      if (ui.food) ui.food.custom = false;
      renderFoodDetail();
      break;
    case 'pick-exercise':
      pickExercise(el.dataset.id);
      break;
    case 'water-preset': {
      const input = $('#metric-value');
      if (input) input.value = (Number(input.value) || 0) + (Number(el.dataset.add) || 0);
      break;
    }
    case 'close-modal':
      closeModal();
      break;
    case 'export':
      exportData();
      break;
    case 'import-trigger':
      if ($('#import-file')) $('#import-file').click();
      break;
    case 'clear-data':
      clearAllData();
      break;
    default:
      break;
  }
}

function deleteFood(meal, id) {
  const day = getDay(ui.date);
  if (!day || !day.meals[meal]) return;
  const target = day.meals[meal].find(e => e.id === id);
  if (!target) return;
  day.meals[meal] = day.meals[meal].filter(e => e.id !== id);
  saveDB();
  renderAll();
  toast(`已删除 ${target.name}`);
}

function onSubmit(e) {
  const form = e.target;
  if (!form.id) return;
  switch (form.id) {
    case 'onboarding-form':
      e.preventDefault();
      handleOnboarding(form);
      break;
    case 'weight-form':
      e.preventDefault();
      saveWeight(form);
      break;
    case 'measure-form':
      e.preventDefault();
      saveMeasure(form);
      break;
    case 'add-food-form':
      e.preventDefault();
      addFoodEntry(form);
      break;
    case 'custom-food-form':
      e.preventDefault();
      saveCustomFood(form);
      break;
    case 'exercise-form':
      e.preventDefault();
      saveExercise(form);
      break;
    case 'metric-form':
      e.preventDefault();
      saveMetric(form);
      break;
    case 'profile-form':
      e.preventDefault();
      saveProfile(form);
      break;
    case 'goal-form':
      e.preventDefault();
      saveGoal(form);
      break;
    case 'macro-form':
      e.preventDefault();
      saveMacro(form);
      break;
    default:
      break;
  }
}

function onInput(e) {
  const target = e.target;
  if (target.id === 'food-search') {
    if (ui.food) {
      ui.food.query = target.value;
      renderFoodList();
    }
    return;
  }
  if (target.id === 'food-grams') {
    updateFoodPreview();
    return;
  }
  if (target.id === 'ex-duration') {
    updateExercisePreview();
    return;
  }
  if (target.id === 'day-note') {
    const day = getDay(ui.date, true);
    day.note = target.value;
    saveDB();
    return;
  }
  if (target.closest && target.closest('#macro-form')) {
    updateMacroHint();
    return;
  }
  if (target.closest && target.closest('#onboarding-form')) {
    updateOnboardPreview();
  }
}

function onChange(e) {
  const target = e.target;
  if (target.id === 'date-jump' && target.value) {
    setDate(target.value);
    return;
  }
  if (target.id === 'import-file') {
    const file = target.files && target.files[0];
    importData(file);
    target.value = '';
    return;
  }
  if (target.closest && target.closest('#onboarding-form')) {
    updateOnboardPreview();
  }
}

function bindEvents() {
  document.addEventListener('click', onClick);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!db.profile) return;
      renderWeight();
      renderTrends();
    }, 200);
  });
}

function init() {
  populateOnboarding();
  bindEvents();
  ui.date = todayKey();
  renderAll();
}

document.addEventListener('DOMContentLoaded', init);
