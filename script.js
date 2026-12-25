'use strict';
/* gen-start */
const SETS = {
  lower:   'abcdefghijklmnopqrstuvwxyz',
  upper:   'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits:  '0123456789',
  symbols: '!@#$%^&*()-_=+[]{}:;,.?'
};
const AMBIGUOUS = /[Il1O0o]/g;

// Криптостойкое случайное число 0..max-1 без смещения (отбрасываем «хвост» диапазона)
function randInt(max) {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  let x;
  do { crypto.getRandomValues(buf); x = buf[0]; } while (x >= limit);
  return x % max;
}

function generate(length, opts) {
  const sets = Object.keys(SETS)
    .filter(k => opts[k])
    .map(k => opts.ambig ? SETS[k].replace(AMBIGUOUS, '') : SETS[k]);
  if (!sets.length) return null;
  const pool = sets.join('');
  const chars = sets.map(s => s[randInt(s.length)]);          // минимум по одному символу из каждого набора
  while (chars.length < length) chars.push(pool[randInt(pool.length)]);
  for (let i = chars.length - 1; i > 0; i--) {                 // перемешивание Фишера — Йетса
    const j = randInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return { password: chars.join(''), poolSize: new Set(pool).size };
}

const entropy = (length, poolSize) => length * Math.log2(poolSize);
/* gen-end */

function crackTime(bits) {
  // среднее число попыток = 2^(bits-1); предполагаем 10 млрд попыток в секунду (быстрое оффлайн-угадывание)
  const sec = Math.pow(2, bits - 1) / 1e10;
  if (sec < 1) return 'мгновенно';
  const units = [[60, 'сек.'], [60, 'мин.'], [24, 'ч'], [365, 'дн.']];
  let v = sec;
  for (const [div, name] of units) { if (v < div) return '~' + Math.round(v) + ' ' + name; v /= div; }
  if (v > 1.4e10) return 'дольше возраста Вселенной';
  if (v < 1000) return '~' + Math.round(v) + ' лет';
  if (v < 1e6) return '~' + Math.round(v / 1e3) + ' тыс. лет';
  if (v < 1e9) return '~' + Math.round(v / 1e6) + ' млн лет';
  return '~' + Math.round(v / 1e9) + ' млрд лет';
}

function level(bits) {
  if (bits < 40) return [1, 'Слабый'];
  if (bits < 60) return [2, 'Средний'];
  if (bits < 90) return [3, 'Хороший'];
  return [4, 'Отличный'];
}

const $ = id => document.getElementById(id);
const OPT_IDS = ['lower', 'upper', 'digits', 'symbols', 'ambig'];
const PREFS_KEY = 'pwgen.prefs.v1';
let current = '';

function readOpts() { return Object.fromEntries(OPT_IDS.map(id => [id, $(id).checked])); }

function render() {
  const length = Number($('length').value);
  $('lenVal').textContent = length;
  const opts = readOpts();
  const res = generate(length, opts);
  const pw = $('pw');
  pw.textContent = '';
  if (!res) {
    current = '';
    $('warn').textContent = 'Выберите хотя бы один набор символов.';
    $('copy').disabled = true;
    $('level').textContent = '—';
    $('detail').textContent = '';
    document.querySelector('.meter').dataset.l = 0;
    return;
  }
  $('warn').textContent = '';
  $('copy').disabled = false;
  current = res.password;
  for (const ch of current) {                                  // цветовая подсветка: буквы, цифры, символы
    const s = document.createElement('span');
    s.textContent = ch;
    if (/\d/.test(ch)) s.className = 'd';
    else if (!/[A-Za-z]/.test(ch)) s.className = 's';
    pw.appendChild(s);
  }
  const bits = entropy(length, res.poolSize);
  const [lv, name] = level(bits);
  document.querySelector('.meter').dataset.l = lv;
  $('level').textContent = name;
  $('detail').textContent = `≈ ${Math.round(bits)} бит · взлом: ${crackTime(bits)}`;
  savePrefs();
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    return ok;
  }
}

let copyTimer;
async function doCopy() {
  if (!current) return;
  const btn = $('copy');
  const ok = await copyText(current);
  btn.textContent = ok ? 'Скопировано ✓' : 'Не удалось скопировать';
  btn.classList.toggle('done', ok);
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => { btn.textContent = 'Копировать пароль'; btn.classList.remove('done'); }, 1600);
}

/* ---------- Настройки (сам пароль не сохраняется) ---------- */
function savePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify({ length: Number($('length').value), ...readOpts() })); } catch {}
}
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY));
    if (!p) return;
    if (p.length >= 6 && p.length <= 64) $('length').value = p.length;
    OPT_IDS.forEach(id => { if (typeof p[id] === 'boolean') $(id).checked = p[id]; });
  } catch {}
}

/* ---------- События ---------- */
$('length').addEventListener('input', render);
OPT_IDS.forEach(id => $(id).addEventListener('change', e => {
  // нельзя снять последний набор символов
  if (!e.target.checked && id !== 'ambig' && !['lower', 'upper', 'digits', 'symbols'].some(k => $(k).checked)) e.target.checked = true;
  render();
}));
$('regen').addEventListener('click', () => {
  const b = $('regen');
  b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin');
  render();
});
$('copy').addEventListener('click', doCopy);
$('pw').addEventListener('click', doCopy);

loadPrefs();
render();
