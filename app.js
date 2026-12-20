/* ================= ورد · app ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const pad3 = n => String(n).padStart(3, '0');
const store = {
  get(k, d) { try { const v = localStorage.getItem('wird.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('wird.' + k, JSON.stringify(v)); } catch (e) {} }
};
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

const state = {
  tab: 'home',
  theme: store.get('theme', 'night'),
  station: store.get('station', 0),
  reciter: store.get('reciter', 0),
  city: store.get('city', 'المنصورة'),
  country: store.get('country', 'Egypt'),
  method: store.get('method', 5),
  fs: store.get('fs', 1),
  downloads: store.get('downloads', {}),
  adhkar: store.get('adhkar', {}),
  adhkarCat: store.get('adhkarCat', 'morning'),
  read: { surah: null },
  listenQ: '',
  quranQ: '',
  mem: { surah: 0, ayah: 1, rep: 3, active: false, hide: false },
};

/* ================= audio ================= */
const audio = $('#audio');
let objUrl = null;
let nowPlaying = null;
const AUDIO_CACHE = 'wird-audio-v1';
const TEXT_CACHE = 'wird-text-v1';

/* ---- تخزين التلاوات على الجهاز (IndexedDB) ---- */
let _db = null;
function db() {
  return new Promise((res, rej) => {
    if (_db) return res(_db);
    const r = indexedDB.open('wird-audio', 1);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('files')) d.createObjectStore('files'); };
    r.onsuccess = () => { _db = r.result; res(_db); };
    r.onerror = () => rej(r.error);
  });
}
function idbReq(mode, fn) {
  return db().then(d => new Promise((res, rej) => {
    const tx = d.transaction('files', mode);
    const rq = fn(tx.objectStore('files'));
    tx.oncomplete = () => res(rq && rq.result);
    tx.onerror = () => rej(tx.error);
  }));
}
const idbGet = k => idbReq('readonly', s => s.get(k));
const idbPut = (k, v) => idbReq('readwrite', s => s.put(v, k));
const idbDel = k => idbReq('readwrite', s => s.delete(k));

function setAudioSrc(url) {
  if (objUrl) { URL.revokeObjectURL(objUrl); objUrl = null; }
  audio.src = url;
}
function surahUrl(ri, n) { return RECITERS[ri].server + pad3(n) + '.mp3'; }

async function playStation(i) {
  state.station = i; store.set('station', i);
  const st = STATIONS[i];
  nowPlaying = { kind: 'radio', title: st.name, sub: st.sub, url: st.url };
  setAudioSrc(st.url);
  try { await audio.play(); } catch (e) { toast('مش قادر يشغّل البث، جرّب محطة تانية'); }
  paintAudio(); renderMini();
}
async function playSurah(ri, n, autoplay = true) {
  state.reciter = ri; store.set('reciter', ri);
  const url = surahUrl(ri, n);
  const rec = RECITERS[ri];
  nowPlaying = { kind: 'surah', title: 'سورة ' + SURAHS[n - 1][1], sub: rec.name, surah: n, reciter: ri, url };
  try {
    const blob = await idbGet(url);
    if (blob) { objUrl = URL.createObjectURL(blob); audio.src = objUrl; }
    else audio.src = url;
  } catch (e) { audio.src = url; }
  if (autoplay) { try { await audio.play(); } catch (e) { toast('تعذر التشغيل'); } }
  paintAudio(); renderMini(); if (state.tab === 'listen') render();
}
function togglePlay() {
  if (!audio.src) { playStation(state.station); return; }
  if (audio.paused) audio.play().catch(() => toast('تعذر التشغيل')); else audio.pause();
}
function stopAudio() { audio.pause(); audio.removeAttribute('src'); audio.load(); nowPlaying = null; renderMini(); paintAudio(); }

function paintAudio() {
  const playing = !!nowPlaying && !audio.paused;
  const btn = $('#bigPlay'); if (btn) btn.innerHTML = playing ? ICON.pause : ICON.play;
  const rec = $('#record'); if (rec) rec.classList.toggle('spin', playing);
  const arm = $('#arm'); if (arm) arm.classList.toggle('off', !playing);
  const sub = $('#stationSub'); if (sub) sub.textContent = playing ? 'شغّال دلوقتي · اضغط للإيقاف' : 'اضغط التشغيل';
  const np = $('#miniPlay'); if (np) np.innerHTML = playing ? ICON.pause : ICON.play;
}
function renderMini() {
  const el = $('#mini');
  if (!nowPlaying || !audio.src) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  const cached = state.downloads[nowPlaying.url];
  el.classList.remove('hidden');
  el.innerHTML = `<div class="mini-inner">
    <button data-act="miniToggle" aria-label="تشغيل">${audio.paused ? ICON.play : ICON.pause}</button>
    <div class="mini-meta"><div class="mini-title">${nowPlaying.title}</div><div class="mini-sub">${nowPlaying.sub}</div>
      <div class="progress"><i id="miniBar"></i></div></div>
    ${nowPlaying.kind === 'surah' && !cached ? `<button data-act="miniDownload" aria-label="تحميل">${ICON.down}</button>` : ''}
    ${cached ? `<span class="mini-sub" style="color:var(--gold-2)">محفوظة</span>` : ''}
    <button data-act="miniClose" aria-label="إغلاق">${ICON.x}</button>
  </div>`;
  tickMini();
}
function tickMini() {
  const bar = $('#miniBar'); if (!bar) return;
  if (audio.duration && isFinite(audio.duration)) bar.style.width = (audio.currentTime / audio.duration * 100) + '%';
  else bar.style.width = '0%';
}
audio.addEventListener('play', paintAudio);
audio.addEventListener('pause', paintAudio);
audio.addEventListener('timeupdate', tickMini);
audio.addEventListener('ended', () => {
  if (nowPlaying && nowPlaying.kind === 'surah' && nowPlaying.surah < 114) playSurah(nowPlaying.reciter, nowPlaying.surah + 1);
  else { paintAudio(); }
});
audio.addEventListener('error', () => { if (nowPlaying) toast('في مشكلة في الشبكة، جرّب تاني'); });

/* ================= theme ================= */
function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const ic = $('#themeIcon');
  if (ic) ic.innerHTML = state.theme === 'day'
    ? '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5Z"/>'
    : '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.2 5.2l1.6 1.6M17.2 17.2l1.6 1.6M18.8 5.2l-1.6 1.6M6.8 17.2l-1.6 1.6"/>';
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.setAttribute('content', state.theme === 'day' ? '#efe6d2' : '#06110d');
}
function toggleTheme() { state.theme = state.theme === 'day' ? 'night' : 'day'; store.set('theme', state.theme); applyTheme(); }

/* ================= icons ================= */
const ICON = {
  play: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="5" width="3.6" height="14" rx="1"/><rect x="13.4" y="5" width="3.6" height="14" rx="1"/></svg>',
  down: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10m0 0 4-4m-4 4-4-4M5 18h14"/></svg>',
  x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  back: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  prev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M17 5v14l-9-7zM7 5h2v14H7z"/></svg>',
  next: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l9-7zM15 5h2v14h-2z"/></svg>',
};

/* ================= prayer times ================= */
const PRAYERS = [['الفجر', 'Fajr'], ['الشروق', 'Sunrise'], ['الظهر', 'Dhuhr'], ['العصر', 'Asr'], ['المغرب', 'Maghrib'], ['العشاء', 'Isha']];
let timings = null, hijri = null, gregorian = null, timingsErr = false;

function dayKey() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

async function loadTimings(force) {
  const key = 'timings.' + state.city + '.' + state.method + '.' + dayKey();
  if (!force) {
    const c = store.get(key, null);
    if (c) { timings = c.t; hijri = c.h; gregorian = c.g; timingsErr = false; return true; }
  }
  try {
    const u = API_PRAYER + '?city=' + encodeURIComponent(state.city) + '&country=' + encodeURIComponent(state.country) + '&method=' + state.method;
    const r = await fetch(u); const j = await r.json();
    if (!j || !j.data || !j.data.timings) throw new Error('bad');
    timings = j.data.timings;
    hijri = j.data.date.hijri;
    gregorian = j.data.date.gregorian;
    timingsErr = false;
    store.set(key, { t: timings, h: hijri, g: gregorian });
    return true;
  } catch (e) { timingsErr = true; return false; }
}
function hm(hhmm) { const [h, m] = hhmm.split(':').map(Number); return { h, m }; }
function fmtTime(hhmm) {
  const { h, m } = hm(hhmm); const h12 = h % 12 === 0 ? 12 : h % 12;
  return AR(h12) + ':' + AR(String(m).padStart(2, '0')) + ' ' + (h < 12 ? 'ص' : 'م');
}
function nextPrayerInfo() {
  if (!timings) return null;
  const now = new Date();
  for (let i = 0; i < PRAYERS.length; i++) {
    const [ar, en] = PRAYERS[i]; const { h, m } = hm(timings[en]);
    const d = new Date(now); d.setHours(h, m, 0, 0);
    if (d > now) return { ar, en, time: timings[en], at: d, idx: i };
  }
  const { h, m } = hm(timings.Fajr); const d = new Date(now); d.setDate(d.getDate() + 1); d.setHours(h, m, 0, 0);
  return { ar: 'الفجر', en: 'Fajr', time: timings.Fajr, at: d, idx: 0 };
}
function leftText(at) {
  let s = Math.max(0, Math.round((at - new Date()) / 1000));
  const h = Math.floor(s / 3600); s -= h * 3600; const m = Math.floor(s / 60);
  if (h > 0) return 'بعد ' + AR(h) + ' ساعة و' + AR(m) + ' دقيقة';
  return 'بعد ' + AR(m) + ' دقيقة';
}
function hijriText() {
  if (!hijri) return '';
  return AR(hijri.day) + ' ' + hijri.month.ar + ' ' + AR(hijri.year) + ' هـ';
}

/* ================= tabbar & router ================= */
const TABS = [
  ['home', 'الرئيسية', '<path d="M4 11.5 12 4l8 7.5"/><path d="M6.5 10.5V20h11v-9.5"/>'],
  ['quran', 'المصحف', '<path d="M4 5.5c2.5-1 5.5-1 8 .8 2.5-1.8 5.5-1.8 8-.8v13c-2.5-1-5.5-1-8 .8-2.5-1.8-5.5-1.8-8-.8z"/><path d="M12 6.3v13"/>'],
  ['listen', 'استماع', '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="2.8" y="14" width="4" height="6" rx="1.6"/><rect x="17.2" y="14" width="4" height="6" rx="1.6"/>'],
  ['memorize', 'تحفيظ', '<path d="M12 4.5 3.5 8.5 12 12.5l8.5-4z"/><path d="M6.5 10.5V15c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3v-4.5"/>'],
  ['hadith', 'أحاديث', '<path d="M6 3.5h9l3 3V20H6z"/><path d="M9 9h6M9 12.5h6M9 16h4"/>'],
  ['adhkar', 'أذكار', '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5Z"/>'],
  ['me', 'أنا', '<circle cx="12" cy="8.5" r="3.7"/><path d="M4.5 20c.8-4 3.9-6 7.5-6s6.7 2 7.5 6"/>'],
];
function renderTabbar() {
  $('#tabbar').innerHTML = TABS.map(([id, name, path]) =>
    `<button class="tab ${state.tab === id ? 'active' : ''}" data-act="tab" data-tab="${id}">
      <svg viewBox="0 0 24 24">${path}</svg><span>${name}</span></button>`).join('');
}
function go(tab, opts) {
  state.tab = tab;
  if (opts && opts.surah) state.read.surah = opts.surah;
  window.scrollTo(0, 0);
  renderTabbar(); render();
}
function render() {
  const v = $('#view');
  if (state.tab === 'home') v.innerHTML = viewHome();
  else if (state.tab === 'quran') v.innerHTML = state.read.surah ? viewRead() : viewQuran();
  else if (state.tab === 'listen') v.innerHTML = viewListen();
  else if (state.tab === 'memorize') v.innerHTML = viewMemorize();
  else if (state.tab === 'hadith') v.innerHTML = viewHadith();
  else if (state.tab === 'adhkar') v.innerHTML = viewAdhkar();
  else if (state.tab === 'me') v.innerHTML = viewMe();
  afterRender();
}
function afterRender() {
  if (state.tab === 'home') paintAudio();
  renderMini();
  if (state.tab === 'quran' && state.read.surah) hydrateReader();
  if (state.tab === 'memorize') hydrateMemorize();
}

/* ================= home ================= */
function viewHome() {
  const st = STATIONS[state.station];
  const np = nextPrayerInfo();
  const pct = 7 + (state.station / Math.max(1, STATIONS.length - 1)) * 84;
  const times = timings ? PRAYERS.map(([ar, en]) => {
    const act = np && np.en === en;
    return `<div class="time-cell ${act ? 'active' : ''}"><div class="tc-name">${ar}</div><div class="tc-time">${fmtTime(timings[en])}</div></div>`;
  }).join('') : '';
  const dhikrTotal = ADHKAR.reduce((a, c) => a + c.items.length, 0);
  const dhikrDone = Object.keys(state.adhkar).filter(k => state.adhkar[k] > 0).length;
  return `
  <section class="card radio-card">
    <div class="card-head"><span class="dot"></span><span class="head-title">WIRD · ورد</span></div>
    <div class="grille"></div>
    <div class="tuner" id="tuner">
      <div class="tuner-nums">${[88, 92, 96, 100, 104, 108].map(n => `<span>${AR(n)}</span>`).join('')}</div>
      <div class="tuner-scale"></div>
      <div class="needle" id="needle" style="left:${pct}%;right:auto"></div>
      <div class="tuner-mhz">MHz</div>
    </div>
    <div class="station-panel">
      <span style="width:15px"></span>
      <div style="flex:1">
        <div class="station-name">${st.name}</div>
        <div class="station-sub" id="stationSub">${nowPlaying && nowPlaying.kind === 'radio' && !audio.paused ? 'شغّال دلوقتي · اضغط للإيقاف' : 'اضغط التشغيل'}</div>
      </div>
      <button class="menu-btn" data-act="openStations" aria-label="قائمة المحطات"><i></i><i></i><i></i></button>
    </div>
    <div class="deck">
      <div class="knob-wrap">
        <div class="knob" data-act="nextStation"><span class="line" style="transform:rotate(${-40 + state.station * 12}deg)"></span></div>
        <div class="knob-label">ضبط المحطة</div>
      </div>
      <div class="platter">
        <div class="record ${nowPlaying && !audio.paused ? 'spin' : ''}" id="record">
          <button class="play-btn" id="bigPlay" data-act="togglePlay" aria-label="تشغيل">${nowPlaying && !audio.paused ? ICON.pause : ICON.play}</button>
        </div>
        <svg class="arm ${nowPlaying && !audio.paused ? '' : 'off'}" id="arm" viewBox="0 0 74 120" fill="none">
          <circle cx="58" cy="15" r="9" fill="#171712" stroke="#c9a24a" stroke-width="1.2"/>
          <circle cx="58" cy="15" r="3" fill="#c9a24a" opacity=".8"/>
          <path d="M58 24 L58 60 Q58 84 40 92" stroke="#c9a24a" stroke-width="2.2" stroke-linecap="round"/>
          <rect x="26" y="86" width="18" height="9" rx="3" transform="rotate(-24 35 90)" fill="#efe4c8"/>
        </svg>
      </div>
      <div class="knob-wrap">
        <div class="knob" id="volKnob" data-act="volKnob"><span class="line" id="volLine" style="transform:rotate(${Math.round((audio.volume - .5) * 270)}deg)"></span></div>
        <div class="knob-label">الصوت</div>
      </div>
    </div>
    <div class="deck-nav">
      <button data-act="prevStation" aria-label="السابق">${ICON.prev}</button>
      <button data-act="nextStation" aria-label="التالي">${ICON.next}</button>
    </div>
  </section>

  <div class="pills">
    <button class="pill gold" data-act="playStation">راديو البيت</button>
    <button class="pill" data-act="tab" data-tab="listen">استمع لما تحب</button>
  </div>

  <p class="note"><b>راديو البيت:</b> إذاعة القرآن الكريم شغالة على طول. لو البث وقف، اضغط ▶ تاني. وتبدّل المحطة من العجلة اليمين أو من قائمة المحطات ☰.</p>

  <div class="sec-title"><h2>مواقيت الصلاة</h2><span>${state.city} · ${hijriText()}</span></div>
  <section class="card">
    ${np ? `<div class="prayer-next">
        <div><div class="pn-name">${np.ar}</div><div class="pn-left">${leftText(np.at)}</div></div>
        <div class="pn-time">${fmtTime(np.time)}</div>
      </div>` : `<div class="empty">${timingsErr ? 'تعذر جلب المواقيت، اتأكد من النت' : 'بيتم تحميل المواقيت…'}<br><button class="small-btn" data-act="reloadTimings" style="margin-top:10px">تحديث</button></div>`}
    ${times ? `<div class="times">${times}</div>` : ''}
  </section>

  <div class="sec-title"><h2>وردك</h2><span>${AR(dhikrDone)} من ${AR(dhikrTotal)}</span></div>
  <div class="list">
    <button class="list-item" data-act="tab" data-tab="quran">
      <span class="num">${AR(114)}</span>
      <span class="li-main"><span class="li-title">المصحف كامل</span><span class="li-sub">قراءة واستماع وتحميل السور</span></span>
      <span class="li-action">افتح</span>
    </button>
    <button class="list-item" data-act="tab" data-tab="memorize">
      <span class="num">◉</span>
      <span class="li-main"><span class="li-title">تحفيظ</span><span class="li-sub">تسميع آية آية بتكرار</span></span>
      <span class="li-action">افتح</span>
    </button>
    <button class="list-item" data-act="tab" data-tab="adhkar">
      <span class="num">☾</span>
      <span class="li-main"><span class="li-title">أذكار الصباح والمساء</span><span class="li-sub">عدّاد لكل ذكر</span></span>
      <span class="li-action">افتح</span>
    </button>
  </div>
  <p class="foot">المواقيت من Aladhan · التلاوات من mp3quran · نص المصحف من AlQuran Cloud</p>`;
}

/* ================= quran text ================= */
const textMem = {};
async function getSurahText(n) {
  if (textMem[n]) return textMem[n];
  const url = API_QURAN + n + '/quran-uthmani';
  try {
    const hit = await caches.match(url);
    if (hit) { const j = await hit.json(); textMem[n] = j.data; return j.data; }
  } catch (e) {}
  const r = await fetch(url);
  const j = await r.json();
  try { const c = await caches.open(TEXT_CACHE); c.put(url, new Response(JSON.stringify(j), { headers: { 'Content-Type': 'application/json' } })); } catch (e) {}
  textMem[n] = j.data;
  return j.data;
}
const DIA = /[\u064B-\u0652\u0670\u06D6-\u06ED]/g;
const DIA1 = /[\u064B-\u0652\u0670\u06D6-\u06ED]/;
function stripBasmala(t) {
  const bare = t.replace(DIA, '');
  if (bare.indexOf('بسم') !== 0) return t;
  const target = 'رحيم';
  const idx = bare.indexOf(target);
  if (idx < 0) return t;
  const want = idx + target.length;
  let bi = 0, oi = 0;
  for (; oi < t.length && bi < want; oi++) { if (!DIA1.test(t[oi])) bi++; }
  return t.slice(oi).replace(/^[\u064B-\u0652\u0670\u06D6-\u06ED\s]+/, '').trim() || t;
}

/* ================= quran list ================= */
function viewQuran() {
  const q = state.quranQ.trim();
  const rows = SURAHS.filter(s => !q || s[1].includes(q) || String(s[0]) === q).map(s => `
    <button class="list-item" data-act="openSurah" data-s="${s[0]}">
      <span class="num">${AR(s[0])}</span>
      <span class="li-main"><span class="li-title">سورة ${s[1]}</span><span class="li-sub">${AR(s[2])} آية · ${s[3]}</span></span>
      <span class="li-action">اقرأ</span>
    </button>`).join('');
  return `
  <div class="sec-title"><h2>المصحف كامل</h2><span>${AR(114)} سورة · رواية حفص</span></div>
  <input class="search" id="quranSearch" placeholder="ابحث باسم السورة أو رقمها" value="${q.replace(/"/g, '&quot;')}" data-act="quranSearch">
  <div class="list">${rows || '<div class="empty">مفيش سورة بالاسم ده</div>'}</div>
  <p class="foot">النص العثماني من AlQuran Cloud · بيتحفظ على الجهاز بعد أول فتح</p>`;
}

/* ================= reader ================= */
function viewRead() {
  const n = state.read.surah; const s = SURAHS[n - 1];
  return `
  <div class="reader-top">
    <button class="small-btn" data-act="closeSurah">${ICON.back}</button>
    <div class="reader-title">سورة ${s[1]}</div>
    <button class="small-btn" data-act="playCurrent">${ICON.play}</button>
  </div>
  <div class="row" style="justify-content:space-between;margin-bottom:8px">
    <span class="muted" style="font-size:11.5px">${AR(s[2])} آية · ${s[3]}</span>
    <span class="row" style="gap:6px">
      <button class="small-btn" data-act="fontMinus">أ-</button>
      <button class="small-btn" data-act="fontPlus">أ+</button>
    </span>
  </div>
  <div class="card" style="padding:16px 16px 20px">
    ${n !== 1 && n !== 9 ? '<div class="bismillah">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div>' : ''}
    <div id="ayahBox"><div class="skel" style="margin:8px 0"></div><div class="skel" style="margin:8px 0"></div><div class="skel" style="margin:8px 0"></div></div>
  </div>
  <p class="foot">${state.downloads[surahUrl(state.reciter, n)] ? 'السورة محفوظة على الجهاز ✓' : 'تقدر تحمّل السورة للاستماع أوفلاين من تبويب «استماع»'}</p>`;
}
async function hydrateReader() {
  const n = state.read.surah; const box = $('#ayahBox'); if (!box) return;
  try {
    const d = await getSurahText(n);
    if (!document.getElementById('ayahBox') || state.read.surah !== n) return;
    box.innerHTML = d.ayahs.map(a => {
      let t = a.text;
      if (a.numberInSurah === 1 && n !== 1) t = stripBasmala(t);
      return `<p class="ayah" style="font-size:${(22 * state.fs).toFixed(1)}px" data-ay="${a.numberInSurah}">${t}<span class="an">${AR(a.numberInSurah)}</span></p>`;
    }).join('');
  } catch (e) {
    box.innerHTML = '<div class="empty">تعذر تحميل النص. اتأكد من النت وجرب تاني.<br><button class="small-btn" data-act="retryText" style="margin-top:10px">إعادة المحاولة</button></div>';
  }
}

/* ================= listen + downloads ================= */
const dl = {}; // url -> {p, size}
function fmtSize(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' ميجا' : Math.round(b / 1024) + ' كيلو'; }

async function downloadSurah(ri, n) {
  const url = surahUrl(ri, n);
  if (state.downloads[url]) { toast('السورة محفوظة بالفعل'); return; }
  if (dl[url]) { toast('بيتم التحميل…'); return; }
  dl[url] = { p: 0 };
  paintDl(url);
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error('http ' + res.status);
    const total = +(res.headers.get('Content-Length') || 0);
    const reader = res.body.getReader();
    const chunks = []; let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      if (total) { dl[url].p = got / total; paintDl(url); }
    }
    const blob = new Blob(chunks, { type: 'audio/mpeg' });
    await idbPut(url, blob);
    state.downloads[url] = { surah: n, reciter: ri, size: blob.size, name: 'سورة ' + SURAHS[n - 1][1] + ' · ' + RECITERS[ri].name };
    store.set('downloads', state.downloads);
    delete dl[url];
    toast('اتحمّلت: ' + state.downloads[url].name);
    if (state.tab === 'listen') render();
  } catch (e) {
    delete dl[url];
    toast('التحميل فشل، جرّب تاني');
    paintDl(url);
  }
}
async function deleteDownload(url) {
  try { await idbDel(url); } catch (e) {}
  delete state.downloads[url];
  store.set('downloads', state.downloads);
  toast('اتمسحت من الجهاز');
  render();
}
function paintDl(url) {
  const el = document.getElementById('dl-' + btoa(url).replace(/[^a-z0-9]/gi, ''));
  if (!el) return;
  if (dl[url]) el.innerHTML = `<span style="color:var(--gold-2)">${Math.round(dl[url].p * 100)}%</span>`;
  else if (state.downloads[url]) el.innerHTML = 'محفوظة ✓';
  else el.innerHTML = ICON.down;
}
function dlId(url) { return 'dl-' + btoa(url).replace(/[^a-z0-9]/gi, ''); }

function viewListen() {
  const ri = state.reciter;
  const q = state.listenQ.trim();
  const surahs = SURAHS.filter(s => !q || s[1].includes(q) || String(s[0]) === q);
  const downs = Object.entries(state.downloads);
  const totalSize = downs.reduce((a, [, v]) => a + (v.size || 0), 0);
  return `
  <div class="sec-title"><h2>استماع وتحميل</h2><span>${downs.length ? AR(downs.length) + ' سورة محفوظة' : 'مفيش تحميلات'}</span></div>
  <div class="chips">
    ${RECITERS.map((r, i) => `<button class="chip ${i === ri ? 'on' : ''}" data-act="pickReciter" data-i="${i}">${r.name}</button>`).join('')}
  </div>
  ${downs.length ? `<div class="list" style="margin-bottom:12px">
      ${downs.map(([url, v]) => `<div class="list-item">
        <button class="num" data-act="playDownload" data-url="${url}" aria-label="تشغيل">${ICON.play}</button>
        <span class="li-main"><span class="li-title">${v.name}</span><span class="li-sub">محفوظة · ${fmtSize(v.size || 0)}</span></span>
        <button class="li-action" data-act="delDownload" data-url="${url}">مسح</button>
      </div>`).join('')}
    </div>
    <p class="foot" style="margin:0 0 14px">المساحة المستخدمة: ${fmtSize(totalSize)}</p>` : ''}
  <input class="search" placeholder="ابحث باسم السورة" value="${q.replace(/"/g, '&quot;')}" data-act="listenSearch">
  <div class="list">
    ${surahs.map(s => {
      const url = surahUrl(ri, s[0]);
      const has = state.downloads[url];
      const isNow = nowPlaying && nowPlaying.kind === 'surah' && nowPlaying.surah === s[0] && nowPlaying.reciter === ri;
      return `<div class="list-item">
        <button class="num" data-act="playSurahRow" data-s="${s[0]}" aria-label="تشغيل">${isNow && !audio.paused ? ICON.pause : ICON.play}</button>
        <span class="li-main" data-act="playSurahRow" data-s="${s[0]}">
          <span class="li-title">سورة ${s[1]} · ${AR(s[0])}</span>
          <span class="li-sub">${AR(s[2])} آية · ${s[3]}</span>
        </span>
        <button class="li-action" id="${dlId(url)}" data-act="${has ? 'noop' : 'download'}" data-s="${s[0]}" data-url="${url}">
          ${has ? 'محفوظة ✓' : ICON.down}
        </button>
      </div>`;
    }).join('')}
  </div>
  <p class="foot">التلاوات من mp3quran.net · التحميل بيحفظ السورة على الموبايل وتشتغل من غير نت</p>`;
}

/* ================= memorize ================= */
const memAudio = new Audio();
let mem = { playing: false, repLeft: 0, cur: 1 };
function memUrl(s, a) { return AYAH_AUDIO + pad3(s) + pad3(a) + '.mp3'; }

function viewMemorize() {
  if (!state.mem.surah) {
    const picks = [1, 112, 113, 114, 108, 103, 99, 36, 55, 67, 18, 2];
    return `
    <div class="sec-title"><h2>تحفيظ</h2><span>تسميع آية آية</span></div>
    <p class="note" style="margin-top:0">اختار السورة، حدّد عدد التكرار، والتطبيق هيقرأ الآية عليك بالعدد اللي تحبه وبعدين ينتقل لللي بعدها. تقدر تخفي النص وتسمّع من غير ما تشوف.</p>
    <div class="chips">
      ${picks.map(n => `<button class="chip" data-act="memPick" data-s="${n}">سورة ${SURAHS[n - 1][1]}</button>`).join('')}
    </div>
    <div class="list">
      ${SURAHS.map(s => `<button class="list-item" data-act="memPick" data-s="${s[0]}">
        <span class="num">${AR(s[0])}</span>
        <span class="li-main"><span class="li-title">سورة ${s[1]}</span><span class="li-sub">${AR(s[2])} آية</span></span>
        <span class="li-action">حفظ</span></button>`).join('')}
    </div>`;
  }
  const n = state.mem.surah;
  return `
  <div class="reader-top">
    <button class="small-btn" data-act="memBack">${ICON.back}</button>
    <div class="reader-title">سورة ${SURAHS[n - 1][1]}</div>
    <button class="small-btn" data-act="memPlay" aria-label="تشغيل">${mem.playing ? ICON.pause : ICON.play}</button>
  </div>
  <div class="card" style="padding:12px">
    <div class="spread" style="margin-bottom:10px">
      <span class="muted" style="font-size:11.5px">تكرار كل آية</span>
      <span class="row" style="gap:6px">
        ${[1, 3, 5, 10].map(r => `<button class="small-btn ${state.mem.rep === r ? 'on' : ''}" data-act="memRep" data-r="${r}">${AR(r)}×</button>`).join('')}
      </span>
    </div>
    <div class="spread">
      <span class="muted" style="font-size:11.5px" id="memStatus">${mem.playing ? 'بيقرأ…' : 'وقف'}</span>
      <span class="row" style="gap:6px">
        <button class="small-btn" data-act="memHide">${state.mem.hide ? 'إظهار النص' : 'إخفاء النص'}</button>
        <button class="small-btn" data-act="memStop">إيقاف</button>
      </span>
    </div>
  </div>
  <div class="card" id="memBox" style="margin-top:12px"><div class="skel"></div></div>`;
}
async function hydrateMemorize() {
  const n = state.mem.surah; const box = $('#memBox'); if (!box || !n) return;
  try {
    const d = await getSurahText(n);
    if (!document.getElementById('memBox') || state.mem.surah !== n) return;
    box.innerHTML = d.ayahs.map(a => {
      let t = (a.numberInSurah === 1 && n !== 1) ? stripBasmala(a.text) : a.text;
      const hidden = state.mem.hide ? 'color:transparent;text-shadow:0 0 12px rgba(239,231,211,.55)' : '';
      return `<p class="ayah" data-may="${a.numberInSurah}" style="font-size:${(21 * state.fs).toFixed(1)}px;${hidden}">
        <button class="small-btn" style="float:inline-start;margin-inline-end:8px;font-size:10px" data-act="memAyah" data-a="${a.numberInSurah}">${ICON.play}</button>
        ${t}<span class="an">${AR(a.numberInSurah)}</span></p>`;
    }).join('');
  } catch (e) { box.innerHTML = '<div class="empty">تعذر تحميل النص</div>'; }
}
function memPlayFrom(ayah) {
  mem.cur = ayah || 1;
  mem.repLeft = state.mem.rep;
  mem.playing = true;
  const n = state.mem.surah;
  memAudio.src = memUrl(n, mem.cur);
  memAudio.play().catch(() => { toast('تعذر تشغيل التلاوة'); mem.playing = false; });
  markMem();
}
function markMem() {
  $$('.ayah[data-may]').forEach(p => p.classList.toggle('playing', +p.dataset.may === mem.cur));
  const st = $('#memStatus'); if (st) st.textContent = mem.playing ? 'بيقرأ الآية ' + AR(mem.cur) + ' · فاضل ' + AR(mem.repLeft) + ' تكرار' : 'وقف';
  const btn = $('.reader-top .small-btn:last-child'); if (btn) btn.innerHTML = mem.playing ? ICON.pause : ICON.play;
}
memAudio.addEventListener('ended', () => {
  const n = state.mem.surah;
  if (!mem.playing) return;
  mem.repLeft--;
  if (mem.repLeft > 0) { memAudio.currentTime = 0; memAudio.play(); }
  else if (mem.cur < SURAHS[n - 1][2]) { mem.cur++; mem.repLeft = state.mem.rep; memAudio.src = memUrl(n, mem.cur); memAudio.play(); }
  else { mem.playing = false; memAudio.pause(); }
  markMem();
});
function memStop() { mem.playing = false; memAudio.pause(); markMem(); }

/* ================= adhkar ================= */
function viewAdhkar() {
  const cat = ADHKAR.find(c => c.id === state.adhkarCat) || ADHKAR[0];
  return `
  <div class="sec-title"><h2>أذكار</h2><span>اضغط العدّاد لكل ذكر</span></div>
  <div class="chips">
    ${ADHKAR.map(c => `<button class="chip ${c.id === cat.id ? 'on' : ''}" data-act="adhkarCat" data-id="${c.id}">${c.name}</button>`).join('')}
  </div>
  ${cat.items.map((it, i) => {
    const key = cat.id + '.' + i;
    const done = state.adhkar[key] || 0;
    return `<div class="dhikr">
      <p>${it.t.replace(/\n/g, '<br>')}</p>
      <div class="dh-foot">
        <span class="dh-src">${it.src || ''}</span>
        <button class="counter ${done >= it.n ? 'done' : ''}" data-act="dhikrTap" data-key="${key}" data-n="${it.n}">
          ${AR(done)} / ${AR(it.n)}
        </button>
      </div>
    </div>`;
  }).join('')}
  <button class="pill" data-act="dhikrReset" style="display:block;margin:6px auto 0">تصفير عدّادات «${cat.name}»</button>
  <p class="foot">النصوص من حصن المسلم · الأذكار بتتحفظ على الجهاز</p>`;
}

/* ================= hadith ================= */
function viewHadith() {
  return `
  <div class="sec-title"><h2>أحاديث</h2><span>${AR(HADITHS.length)} حديث</span></div>
  ${HADITHS.map(h => `<div class="hadith"><p>«${h.t}»</p><div class="h-src">${h.s}</div></div>`).join('')}
  <p class="foot">أحاديث مختارة من الصحيحين والسنن</p>`;
}

/* ================= me / settings ================= */
let deferredPrompt = null;
function viewMe() {
  const downs = Object.entries(state.downloads);
  const total = Object.values(state.downloads).reduce((a, v) => a + (v.size || 0), 0);
  return `
  <div class="sec-title"><h2>أنا</h2><span>الإعدادات</span></div>
  <div class="card">
    <div class="spread" style="margin-bottom:12px">
      <span style="font-size:13px">المدينة</span>
      <span class="row" style="gap:8px">
        <input class="search" id="cityInput" value="${state.city}" style="width:130px;margin:0;padding:8px 10px;font-size:12px">
        <button class="small-btn" data-act="saveCity">حفظ</button>
      </span>
    </div>
    <div class="spread" style="margin-bottom:12px">
      <span style="font-size:13px">طريقة الحساب</span>
      <select id="methodSel" class="search" style="width:170px;margin:0;padding:8px 10px;font-size:12px;background:var(--card2);color:var(--text)">
        <option value="5" ${state.method == 5 ? 'selected' : ''}>الهيئة المصرية</option>
        <option value="4" ${state.method == 4 ? 'selected' : ''}>أم القرى</option>
        <option value="3" ${state.method == 3 ? 'selected' : ''}>رابطة العالم الإسلامي</option>
        <option value="2" ${state.method == 2 ? 'selected' : ''}>ISNA</option>
      </select>
    </div>
    <div class="spread">
      <span style="font-size:13px">الوضع</span>
      <button class="small-btn" data-act="theme">${state.theme === 'day' ? 'نهاري ☀' : 'ليلي ☾'}</button>
    </div>
  </div>

  <div class="sec-title"><h2>التحميلات</h2><span>${AR(downs.length)} سورة · ${fmtSize(total)}</span></div>
  <div class="card">
    ${downs.length ? `<div class="list" style="border:0">
      ${downs.map(([url, v]) => `<div class="list-item" style="padding-inline:0">
        <span class="li-main"><span class="li-title">${v.name}</span><span class="li-sub">${fmtSize(v.size || 0)}</span></span>
        <button class="li-action" data-act="delDownload" data-url="${url}">مسح</button>
      </div>`).join('')}
    </div>
    <button class="pill" data-act="clearDownloads" style="display:block;margin:8px auto 0">مسح كل التحميلات</button>`
      : '<div class="empty">مفيش سور محفوظة. حمّل من تبويب «استماع» وتشتغل من غير نت.</div>'}
  </div>

  <div class="sec-title"><h2>التطبيق</h2><span></span></div>
  <div class="card">
    ${deferredPrompt ? `<button class="pill gold" data-act="install" style="display:block;margin:0 auto 12px">ثبّت التطبيق على الشاشة الرئيسية</button>` : ''}
    <p class="muted" style="font-size:12px;line-height:2;margin:0">
      للتثبيت: افتح اللينك من كروم على الأندرويد، واضغط قائمة ⋮ ثم <b style="color:var(--gold-2)">«إضافة إلى الشاشة الرئيسية»</b>.
      التطبيق هيشتغل زي أي تطبيق تاني، ومن غير نت في التلاوات اللي حمّلتها.
    </p>
  </div>
  <p class="foot">ورد · راديو قرآن ومصحف ومواقيت وأذكار<br>المواقيت Aladhan · التلاوات mp3quran · النص AlQuran Cloud</p>`;
}

/* ================= interactions ================= */
function sheetStations() {
  const old = $('#sheet'); if (old) old.remove();
  const d = document.createElement('div');
  d.id = 'sheet';
  d.style.cssText = 'position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center';
  d.innerHTML = `<div style="width:100%;max-width:520px;background:var(--card);border:1px solid var(--line);border-radius:20px 20px 0 0;padding:16px 14px calc(18px + env(safe-area-inset-bottom))">
    <div class="spread" style="margin-bottom:10px"><span style="color:var(--gold-2);font-size:14px;font-weight:600">المحطات</span><button class="small-btn" data-act="closeSheet">إغلاق</button></div>
    <div class="list">${STATIONS.map((s, i) => `<button class="list-item" data-act="pickStation" data-i="${i}">
      <span class="num">${AR(Math.round(s.freq * 10) / 10)}</span>
      <span class="li-main"><span class="li-title">${s.name}</span><span class="li-sub">${s.sub}</span></span>
      <span class="li-action">${i === state.station ? 'شغالة' : 'شغّل'}</span></button>`).join('')}</div>
  </div>`;
  d.addEventListener('click', e => { if (e.target === d) d.remove(); });
  document.body.appendChild(d);
}

async function playCached(url, name, sub) {
  nowPlaying = { kind: 'surah', title: name, sub: sub, url: url, reciter: state.reciter, surah: (state.downloads[url] || {}).surah || 1 };
  try {
    const blob = await idbGet(url);
    if (blob) { if (objUrl) URL.revokeObjectURL(objUrl); objUrl = URL.createObjectURL(blob); audio.src = objUrl; }
    else audio.src = url;
  } catch (e) { audio.src = url; }
  audio.play().catch(() => toast('تعذر التشغيل'));
  renderMini(); paintAudio();
}

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act;
  switch (act) {
    case 'theme': toggleTheme(); if (state.tab === 'me') render(); break;
    case 'tab': go(el.dataset.tab); break;
    case 'playStation': playStation(state.station); break;
    case 'togglePlay': togglePlay(); break;
    case 'prevStation': state.station = (state.station - 1 + STATIONS.length) % STATIONS.length; store.set('station', state.station); if (nowPlaying && nowPlaying.kind === 'radio') playStation(state.station); else render(); break;
    case 'nextStation': state.station = (state.station + 1) % STATIONS.length; store.set('station', state.station); if (nowPlaying && nowPlaying.kind === 'radio') playStation(state.station); else render(); break;
    case 'openStations': sheetStations(); break;
    case 'closeSheet': { const s = $('#sheet'); if (s) s.remove(); break; }
    case 'pickStation': { const s = $('#sheet'); if (s) s.remove(); playStation(+el.dataset.i); render(); break; }
    case 'openSurah': go('quran', { surah: +el.dataset.s }); break;
    case 'closeSurah': state.read.surah = null; render(); break;
    case 'playCurrent': playSurah(state.reciter, state.read.surah); break;
    case 'fontPlus': state.fs = Math.min(1.6, state.fs + 0.1); store.set('fs', state.fs); render(); break;
    case 'fontMinus': state.fs = Math.max(0.8, state.fs - 0.1); store.set('fs', state.fs); render(); break;
    case 'retryText': hydrateReader(); break;
    case 'pickReciter': state.reciter = +el.dataset.i; store.set('reciter', state.reciter); render(); break;
    case 'playSurahRow': playSurah(state.reciter, +el.dataset.s); break;
    case 'download': downloadSurah(state.reciter, +el.dataset.s); break;
    case 'delDownload': deleteDownload(el.dataset.url); break;
    case 'playDownload': {
      const v = state.downloads[el.dataset.url] || {};
      playCached(el.dataset.url, v.name || 'سورة', 'من الجهاز · أوفلاين');
      break;
    }
    case 'reloadTimings': await loadTimings(true); render(); break;
    case 'memPick': state.mem.surah = +el.dataset.s; state.mem.hide = false; render(); break;
    case 'memBack': state.mem.surah = 0; memStop(); render(); break;
    case 'memRep': state.mem.rep = +el.dataset.r; store.set('memRep', state.mem.rep); render(); break;
    case 'memHide': state.mem.hide = !state.mem.hide; render(); break;
    case 'memAyah': memPlayFrom(+el.dataset.a); break;
    case 'memPlay': mem.playing ? memStop() : memPlayFrom(mem.cur); break;
    case 'memStop': memStop(); break;
    case 'adhkarCat': state.adhkarCat = el.dataset.id; store.set('adhkarCat', state.adhkarCat); render(); break;
    case 'dhikrTap': {
      const k = el.dataset.key, n = +el.dataset.n;
      const cur = Math.min(n, (state.adhkar[k] || 0) + 1);
      state.adhkar[k] = cur; store.set('adhkar', state.adhkar);
      el.textContent = AR(cur) + ' / ' + AR(n);
      el.classList.toggle('done', cur >= n);
      if (cur >= n && navigator.vibrate) navigator.vibrate(20);
      break;
    }
    case 'dhikrReset': {
      const cat = state.adhkarCat;
      Object.keys(state.adhkar).forEach(k => { if (k.indexOf(cat + '.') === 0) delete state.adhkar[k]; });
      store.set('adhkar', state.adhkar); render(); break;
    }
    case 'saveCity': {
      const v = ($('#cityInput').value || '').trim();
      if (v) { state.city = v; store.set('city', v); }
      await loadTimings(true); render(); toast('اتحفظت المدينة: ' + state.city); break;
    }
    case 'clearDownloads': {
      for (const u of Object.keys(state.downloads)) { try { await idbDel(u); } catch (e) {} }
      state.downloads = {}; store.set('downloads', {}); toast('اتمسحت كل التحميلات'); render(); break;
    }
    case 'install': {
      if (deferredPrompt) { deferredPrompt.prompt(); const r = await deferredPrompt.userChoice; deferredPrompt = null; if (r.outcome === 'accepted') toast('اتثبّت، دور على أيقونة ورد'); render(); }
      break;
    }
    case 'miniToggle': togglePlay(); break;
    case 'miniClose': stopAudio(); break;
    case 'miniDownload': if (nowPlaying && nowPlaying.kind === 'surah') downloadSurah(nowPlaying.reciter, nowPlaying.surah); break;
    default: break;
  }
});

document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'quranSearch') {
    state.quranQ = el.value;
    const q = el.value.trim();
    const rows = SURAHS.filter(s => !q || s[1].includes(q) || String(s[0]) === q).map(s => `
      <button class="list-item" data-act="openSurah" data-s="${s[0]}">
        <span class="num">${AR(s[0])}</span>
        <span class="li-main"><span class="li-title">سورة ${s[1]}</span><span class="li-sub">${AR(s[2])} آية · ${s[3]}</span></span>
        <span class="li-action">اقرأ</span></button>`).join('');
    const list = el.nextElementSibling;
    if (list) list.innerHTML = rows || '<div class="empty">مفيش سورة بالاسم ده</div>';
  }
  if (el.getAttribute('data-act') === 'listenSearch') {
    state.listenQ = el.value;
    const q = el.value.trim();
    const ri = state.reciter;
    const rows = SURAHS.filter(s => !s[1] || !q || s[1].includes(q) || String(s[0]) === q);
    const list = el.nextElementSibling;
    if (list && list.classList.contains('list')) {
      list.innerHTML = rows.map(s => {
        const url = surahUrl(ri, s[0]);
        const has = state.downloads[url];
        return `<div class="list-item">
          <button class="num" data-act="playSurahRow" data-s="${s[0]}">${ICON.play}</button>
          <span class="li-main" data-act="playSurahRow" data-s="${s[0]}">
            <span class="li-title">سورة ${s[1]} · ${AR(s[0])}</span>
            <span class="li-sub">${AR(s[2])} آية · ${s[3]}</span></span>
          <button class="li-action" id="${dlId(url)}" data-act="${has ? 'noop' : 'download'}" data-s="${s[0]}" data-url="${url}">${has ? 'محفوظة ✓' : ICON.down}</button>
        </div>`;
      }).join('');
    }
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'methodSel') { state.method = +e.target.value; store.set('method', state.method); loadTimings(true).then(render); }
});

/* knob + tuner gestures */
document.addEventListener('pointerdown', e => {
  const knob = e.target.closest('#volKnob');
  if (knob) {
    const startY = e.clientY, startVol = audio.volume;
    const move = ev => {
      const v = Math.max(0, Math.min(1, startVol + (startY - ev.clientY) / 140));
      audio.volume = v;
      const line = $('#volLine'); if (line) line.style.transform = 'rotate(' + Math.round((v - .5) * 270) + 'deg)';
    };
    const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
    return;
  }
  const tuner = e.target.closest('#tuner');
  if (tuner) {
    const r = tuner.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    state.station = Math.round(p * (STATIONS.length - 1));
    store.set('station', state.station);
    if (nowPlaying && nowPlaying.kind === 'radio') playStation(state.station); else render();
  }
});

/* ================= init ================= */
function setMediaMeta() {
  if (!('mediaSession' in navigator) || !nowPlaying) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: nowPlaying.title, artist: nowPlaying.sub, album: 'ورد' });
    navigator.mediaSession.setActionHandler('play', () => audio.play());
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
  } catch (e) {}
}
const _origPaint = paintAudio;
paintAudio = function () { _origPaint(); setMediaMeta(); };

async function init() {
  applyTheme();
  state.mem.rep = store.get('memRep', 3);
  renderTabbar();
  render();
  await loadTimings();
  if (state.tab === 'home') render();
  const t = new URLSearchParams(location.search).get('tab');
  if (t && TABS.some(x => x[0] === t)) go(t);
  setInterval(() => {
    if (state.tab === 'home' && timings) {
      const np = nextPrayerInfo();
      const l = document.querySelector('.pn-left');
      if (l && np) l.textContent = leftText(np.at);
    }
  }, 20000);
  window.addEventListener('beforeinstallprompt', ev => {
    ev.preventDefault(); deferredPrompt = ev;
    if (state.tab === 'me') render();
  });
  if ('serviceWorker' in navigator) {
    const reg = () => navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e && e.message));
    if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg);
  }
}
init();
