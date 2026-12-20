/* التواصل: حساب بالاسم + اي دي، أصدقاء، محادثات خاصة وجماعية، مكالمات صوتية. يشتغل بس بالنت (Firebase) */
(function () {
  const {LES, LIST, SUBJ, C, esc, toast, render} = window.APP;
  const CFG = window.FB_CONFIG || null;
  const S = window.SOCIAL = {state: "off", me: null, profile: null, users: {}, links: [], chats: [], msgs: {}, calls: {}, call: null};
  const q = s => document.querySelector(s);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const NS = (new URLSearchParams(location.search).get("sp") || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 24), LP = NS ? NS + ":" : "";
  const ls = {get: (k, d) => { try { const v = localStorage.getItem(LP + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(LP + k, JSON.stringify(v)); } catch (e) {} }};
  const hhmm = t => { try { return new Date(t).toLocaleTimeString("ar-IQ", {hour: "numeric", minute: "2-digit"}); } catch (e) { return ""; } };
  const dayLbl = t => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? hhmm(t) : d.toLocaleDateString("ar-IQ", {day: "numeric", month: "short"}); };
  const route = () => location.hash.slice(1);
  const isSocial = h => h === "team" || h.startsWith("chat-") || h === "team-group";
  const pairId = (a, b) => [a, b].sort().join("__");
  const COLORS = ["#2563eb", "#7c3aed", "#db2777", "#e11d48", "#ea580c", "#059669", "#0891b2", "#4f46e5"];
  const colorOf = uid => { let h = 0; for (const ch of String(uid)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; };
  const nameOf = uid => uid === S.me ? "انت" : (S.users[uid] && S.users[uid].name) || "…";
  function avatar(uid, size) {
    const a = mk("span", "sc-av"); const n = (S.users[uid] && S.users[uid].name) || "?";
    a.textContent = n.trim().charAt(0) || "?"; a.style.background = colorOf(uid);
    if (size) { a.style.width = a.style.height = size + "px"; a.style.fontSize = Math.round(size * .42) + "px"; }
    return a;
  }
  let db = null, auth = null, FV = null, unsubs = [];

  /* ---------- CSS ---------- */
  const css = mk("style");
  css.textContent = `
#scfab{position:fixed;inset-inline-start:14px;bottom:calc(76px + env(safe-area-inset-bottom));z-index:31;width:56px;height:56px;border-radius:18px;border:0;background:linear-gradient(135deg,#2563eb,#7c3aed 55%,#e11d48);color:#fff;font-size:24px;box-shadow:0 8px 24px rgba(37,99,235,.35);display:none;place-items:center}
#scfab.on{display:grid}#scfab b{position:absolute;top:-6px;inset-inline-end:-6px;min-width:22px;height:22px;border-radius:11px;background:#e11d48;color:#fff;font-size:12px;display:grid;place-items:center;padding:0 5px;border:2px solid var(--bg)}#scfab b:empty{display:none}
.sc-av{width:40px;height:40px;border-radius:50%;display:inline-grid;place-items:center;color:#fff;font-weight:800;font-size:17px;flex:none}
.sc-id{background:linear-gradient(135deg,#0b1024,#1e1b4b 60%,#3b0a1e);color:#fff;border-radius:22px;padding:18px;text-align:center;position:relative;overflow:hidden}
.sc-id .code{font-size:40px;font-weight:800;letter-spacing:6px;direction:ltr;margin:4px 0;font-variant-numeric:tabular-nums;text-shadow:0 0 18px rgba(96,165,250,.6)}
.sc-id button{background:rgba(255,255,255,.12);color:#fff;border:1px solid rgba(255,255,255,.25)}
.sc-row{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line);text-decoration:none;color:inherit;min-width:0}.sc-row:last-child{border:0}
.sc-row .tx{flex:1;min-width:0}.sc-row .tx .l2{font-size:13px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sc-badge{min-width:22px;height:22px;border-radius:11px;background:#e11d48;color:#fff;font-size:12px;display:grid;place-items:center;padding:0 6px}
.sc-in{display:flex;gap:8px}.sc-in input{flex:1;min-width:0;min-height:48px;border-radius:14px;border:1px solid var(--line);background:var(--bg);color:var(--ink);padding:0 12px;font:inherit}
.sc-chathead{position:sticky;top:61px;z-index:5;background:var(--bg);display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)}
.sc-chathead .tx{flex:1;min-width:0}.sc-call{width:48px;height:48px;border-radius:50%;border:0;background:#16a34a;color:#fff;font-size:22px}
#sc-msgs{display:flex;flex-direction:column;gap:8px;padding:12px 0 90px}
.sc-m{display:flex;gap:8px;align-items:flex-end;max-width:86%}.sc-m.me{align-self:flex-end;flex-direction:row-reverse}
.sc-b{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:8px 12px;min-width:0;overflow-wrap:anywhere;white-space:pre-wrap}
.sc-m.me .sc-b{background:linear-gradient(135deg,#2563eb,#4f46e5);color:#fff;border-color:transparent}
.sc-b .n{font-size:12px;font-weight:700;opacity:.85}.sc-b .t{font-size:11px;opacity:.6}
.sc-sys{align-self:center;text-align:center;font-size:13px;background:rgba(124,58,237,.1);border:1px dashed rgba(124,58,237,.4);border-radius:14px;padding:8px 12px;max-width:94%}
.sc-compose{position:fixed;inset-inline:0;bottom:calc(68px + env(safe-area-inset-bottom));z-index:25;background:var(--bg);border-top:1px solid var(--line);padding:8px 12px;display:flex;gap:8px;align-items:center}
.sc-compose input{flex:1;min-width:0;min-height:46px;border-radius:23px;border:1px solid var(--line);background:var(--card);color:var(--ink);padding:0 16px;font:inherit}
.sc-compose button{width:46px;height:46px;border-radius:50%;border:0;font-size:20px;flex:none}
.sc-send{background:#2563eb;color:#fff}.sc-att{background:var(--card);color:var(--ink);border:1px solid var(--line)!important}
#sc-ban{position:fixed;top:calc(10px + env(safe-area-inset-top));inset-inline:10px;z-index:70;background:#111827;color:#fff;border-radius:18px;padding:12px 14px;box-shadow:0 12px 40px rgba(0,0,0,.35);display:flex;gap:10px;align-items:center;animation:scIn .35s ease-out}
#sc-ban .x{flex:1;min-width:0;font-size:14px}#sc-ban button{min-height:40px;border-radius:12px;border:0;padding:0 14px;font:inherit;font-weight:700}
@keyframes scIn{from{transform:translateY(-130%)}to{transform:none}}
#sc-callui{position:fixed;inset:0;z-index:80;background:radial-gradient(circle at 50% 30%,#1e1b4b,#05060f 70%);color:#fff;display:flex;flex-direction:column;align-items:center;padding:calc(30px + env(safe-area-inset-top)) 16px calc(30px + env(safe-area-inset-bottom))}
#sc-callui h2{margin:6px 0 0;font-size:22px}#sc-callui .st{opacity:.7;font-size:14px;margin-bottom:20px}
.sc-ppl{flex:1;display:flex;flex-wrap:wrap;justify-content:center;align-content:center;gap:22px;width:100%}
.sc-p{display:flex;flex-direction:column;align-items:center;gap:8px;width:110px;text-align:center}
.sc-p .ring{border-radius:50%;padding:5px;transition:box-shadow .12s}.sc-p.talk .ring{box-shadow:0 0 0 4px #22c55e,0 0 26px #22c55e}
.sc-p .nm{font-size:14px;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sc-p .ms{font-size:12px;opacity:.7}
.sc-ctl{display:flex;gap:26px;margin-top:20px}.sc-ctl button{width:66px;height:66px;border-radius:50%;border:0;font-size:26px;color:#fff;background:rgba(255,255,255,.14)}
.sc-ctl .end{background:#dc2626}.sc-ctl .off{background:#fff;color:#111}
.sc-chk{display:flex;align-items:center;gap:10px;padding:8px 0}.sc-chk input{width:22px;height:22px}
`;
  document.head.appendChild(css);

  /* ---------- الزر العائم ---------- */
  const fab = mk("button"); fab.id = "scfab"; fab.type = "button"; fab.setAttribute("aria-label", "التواصل");
  fab.textContent = "💬"; const fabB = mk("b"); fab.appendChild(fabB); fab.onclick = () => { location.hash = "team"; };
  document.body.appendChild(fab);
  function unreadOf(c) { const seen = ls.get("sc-seen", {})[c.id] || 0; return (c.last && c.last.t > seen && c.last.by !== S.me) ? 1 : 0; }
  function totalUnread() { return S.chats.reduce((n, c) => n + unreadOf(c), 0) + S.links.filter(l => l.status === "pending" && l.to === S.me).length; }
  function paintFab() { fab.classList.toggle("on", S.state === "ready" && !isSocial(route())); const n = totalUnread(); fabB.textContent = n ? String(n) : ""; }

  /* ---------- تشغيل Firebase ---------- */
  async function init() {
    if (!CFG || !window.firebase) { S.state = "nocfg"; return; }
    if (!navigator.onLine) { S.state = "offline"; return; }
    if (S.state === "loading" || S.state === "ready" || S.state === "needname") return;
    S.state = "loading"; refresh();
    try {
      const an = NS ? "sp_" + NS : "[DEFAULT]";
      const app = firebase.apps.find(a => a.name === an) || (NS ? firebase.initializeApp(CFG, an) : firebase.initializeApp(CFG));
      auth = app.auth(); db = app.firestore(); FV = firebase.firestore.FieldValue;
      try { await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL); } catch (e) {}
      if (!auth.currentUser) await new Promise(r => { const u = auth.onAuthStateChanged(x => { u(); r(x); }); setTimeout(r, 6000); });
      if (!auth.currentUser) await auth.signInAnonymously();
      S.me = auth.currentUser.uid;
      const p = await db.collection("users").doc(S.me).get();
      if (p.exists && p.data().code) { S.profile = p.data(); S.users[S.me] = S.profile; start(); }
      else { S.state = "needname"; refresh(); }
    } catch (e) { console.warn(e); S.state = "error"; S.err = String(e && (e.code || e.message) || e); refresh(); }
  }
  async function register(name) {
    name = name.trim().replace(/\s+/g, " ").slice(0, 30);
    if (name.length < 2) { toast("اكتب اسمك (حرفين على الأقل)"); return; }
    try {
      let code = null;
      for (let i = 0; i < 8 && !code; i++) {
        const c = String(Math.floor(100000 + Math.random() * 900000));
        const ref = db.collection("codes").doc(c);
        try { await db.runTransaction(async tx => { const d = await tx.get(ref); if (d.exists) throw new Error("taken"); tx.set(ref, {uid: S.me}); }); code = c; } catch (e) { if (String(e.message) !== "taken") throw e; }
      }
      if (!code) throw new Error("no code");
      S.profile = {name, code, t: Date.now()};
      await db.collection("users").doc(S.me).set(S.profile);
      S.users[S.me] = S.profile; start(); toast("أهلاً " + name + "! الاي دي مالتك: " + code);
    } catch (e) { console.warn(e); toast("ما گدرت أسجلك، تأكد من النت وحاول مرة ثانية"); }
  }
  function start() {
    S.state = "ready"; refresh();
    unsubs.push(db.collection("links").where("users", "array-contains", S.me).onSnapshot(sn => {
      const before = S.links.filter(l => l.status === "pending" && l.to === S.me).map(l => l.id);
      S.links = sn.docs.map(d => Object.assign({id: d.id}, d.data()));
      S.links.forEach(l => l.users.forEach(u => need(u)));
      S.links.filter(l => l.status === "pending" && l.to === S.me && !before.includes(l.id) && !sn.metadata.hasPendingWrites).forEach(l => { if (!firstLinks) banner(l.from, "يريد يضيفك صديق", "شوف", "team"); });
      firstLinks = false; refresh();
    }, e => console.warn("links", e)));
    unsubs.push(db.collection("chats").where("members", "array-contains", S.me).onSnapshot(sn => {
      const prev = Object.fromEntries(S.chats.map(c => [c.id, c.last && c.last.t]));
      S.chats = sn.docs.map(d => Object.assign({id: d.id}, d.data())).sort((a, b) => ((b.last && b.last.t) || b.t || 0) - ((a.last && a.last.t) || a.t || 0));
      S.chats.forEach(c => c.members.forEach(u => need(u)));
      if (!firstChats) S.chats.forEach(c => { if (c.last && c.last.by !== S.me && c.last.t > (prev[c.id] || 0) && route() !== "chat-" + c.id) banner(c.last.by, (c.type === "group" ? (c.name || "مجموعة") + ": " : "") + (c.last.text || "").slice(0, 70), "افتح", "chat-" + c.id); });
      firstChats = false; refresh();
    }, e => console.warn("chats", e)));
    unsubs.push(db.collection("calls").where("members", "array-contains", S.me).onSnapshot(sn => {
      sn.docs.forEach(d => { S.calls[d.id] = Object.assign({id: d.id}, d.data()); });
      for (const c of Object.values(S.calls)) {
        const here = live(c); const wasRing = S._rang && S._rang[c.id];
        if (here.length && !here.includes(S.me) && !(S.call && S.call.cid === c.id) && !wasRing && Date.now() - (c.t || 0) < 10 * 60e3) {
          (S._rang ||= {})[c.id] = 1; ring(c);
        }
        if (!here.length && S._rang) delete S._rang[c.id];
      }
      if (S.call && S.call.onDoc) S.call.onDoc(S.calls[S.call.cid]);
      refresh();
    }, e => console.warn("calls", e)));
    beat = setInterval(() => { if (S.call) S.call.beat(); }, 15000);
  }
  let firstLinks = true, firstChats = true, beat = null;
  const live = c => Object.entries((c && c.in) || {}).filter(([u, t]) => Date.now() - (t && t.toMillis ? t.toMillis() : +t || 0) < 45000).map(([u]) => u);
  const pending = {};
  function need(uid) {
    if (!uid || S.users[uid] || pending[uid] || !db) return; pending[uid] = 1;
    db.collection("users").doc(uid).get().then(d => { if (d.exists) { S.users[uid] = d.data(); refresh(); } }).catch(() => {}).finally(() => { delete pending[uid]; });
  }

  /* ---------- أصدقاء ---------- */
  async function addById(code) {
    code = String(code).replace(/\D/g, "");
    if (code.length !== 6) { toast("الاي دي لازم 6 أرقام"); return; }
    if (S.profile && code === S.profile.code) { toast("هذا الاي دي مالتك 😄"); return; }
    try {
      const c = await db.collection("codes").doc(code).get();
      if (!c.exists) { toast("ماكو أحد بهذا الاي دي"); return; }
      const uid = c.data().uid; const id = pairId(S.me, uid);
      const ex = S.links.find(l => l.id === id);
      if (ex) { if (ex.status === "accepted") toast("هو صديقك من قبل"); else if (ex.to === S.me) await accept(ex); else toast("الطلب منرسل من قبل، انتظر يقبل"); return; }
      await db.collection("links").doc(id).set({users: [S.me, uid].sort(), from: S.me, to: uid, status: "pending", t: Date.now()});
      need(uid); toast("انرسل طلب الصداقة");
    } catch (e) { console.warn(e); toast("صار خطأ، حاول مرة ثانية"); }
  }
  async function accept(l) {
    try {
      await db.collection("links").doc(l.id).update({status: "accepted", t2: Date.now()});
      await openDm(l.from === S.me ? l.to : l.from, true);
      toast("صرتوا أصدقاء 🎉");
    } catch (e) { console.warn(e); toast("ما گدرت أقبل الطلب"); }
  }
  async function decline(l) { try { await db.collection("links").doc(l.id).delete(); } catch (e) {} }
  async function openDm(uid, stay) {
    const id = "dm_" + pairId(S.me, uid);
    if (!S.chats.find(c => c.id === id)) {
      try { await db.collection("chats").doc(id).set({type: "dm", members: [S.me, uid].sort(), t: Date.now()}, {merge: true}); } catch (e) { console.warn(e); }
    }
    if (!stay) location.hash = "chat-" + id;
  }
  async function makeGroup(name, uids) {
    name = name.trim().slice(0, 40) || "مجموعتنا";
    if (!uids.length) { toast("اختار صديق واحد على الأقل"); return; }
    const id = "g_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    try {
      await db.collection("chats").doc(id).set({type: "group", name, members: [S.me, ...uids], by: S.me, t: Date.now()});
      await sendMsg(id, "سوّى المجموعة 👋", "sys");
      location.hash = "chat-" + id;
    } catch (e) { console.warn(e); toast("ما گدرت أسوي المجموعة"); }
  }

  /* ---------- الرسائل ---------- */
  let sending = false;
  async function sendMsg(cid, text, k, extra) {
    text = String(text || "").trim().slice(0, 1000); if (!text || sending) return false;
    if (!navigator.onLine) { toast("ماكو نت، الرسالة ما انرسلت"); return false; }
    sending = true;
    try {
      const t = Date.now();
      const m = Object.assign({by: S.me, text, t, k: k || "msg"}, extra || {});
      await db.collection("chats").doc(cid).collection("msgs").add(m);
      await db.collection("chats").doc(cid).update({last: {by: S.me, text: k === "lesson" ? "📚 " + text : k === "call" ? "📞 " + text : text, t}});
      return true;
    } catch (e) { console.warn(e); toast("ما انرسلت، تأكد من النت"); return false; }
    finally { sending = false; }
  }
  let msgUnsub = null, msgCid = null;
  function watchMsgs(cid) {
    if (msgCid === cid) return;
    if (msgUnsub) msgUnsub(); msgCid = cid; S.msgs[cid] = S.msgs[cid] || [];
    msgUnsub = db.collection("chats").doc(cid).collection("msgs").orderBy("t", "desc").limit(120).onSnapshot(sn => {
      S.msgs[cid] = sn.docs.map(d => d.data()).filter(m => m && typeof m.t === "number").reverse();
      S.msgs[cid].forEach(m => need(m.by)); paintChat(); markSeen(cid);
    }, e => { console.warn("msgs", e); });
  }
  function markSeen(cid) { const s = ls.get("sc-seen", {}); s[cid] = Date.now(); ls.set("sc-seen", s); paintFab(); }

  /* ---------- إشعار علوي ---------- */
  function banner(uid, text, btn, hash) {
    if (uid && !S.users[uid] && db && !banner._w) { banner._w = 1; db.collection("users").doc(uid).get().then(d => { if (d.exists) S.users[uid] = d.data(); }).catch(() => {}).finally(() => { banner._w = 0; banner(uid, text, btn, hash); }); return; }
    let b = q("#sc-ban"); if (b) b.remove();
    b = mk("div"); b.id = "sc-ban"; b.appendChild(avatar(uid, 36));
    const x = mk("div", "x"); x.appendChild(mk("b", null, nameOf(uid))); x.appendChild(mk("div", null, text)); b.appendChild(x);
    const go = mk("button", null, btn); go.style.cssText = "background:#fff;color:#111"; go.onclick = () => { b.remove(); location.hash = hash; };
    const no = mk("button", null, "✕"); no.style.cssText = "background:transparent;color:#fff"; no.onclick = () => b.remove();
    b.append(go, no); document.body.appendChild(b);
    try { navigator.vibrate && navigator.vibrate(60); } catch (e) {}
    clearTimeout(banner._t); banner._t = setTimeout(() => b.remove(), 10000);
  }

  /* ---------- الصفحات ---------- */
  S.match = isSocial;
  S.view = function (h) {
    S._rs = S.state;
    if (S.state === "nocfg") return `<h1>التواصل 💬</h1><div class="card blk"><h3 style="margin-top:0">قيد التجهيز</h3><p>المراسلة والمكالمات راح تشتغل أول ما يكمل ربط السيرفر.</p></div>`;
    if (!navigator.onLine || S.state === "offline") return `<h1>التواصل 💬</h1><div class="card blk" style="text-align:center"><div style="font-size:46px">📡</div><h3>التواصل يحتاج نت</h3><p class="mute">المراسلة والمكالمات تشتغل بس من يكون عندك انترنت. الدراسة تبقى تشتغل عادي بلا نت.</p><button class="btn p" type="button" data-sc="retry">جرب مرة ثانية</button></div>`;
    if (S.state === "loading" || S.state === "off") return `<h1>التواصل 💬</h1><div class="card blk">جاري الاتصال…</div>`;
    if (S.state === "error") return `<h1>التواصل 💬</h1><div class="card blk"><h3 style="margin-top:0">ما گدرت أتصل بالسيرفر</h3><p class="mute small" dir="ltr">${esc(S.err || "")}</p><button class="btn p" type="button" data-sc="retry">جرب مرة ثانية</button></div>`;
    if (S.state === "needname") return `<h1>أهلاً بيك 👋</h1><div class="card blk"><h3 style="margin-top:0">اكتب اسمك حتى يطلعلك اي دي</h3>
      <p class="mute small">الاسم يشوفه أصدقاءك. والاي دي تنطيه لأصدقاءك حتى يضيفوك.</p>
      <form class="sc-in" id="sc-reg"><input id="sc-name" maxlength="30" placeholder="اسمك" autocomplete="name" required><button class="btn p" type="submit">سجّل</button></form></div>`;
    if (h.startsWith("chat-")) return chatView(h.slice(5));
    if (h === "team-group") return groupView();
    return homeView();
  };
  function homeView() {
    const p = S.profile || {};
    return `<h1>التواصل 💬</h1>
    <div class="sc-id blk"><div class="small" style="opacity:.75">الاي دي مالتك</div><div class="code">${esc(p.code || "")}</div>
      <div style="font-weight:700">${esc(p.name || "")}</div>
      <div style="display:flex;gap:8px;justify-content:center;margin-top:12px"><button class="btn s" type="button" data-sc="copy">انسخ الاي دي</button><button class="btn s" type="button" data-sc="share">شارك</button></div></div>
    <div class="card blk"><h3 style="margin-top:0">ضيف صديق</h3><form class="sc-in" id="sc-add"><input id="sc-code" inputmode="numeric" maxlength="7" placeholder="اكتب الاي دي (6 أرقام)" dir="ltr"><button class="btn p" type="submit">ضيف</button></form></div>
    <div class="card blk" id="sc-req" hidden></div>
    <div class="card blk"><div style="display:flex;align-items:center;justify-content:space-between"><h3 style="margin:0">المحادثات</h3><a class="btn s" href="#team-group">+ مجموعة</a></div><div id="sc-chats"></div></div>
    <div class="card blk"><h3 style="margin-top:0">أصدقائي</h3><div id="sc-friends"></div></div>
    <p class="small mute">تنبيه: الحساب محفوظ على هذا الجهاز. إذا مسحت التطبيق أو بيانات المتصفح يطلعلك اي دي جديد.</p>`;
  }
  function groupView() {
    return `<p><a href="#team">→ التواصل</a></p><h1>مجموعة جديدة</h1><div class="card blk">
      <label class="small mute" for="sc-gname">اسم المجموعة</label><div class="sc-in" style="margin:6px 0 12px"><input id="sc-gname" maxlength="40" placeholder="مثلاً: فريق 4 🔥"></div>
      <div class="small mute">اختار الأعضاء</div><div id="sc-gpick"></div>
      <button class="btn p" type="button" data-sc="mkgroup" style="width:100%;margin-top:10px">سوي المجموعة</button></div>`;
  }
  function chatView(cid) {
    const opts = SUBJ.map(s => `<optgroup label="${esc(s.name)}">${LIST.filter(l => l.s.id === s.id && C[l.id]).map(l => `<option value="${esc(l.id)}">${esc(l.title)}</option>`).join("")}</optgroup>`).join("");
    return `<div class="sc-chathead" id="sc-head"></div><div id="sc-msgs"></div>
      <div id="sc-lpick" class="card" hidden style="position:fixed;inset-inline:10px;bottom:calc(132px + env(safe-area-inset-bottom));z-index:26;box-shadow:0 10px 30px rgba(0,0,0,.25)">
        <div class="small mute">اختار درس وادعو أصدقاءك يدرسونه وياك</div><select id="sc-lsel" style="width:100%;min-height:46px;border-radius:12px;margin:8px 0">${opts}</select>
        <div style="display:flex;gap:8px"><button class="btn p" type="button" data-sc="sendlesson" style="flex:1">ارسل الدعوة</button><button class="btn" type="button" data-sc="lclose">إلغاء</button></div></div>
      <form class="sc-compose" id="sc-form"><button class="sc-att" type="button" data-sc="lopen" aria-label="ادعو للدرس">📚</button><input id="sc-text" maxlength="1000" placeholder="اكتب رسالة…" autocomplete="off"><button class="sc-send" type="submit" aria-label="إرسال">➤</button></form>`;
  }
  function chatTitle(c) {
    if (!c) return "…";
    if (c.type === "group") return c.name || "مجموعة";
    const o = c.members.find(u => u !== S.me); return nameOf(o);
  }

  function paintHome() {
    const req = q("#sc-req");
    if (req) {
      const inc = S.links.filter(l => l.status === "pending" && l.to === S.me), out = S.links.filter(l => l.status === "pending" && l.from === S.me);
      req.hidden = !(inc.length || out.length); req.replaceChildren();
      if (inc.length) { req.appendChild(mk("h3", null, "طلبات صداقة")).style.marginTop = "0"; }
      for (const l of inc) {
        const r = mk("div", "sc-row"); r.appendChild(avatar(l.from)); const tx = mk("div", "tx"); tx.appendChild(mk("div", null, nameOf(l.from))); tx.appendChild(mk("div", "l2", "اي دي: " + ((S.users[l.from] || {}).code || "…"))); r.appendChild(tx);
        const a = mk("button", "btn p s", "قبول"); a.type = "button"; a.onclick = () => accept(l);
        const d = mk("button", "btn s", "رفض"); d.type = "button"; d.onclick = () => decline(l);
        r.append(a, d); req.appendChild(r);
      }
      if (out.length) { req.appendChild(mk("div", "small mute", "طلبات منرسلة تنتظر القبول: " + out.map(l => nameOf(l.to)).join("، "))); }
    }
    const cl = q("#sc-chats");
    if (cl) {
      cl.replaceChildren();
      if (!S.chats.length) cl.appendChild(mk("p", "mute small", "ماكو محادثات بعد. ضيف أصدقاءك بالاي دي وابدأ."));
      for (const c of S.chats) {
        const a = mk("a", "sc-row"); a.href = "#chat-" + c.id;
        if (c.type === "group") { const g = mk("span", "sc-av", "👥"); g.style.background = "linear-gradient(135deg,#2563eb,#e11d48)"; a.appendChild(g); }
        else a.appendChild(avatar(c.members.find(u => u !== S.me)));
        const tx = mk("div", "tx"); const t1 = mk("div"); t1.appendChild(mk("b", null, chatTitle(c)));
        const callNow = live(S.calls[c.id]).length; if (callNow) t1.appendChild(mk("span", "small", "  📞 مكالمة شغالة"));
        tx.appendChild(t1);
        tx.appendChild(mk("div", "l2", c.last ? (c.last.by === S.me ? "انت: " : (c.type === "group" ? nameOf(c.last.by) + ": " : "")) + c.last.text : "ابدأ المحادثة"));
        a.appendChild(tx);
        const side = mk("div"); side.style.textAlign = "end"; if (c.last) side.appendChild(mk("div", "small mute", dayLbl(c.last.t)));
        if (unreadOf(c)) side.appendChild(mk("span", "sc-badge", "جديد"));
        a.appendChild(side); cl.appendChild(a);
      }
    }
    const fl = q("#sc-friends");
    if (fl) {
      fl.replaceChildren();
      const fr = S.links.filter(l => l.status === "accepted").map(l => l.users.find(u => u !== S.me));
      if (!fr.length) fl.appendChild(mk("p", "mute small", "ماكو أصدقاء بعد. انطي الاي دي مالتك لأصدقاءك أو ضيفهم بالاي دي مالتهم."));
      for (const u of fr) {
        const r = mk("div", "sc-row"); r.appendChild(avatar(u)); const tx = mk("div", "tx"); tx.appendChild(mk("div", null, nameOf(u))); tx.appendChild(mk("div", "l2", "اي دي: " + ((S.users[u] || {}).code || "…"))); r.appendChild(tx);
        const m = mk("button", "btn s", "💬 راسله"); m.type = "button"; m.onclick = () => openDm(u);
        r.appendChild(m); fl.appendChild(r);
      }
    }
    const gp = q("#sc-gpick");
    if (gp && !gp.dataset.done) {
      gp.dataset.done = "1";
      const fr = S.links.filter(l => l.status === "accepted").map(l => l.users.find(u => u !== S.me));
      if (!fr.length) gp.appendChild(mk("p", "mute small", "لازم تضيف أصدقاء أول."));
      for (const u of fr) { const lb = mk("label", "sc-chk"); const cb = mk("input"); cb.type = "checkbox"; cb.value = u; lb.append(cb, avatar(u, 32), mk("span", null, nameOf(u))); gp.appendChild(lb); }
    }
  }
  function paintChat() {
    const h = route(); if (!h.startsWith("chat-")) return; const cid = h.slice(5); const c = S.chats.find(x => x.id === cid);
    const head = q("#sc-head");
    if (head) {
      head.replaceChildren();
      const back = mk("a", null, "→"); back.href = "#team"; back.style.cssText = "font-size:24px;text-decoration:none;padding:0 4px"; back.setAttribute("aria-label", "رجوع"); head.appendChild(back);
      if (c && c.type === "group") { const g = mk("span", "sc-av", "👥"); g.style.background = "linear-gradient(135deg,#2563eb,#e11d48)"; head.appendChild(g); } else if (c) head.appendChild(avatar(c.members.find(u => u !== S.me)));
      const tx = mk("div", "tx"); tx.appendChild(mk("b", null, chatTitle(c)));
      const callNow = live(S.calls[cid]);
      tx.appendChild(mk("div", "small mute", callNow.length ? "📞 مكالمة شغالة: " + callNow.map(nameOf).join("، ") : c && c.type === "group" ? c.members.map(nameOf).join("، ") : ""));
      head.appendChild(tx);
      const cb = mk("button", "sc-call", "📞"); cb.type = "button"; cb.setAttribute("aria-label", "اتصال صوتي"); cb.onclick = () => joinCall(cid);
      if (callNow.length) cb.style.animation = "spBeat 1.2s infinite";
      head.appendChild(cb);
    }
    const box = q("#sc-msgs"); if (!box) return;
    const nearBottom = innerHeight + scrollY > document.body.scrollHeight - 160;
    box.replaceChildren();
    const ms = S.msgs[cid] || [];
    if (!ms.length) box.appendChild(mk("p", "mute small", "ابدأ أول رسالة 👋"));
    for (const m of ms) {
      if (m.k === "sys" || m.k === "call") { const s = mk("div", "sc-sys"); s.appendChild(mk("b", null, nameOf(m.by) + " ")); s.appendChild(document.createTextNode((m.k === "call" ? "📞 " : "") + m.text + " · " + hhmm(m.t))); box.appendChild(s); continue; }
      const mine = m.by === S.me; const row = mk("div", "sc-m" + (mine ? " me" : ""));
      if (!mine) row.appendChild(avatar(m.by, 32));
      const b = mk("div", "sc-b");
      if (!mine && c && c.type === "group") b.appendChild(mk("div", "n", nameOf(m.by)));
      if (m.k === "lesson" && LES[m.lid]) {
        b.appendChild(mk("div", null, "📚 تعالوا ندرس سوة:"));
        b.appendChild(mk("b", null, LES[m.lid].title)); b.appendChild(mk("div", "small", LES[m.lid].s.name));
        const a = mk("a", "btn s", "ادخل الدرس"); a.href = "#l-" + m.lid; a.style.marginTop = "6px"; if (mine) a.style.color = "#111"; b.appendChild(a);
      } else b.appendChild(document.createTextNode(m.text || ""));
      b.appendChild(mk("div", "t", hhmm(m.t))); row.appendChild(b); box.appendChild(row);
    }
    if (nearBottom || !paintChat._init) { scrollTo(0, document.body.scrollHeight); paintChat._init = true; }
  }

  function refresh() {
    paintFab();
    const h = route();
    if (!isSocial(h)) return;
    if (S._rs !== S.state || (!navigator.onLine) !== !!S._off) { S._off = !navigator.onLine; render(); return; }
    if (S.state !== "ready") return;
    if (h.startsWith("chat-")) paintChat(); else paintHome();
    if (S.call) paintCall();
  }
  S.after = function (h) {
    paintFab();
    if (!h.startsWith("chat-")) { if (msgUnsub) { msgUnsub(); msgUnsub = null; msgCid = null; } paintChat._init = false; }
    if (!isSocial(h)) return;
    if (S.state === "off" || S.state === "offline") init();
    if (S.state !== "ready") { q("#sc-reg")?.addEventListener("submit", e => { e.preventDefault(); register(q("#sc-name").value); }); return; }
    q("#sc-add")?.addEventListener("submit", e => { e.preventDefault(); const i = q("#sc-code"); addById(i.value); i.value = ""; });
    const f = q("#sc-form");
    if (f) {
      const cid = h.slice(5); watchMsgs(cid); markSeen(cid);
      f.addEventListener("submit", async e => { e.preventDefault(); const i = q("#sc-text"); const v = i.value; if (!v.trim()) return; i.value = ""; if (!(await sendMsg(cid, v))) i.value = v; i.focus(); });
    }
    refresh();
  };
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-sc]"); if (!t) return; const a = t.dataset.sc;
    if (a === "retry") { if (S.state !== "ready") S.state = "off"; init(); render(); }
    else if (a === "copy") { const c = S.profile && S.profile.code; navigator.clipboard?.writeText(c).then(() => toast("انتسخ الاي دي: " + c), () => toast("الاي دي: " + c)); }
    else if (a === "share") { const txt = "ضيفني بمنظومة الطالب الذكية، الاي دي مالتي: " + (S.profile && S.profile.code); if (navigator.share) navigator.share({text: txt}).catch(() => {}); else navigator.clipboard?.writeText(txt).then(() => toast("انتسخت الرسالة")); }
    else if (a === "mkgroup") { const ids = [...document.querySelectorAll("#sc-gpick input:checked")].map(x => x.value); makeGroup(q("#sc-gname").value, ids); }
    else if (a === "lopen") { q("#sc-lpick").hidden = false; const sel = q("#sc-lsel"); const last = ls.get("sc-lastlid", null); if (last && LES[last]) sel.value = last; }
    else if (a === "lclose") q("#sc-lpick").hidden = true;
    else if (a === "sendlesson") { const lid = q("#sc-lsel").value; q("#sc-lpick").hidden = true; if (LES[lid]) sendMsg(route().slice(5), LES[lid].title, "lesson", {lid}); }
  });
  addEventListener("hashchange", () => { const h = route(); if (h.startsWith("l-")) ls.set("sc-lastlid", h.slice(2)); });
  addEventListener("online", () => { if (S.state !== "ready") { S.state = "off"; init(); } refresh(); });
  addEventListener("offline", () => { if (S.call) S.call.leave("ماكو نت، انقطعت المكالمة"); refresh(); });

  /* ======================= المكالمات الصوتية ======================= */
  const ICE = [{urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"]}].concat((CFG && CFG.turn) || []);
  let iceCache = null, iceAt = 0;
  async function iceServers() {
    if (!CFG || !CFG.turnUrl) return ICE;
    if (iceCache && Date.now() - iceAt < 6e5) return iceCache;
    try {
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(CFG.turnUrl, {signal: ctl.signal}); clearTimeout(tm);
      const j = await r.json(); if (Array.isArray(j) && j.length) { iceCache = ICE.concat(j); iceAt = Date.now(); return iceCache; }
    } catch (e) { console.warn("turn", e); }
    return ICE;
  }
  function ring(c) {
    const who = live(c).filter(u => u !== S.me); const chat = S.chats.find(x => x.id === c.id);
    let b = q("#sc-ban"); if (b) b.remove();
    b = mk("div"); b.id = "sc-ban"; b.appendChild(avatar(who[0], 36));
    const x = mk("div", "x"); x.appendChild(mk("b", null, "📞 مكالمة " + (chat && chat.type === "group" ? "بـ " + (chat.name || "المجموعة") : "من " + nameOf(who[0])))); x.appendChild(mk("div", null, who.map(nameOf).join("، ") + " بالمكالمة")); b.appendChild(x);
    const go = mk("button", null, "انضم"); go.style.cssText = "background:#16a34a;color:#fff"; go.onclick = () => { b.remove(); joinCall(c.id); };
    const no = mk("button", null, "✕"); no.style.cssText = "background:transparent;color:#fff"; no.onclick = () => b.remove();
    b.append(go, no); document.body.appendChild(b);
    try { navigator.vibrate && navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) {}
    ringTone();
    clearTimeout(banner._t); banner._t = setTimeout(() => b.remove(), 30000);
  }
  let ac = null;
  function actx() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch (e) {} return ac; }
  function ringTone() {
    const a = actx(); if (!a) return;
    try { for (let k = 0; k < 3; k++) { const t = a.currentTime + k * 1.1; [0, .25].forEach(d => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; o.type = "sine"; g.gain.setValueAtTime(.0001, t + d); g.gain.exponentialRampToValueAtTime(.25, t + d + .03); g.gain.exponentialRampToValueAtTime(.0001, t + d + .2); o.connect(g); g.connect(a.destination); o.start(t + d); o.stop(t + d + .22); }); } } catch (e) {}
  }

  async function joinCall(cid) {
    if (!navigator.onLine) { toast("المكالمة تحتاج نت"); return; }
    if (S.call) { if (S.call.cid === cid) { paintCall(); return; } await S.call.leave(); }
    const chat = S.chats.find(c => c.id === cid); if (!chat) return;
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}, video: false}); }
    catch (e) { toast("لازم تسمح للتطبيق يستخدم المايك حتى تتصل"); return; }
    actx();
    const ice = await iceServers();
    const call = S.call = {cid, chat, stream, ice, peers: {}, muted: false, started: Date.now(), unsub: [], levels: {}};
    const ref = db.collection("calls").doc(cid);
    call.ref = ref;
    const others = live(S.calls[cid]).filter(u => u !== S.me);
    call.beat = () => ref.update({["in." + S.me]: Date.now()}).catch(() => {});
    call.onDoc = doc => {
      const here = live(doc); for (const u of Object.keys(call.peers)) if (!here.includes(u)) drop(u);
      for (const u of here) if (u !== S.me && !call.peers[u] && S.me < u) setTimeout(() => { if (S.call === call && !call.peers[u] && live(S.calls[call.cid]).includes(u)) connect(u, true); }, 2500);
      paintCall();
    };
    call.leave = async (why) => {
      const c = S.call; if (!c) return; S.call = null;
      try { await ref.update({["in." + S.me]: FV.delete()}); } catch (e) {}
      cleanup(c); paintCall(); if (why) toast(why);
    };
    try {
      await ref.set({members: chat.members, t: Date.now(), in: {[S.me]: Date.now()}}, {merge: true});
      if (!others.length) sendMsg(cid, "بدأ مكالمة صوتية", "call");
    } catch (e) { console.warn(e); toast("ما گدرت أبدأ المكالمة"); cleanup(call); return; }
    meter(S.me, stream);
    // استقبال الإشارات الموجهة إلي
    call.unsub.push(ref.collection("sig").where("to", "==", S.me).onSnapshot(sn => {
      sn.docChanges().forEach(ch => { if (ch.type !== "added") return; const d = ch.doc.data(); ch.doc.ref.delete().catch(() => {}); if (Date.now() - (d.t || 0) > 60000) return; onSig(d); });
    }, e => console.warn("sig", e)));
    // أنا الجديد: أرسل عرض لكل الموجودين
    others.forEach(u => connect(u, true));
    paintCall();
    call.timer = setInterval(paintCallTime, 1000);
  }
  function cleanup(c) {
    c = c || S.call; if (!c) return;
    c.unsub.forEach(u => { try { u(); } catch (e) {} });
    Object.keys(c.peers).forEach(u => { try { c.peers[u].pc.close(); } catch (e) {} c.peers[u].audio && c.peers[u].audio.remove(); });
    c.stream.getTracks().forEach(t => t.stop()); clearInterval(c.timer);
    if (S.call === c) S.call = null;
  }
  function sig(to, data) { if (!S.call) return Promise.resolve(); return db.collection("calls").doc(S.call.cid).collection("sig").add(Object.assign({from: S.me, to, t: Date.now()}, data)).catch(e => console.warn(e)); }
  function connect(uid, offerer) {
    const call = S.call; if (!call) return null;
    if (call.peers[uid]) { try { call.peers[uid].pc.close(); } catch (e) {} call.peers[uid].audio && call.peers[uid].audio.remove(); }
    const pc = new RTCPeerConnection({iceServers: call.ice || ICE});
    const p = call.peers[uid] = {pc, q: [], audio: null, state: "يتصل…"};
    call.stream.getTracks().forEach(t => pc.addTrack(t, call.stream));
    pc.onicecandidate = e => { if (e.candidate) sig(uid, {type: "ice", cand: JSON.stringify(e.candidate)}); };
    pc.ontrack = e => {
      if (!p.audio) { p.audio = mk("audio"); p.audio.autoplay = true; p.audio.setAttribute("playsinline", ""); document.body.appendChild(p.audio); }
      p.audio.srcObject = e.streams[0]; p.audio.play().catch(() => {}); meter(uid, e.streams[0]);
    };
    pc.onconnectionstatechange = () => {
      p.state = {connected: "متصل", connecting: "يتصل…", failed: "ما گدر يتصل", disconnected: "انقطع", closed: "طلع"}[pc.connectionState] || p.state;
      if (pc.connectionState === "failed" && offerer) setTimeout(() => { if (S.call === call && call.peers[uid] === p) connect(uid, true); }, 2000);
      paintCall();
    };
    if (offerer) pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => sig(uid, {type: "offer", sdp: pc.localDescription.sdp})).catch(e => console.warn(e));
    return p;
  }
  async function onSig(d) {
    const call = S.call; if (!call || !d.from) return;
    try {
      if (d.type === "offer") {
        const p = connect(d.from, false);
        await p.pc.setRemoteDescription({type: "offer", sdp: d.sdp});
        const ans = await p.pc.createAnswer(); await p.pc.setLocalDescription(ans);
        sig(d.from, {type: "answer", sdp: p.pc.localDescription.sdp});
        p.q.splice(0).forEach(c => p.pc.addIceCandidate(c).catch(() => {}));
      } else if (d.type === "answer") {
        const p = call.peers[d.from]; if (!p) return;
        await p.pc.setRemoteDescription({type: "answer", sdp: d.sdp});
        p.q.splice(0).forEach(c => p.pc.addIceCandidate(c).catch(() => {}));
      } else if (d.type === "ice") {
        const p = call.peers[d.from]; if (!p) return; const c = JSON.parse(d.cand);
        if (p.pc.remoteDescription) p.pc.addIceCandidate(c).catch(() => {}); else p.q.push(c);
      }
    } catch (e) { console.warn("sig", e); }
  }
  function drop(uid) { const c = S.call; if (!c || !c.peers[uid]) return; try { c.peers[uid].pc.close(); } catch (e) {} c.peers[uid].audio && c.peers[uid].audio.remove(); delete c.peers[uid]; delete c.levels[uid]; }
  function meter(uid, stream) {
    const a = actx(); if (!a) return;
    try {
      const src = a.createMediaStreamSource(stream), an = a.createAnalyser(); an.fftSize = 256; src.connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const tick = () => { if (!S.call) return; an.getByteFrequencyData(buf); let s = 0; for (const v of buf) s += v; const lvl = s / buf.length;
        const talk = lvl > 18 && !(uid === S.me && S.call.muted); if (talk !== !!S.call.levels[uid]) { S.call.levels[uid] = talk; const el = q('.sc-p[data-u="' + uid + '"]'); if (el) el.classList.toggle("talk", talk); }
        requestAnimationFrame(tick); };
      tick();
    } catch (e) {}
  }
  function paintCall() {
    let ui = q("#sc-callui");
    const c = S.call;
    if (!c) { if (ui) ui.remove(); return; }
    if (!ui) {
      ui = mk("div"); ui.id = "sc-callui";
      ui.innerHTML = `<div class="small" style="opacity:.7">📞 مكالمة صوتية</div><h2 id="sc-ct"></h2><div class="st" id="sc-ctime">00:00</div><div class="sc-ppl" id="sc-ppl"></div>
        <div class="sc-ctl"><button type="button" id="sc-mute" aria-label="كتم المايك">🎙️</button><button type="button" class="end" id="sc-end" aria-label="إنهاء">📵</button><button type="button" id="sc-min" aria-label="تصغير">⌄</button></div>`;
      document.body.appendChild(ui);
      q("#sc-mute").onclick = () => { c.muted = !c.muted; c.stream.getAudioTracks().forEach(t => t.enabled = !c.muted); q("#sc-mute").classList.toggle("off", c.muted); q("#sc-mute").textContent = c.muted ? "🔇" : "🎙️"; };
      q("#sc-end").onclick = () => c.leave();
      q("#sc-min").onclick = () => { ui.style.display = "none"; showMini(); };
    }
    q("#sc-ct").textContent = chatTitle(c.chat);
    const ppl = q("#sc-ppl"); const here = live(S.calls[c.cid]); if (!here.includes(S.me)) here.unshift(S.me);
    const ids = [S.me, ...here.filter(u => u !== S.me)];
    ppl.replaceChildren();
    for (const u of ids) {
      const d = mk("div", "sc-p" + (c.levels[u] ? " talk" : "")); d.dataset.u = u;
      const r = mk("div", "ring"); r.appendChild(avatar(u, 76)); d.appendChild(r);
      d.appendChild(mk("div", "nm", nameOf(u)));
      d.appendChild(mk("div", "ms", u === S.me ? (c.muted ? "المايك مكتوم" : "انت") : (c.peers[u] ? c.peers[u].state : "ينتظر…")));
      ppl.appendChild(d);
    }
    if (ids.length === 1) ppl.appendChild(mk("div", "ms", "تنتظر أحد ينضم… راح يوصلهم إشعار"));
    paintCallTime();
  }
  function paintCallTime() { const el = q("#sc-ctime"); if (!el || !S.call) return; const s = Math.floor((Date.now() - S.call.started) / 1000); el.textContent = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); const mini = q("#sc-mini"); if (mini) mini.lastChild.textContent = el.textContent; }
  function showMini() {
    let m = q("#sc-mini"); if (m) return;
    m = mk("button"); m.id = "sc-mini"; m.type = "button"; m.style.cssText = "position:fixed;top:calc(70px + env(safe-area-inset-top));inset-inline-end:12px;z-index:75;background:#16a34a;color:#fff;border:0;border-radius:22px;padding:8px 14px;font:inherit;font-weight:700;box-shadow:0 6px 20px rgba(0,0,0,.25)";
    m.append(mk("span", null, "📞 بالمكالمة · "), mk("span", null, "")); m.onclick = () => { m.remove(); const ui = q("#sc-callui"); if (ui) ui.style.display = ""; };
    document.body.appendChild(m);
    const chk = setInterval(() => { if (!S.call) { m.remove(); clearInterval(chk); } }, 1000);
  }
  addEventListener("pagehide", () => { if (S.call) { try { db.collection("calls").doc(S.call.cid).update({["in." + S.me]: FV.delete()}); } catch (e) {} } });

  if (navigator.onLine) setTimeout(init, 400); else S.state = "offline";
})();
