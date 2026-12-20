/* منظومة الطالب الذكية – منطق التطبيق */
{
const SUBJ = window.SUBJECTS, C = window.CONTENT || {};
const DAYS = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
const ACTS = ["فهم الدرس","الحفظ","حل الأسئلة","المراجعة","اختبار ذاتي"];
const KEY = "smart-student-v1";

/* ---------- فهرسة المنهج ---------- */
const LES = {}, UNIT = {}, LIST = [];
for (const s of SUBJ) for (const u of s.units) {
  UNIT[u.id] = {...u, s};
  for (const [id, title, p] of u.lessons) { const l = {id, title, p, u, s, c: C[id] || null}; LES[id] = l; LIST.push(l); }
}
const subjOf = id => SUBJ.find(s => s.id === id);

/* ---------- الحالة والحفظ ---------- */
const blank = () => ({v:1, name:"", examDate:"", lessons:{}, last:"", exams:[], mistakes:{}, words:{}, myWords:[], notes:{}, schedule:null, daily:{}, cardMiss:{}, updated:0});
let S = blank();
try { const raw = localStorage.getItem(KEY); if (raw) S = Object.assign(blank(), JSON.parse(raw)); } catch (e) {}
/* نقل التقدم من النسخة القديمة للتطبيق (أندرويد) */
try { if (window.Android && Android.takeStash) { const old = Android.takeStash(); if (old) { const o = JSON.parse(old); if (o && (o.updated || 0) > (S.updated || 0)) { S = Object.assign(blank(), o); localStorage.setItem(KEY, JSON.stringify(S)); } } } } catch (e) {}
let db = null, dbUid = null, dbReady = false, saveT = null;
function save() {
  S.updated = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  clearTimeout(saveT); saveT = setTimeout(pushDb, 1500);
}
async function pushDb() {
  if (!db || !dbReady) return;
  try {
    const {notes, ...rest} = S;
    await db.doc(`data/users/${dbUid}/state`).set({json: JSON.stringify(rest), updated: S.updated});
    await db.doc(`data/users/${dbUid}/notes`).set({json: JSON.stringify(notes || {}), updated: S.updated});
  } catch (e) {}
}
async function initDb() {
  try {
    if (!window.claude?.use) return;
    const [d, u] = await Promise.all([claude.use("db"), claude.use("user")]);
    if (!d || !u) return;
    const id = await u.id(); if (!id) return;
    db = d; dbUid = id;
    const timer = new Promise(r => setTimeout(() => r("timeout"), 10000));
    const got = await Promise.race([Promise.all([db.doc(`data/users/${id}/state`).get(), db.doc(`data/users/${id}/notes`).get()]), timer]);
    if (got === "timeout") return;
    const [st, nt] = got;
    if (st.exists) {
      const r = st.data();
      if ((r.updated || 0) > (S.updated || 0)) {
        S = Object.assign(blank(), JSON.parse(r.json));
        if (nt.exists) S.notes = JSON.parse(nt.data().json || "{}");
        try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
        dbReady = true; render(); toast("تم جلب تقدمك المحفوظ");
        return;
      }
      dbReady = true; if ((S.updated || 0) > (r.updated || 0)) pushDb();
    } else if (!st.metadata?.fromCache) { dbReady = true; if (S.updated) pushDb(); }
  } catch (e) {}
}

/* ---------- أدوات ---------- */
const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const $ = s => document.querySelector(s);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pct = (a, b) => b ? Math.round(a * 100 / b) : 0;
const isEn = t => /^[\x00-\x7F°²³⁴√πθ·–—…’‘“”\s]+$/.test(t) && /[A-Za-z]/.test(t);
function toast(m) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => t.hidden = true, 2400); }
function day() { const k = today(); return S.daily[k] ||= {q:0, ok:0, l:[]}; }
const L = id => S.lessons[id] ||= {done:false, best:null, tries:0, opened:0};
const spkIcon = '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/></svg>';

/* النطق */
let tts = null;
(async () => { try { tts = await window.claude?.use?.("tts"); } catch (e) {} })();
async function speak(text) {
  try { if (window.Android && Android.speak) { Android.speak(text); return; } } catch (e) {}
  try { if (tts) { await tts.speak(text, {language: "en", rate: 0.85}); return; } } catch (e) {}
  try { const u = new SpeechSynthesisUtterance(text); u.lang = "en-US"; u.rate = .85; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { toast("النطق غير متوفر هنا"); }
}
const spk = t => `<button class="spk" data-say="${esc(t)}" aria-label="استمع">${spkIcon}</button>`;

/* ---------- حسابات التقدم ---------- */
function subjStats(s) {
  let n = 0, d = 0, ready = 0;
  for (const u of s.units) for (const [id] of u.lessons) { n++; if (S.lessons[id]?.done) d++; if (C[id]) ready++; }
  return {n, d, ready, p: pct(d, n)};
}
function unitStats(u) { let n = u.lessons.length, d = u.lessons.filter(([id]) => S.lessons[id]?.done).length; return {n, d}; }
function allStats() { let n = LIST.length, d = LIST.filter(l => S.lessons[l.id]?.done).length; return {n, d, p: pct(d, n)}; }

/* كل الأسئلة */
function questionsOf(lid) { const c = C[lid]; return c?.quiz ? c.quiz.map((q, i) => ({lid, i, q})) : []; }
function bank(filter) { return LIST.filter(filter || (() => true)).flatMap(l => questionsOf(l.id)); }
/* كل الكلمات */
function allWords() {
  const m = new Map();
  for (const l of LIST) {
    const c = C[l.id]; if (!c) continue;
    const add = (w, src) => { const k = w[0].trim().toLowerCase(); if (!m.has(k)) m.set(k, {en: w[0], pr: w[1], ar: w[2], lid: src}); };
    (c.words || []).forEach(w => add(w, l.id));
    for (const b of c.explain || []) if (b.ex?.words) b.ex.words.forEach(w => add(w, l.id));
  }
  for (const w of S.myWords) { const k = w.en.trim().toLowerCase(); if (!m.has(k)) m.set(k, {...w, lid: "mine"}); }
  return [...m.values()];
}
const wstat = en => S.words[en.trim().toLowerCase()] || {s: "new", wrong: 0};
function setW(en, patch) { const k = en.trim().toLowerCase(); S.words[k] = Object.assign({s: "new", wrong: 0}, S.words[k], patch, {ts: Date.now()}); save(); }

/* ---------- التوجيه ---------- */
let exam = null; // امتحان جاري
function go(h) { if (location.hash === "#" + h) render(); else location.hash = h; }
addEventListener("hashchange", render);
function render() {
  const h = location.hash.slice(1) || "home";
  document.querySelectorAll("nav.tabs a").forEach(a => {
    const t = a.dataset.t;
    a.classList.toggle("on", h === t || (t === "subjects" && /^(s|l)-/.test(h)) || (t === "exams" && /^(exam|bank|mistakes)/.test(h)) || (t === "more" && /^(schedule|notes|settings|report|search|team|chat-)/.test(h)));
  });
  const v = $("#view");
  let html;
  if (h === "home") html = vHome();
  else if (h === "subjects") html = vSubjects();
  else if (h.startsWith("s-")) html = vSubject(h.slice(2));
  else if (h.startsWith("l-")) html = vLesson(h.slice(2));
  else if (h === "english") html = vEnglish();
  else if (h === "exams") html = vExams();
  else if (h === "exam") html = vExam();
  else if (h === "bank") html = vBank();
  else if (h === "mistakes") html = vMistakes();
  else if (h === "schedule") html = vSchedule();
  else if (h === "notes") html = vNotes();
  else if (h === "search") html = vSearch();
  else if (h === "settings") html = vSettings();
  else if (h === "more") html = vMore();
  else if (window.SOCIAL?.match?.(h)) html = window.SOCIAL.view(h);
  else if (h === "team" && window.vTeam) html = window.vTeam();
  else html = vHome();
  v.innerHTML = html;
  if (!lessonTabKeep) scrollTo(0, 0);
  lessonTabKeep = false;
  after(h);
  try { window.TEAM?.after?.(h); } catch (e) {}
  try { window.SOCIAL?.after?.(h); } catch (e) {}
}
let lessonTabKeep = false;

/* ---------- الرئيسية ---------- */
function metro() {
  return `<div class="metro" role="list">${SUBJ.map(s => {
    const st = subjStats(s);
    const stations = s.units.map(u => { const x = unitStats(u); const cls = x.d === x.n ? "full" : x.d ? "half" : ""; return `<span class="st ${cls}" title="${esc(u.name)}"></span>`; }).join("");
    return `<a class="mline" role="listitem" href="#s-${s.id}" style="--c:${s.color}"><span class="nm">${esc(s.name)}</span><span class="track"><span class="fill" style="width:${st.p}%"></span>${stations}</span><span class="pc">${st.p}%</span></a>`;
  }).join("")}</div>`;
}
function vHome() {
  const a = allStats(), last = LES[S.last];
  const daysLeft = S.examDate ? Math.ceil((new Date(S.examDate + "T00:00") - new Date(today() + "T00:00")) / 864e5) : null;
  const mist = Object.keys(S.mistakes).length, known = Object.values(S.words).filter(w => w.s === "known").length;
  const wd = new Date().getDay(), plan = (S.schedule || genSchedule(120, 6))[wd] || [];
  const weak = weakPoints().slice(0, 5);
  const last7 = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); const k = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; return {lab: DAYS[d.getDay()].slice(0, 3), v: S.daily[k]?.q || 0}; });
  const mx = Math.max(5, ...last7.map(x => x.v));
  const ex = S.exams.slice(-8);
  return `
  <section class="sec" style="margin-top:6px">
    <p class="mute small" style="margin:0">السادس المهني – تجميع وصيانة الحاسوب</p>
    <h1>${S.name ? "هلا " + esc(S.name) : "هلا بيك"}</h1>
    <div class="row">
      ${last ? `<a class="btn p" href="#l-${last.id}">كمّل: ${esc(last.title)}</a>` : `<a class="btn p" href="#l-en-u1-passage">ابدأ أول درس</a>`}
      ${daysLeft !== null ? `<span class="pill">${daysLeft >= 0 ? `باقي ${daysLeft} يوم للامتحان` : "الامتحانات خلصت"}</span>` : `<a class="pill" href="#settings">حدد موعد الامتحان</a>`}
      ${S.name ? "" : `<a class="pill" href="#settings">اكتب اسمك</a>`}
    </div>
  </section>
  ${metro()}
  <section class="sec"><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,140px),1fr))">
    <div class="card stat"><b>${a.p}%</b><span>الإنجاز الكلي</span></div>
    <div class="card stat"><b>${a.d}</b><span>درس مكتمل</span></div>
    <div class="card stat"><b>${a.n - a.d}</b><span>درس متبقي</span></div>
    <a class="card stat" href="#english" style="text-decoration:none;color:inherit"><b>${known}</b><span>كلمة إنكليزية محفوظة</span></a>
    <a class="card stat" href="#mistakes" style="text-decoration:none;color:inherit"><b>${mist}</b><span>سؤال بسجل الأخطاء</span></a>
    <div class="card stat"><b>${S.exams.length}</b><span>اختبار مسوّي</span></div>
  </div></section>
  <section class="sec"><h2>خطة اليوم <span class="mute small">${DAYS[wd]}</span></h2>
    ${plan.length ? plan.map(it => { const s = subjOf(it.s); return `<div class="li" style="--c:${s?.color}"><span class="dot" style="background:${s?.color}"></span><span class="t">${esc(s?.name || "")} – ${esc(it.a)}</span><span class="mute">${it.m} د</span></div>`; }).join("") : `<p class="mute">اليوم استراحة. إذا عندك وقت سوّي مراجعة قبل النوم.</p>`}
    <div class="row" style="margin-top:10px"><a class="btn s" href="#schedule">عدّل الجدول</a><button class="btn s" data-act="bed">مراجعة قبل النوم</button></div>
  </section>
  <section class="sec"><h2>نسبة إنجاز المواد</h2>
    ${SUBJ.map(s => { const st = subjStats(s); return `<a class="li" href="#s-${s.id}" style="--c:${s.color}"><span class="dot" style="background:${s.color}"></span><span class="t">${esc(s.name)}<div class="bar" style="margin-top:6px"><i style="width:${st.p}%;background:${s.color}"></i></div></span><span class="small mute">${st.d}/${st.n}</span></a>`; }).join("")}
  </section>
  <section class="sec"><h2>نقاط الضعف</h2>
    ${weak.length ? weak.map(w => `<a class="li" href="#l-${w.id}"><span class="dot" style="background:${LES[w.id].s.color}"></span><span class="t">${esc(LES[w.id].title)}<div class="small mute">${esc(w.why)}</div></span></a>`).join("") : `<p class="mute">بعد ما تسوي اختبارات، هنا تطلعلك الدروس اللي تحتاج تعيدها.</p>`}
  </section>
  <section class="sec"><h2>تقرير التقدم</h2>
    <div class="grid">
      <div class="card"><h3>نشاطك آخر 7 أيام</h3><p class="small mute" style="margin:0">عدد الأسئلة اللي حليتها</p>
        <div class="chart" style="--c:#0a5cff">${last7.map(x => `<div><span>${x.v || ""}</span><i style="height:${pct(x.v, mx)}%"></i><span>${x.lab}</span></div>`).join("")}</div></div>
      <div class="card"><h3>درجات آخر الاختبارات</h3>
        ${ex.length ? `<div class="chart" style="--c:#00a05a">${ex.map(x => `<div><span>${x.p}%</span><i style="height:${x.p}%;background:${x.p >= 50 ? "#00a05a" : "#e6261f"}"></i><span>${esc(subjOf(x.subj)?.name.slice(0, 5) || "عام")}</span></div>`).join("")}</div>` : `<p class="mute">بعدك ما سويت اختبار.</p>`}</div>
    </div>
  </section>
  <section class="sec"><h2>أدوات سريعة</h2><div class="row">
    <a class="btn" href="#exams">الامتحانات</a><button class="btn" data-act="memory">تحدي الذاكرة</button><a class="btn" href="#bank">بنك الأسئلة</a><a class="btn" href="#mistakes">الأخطاء المتكررة</a><a class="btn" href="#notes">ملاحظاتي</a>
  </div></section>`;
}
function weakPoints() {
  const out = [];
  for (const [id, x] of Object.entries(S.lessons)) if (LES[id] && x.best !== null && x.best < 60) out.push({id, score: x.best, why: `أعلى درجة ${x.best}%`});
  const cnt = {};
  for (const [k, m] of Object.entries(S.mistakes)) { const lid = k.split("#")[0]; cnt[lid] = (cnt[lid] || 0) + m.n; }
  for (const [lid, n] of Object.entries(cnt)) if (LES[lid] && !out.find(o => o.id === lid)) out.push({id: lid, score: 100 - n * 10, why: `${n} أخطاء مسجلة`});
  return out.sort((a, b) => a.score - b.score);
}

/* ---------- المواد ---------- */
function vSubjects() {
  return `<h1>المواد</h1><p class="mute">كل مادة مرتبة حسب ملزمتها. الدروس اللي عليها علامة "جاهز" بيها شرح واختبارات كاملة.</p>
  <div class="grid">${SUBJ.map(s => { const st = subjStats(s); return `<a class="card" href="#s-${s.id}" style="text-decoration:none;color:inherit;border-top:6px solid ${s.color}">
   <h3>${esc(s.name)}</h3><p class="small mute" style="margin:0 0 8px">${esc(s.book)} · ${s.units.length} فصول · ${st.n} درس</p>
   <div class="bar"><i style="width:${st.p}%;background:${s.color}"></i></div><p class="small" style="margin:6px 0 0">${st.d} مكتمل · ${st.ready} جاهز بالتطبيق</p></a>`; }).join("")}</div>`;
}
function vSubject(id) {
  const s = subjOf(id); if (!s) return vSubjects();
  const st = subjStats(s);
  return `<p><a href="#subjects">← المواد</a></p><h1 style="color:${s.color}">${esc(s.name)}</h1>
  <p class="mute">${esc(s.book)} · ${st.d} من ${st.n} درس مكتمل</p>
  <div class="bar"><i style="width:${st.p}%;background:${s.color}"></i></div>
  <div class="row" style="margin-top:12px"><button class="btn" data-act="subjexam" data-s="${s.id}">امتحان شامل للمادة</button><a class="btn" href="#bank" data-bank="${s.id}">بنك أسئلة المادة</a></div>
  ${s.units.map(u => { const x = unitStats(u), q = u.lessons.reduce((n, [lid]) => n + questionsOf(lid).length, 0); return `<section class="sec" style="--c:${s.color}">
    <h2>${esc(u.name)} <span class="mute small">${x.d}/${x.n}</span></h2>
    ${u.lessons.map(([lid, t, p]) => { const done = S.lessons[lid]?.done, best = S.lessons[lid]?.best; return `<a class="li" href="#l-${lid}"><span class="chk ${done ? "on" : ""}">${done ? "✓" : ""}</span><span class="t">${esc(t)}<div class="small mute">الملزمة ص ${esc(p)}${best !== null && best !== undefined ? ` · أعلى درجة ${best}%` : ""}</div></span>${C[lid] ? `<span class="pill" style="background:${s.color};color:#fff">جاهز</span>` : ""}</a>`; }).join("")}
    ${q ? `<div class="row" style="margin-top:10px"><button class="btn s" data-act="unitexam" data-u="${u.id}">امتحان الوحدة (${q} سؤال)</button></div>` : ""}
  </section>`; }).join("")}`;
}

/* ---------- الدرس ---------- */
let lessonTab = "explain", cardI = 0;
let curL = "";
function vLesson(id) {
  const l = LES[id]; if (!l) return vSubjects();
  if (curL !== id) { curL = id; lessonTab = "explain"; cardI = 0; }
  if (S.last !== id || !L(id).opened) { S.last = id; L(id).opened = Date.now(); const d = day(); if (!d.l.includes(id)) d.l.push(id); save(); }
  const c = l.c, s = l.s, x = L(id);
  const idx = LIST.indexOf(l), next = LIST[idx + 1], prev = LIST[idx - 1];
  const tabs = c ? [["explain","افهم الدرس"],["summary","احفظ بسرعة"],["terms","التعاريف"],["cards","البطاقات"],["quiz","امتحان مصغر"],["pages","صفحات الملزمة"],["notes","ملاحظاتي"]] : [["pages","صفحات الملزمة"],["notes","ملاحظاتي"]];
  if (!tabs.find(t => t[0] === lessonTab)) lessonTab = tabs[0][0];
  return `<div style="--c:${s.color}">
  <p><a href="#s-${s.id}">← ${esc(s.name)}</a> <span class="mute small">· ${esc(l.u.name)}</span></p>
  <h1>${esc(l.title)}</h1>
  <p class="mute small">المصدر: ${esc(s.book)} ص ${esc(l.p)}${c?.exam ? " · " + esc(c.exam) : ""}</p>
  <div class="tabsx" role="tablist">${tabs.map(([k, t]) => `<button role="tab" data-tab="${k}" class="${lessonTab === k ? "on" : ""}">${t}</button>`).join("")}</div>
  <div id="ltab">${lessonBody(l)}</div>
  <div class="row" style="margin:26px 0 10px;justify-content:space-between">
    ${prev ? `<a class="btn s" href="#l-${prev.id}">→ السابق</a>` : "<span></span>"}
    <button class="btn ${x.done ? "" : "p"}" data-act="done" data-l="${id}">${x.done ? "✓ مكتمل (إلغاء)" : "خلّصت هذا الدرس"}</button>
    ${next ? `<a class="btn s" href="#l-${next.id}">التالي ←</a>` : "<span></span>"}
  </div></div>`;
}
function lessonBody(l) {
  const c = l.c, id = l.id;
  if (lessonTab === "notes") return `<p class="mute">اكتب ملاحظاتك على هذا الدرس. تنحفظ تلقائياً.</p><textarea id="note-${id}" data-note="${id}" placeholder="ملاحظتي…">${esc(S.notes[id] || "")}</textarea>`;
  if (lessonTab === "pages") return pagesView(l);
  if (!c) return pagesView(l);
  if (lessonTab === "explain") return c.explain.map(b => block(b, c)).join("");
  if (lessonTab === "summary") return `<p class="mute">ملخص سريع للحفظ:</p><ol>${c.summary.map(t => `<li class="blk">${txt(t)}</li>`).join("")}</ol>`;
  if (lessonTab === "terms") return `<table class="ct"><tbody>${c.terms.map(t => `<tr><td><b>${txt(t.t)}</b> ${isEn(t.t) ? spk(t.t) : ""}</td><td>${txt(t.d)}</td></tr>`).join("")}</tbody></table>`;
  if (lessonTab === "cards") { const cs = c.cards; cardI = Math.min(cardI, cs.length - 1); const k = cs[cardI];
    return `<p class="mute">اضغط على البطاقة حتى تقلبها وتشوف الجواب.</p>
    <div class="fc" id="fc"><div class="in"><div class="fa">${txt(k.q)}</div><div class="fb">${txt(k.a)}</div></div></div>
    <div class="row" style="justify-content:space-between"><button class="btn s" data-act="cprev">→ السابقة</button><span class="mute">${cardI + 1} / ${cs.length}</span><button class="btn s" data-act="cnext">التالية ←</button></div>
    <div class="row" style="margin-top:10px;justify-content:center"><button class="btn s" data-act="cmiss" data-k="${id}#${cardI}">ما حافظها، رجعها إلي</button></div>`; }
  if (lessonTab === "quiz") { const q = questionsOf(id); const x = L(id);
    return `<p>${q.length} سؤال على هذا الدرس، وكل جواب يتصحح بنفس اللحظة.</p>${x.best !== null ? `<p class="mute">أعلى درجة إلك: ${x.best}% · محاولات: ${x.tries}</p>` : ""}<button class="btn p" data-act="mini" data-l="${id}">ابدأ الامتحان المصغر</button>`; }
  return "";
}
function rich(t) {
  t = String(t ?? "");
  if (!/[\u0621-\u064A]/.test(t) && /[A-Za-z0-9√π∞θ]/.test(t)) return `<bdi dir="ltr">${esc(t)}</bdi>`;
  return t.split(/([\u0621-\u065F\u0670-\u06D3\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF←→؛][\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF←→؛\s]*[\u0621-\u065F\u0670-\u06D3\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF←→؛]|[\u0621-\u065F\u0670-\u06D3\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF←→؛])/).map((part, k) => {
    if (k % 2 || !/[A-Za-z0-9√π∞]/.test(part)) return esc(part);
    const m = part.match(/^([\s،:.]*)([\s\S]*?)([\s،:.]*)$/);
    return `${m[1]}<bdi dir="ltr">${esc(m[2])}</bdi>${m[3]}`;
  }).join("");
}
function pageNums(p) { const m = String(p).split(/[–-]/).map(x => parseInt(x)); const a = m[0], b = m[1] || m[0]; const out = []; for (let i = a; i <= b && out.length < 40; i++) out.push(i); return out; }
function pagesView(l) {
  const ns = pageNums(l.p);
  const head = l.c ? "" : `<div class="note blk">الشرح المبسط لهذا الدرس بعده ما انضاف، بس صفحات الملزمة كاملة هنا. وبعدها علّم على "خلّصت" وسجّل ملاحظاتك.</div>`;
  if (window.OFFLINE && !window.PAGES?.[l.u.id]) { const el = document.getElementById("pk-" + l.u.id); if (el) { try { (window.PAGES ||= {})[l.u.id] = JSON.parse(el.textContent); } catch (e) {} } }
  if (window.OFFLINE && !window.PAGES?.[l.u.id]) return head + `<div class="card blk"><p>بالنسخة اللي تشتغل بلا نت ما مضمّنة صور الصفحات حتى يبقى الملف خفيف.</p><p><b>افتح ${esc(l.s.book)} على الصفحات ${esc(l.p)}</b> (أرقام صفحات ملف PDF).</p></div>`;
  const pk = window.PAGES?.[l.u.id];
  if (!pk) { loadPack(l.u.id); return head + `<div class="card blk" id="pkwait">جاري تحميل صفحات الملزمة…</div>`; }
  return head + `<p class="mute small">${esc(l.s.book)} – صفحات ${esc(l.p)}. تكدر تكبّر الصورة بإصبعين.</p>` + ns.filter(n => pk[n]).map(n => `<figure class="pg"><img loading="lazy" src="${pk[n]}" alt="صفحة ${n} من ${esc(l.s.book)}" width="760" height="1052"><figcaption class="small mute">صفحة ${n}</figcaption></figure>`).join("");
}
const packLoading = {};
function loadPack(uid) {
  if (packLoading[uid]) return; packLoading[uid] = 1;
  const sc = document.createElement("script"); sc.src = `packs/${uid}.js`;
  sc.onload = () => { const l = LES[location.hash.slice(3)]; if (l && l.u.id === uid && lessonTab === "pages") { lessonTabKeep = true; render(); } };
  sc.onerror = () => { packLoading[uid] = 0; const w = document.getElementById("pkwait"); if (w) w.textContent = "ما گدرت أحمّل الصفحات. تأكد من النت وارجع افتح التبويب."; };
  document.head.appendChild(sc);
}
function txt(t) { t = String(t); return isEn(t) ? `<span class="ltr" dir="ltr">${esc(t)}</span>` : rich(t); }
function block(b, c) {
  if (b.h) return `<h3 class="blk" style="margin-top:22px">${esc(b.h)}</h3>`;
  if (b.p) return `<p class="blk">${txt(b.p)}</p>`;
  if (b.rule) return `<div class="blk rule">${txt(b.rule)}</div>`;
  if (b.tip) return `<div class="blk tip">💡 ${rich(b.tip)}</div>`;
  if (b.note) return `<div class="blk note">${b.mine ? "<b>من شرحي، مو من الملزمة:</b> " : ""}${rich(b.note.replace(/^من شرحي[^:]*:\s*/, ""))}</div>`;
  if (b.list) return `<ul class="blk">${b.list.map(t => `<li>${txt(t)}</li>`).join("")}</ul>`;
  if (b.table) return `<div class="blk"><table class="ct"><tbody>${b.table.map(r => `<tr>${r.map((cell, i) => `<td>${i === 0 && isEn(cell) ? `<b dir="ltr">${esc(cell)}</b> ${spk(cell)}` : txt(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  if (b.words) return `<div class="blk scroll"><table class="stack"><thead><tr><th>English</th><th>اللفظ</th><th>المعنى</th></tr></thead><tbody>${(c.words || []).map(w => `<tr><td data-l="English"><b dir="ltr">${esc(w[0])}</b> ${spk(w[0])}</td><td data-l="اللفظ">${esc(w[1])}</td><td data-l="المعنى">${esc(w[2])}</td></tr>`).join("")}</tbody></table></div>`;
  if (b.ex && !isEn(b.ex.en)) { const e = b.ex; return `<div class="blk ex"><div style="font-weight:700;font-size:1.08em">${rich(e.en)}</div>
     <span class="lab" style="margin-top:6px">${e.lab || "الإعراب / الشرح:"}</span><div>${rich(e.ar)}</div></div>`; }
  if (b.ex) { const e = b.ex; return `<div class="blk ex">
     <span class="lab"><bdi dir="ltr">English:</bdi></span><div class="en ltr" dir="ltr">${esc(e.en)} ${spk(e.en)}</div>
     <span class="lab" style="margin-top:6px">اللفظ بالعربي:</span><div>${rich(e.pr)}</div>
     <span class="lab" style="margin-top:6px">المعنى:</span><div>${rich(e.ar)}</div>
     ${e.words ? `<div class="w">${e.words.map(w => `<button class="chip" data-say="${esc(w[0])}"><b dir="ltr">${esc(w[0])}</b> = ${esc(w[1])} = ${esc(w[2])}</button>`).join("")}</div>` : ""}
   </div>`; }
  return "";
}

/* ---------- محرك الامتحانات ---------- */
function startExam(title, qs, meta = {}) {
  if (!qs.length) { toast("ماكو أسئلة جاهزة لهذا الاختيار بعد"); return; }
  exam = {title, qs, pos: 0, ans: [], meta, t0: Date.now()};
  snapHot(); go("exam");
}
const norm = s => String(s).toLowerCase().replace(/[’']/g, "'").replace(/[.,!?;:()"]/g, "").replace(/\s+/g, " ").trim();
function vExam() {
  if (!exam) return `<p>ماكو امتحان شغال. <a href="#exams">روح للامتحانات</a></p>`;
  if (exam.pos >= exam.qs.length) return vResult();
  const {lid, i, q} = exam.qs[exam.pos], l = LES[lid], a = exam.ans[exam.pos];
  let body = "";
  if (q.t === "mcq") body = `<div class="opts">${q.o.map((o, k) => `<button class="opt ${a ? (k === q.a ? "ok" : (a.g === k ? "bad" : "")) : ""}" data-opt="${k}" ${a ? "disabled" : ""}>${txt(o)}</button>`).join("")}</div>`;
  else if (q.t === "tf") body = `<div class="opts" style="grid-template-columns:1fr 1fr">${[[true, "صح ✓"], [false, "خطأ ✗"]].map(([v, t]) => `<button class="opt ${a ? (v === q.a ? "ok" : (a.g === v ? "bad" : "")) : ""}" data-tf="${v}" ${a ? "disabled" : ""}>${t}</button>`).join("")}</div>`;
  else body = `<input type="text" id="wans" dir="auto" autocomplete="off" placeholder="اكتب جوابك هنا" ${a ? "disabled" : ""} value="${esc(a?.g || "")}"><div class="row" style="margin-top:8px">${a ? "" : `<button class="btn p" data-act="wcheck">صحّح</button>`}</div>`;
  const fb = a ? `<div class="why"><span class="${a.ok ? "fb-ok" : "fb-bad"}">${a.ok ? "صح، أحسنت" : "غلط"}</span>
    ${!a.ok ? `<div style="margin-top:6px">الجواب الصحيح: <b>${txt(q.t === "mcq" ? q.o[q.a] : q.t === "tf" ? (q.a ? "صح" : "خطأ") : q.a)}</b></div>` : ""}
    <div style="margin-top:6px"><b>ليش؟</b> ${txt(q.why || "")}</div>
    ${!a.ok && q.t === "write" ? `<button class="btn s" style="margin-top:8px" data-act="override">جوابي يعني نفس الشي، احسبه صح</button>` : ""}
    </div><div class="row" style="margin-top:12px"><button class="btn p" data-act="qnext">${exam.pos + 1 < exam.qs.length ? "السؤال التالي ←" : "شوف النتيجة"}</button></div>` : "";
  return `<div style="--c:${l.s.color}"><p class="mute small">${esc(exam.title)}</p>
   <div class="bar"><i style="width:${pct(exam.pos, exam.qs.length)}%;background:${l.s.color}"></i></div>
   <p class="small mute" style="margin-top:8px">سؤال ${exam.pos + 1} من ${exam.qs.length} · ${esc(l.title)}</p>
   <div class="q">${txt(q.q)} ${isEn(q.q) ? spk(q.q) : ""}</div>${body}${fb}
   <p style="margin-top:24px"><button class="btn s" data-act="quit">إنهاء الامتحان</button></p></div>`;
}
function answer(g) {
  if (!exam || exam.ans[exam.pos]) return;
  const {lid, i, q} = exam.qs[exam.pos];
  let ok;
  if (q.t === "mcq") ok = g === q.a; else if (q.t === "tf") ok = g === q.a;
  else ok = [q.a, ...(q.alt || [])].some(x => norm(x) === norm(g));
  exam.ans[exam.pos] = {g, ok};
  record(lid, i, ok); snapHot(); render();
}
function record(lid, i, ok) {
  const k = `${lid}#${i}`, d = day(); d.q++; if (ok) d.ok++;
  if (!ok) { const m = S.mistakes[k] ||= {n: 0, ok: 0}; m.n++; m.ok = 0; m.ts = Date.now(); }
  else if (S.mistakes[k]) { S.mistakes[k].ok++; if (S.mistakes[k].ok >= 2) delete S.mistakes[k]; }
  save();
}
function vResult() {
  const n = exam.qs.length, ok = exam.ans.filter(a => a?.ok).length, p = pct(ok, n);
  if (!exam.saved) {
    exam.saved = true;
    const subj = exam.meta.subj || LES[exam.qs[0].lid].s.id;
    S.exams.push({ts: Date.now(), title: exam.title, ok, n, p, subj, kind: exam.meta.kind || "quiz"});
    if (S.exams.length > 200) S.exams = S.exams.slice(-200);
    if (exam.meta.kind === "mini") { const x = L(exam.meta.lid); x.tries++; x.best = Math.max(x.best ?? 0, p); }
    save();
  }
  const wrong = exam.qs.map((x, k) => ({...x, a: exam.ans[k]})).filter(x => !x.a?.ok);
  const re = [...new Set(wrong.map(w => w.lid))];
  const msg = p >= 90 ? "ممتاز، هذا مستوى الامتحان الوزاري." : p >= 70 ? "زين، بس راجع الأخطاء حتى توصل للكامل." : p >= 50 ? "ناجح، بس تحتاج تراجع الدروس اللي تحت." : "لا تزعل، هذا يعني نعرف وين نشتغل. راجع الدروس اللي تحت وعيد الاختبار.";
  return `<p class="mute small">${esc(exam.title)}</p><h1>النتيجة</h1>
  <div class="card" style="text-align:center"><div class="big" style="color:${p >= 50 ? "var(--ok)" : "var(--bad)"}">${p}%</div><p>${ok} صح من ${n}</p><p class="mute">${msg}</p></div>
  ${wrong.length ? `<section class="sec"><h2>الأخطاء وتصحيحها</h2>${wrong.map(w => { const q = w.q; return `<div class="card blk"><div class="small mute">${esc(LES[w.lid].title)}</div><div class="q" style="font-size:16px">${txt(q.q)}</div>
    ${w.a ? `<div>جوابك: <span class="fb-bad">${txt(q.t === "mcq" ? q.o[w.a.g] : q.t === "tf" ? (w.a.g ? "صح" : "خطأ") : (w.a.g || "—"))}</span></div>` : `<div class="mute">ما جاوبت</div>`}
    <div>الصحيح: <b>${txt(q.t === "mcq" ? q.o[q.a] : q.t === "tf" ? (q.a ? "صح" : "خطأ") : q.a)}</b></div><div class="why"><b>ليش؟</b> ${txt(q.why || "")}</div></div>`; }).join("")}</section>
  <section class="sec"><h2>الدروس اللي تحتاج تعيدها</h2>${re.map(id => `<a class="li" href="#l-${id}"><span class="dot" style="background:${LES[id].s.color}"></span><span class="t">${esc(LES[id].title)}</span></a>`).join("")}</section>` : `<p>ولا غلطة! 👏</p>`}
  <div class="row"><button class="btn p" data-act="retry">أعد نفس الامتحان</button>${wrong.length ? `<button class="btn" data-act="retrywrong">اختبرني بالأخطاء بس</button>` : ""}<a class="btn" href="#exams">الامتحانات</a></div>`;
}

/* ---------- صفحة الامتحانات ---------- */
function vExams() {
  const ready = SUBJ.filter(s => subjStats(s).ready);
  return `<h1>الامتحانات</h1><p class="mute">كل الاختبارات تتصحح فوراً، وبعد كل امتحان تطلعلك الدرجة، والأخطاء وشرحها، والدروس اللي لازم تعيدها.</p>
  <section class="sec"><h2>امتحان مصغر (درس واحد)</h2>
    <select id="minisel">${LIST.filter(l => l.c).map(l => `<option value="${l.id}">${esc(l.s.name)} – ${esc(l.title)}</option>`).join("")}</select>
    <div class="row" style="margin-top:8px"><button class="btn p" data-act="minigo">ابدأ</button></div></section>
  <section class="sec"><h2>امتحان الوحدة</h2>
    <select id="unitsel">${Object.values(UNIT).filter(u => u.lessons.some(([id]) => C[id])).map(u => `<option value="${u.id}">${esc(u.s.name)} – ${esc(u.name)}</option>`).join("")}</select>
    <div class="row" style="margin-top:8px"><button class="btn p" data-act="unitgo">ابدأ</button></div></section>
  <section class="sec"><h2>امتحان شامل يحاكي الوزاري</h2><p class="mute small">أسئلة مخلوطة من كل الدروس الجاهزة بالمادة: اختيارات، صح وخطأ، وإكمال.</p>
    <div class="row">${ready.map(s => `<button class="btn" style="border-color:${s.color}" data-act="subjexam" data-s="${s.id}">${esc(s.name)}</button>`).join("")}<button class="btn" data-act="allexam">كل المواد</button></div></section>
  <section class="sec"><h2>تحدي الذاكرة</h2><p class="mute small">بطاقات سريعة من الدروس اللي فتحتها: شوف السؤال، تذكّر، واقلب.</p><button class="btn" data-act="memory">ابدأ التحدي</button></section>
  <section class="sec"><h2>مراجعة قبل النوم</h2><p class="mute small">5 أسئلة من اللي درسته اليوم.</p><button class="btn" data-act="bed">ابدأ المراجعة</button></section>
  <section class="sec"><div class="row"><a class="btn" href="#bank">بنك الأسئلة</a><a class="btn" href="#mistakes">الأخطاء المتكررة (${Object.keys(S.mistakes).length})</a></div></section>
  <section class="sec"><h2>سجل الاختبارات</h2>${S.exams.length ? `<table class="stack"><thead><tr><th>الاختبار</th><th>الدرجة</th><th>التاريخ</th></tr></thead><tbody>${S.exams.slice().reverse().slice(0, 30).map(e => `<tr><td data-l="الاختبار">${esc(e.title)}</td><td data-l="الدرجة"><b style="color:${e.p >= 50 ? "var(--ok)" : "var(--bad)"}">${e.p}%</b> (${e.ok}/${e.n})</td><td data-l="التاريخ">${new Date(e.ts).toLocaleDateString("ar-IQ")}</td></tr>`).join("")}</tbody></table>` : `<p class="mute">بعدك ما سويت اختبار.</p>`}</section>`;
}
let bankF = {s: "", u: "", t: ""};
function vBank() {
  const units = bankF.s ? subjOf(bankF.s).units : [];
  const qs = bank(l => (!bankF.s || l.s.id === bankF.s) && (!bankF.u || l.u.id === bankF.u)).filter(x => !bankF.t || x.q.t === bankF.t);
  return `<h1>بنك الأسئلة</h1><p class="mute">كل الأسئلة مجمّعة حسب المادة والوحدة والنوع.</p>
  <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,180px),1fr))">
   <select id="bs"><option value="">كل المواد</option>${SUBJ.map(s => `<option value="${s.id}" ${bankF.s === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select>
   <select id="bu"><option value="">كل الوحدات</option>${units.map(u => `<option value="${u.id}" ${bankF.u === u.id ? "selected" : ""}>${esc(u.name)}</option>`).join("")}</select>
   <select id="bt"><option value="">كل الأنواع</option>${[["mcq","اختيار من متعدد"],["tf","صح وخطأ"],["write","أكمل / اكتب"]].map(([k, t]) => `<option value="${k}" ${bankF.t === k ? "selected" : ""}>${t}</option>`).join("")}</select>
  </div>
  <div class="row" style="margin:12px 0"><span class="pill">${qs.length} سؤال</span>${qs.length ? `<button class="btn p" data-act="bankgo">اختبرني بهذي الأسئلة</button>` : ""}</div>
  ${qs.map(({lid, q}) => `<details class="card blk"><summary><span class="small mute">${esc(LES[lid].title)}</span><div>${txt(q.q)}</div></summary>
    ${q.t === "mcq" ? `<ol>${q.o.map((o, k) => `<li ${k === q.a ? 'style="font-weight:800;color:var(--ok)"' : ""}>${txt(o)}</li>`).join("")}</ol>` : `<p><b>الجواب:</b> ${txt(q.t === "tf" ? (q.a ? "صح" : "خطأ") : q.a)}</p>`}<div class="why">${txt(q.why || "")}</div></details>`).join("")}`;
}
function vMistakes() {
  const ks = Object.entries(S.mistakes).sort((a, b) => b[1].n - a[1].n);
  return `<h1>الأخطاء المتكررة</h1><p class="mute">كل سؤال تغلط بيه ينحفظ هنا. إذا جاوبته صح مرتين ورا بعض يطلع من القائمة.</p>
  ${ks.length ? `<button class="btn p" data-act="mistgo">أعد اختباري بالأخطاء (${ks.length})</button>` + ks.map(([k, m]) => { const [lid, i] = k.split("#"); const q = C[lid]?.quiz?.[+i]; if (!q) return ""; return `<div class="card blk"><div class="small mute">${esc(LES[lid].title)} · غلطت ${m.n} مرة</div><div>${txt(q.q)}</div><div class="why"><b>الصحيح:</b> ${txt(q.t === "mcq" ? q.o[q.a] : q.t === "tf" ? (q.a ? "صح" : "خطأ") : q.a)}<br>${txt(q.why || "")}</div></div>`; }).join("") : `<p>سجل الأخطاء فارغ. استمر!</p>`}`;
}

/* ---------- الإنكليزي ---------- */
let enF = "all";
function vEnglish() {
  const ws = allWords(), st = w => wstat(w.en).s;
  const cnt = {all: ws.length, new: ws.filter(w => st(w) === "new").length, learning: ws.filter(w => st(w) === "learning").length, known: ws.filter(w => st(w) === "known").length};
  const all = ws.filter(w => enF === "all" || st(w) === enF), shown = all.slice(0, enLim);
  return `<h1>الإنكليزي من الصفر</h1>
  <p class="mute">كل كلمة وياها اللفظ بالعربي والمعنى. اضغط 🔊 حتى تسمعها. الكلمات تتجمع هنا تلقائياً من الدروس.</p>
  <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,140px),1fr))">
    <div class="card stat"><b>${cnt.all}</b><span>كل الكلمات</span></div><div class="card stat"><b style="color:var(--ok)">${cnt.known}</b><span>حافظها</span></div>
    <div class="card stat"><b style="color:var(--warn)">${cnt.learning}</b><span>دا أتعلمها / أنساها</span></div><div class="card stat"><b>${cnt.new}</b><span>جديدة</span></div></div>
  <section class="sec"><h2>تدريب الكلمات</h2><div class="row">
    <button class="btn p" data-act="wq" data-m="en">الإنكليزي ← المعنى</button><button class="btn" data-act="wq" data-m="ar">المعنى ← الإنكليزي</button>
    <button class="btn" data-act="wq" data-m="forgot">كلمات أنساها (${cnt.learning})</button><a class="btn" href="#l-en-u1-passage">دروس الإنكليزي</a></div></section>
  <section class="sec"><h2>توزيع درجات الامتحان (حسب الملزمة)</h2><table class="ct"><tbody>
   <tr><td>Q1</td><td>القطعة الخارجية + قطعة الكتاب (B,C = 12 درجة)</td></tr><tr><td>Q2</td><td>مفردات ومعاني A,B,C – 20 درجة</td></tr>
   <tr><td>Q3</td><td>قواعد A+B – 20 درجة</td></tr><tr><td>Q4</td><td>الأصوات A – 10 درجات، والمحادثة B – 10 درجات</td></tr><tr><td>Q5</td><td>الأحرف المفقودة A – 6 درجات، الإنشاء B – 14 درجة</td></tr></tbody></table></section>
  <section class="sec"><h2>أضف كلمة</h2><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,180px),1fr))">
    <input type="text" id="nw-en" dir="ltr" placeholder="English"><input type="text" id="nw-pr" placeholder="اللفظ بالعربي"><input type="text" id="nw-ar" placeholder="المعنى"></div>
    <div class="row" style="margin-top:8px"><button class="btn" data-act="addw">أضف لكلماتي</button></div></section>
  <section class="sec"><h2>كلماتي</h2>
   <div class="tabsx">${[["all","الكل"],["new","جديدة"],["learning","أنساها"],["known","حافظها"]].map(([k, t]) => `<button data-enf="${k}" class="${enF === k ? "on" : ""}">${t} (${cnt[k]})</button>`).join("")}</div>
   <div class="scroll"><table class="stack"><thead><tr><th>English</th><th>اللفظ</th><th>المعنى</th><th>الحالة</th></tr></thead><tbody>
   ${shown.map(w => { const s = st(w); return `<tr><td data-l="English"><b dir="ltr">${esc(w.en)}</b> ${spk(w.en)}</td><td data-l="اللفظ">${esc(w.pr)}</td><td data-l="المعنى">${esc(w.ar)}</td><td data-l="الحالة"><button class="btn s" data-wtog="${esc(w.en)}">${s === "known" ? "✓ حافظها" : s === "learning" ? "أنساها" : "جديدة"}</button></td></tr>`; }).join("")}
   </tbody></table></div>${all.length > enLim ? `<div class="row" style="margin-top:10px"><button class="btn" data-act="enmore">اعرض ${Math.min(40, all.length - enLim)} كلمة ثانية (باقي ${all.length - enLim})</button></div>` : ""}</section>`;
}
let enLim = 40;
function wordQuiz(mode) {
  let ws = allWords();
  if (mode === "forgot") ws = ws.filter(w => wstat(w.en).s === "learning");
  if (ws.length < 4 && mode !== "forgot") { toast("ماكو كلمات كافية"); return; }
  if (!ws.length) { toast("ماكو كلمات بقائمة أنساها. أحسنت!"); return; }
  const all = allWords();
  const pick = shuffle(ws).slice(0, 10);
  wq = {mode: mode === "ar" ? "ar" : "en", items: pick.map(w => { const others = shuffle(all.filter(x => x.en !== w.en)).slice(0, 3); const o = shuffle([w, ...others]); return {w, o, a: o.indexOf(w)}; }), pos: 0, ok: 0, ans: null};
  renderWQ();
}
let wq = null;
function renderWQ() {
  const v = $("#view");
  if (wq.pos >= wq.items.length) { v.innerHTML = `<h1>نتيجة تدريب الكلمات</h1><div class="card" style="text-align:center"><div class="big">${pct(wq.ok, wq.items.length)}%</div><p>${wq.ok} من ${wq.items.length}</p></div><div class="row" style="margin-top:12px"><button class="btn p" data-act="wq" data-m="${wq.mode}">مرة ثانية</button><button class="btn" data-act="wq" data-m="forgot">الكلمات اللي نسيتها</button><a class="btn" href="#english">رجوع</a></div>`; return; }
  const it = wq.items[wq.pos], en = wq.mode === "en";
  v.innerHTML = `<p class="mute small">تدريب الكلمات · ${wq.pos + 1} من ${wq.items.length}</p>
  <div class="q">${en ? `<span dir="ltr">${esc(it.w.en)}</span> ${spk(it.w.en)} <div class="small mute">${esc(it.w.pr)}</div>` : esc(it.w.ar)}</div>
  <div class="opts">${it.o.map((o, k) => `<button class="opt ${wq.ans !== null ? (k === it.a ? "ok" : wq.ans === k ? "bad" : "") : ""}" data-wopt="${k}" ${wq.ans !== null ? "disabled" : ""}>${en ? esc(o.ar) : `<span dir="ltr">${esc(o.en)}</span>`}</button>`).join("")}</div>
  ${wq.ans !== null ? `<div class="why">${wq.ans === it.a ? '<span class="fb-ok">صح</span>' : '<span class="fb-bad">غلط</span>'} — <b dir="ltr">${esc(it.w.en)}</b> = ${esc(it.w.pr)} = ${esc(it.w.ar)}</div><div class="row" style="margin-top:10px"><button class="btn p" data-act="wnext">التالي ←</button></div>` : ""}`;
}

/* ---------- تحدي الذاكرة / قبل النوم ---------- */
let mem = null;
function memory() {
  const ids = LIST.filter(l => l.c && (S.lessons[l.id]?.opened || S.lessons[l.id]?.done)).map(l => l.id);
  const src = ids.length ? ids : LIST.filter(l => l.c).map(l => l.id).slice(0, 3);
  const cards = shuffle(src.flatMap(id => C[id].cards.map((c, i) => ({id, i, c})))).slice(0, 10);
  mem = {cards, pos: 0, flip: false, ok: 0}; renderMem();
}
function renderMem() {
  const v = $("#view");
  if (mem.pos >= mem.cards.length) { v.innerHTML = `<h1>تحدي الذاكرة</h1><div class="card" style="text-align:center"><div class="big">${mem.ok}/${mem.cards.length}</div><p>بطاقة تذكرتها</p></div><div class="row" style="margin-top:12px"><button class="btn p" data-act="memory">تحدي جديد</button><a class="btn" href="#home">الرئيسية</a></div>`; return; }
  const k = mem.cards[mem.pos], l = LES[k.id];
  v.innerHTML = `<p class="mute small">تحدي الذاكرة · ${mem.pos + 1} من ${mem.cards.length} · ${esc(l.title)}</p>
  <div class="fc ${mem.flip ? "flip" : ""}" id="mfc" style="--c:${l.s.color}"><div class="in"><div class="fa">${txt(k.c.q)}</div><div class="fb">${txt(k.c.a)}</div></div></div>
  ${mem.flip ? `<div class="row" style="justify-content:center"><button class="btn p" data-act="mknow">تذكرتها ✓</button><button class="btn" data-act="mmiss">ما تذكرتها</button></div>` : `<div class="row" style="justify-content:center"><button class="btn p" data-act="mflip">اقلب البطاقة</button></div>`}`;
}
function bedReview() {
  const todayL = day().l.filter(id => C[id]);
  const ids = todayL.length ? todayL : Object.entries(S.lessons).filter(([id, x]) => C[id] && x.opened).sort((a, b) => b[1].opened - a[1].opened).slice(0, 3).map(x => x[0]);
  if (!ids.length) { toast("افتح درس جاهز أول، وبعدين سوّي المراجعة"); return; }
  startExam("مراجعة قبل النوم", shuffle(ids.flatMap(questionsOf)).slice(0, 5), {kind: "bed"});
}

/* ---------- الجدول ---------- */
function genSchedule(mins, days) {
  const order = ["ma", "ph", "nt", "mp", "mt", "ar", "is"];
  const out = [[], [], [], [], [], [], []];
  const studyDays = [6, 0, 1, 2, 3, 4, 5].slice(0, Math.max(1, Math.min(7, days)));
  let r = 0;
  studyDays.forEach((wd, k) => {
    const en = Math.max(15, Math.round(mins * .25 / 5) * 5);
    const rest = mins - en - 10;
    const a = order[r % 7], b = order[(r + 1) % 7]; r += 2;
    const half = Math.max(10, Math.round(rest / 2 / 5) * 5);
    out[wd].push({s: "en", a: ACTS[k % 4], m: en});
    out[wd].push({s: a, a: "فهم الدرس", m: Math.round(half * .6 / 5) * 5 || 5}, {s: a, a: "حل الأسئلة", m: Math.round(half * .4 / 5) * 5 || 5});
    if (rest >= 40) out[wd].push({s: b, a: k % 2 ? "الحفظ" : "المراجعة", m: half});
    out[wd].push({s: a, a: "اختبار ذاتي", m: 10});
  });
  return out;
}
function vSchedule() {
  const sc = S.schedule || genSchedule(120, 6);
  return `<h1>جدول الدراسة</h1><p class="mute">الجدول يوزع المواد على الأسبوع، مادتين باليوم ويا شوية إنكليزي كل يوم لأنه أولويتك. تكدر تعدل أي شي.</p>
  <div class="card"><h3>سوّيلي جدول جديد</h3><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,180px),1fr))">
   <label>دقائق الدراسة باليوم<input type="number" id="g-min" min="30" max="600" step="15" value="${S.genMin || 120}"></label>
   <label>عدد أيام الدراسة بالأسبوع<input type="number" id="g-days" min="1" max="7" value="${S.genDays || 6}"></label></div>
   <div class="row" style="margin-top:8px"><button class="btn p" data-act="gen">سوّي الجدول</button></div></div>
  ${[6, 0, 1, 2, 3, 4, 5].map(wd => `<section class="sec"><h2>${DAYS[wd]} <span class="mute small">${(sc[wd] || []).reduce((n, x) => n + (+x.m || 0), 0)} دقيقة</span></h2>
   ${(sc[wd] || []).map((it, k) => `<div class="grid" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1.2fr) minmax(0,.7fr) 44px;gap:6px;margin-bottom:6px">
     <select data-sc="${wd}:${k}:s">${SUBJ.map(s => `<option value="${s.id}" ${s.id === it.s ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select>
     <select data-sc="${wd}:${k}:a">${ACTS.map(a => `<option ${a === it.a ? "selected" : ""}>${a}</option>`).join("")}</select>
     <input type="number" data-sc="${wd}:${k}:m" value="${+it.m || 0}" min="5" step="5" aria-label="دقائق">
     <button class="ib" data-scdel="${wd}:${k}" aria-label="حذف">✕</button></div>`).join("") || `<p class="mute">استراحة</p>`}
   <button class="btn s" data-scadd="${wd}">+ أضف</button></section>`).join("")}`;
}

/* ---------- الملاحظات / البحث / الإعدادات ---------- */
function vNotes() {
  const ns = Object.entries(S.notes).filter(([k, v]) => k !== "_general" && v.trim());
  return `<h1>ملاحظاتي</h1><h3>ملاحظات عامة</h3><textarea data-note="_general" placeholder="اكتب أي شي تريد تتذكره…">${esc(S.notes._general || "")}</textarea>
  <section class="sec"><h2>ملاحظات الدروس</h2>${ns.length ? ns.map(([k, v]) => `<a class="card blk" style="display:block;text-decoration:none;color:inherit" href="#l-${k}"><div class="small mute">${esc(LES[k]?.s.name || "")} – ${esc(LES[k]?.title || k)}</div><div style="white-space:pre-wrap">${esc(v)}</div></a>`).join("") : `<p class="mute">بعد ما كتبت ملاحظات على الدروس. افتح أي درس واختار تبويب "ملاحظاتي".</p>`}</section>`;
}
let sq = "";
function vSearch() {
  return `<h1>بحث</h1><input type="text" id="sq" placeholder="دوّر على درس، كلمة، قانون…" value="${esc(sq)}" autocomplete="off"><div id="sres" style="margin-top:12px">${searchRes()}</div>`;
}
const flat = c => !c ? "" : [...(c.explain || []).map(b => [b.h, b.p, b.rule, b.tip, b.note, ...(b.list || []), ...(b.table || []).flat(), b.ex?.en, b.ex?.ar, ...(b.ex?.words || []).flat()].filter(Boolean).join(" ")), ...(c.summary || []), ...(c.terms || []).map(t => t.t + " " + t.d), ...(c.words || []).flat()].join(" ");
function searchRes() {
  const q = sq.trim().toLowerCase(); if (q.length < 2) return `<p class="mute">اكتب حرفين أو أكثر.</p>`;
  const res = [];
  for (const l of LIST) {
    const t = (l.title + " " + l.u.name + " " + l.s.name).toLowerCase(), body = flat(l.c), bl = body.toLowerCase();
    let sn = "", i = bl.indexOf(q);
    if (i >= 0) sn = body.slice(Math.max(0, i - 40), i + q.length + 60);
    if (t.includes(q) || i >= 0) res.push({l, sn});
  }
  for (const n of Object.entries(S.notes)) if (n[1].toLowerCase().includes(q)) res.push({l: LES[n[0]] || null, sn: n[1].slice(0, 100), note: true});
  if (!res.length) return `<p class="mute">ما لكيت شي.</p>`;
  const hl = s => esc(s).replace(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), m => `<mark>${m}</mark>`);
  return res.slice(0, 60).map(r => r.l ? `<a class="li" href="#l-${r.l.id}"><span class="dot" style="background:${r.l.s.color}"></span><span class="t">${hl(r.l.title)} ${r.note ? '<span class="pill">ملاحظة</span>' : ""}<div class="small mute">${esc(r.l.s.name)} – ${esc(r.l.u.name)}${r.sn ? " · …" + hl(r.sn) + "…" : ""}</div></span></a>` : `<a class="li" href="#notes"><span class="t">ملاحظة عامة<div class="small mute">${hl(r.sn)}</div></span></a>`).join("");
}
function vMore() {
  return `<h1>المزيد</h1><div class="grid">
  ${[["team","التواصل والفريق 💬","مراسلة، أصدقاء بالاي دي، ومكالمات صوتية"],["schedule","جدول الدراسة","يومي وأسبوعي وتكدر تعدله"],["notes","ملاحظاتي","ملاحظات عامة وملاحظات الدروس"],["search","بحث","بالدروس والكلمات والملاحظات"],["bank","بنك الأسئلة","كل الأسئلة حسب المادة"],["mistakes","الأخطاء المتكررة","وإعادة الاختبار بيها"],["settings","الإعدادات والنسخ الاحتياطي","الاسم، موعد الامتحان، حفظ نسخة"]].map(([h, t, d]) => `<a class="card" href="#${h}" style="text-decoration:none;color:inherit"><h3>${t}</h3><p class="small mute" style="margin:0">${d}</p></a>`).join("")}</div>`;
}
function vSettings() {
  return `<h1>الإعدادات</h1>
  <div class="grid"><label>اسمك<input type="text" id="set-name" value="${esc(S.name)}" placeholder="اسمك"></label>
  <label>موعد الامتحانات<input type="date" id="set-date" value="${esc(S.examDate)}"></label></div>
  <p class="mute small">المرحلة: السادس المهني – قسم تجميع وصيانة الحاسوب</p>
  <section class="sec"><h2>وين ينحفظ تقدمك؟</h2>
   <p>${db ? "تقدمك ينحفظ بحسابك على Claude، وتلكاه إذا فتحت التطبيق من موبايل أو حاسبة ثانية." : "تقدمك ينحفظ بهذا المتصفح. حتى ما يضيع، احفظ نسخة احتياطية بين فترة وفترة."}</p>
   <div class="row"><button class="btn p" data-act="export">احفظ نسخة احتياطية</button><label class="btn">استرجع من ملف<input type="file" id="imp" accept=".json,application/json" hidden></label></div>
   <details style="margin-top:12px"><summary>نسخ ولصق النسخة يدوياً</summary><p class="small mute">انسخ النص واحفظه بملاحظات موبايلك، أو الصق نسخة قديمة واضغط استرجاع.</p>
    <textarea id="bk" dir="ltr" style="font-size:12px"></textarea><div class="row" style="margin-top:8px"><button class="btn s" data-act="bkshow">اعرض نسختي</button><button class="btn s" data-act="bkcopy">انسخ</button><button class="btn s" data-act="bkload">استرجع من النص</button></div></details></section>
  <section class="sec"><h2>البداية من جديد</h2><p class="mute small">يمسح كل التقدم والملاحظات من هذا الجهاز وحسابك.</p><button class="btn" data-act="reset1">امسح كل شي</button><div id="rsc"></div></section>`;
}
function importJSON(text) {
  try { const o = JSON.parse(text); if (!o || o.v !== 1 || typeof o.lessons !== "object") throw 0; S = Object.assign(blank(), o); save(); toast("تم استرجاع النسخة"); go("home"); }
  catch (e) { toast("الملف مو نسخة صحيحة من هذا التطبيق"); }
}

/* ---------- الأحداث ---------- */
function after(h) {
  if (h.startsWith("l-") && lessonTab === "cards") { const f = $("#fc"); f && f.addEventListener("click", () => f.classList.toggle("flip")); }
  if (h === "exam") { const w = $("#wans"); w && !w.disabled && (w.focus(), w.addEventListener("keydown", e => { if (e.key === "Enter") answer(w.value); })); }
}
document.addEventListener("click", e => {
  const t = e.target.closest("[data-say],[data-act],[data-tab],[data-opt],[data-tf],[data-wopt],[data-enf],[data-wtog],[data-scadd],[data-scdel],[data-bank]");
  if (!t) { if (e.target.closest("#mfc") && mem && !mem.flip) { mem.flip = true; renderMem(); } return; }
  if (t.dataset.say !== undefined) { e.preventDefault(); speak(t.dataset.say); return; }
  if (t.dataset.tab) { lessonTab = t.dataset.tab; lessonTabKeep = true; render(); return; }
  if (t.dataset.opt !== undefined) { answer(+t.dataset.opt); return; }
  if (t.dataset.tf !== undefined) { answer(t.dataset.tf === "true"); return; }
  if (t.dataset.enf) { enF = t.dataset.enf; enLim = 40; lessonTabKeep = true; render(); return; }
  if (t.dataset.wtog) { const s = wstat(t.dataset.wtog).s; setW(t.dataset.wtog, {s: s === "new" ? "learning" : s === "learning" ? "known" : "new"}); render(); return; }
  if (t.dataset.wopt !== undefined) { const it = wq.items[wq.pos]; wq.ans = +t.dataset.wopt; if (wq.ans === it.a) { wq.ok++; const s = wstat(it.w.en); setW(it.w.en, {s: s.s === "learning" && (s.streak || 0) >= 1 ? "known" : s.s === "new" ? "known" : s.s, streak: (s.streak || 0) + 1}); } else setW(it.w.en, {s: "learning", wrong: (wstat(it.w.en).wrong || 0) + 1, streak: 0}); const d = day(); d.q++; if (wq.ans === it.a) d.ok++; save(); renderWQ(); return; }
  if (t.dataset.scadd !== undefined) { const sc = S.schedule ||= genSchedule(120, 6); sc[+t.dataset.scadd].push({s: "en", a: ACTS[0], m: 30}); save(); render(); return; }
  if (t.dataset.scdel) { const [wd, k] = t.dataset.scdel.split(":").map(Number); const sc = S.schedule ||= genSchedule(120, 6); sc[wd].splice(k, 1); save(); render(); return; }
  if (t.dataset.bank) { bankF = {s: t.dataset.bank, u: "", t: ""}; return; }
  const a = t.dataset.act;
  if (a === "done") { const x = L(t.dataset.l); x.done = !x.done; save(); toast(x.done ? "عاشت إيدك! الدرس انضاف لإنجازك" : "انشال التعليم"); lessonTabKeep = true; render(); }
  else if (a === "cnext" || a === "cprev") { const c = C[location.hash.slice(3)]; cardI = (cardI + (a === "cnext" ? 1 : -1) + c.cards.length) % c.cards.length; lessonTabKeep = true; render(); }
  else if (a === "cmiss") { S.cardMiss[t.dataset.k] = (S.cardMiss[t.dataset.k] || 0) + 1; save(); toast("راح ترجعلك بتحدي الذاكرة"); }
  else if (a === "mini") { const id = t.dataset.l; startExam("امتحان مصغر: " + LES[id].title, shuffle(questionsOf(id)), {kind: "mini", lid: id}); }
  else if (a === "minigo") { const id = $("#minisel").value; startExam("امتحان مصغر: " + LES[id].title, shuffle(questionsOf(id)), {kind: "mini", lid: id}); }
  else if (a === "unitexam" || a === "unitgo") { const u = UNIT[a === "unitgo" ? $("#unitsel").value : t.dataset.u]; startExam("امتحان الوحدة: " + u.name, shuffle(u.lessons.flatMap(([id]) => questionsOf(id))).slice(0, 20), {kind: "unit", subj: u.s.id}); }
  else if (a === "subjexam") { const s = subjOf(t.dataset.s); startExam("امتحان شامل: " + s.name, shuffle(bank(l => l.s.id === s.id)).slice(0, 20), {kind: "full", subj: s.id}); }
  else if (a === "allexam") { startExam("امتحان شامل لكل المواد", shuffle(bank()).slice(0, 25), {kind: "full", subj: "all"}); }
  else if (a === "bankgo") { const qs = bank(l => (!bankF.s || l.s.id === bankF.s) && (!bankF.u || l.u.id === bankF.u)).filter(x => !bankF.t || x.q.t === bankF.t); startExam("من بنك الأسئلة", shuffle(qs).slice(0, 20), {kind: "bank", subj: bankF.s || "all"}); }
  else if (a === "mistgo") { const qs = Object.keys(S.mistakes).map(k => { const [lid, i] = k.split("#"); const q = C[lid]?.quiz?.[+i]; return q ? {lid, i: +i, q} : null; }).filter(Boolean); startExam("إعادة الأخطاء", shuffle(qs), {kind: "mistakes"}); }
  else if (a === "retry") { startExam(exam.title, shuffle(exam.qs), exam.meta); }
  else if (a === "retrywrong") { startExam("إعادة أخطاء: " + exam.title, exam.qs.filter((x, k) => !exam.ans[k]?.ok), {...exam.meta, kind: "retry"}); }
  else if (a === "wcheck") { const w = $("#wans"); if (!w.value.trim()) { toast("اكتب جوابك أول"); return; } answer(w.value); }
  else if (a === "override") { const {lid, i} = exam.qs[exam.pos]; exam.ans[exam.pos].ok = true; const k = `${lid}#${i}`; if (S.mistakes[k]) { S.mistakes[k].n--; if (S.mistakes[k].n <= 0) delete S.mistakes[k]; } day().ok++; save(); render(); }
  else if (a === "qnext") { exam.pos++; snapHot(); render(); }
  else if (a === "quit") { if (!exam.ans.some(Boolean)) { exam = null; snapHot(); go("exams"); return; } exam.qs = exam.qs.slice(0, Math.max(1, exam.ans.filter(Boolean).length)); exam.ans = exam.ans.slice(0, exam.qs.length); exam.pos = exam.qs.length; render(); }
  else if (a === "memory") { if (location.hash !== "#memory") history.replaceState(null, "", "#memory"); memory(); }
  else if (a === "mflip") { mem.flip = true; renderMem(); }
  else if (a === "mknow" || a === "mmiss") { const k = mem.cards[mem.pos]; if (a === "mknow") mem.ok++; else S.cardMiss[`${k.id}#${k.i}`] = (S.cardMiss[`${k.id}#${k.i}`] || 0) + 1; mem.pos++; mem.flip = false; save(); renderMem(); }
  else if (a === "bed") bedReview();
  else if (a === "wq") { if (location.hash !== "#words") history.replaceState(null, "", "#words"); wordQuiz(t.dataset.m); }
  else if (a === "enmore") { enLim += 40; lessonTabKeep = true; render(); }
  else if (a === "wnext") { wq.pos++; wq.ans = null; renderWQ(); }
  else if (a === "addw") { const en = $("#nw-en").value.trim(), pr = $("#nw-pr").value.trim(), ar = $("#nw-ar").value.trim(); if (!en || !ar) { toast("اكتب الكلمة ومعناها"); return; } S.myWords.push({en, pr, ar}); save(); toast("انضافت"); render(); }
  else if (a === "gen") { const m = Math.max(30, +$("#g-min").value || 120), d = Math.max(1, Math.min(7, +$("#g-days").value || 6)); S.genMin = m; S.genDays = d; S.schedule = genSchedule(m, d); save(); toast("انسوى جدول جديد"); render(); }
  else if (a === "export") doExport();
  else if (a === "bkshow") { $("#bk").value = JSON.stringify(S); }
  else if (a === "bkcopy") { const v = $("#bk").value || JSON.stringify(S); $("#bk").value = v; navigator.clipboard?.writeText(v).then(() => toast("انتسخت"), () => { $("#bk").select(); toast("حدد النص وانسخه يدوياً"); }); }
  else if (a === "bkload") importJSON($("#bk").value);
  else if (a === "reset1") { $("#rsc").innerHTML = `<p><b>متأكد؟</b> هذا ما يرجع.</p><div class="row"><button class="btn" data-act="reset2" style="border-color:var(--bad);color:var(--bad)">إي، امسح</button><button class="btn" data-act="reset0">لا</button></div>`; }
  else if (a === "reset0") $("#rsc").innerHTML = "";
  else if (a === "reset2") { S = blank(); S.updated = Date.now(); save(); toast("انمسح كل شي"); go("home"); }
});
async function doExport() {
  const data = JSON.stringify(S, null, 1), filename = `nuskha-${today()}.json`;
  try { const d = await window.claude?.use?.("downloads"); if (d) { await d.save({filename, data}); toast("انحفظت النسخة"); return; } } catch (e) {}
  $("#bk").value = data; $("#bk").closest("details").open = true; toast("انسخ النص وحفظه عندك");
}
document.addEventListener("input", e => {
  const t = e.target;
  if (t.dataset.note) { S.notes[t.dataset.note] = t.value; save(); }
  else if (t.id === "sq") { sq = t.value; $("#sres").innerHTML = searchRes(); }
  else if (t.id === "set-name") { S.name = t.value.trim(); save(); }
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.id === "set-date") { S.examDate = t.value; save(); toast("انحفظ الموعد"); }
  else if (t.dataset.sc) { const [wd, k, f] = t.dataset.sc.split(":"); const sc = S.schedule ||= genSchedule(120, 6); sc[+wd][+k][f] = f === "m" ? +t.value : t.value; save(); }
  else if (t.id === "bs") { bankF = {s: t.value, u: "", t: bankF.t}; render(); }
  else if (t.id === "bu") { bankF.u = t.value; render(); }
  else if (t.id === "bt") { bankF.t = t.value; render(); }
  else if (t.id === "imp" && t.files[0]) { const r = new FileReader(); r.onload = () => importJSON(r.result); r.readAsText(t.files[0]); }
});
addEventListener("claude:export", e => e.detail?.setRows?.("#view", LIST.map(l => ({"المادة": l.s.name, "الوحدة": l.u.name, "الدرس": l.title, "الصفحات": l.p, "مكتمل": S.lessons[l.id]?.done ? "نعم" : "لا", "أعلى درجة": S.lessons[l.id]?.best ?? ""}))));

window.APP = {SUBJ, LES, LIST, C, esc, shuffle, questionsOf, rich, toast, render};
/* حفظ الامتحان الجاري عند تحديث الصفحة */
function snapHot() { try { window.claude?.hot?.snapshot?.(() => ({exam})); } catch (e) {} }
function start(d) { if (d?.exam) exam = d.exam; render(); initDb(); }
try { window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {}); } catch (e) { start({}); }
}
