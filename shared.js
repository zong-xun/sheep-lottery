/* 吳家除夕開運夜：電視與手機共用的資料、圖示、同步層 */
(function () {
  const S = {};

  // ---------- 預設資料（電視「設定」可改，存在電視瀏覽器） ----------
  // 公開版的佔位名單；真正的家人名單請在電視「設定」貼上（只存在那台電視的瀏覽器，不會上傳）
  S.DEFAULT_MEMBERS = [
    "大哥", "大嫂", "二哥", "二嫂", "三哥", "三嫂", "小弟",
    "弟媳", "大姊", "二姊", "三姊", "姊夫", "阿姨"
  ];
  S.DEFAULT_PRIZES = "2000 刮刮樂 × 1\n1000 刮刮樂 × 2\n500 刮刮樂 × 3\n300 刮刮樂 × 1\n200 刮刮樂 × 6";
  S.DEFAULT_BLESSINGS = [
    "三羊開泰，萬事如意！", "羊年大吉，闔家平安！", "喜氣洋洋，財源廣進！",
    "洋洋得意，心想事成！", "吉羊如意，福滿人間！", "羊羊得意，步步高升！",
    "三陽開泰，好運連連！", "羊氣沖天，前程似錦！", "歲歲平安，年年有餘！",
    "身體健康，笑口常開！"
  ];

  S.parsePrizes = function (txt) {
    return String(txt).split("\n").map(l => l.trim()).filter(Boolean).map(l => {
      const m = l.match(/^(.*?)\s*[×xX*＊]\s*(\d+)\s*$/);
      return m ? { name: m[1].trim(), qty: +m[2] } : { name: l, qty: 1 };
    }).filter(p => p.name && p.qty > 0);
  };
  S.prizeTotal = function (prizes) {
    let sum = 0;
    for (const p of prizes) {
      const m = p.name.match(/(\d[\d,]*)/);
      if (!m) return 0;
      sum += parseInt(m[1].replace(/,/g, ""), 10) * p.qty;
    }
    return sum;
  };
  S.shuffle = function (a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  S.esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  S.blessHTML = s => S.esc(s).replace(/([，！。])(?=.)/g, "$1<br>");
  S.AV_COLORS = ["#c0392b", "#d35400", "#b8860b", "#2f7d4a", "#1f6f78", "#7b3f8c", "#a0522d", "#8e2d4a", "#4a6b2a", "#9c5a1a", "#6b4226", "#b03a2e", "#2e6b5e"];
  // 頭像上的兩個字：去掉括號內綽號與「小姐」，三字以上的「吳」姓去掉姓
  S.avatarText = function (name) {
    let b = String(name).split(/[（(]/)[0].replace(/小姐$/, "").trim();
    if (b.length >= 3 && b[0] === "吳") b = b.slice(1);
    return b.slice(0, 2) || String(name).slice(0, 1);
  };

  // ---------- 圖示 ----------
  S.SVG_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <radialGradient id="bagRed" cx="40%" cy="40%" r="70%"><stop offset="0" stop-color="#e8423f"/><stop offset=".7" stop-color="#b8161d"/><stop offset="1" stop-color="#7d0c12"/></radialGradient>
    <linearGradient id="goldG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe39a"/><stop offset="1" stop-color="#d79a2e"/></linearGradient>
    <linearGradient id="silverG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9edf2"/><stop offset="1" stop-color="#9aa3ad"/></linearGradient>
    <symbol id="bag" viewBox="0 0 100 100">
      <path d="M36 34 L26 14 Q38 22 50 16 Q62 22 74 14 L64 34 Z" fill="url(#bagRed)"/>
      <path d="M33 36 C10 46 6 86 28 94 Q50 99 72 94 C94 86 90 46 67 36 Z" fill="url(#bagRed)"/>
      <rect x="32" y="31" width="36" height="7" rx="3.5" fill="url(#goldG)"/>
      <path d="M58 37 q6 10 2 18 M60 37 q10 8 8 16" stroke="#e3b04b" stroke-width="2" fill="none" stroke-linecap="round"/>
      <circle cx="50" cy="66" r="17" fill="url(#goldG)"/>
      <text x="50" y="74" text-anchor="middle" font-size="22" font-weight="900" fill="#a3161c" font-family="Noto Serif TC,Songti TC,serif">福</text>
    </symbol>
    <symbol id="lantern" viewBox="0 0 40 90">
      <line x1="20" y1="0" x2="20" y2="14" stroke="#e3b04b" stroke-width="2"/>
      <rect x="12" y="13" width="16" height="5" rx="1.5" fill="#e3b04b"/>
      <ellipse cx="20" cy="38" rx="17" ry="21" fill="#d8262c"/>
      <path d="M20 17 v42 M11 20 q-6 18 0 36 M29 20 q6 18 0 36" stroke="#f0b94a" stroke-width="1.2" fill="none" opacity=".8"/>
      <rect x="12" y="57" width="16" height="5" rx="1.5" fill="#e3b04b"/>
      <path d="M16 62 v20 M20 62 v24 M24 62 v20" stroke="#e3b04b" stroke-width="1.5"/>
    </symbol>
    <symbol id="cloud" viewBox="0 0 120 50">
      <path d="M8 40 q-6-14 10-16 q2-14 18-10 q8-14 24-6 q14-8 22 6 q18-2 16 14 q14 4 6 12 Z" fill="none" stroke="#f0c46a" stroke-width="3"/>
      <path d="M30 34 q6-8 14-2 M62 30 q8-10 16 0" fill="none" stroke="#f0c46a" stroke-width="2.5"/>
    </symbol>
    <symbol id="sheep" viewBox="0 0 160 150">
      <g fill="#5A3A2E"><rect x="55" y="112" width="13" height="28" rx="6"/><rect x="75" y="116" width="13" height="26" rx="6"/><rect x="95" y="116" width="13" height="26" rx="6"/><rect x="113" y="112" width="13" height="28" rx="6"/><circle cx="48" cy="86" r="30"/><circle cx="72" cy="68" r="32"/><circle cx="104" cy="66" r="32"/><circle cx="128" cy="86" r="28"/><circle cx="108" cy="106" r="30"/><circle cx="72" cy="106" r="30"/><circle cx="88" cy="88" r="34"/></g>
      <g fill="#FFFFFF"><circle cx="48" cy="86" r="26"/><circle cx="72" cy="68" r="28"/><circle cx="104" cy="66" r="28"/><circle cx="128" cy="86" r="24"/><circle cx="108" cy="106" r="26"/><circle cx="72" cy="106" r="26"/><circle cx="88" cy="88" r="30"/></g>
      <path d="M62 66 c-14 -2 -14 16 -2 14 M114 66 c14 -2 14 16 2 14" stroke="#E8C170" stroke-width="6" fill="none" stroke-linecap="round"/>
      <ellipse cx="54" cy="80" rx="15" ry="8" transform="rotate(-25 54 80)" fill="#F6CBA9" stroke="#5A3A2E" stroke-width="4"/><ellipse cx="122" cy="80" rx="15" ry="8" transform="rotate(25 122 80)" fill="#F6CBA9" stroke="#5A3A2E" stroke-width="4"/>
      <ellipse cx="88" cy="86" rx="30" ry="26" fill="#F6CBA9" stroke="#5A3A2E" stroke-width="4"/>
      <g fill="#5A3A2E"><circle cx="76" cy="58" r="13"/><circle cx="88" cy="54" r="14"/><circle cx="100" cy="58" r="13"/></g><g fill="#FFFFFF"><circle cx="76" cy="58" r="9"/><circle cx="88" cy="54" r="10"/><circle cx="100" cy="58" r="9"/></g>
      <path d="M74 86 q4 -5 8 0 M94 86 q4 -5 8 0" stroke="#5A3A2E" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <ellipse cx="70" cy="98" rx="6" ry="4" fill="#FF8F86"/><ellipse cx="106" cy="98" rx="6" ry="4" fill="#FF8F86"/>
      <path d="M82 97 q6 9 12 0 z" fill="#C2392B" stroke="#5A3A2E" stroke-width="3" stroke-linejoin="round"/>
      <path d="M60 108 q28 12 56 0 l-1 9 q-27 11 -54 0z" fill="#E3283A" stroke="#5A3A2E" stroke-width="3" stroke-linejoin="round"/>
      <path d="M104 114 l6 18 l-10 -2z" fill="#E3283A" stroke="#5A3A2E" stroke-width="3" stroke-linejoin="round"/>
      <g transform="rotate(10 112 122)"><rect x="98" y="104" width="30" height="38" rx="4" fill="#E3283A" stroke="#5A3A2E" stroke-width="3"/><path d="M98 112 l15 9 l15 -9" fill="none" stroke="#5A3A2E" stroke-width="2.5"/><circle cx="113" cy="126" r="7" fill="#E8C170"/></g>
      <ellipse cx="97" cy="126" rx="6" ry="7" fill="#5A3A2E"/><ellipse cx="129" cy="122" rx="6" ry="7" fill="#5A3A2E"/>
    </symbol>
    <symbol id="lanternC" viewBox="0 0 60 110">
      <line x1="30" y1="0" x2="30" y2="14" stroke="#E8C170" stroke-width="2"/><rect x="18" y="12" width="24" height="7" rx="2" fill="#E8C170"/>
      <ellipse cx="30" cy="46" rx="26" ry="29" fill="#E3283A"/>
      <path d="M30 17v58 M17 20c-8 16 -8 36 0 52 M43 20c8 16 8 36 0 52" stroke="#E8C170" stroke-width="1.6" fill="none" opacity="0.7"/>
      <rect x="18" y="73" width="24" height="7" rx="2" fill="#E8C170"/><path d="M24 80v24 M30 80v28 M36 80v24" stroke="#E8C170" stroke-width="2"/>
    </symbol>
    <symbol id="corner" viewBox="0 0 36 36"><path d="M2 34V2h32 M8 34V8h20v12h-8v-6" stroke="#C8102E" stroke-width="2.5" fill="none"/></symbol>
    <symbol id="ring" viewBox="0 0 170 170">
      <circle cx="85" cy="85" r="80" fill="none" stroke="#D9A441" stroke-width="3"/>
      <circle cx="85" cy="85" r="72" fill="none" stroke="#D9A441" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>
      <g fill="#D9A441">${[0,45,90,135,180,225,270,315].map(r => `<ellipse cx="85" cy="8" rx="5" ry="9" transform="rotate(${r} 85 85)"/>`).join("")}</g>
    </symbol>
    <symbol id="firecracker" viewBox="0 0 60 420">
      <line x1="30" y1="0" x2="30" y2="380" stroke="#E8C170" stroke-width="2"/>
      ${[20,65,110,155,200,245,290].map(y => `<g transform="translate(0 ${y})"><g transform="rotate(-18 18 17)"><rect x="8" y="0" width="20" height="34" rx="3" fill="#E3283A"/><rect x="8" y="3" width="20" height="4" fill="#E8C170"/><rect x="8" y="27" width="20" height="4" fill="#E8C170"/></g><g transform="rotate(18 42 17)"><rect x="32" y="0" width="20" height="34" rx="3" fill="#E3283A"/><rect x="32" y="3" width="20" height="4" fill="#E8C170"/><rect x="32" y="27" width="20" height="4" fill="#E8C170"/></g></g>`).join("")}
      <path d="M30 372 l5 12 13 2 -10 8 3 13 -11 -7 -11 7 3 -13 -10 -8 13 -2z" fill="#F2D27E"/>
    </symbol>
  </defs></svg>`;
  S.COUPLETS = ["三羊開泰迎新歲", "五福臨門慶有餘"];
  S.sheep = (cls = "") => `<svg class="sheep ${cls}" viewBox="0 0 160 150" aria-hidden="true"><use href="#sheep"/></svg>`;
  // 獎名拆成「大數字＋其餘文字」，例如 2000 刮刮樂 → ["2000", "刮刮樂"]
  S.splitPrize = function (name) {
    const m = String(name || "").match(/^(.*?)(\d[\d,]*)\s*(.*)$/);
    return m ? [m[2], (m[1] + m[3]).trim()] : [null, String(name || "")];
  };
  // 福袋排法：電視和手機共用同一個公式，同一個位置就是同一個福袋
  S.bagCols = n => n <= 4 ? n : n <= 10 ? Math.ceil(n / 2) : Math.ceil(n / 3);
  S.injectDefs = () => document.body.insertAdjacentHTML("afterbegin", S.SVG_DEFS);
  S.bag = (cls = "") => `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><use href="#bag"/></svg>`;

  S.kindOf = function (n) {
    if (/刮刮樂|彩券|樂透/.test(n)) return "scratch";
    if (/紅包|現金/.test(n)) return "env";
    if (/手機|iphone|phone/i.test(n)) return "phone";
    if (/筆電|電腦|laptop|mac/i.test(n)) return "laptop";
    return "gift";
  };
  S.icon = function (n, cls = "") {
    const k = S.kindOf(n);
    const amt = (String(n).match(/\d[\d,]*/) || [""])[0];
    if (k === "scratch") return `<svg class="${cls}" viewBox="0 0 80 70" aria-hidden="true"><rect x="6" y="8" width="68" height="54" rx="5" fill="#d32027"/><rect x="6" y="8" width="68" height="14" rx="5" fill="#f2c14e"/><text x="40" y="19" font-size="9" text-anchor="middle" font-weight="900" fill="#8b0d12">刮刮樂</text><rect x="14" y="28" width="52" height="26" rx="3" fill="url(#silverG)"/><text x="40" y="47" font-size="${amt.length > 3 ? 14 : 16}" text-anchor="middle" font-weight="900" fill="#5b6470">${amt || "$$"}</text><path d="M50 30 l10 -8 l6 6 l-10 8 z" fill="#f2c14e" stroke="#a87622" stroke-width="1"/></svg>`;
    if (k === "env") return `<svg class="${cls}" viewBox="0 0 80 70" aria-hidden="true"><rect x="20" y="4" width="40" height="62" rx="4" fill="#d32027"/><path d="M20 8 L40 26 L60 8" fill="#b3141b"/><circle cx="40" cy="30" r="9" fill="#f2c14e"/><text x="40" y="34.5" font-size="11" text-anchor="middle" font-weight="900" fill="#a3161c">福</text></svg>`;
    if (k === "phone") return `<svg class="${cls}" viewBox="0 0 80 70" aria-hidden="true"><rect x="24" y="2" width="32" height="66" rx="6" fill="#222"/><rect x="27" y="7" width="26" height="56" rx="3" fill="#3b4f9a"/></svg>`;
    if (k === "laptop") return `<svg class="${cls}" viewBox="0 0 80 70" aria-hidden="true"><rect x="14" y="12" width="52" height="34" rx="3" fill="#3b3f46"/><rect x="17" y="15" width="46" height="28" fill="#4a90c8"/><path d="M8 48 H72 L66 56 H14 Z" fill="#9aa0a8"/></svg>`;
    return `<svg class="${cls}" viewBox="0 0 80 70" aria-hidden="true"><rect x="12" y="28" width="56" height="38" rx="3" fill="#c81e25"/><rect x="8" y="20" width="64" height="12" rx="2" fill="#e0353b"/><rect x="36" y="20" width="8" height="46" fill="#f2c14e"/><path d="M40 20 C28 4 16 12 28 20 M40 20 C52 4 64 12 52 20" fill="none" stroke="#f2c14e" stroke-width="4"/></svg>`;
  };

  // ---------- 開場捲軸內容（參考去年摸彩箱：開場詩 → 獎項 → 規則 → 掃碼） ----------
  S.INTRO_PAGES = [
    { key: "open", title: "第二屆 吳家摸彩節目開跑！" },
    { key: "prizes", title: "本次獎項清單" },
    { key: "rules", title: "遊戲規則" },
    { key: "qr", title: "手機掃碼連線" }
  ];
  S.RULES = [
    ["隨機選人", "電視隨機選出下一位抽獎的家人"],
    ["手機抽籤", "把手機交給他，按「開始抽籤」挑一個福袋"],
    ["新年祝福", "先大聲唸出新年祝福，按確定才揭曉"],
    ["揭曉獎品", "抽走一個少一個，確定後換下一位"]
  ];

  // ---------- 保持螢幕開啟、切回前景時通知 ----------
  // 手機鎖螢幕或切到背景時，瀏覽器會暫停連線；開著抽獎頁時請系統不要自動鎖螢幕，切回來時呼叫 onBack（重新連線）。
  S.keepAwake = function (onBack) {
    let lock = null;
    const req = async () => {
      if (lock || document.visibilityState !== "visible" || !navigator.wakeLock) return;
      try { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); } catch (e) {}
    };
    req();
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { req(); onBack && onBack(); } });
    ["pointerdown", "keydown"].forEach(ev => document.addEventListener(ev, req, { passive: true }));
  };

  // ---------- 同步層 ----------
  // TV 是唯一的主控：它保存完整遊戲狀態並發佈「公開狀態」；手機只送指令。
  // 預設走 Firebase；網址加 ?local=1 改用同一台電腦的分頁互通（BroadcastChannel），方便不連網測試。
  S.isLocal = () => new URLSearchParams(location.search).has("local");
  S.roomFromUrl = () => (new URLSearchParams(location.search).get("room") || "").replace(/\D/g, "").slice(0, 6);

  S.createSync = function ({ room, role, onState, onCmd, onPhones, onStatus, onViewers, onMirror, onCar, onStroke }) {
    const status = s => onStatus && onStatus(s);
    if (S.isLocal()) return localSync({ room, role, onState, onCmd, onPhones, status, onViewers, onMirror, onCar, onStroke });
    if (!window.firebase) { status("error:沒有載入 Firebase SDK（需要網路）"); return { publish() {}, send() {} }; }
    const cfg = window.SHEEP_CONFIG;
    if (!firebase.apps.length) firebase.initializeApp(cfg.firebase);
    const db = firebase.database();
    const base = db.ref(`${cfg.dbRoot}/rooms/${room}`);
    const fail = e => status("error:" + (/permission/i.test(e && e.message) ? "Firebase 拒絕存取，請開放 sheep2027 的讀寫規則（見 README）" : (e && e.message) || "連線失敗"));
    db.ref(".info/connected").on("value", s => status(s.val() ? "online" : "offline"));
    // 切回前景時強制重新連線，不等系統慢慢恢復
    const reconnect = () => { try { db.goOffline(); db.goOnline(); } catch (e) {} };

    if (role === "tv") {
      const cmdRef = base.child("cmd");
      cmdRef.remove().catch(fail).then(() => {
        cmdRef.on("child_added", snap => { const c = snap.val(); snap.ref.remove(); onCmd && onCmd(c); }, fail);
      });
      base.child("phones").on("value", s => onPhones && onPhones(s.val() ? Object.keys(s.val()).length : 0), fail);
      base.child("viewers").on("value", s => {
        const v = Object.values(s.val() || {});
        onViewers && onViewers(v.length, v.filter(x => x && x.ready).length);
      }, fail);
      let last = "", lastM = "";
      return {
        publish(state) {
          const json = JSON.stringify(state);
          if (json === last) return;
          last = json;
          base.child("state").set(JSON.parse(json)).catch(fail);
        },
        // 觀看模式：完整畫面狀態、轉盤位置、刮痕（刮痕一筆一筆推，換一張卡就清掉）
        mirror(m) {
          const json = JSON.stringify(m);
          if (json === lastM) return;
          lastM = json;
          base.child("mirror").set(JSON.parse(json)).catch(fail);
        },
        car(p) { base.child("car").set(p).catch(fail); },
        stroke(sid, polys) { base.child("strokes").push({ r: sid, s: JSON.stringify(polys) }).catch(fail); },
        clearStrokes() { base.child("strokes").remove().catch(fail); },
        reconnect,
        send() {}
      };
    }
    if (role === "viewer") {
      const me = base.child("viewers/" + phoneId() + Math.random().toString(36).slice(2, 5));
      let ready = false;
      const put = () => me.set({ t: Date.now(), ready }).catch(fail);
      db.ref(".info/connected").on("value", s => { if (s.val()) { me.onDisconnect().remove(); put(); } });
      base.child("mirror").on("value", s => s.val() && onMirror && onMirror(s.val()), fail);
      base.child("car").on("value", s => typeof s.val() === "number" && onCar && onCar(s.val()), fail);
      base.child("strokes").on("child_added", s => { const v = s.val(); try { v && onStroke && onStroke(v.r, JSON.parse(v.s)); } catch (e) {} }, fail);
      return { publish() {}, send() {}, reconnect, ready() { ready = true; put(); } };
    }
    // phone
    const id = phoneId();
    const me = base.child("phones/" + id);
    db.ref(".info/connected").on("value", s => { if (s.val()) { me.onDisconnect().remove(); me.set(Date.now()).catch(fail); } });
    base.child("state").on("value", s => onState && onState(s.val()), fail);
    return {
      publish() {},
      reconnect,
      send(cmd) { base.child("cmd").push({ ...cmd, from: id, ts: firebase.database.ServerValue.TIMESTAMP }).catch(fail); }
    };
  };

  function phoneId() {
    let id = "";
    try { id = localStorage.getItem("sheep-phone-id") || ""; } catch (e) {}
    if (!id) { id = "p" + Math.random().toString(36).slice(2, 9); try { localStorage.setItem("sheep-phone-id", id); } catch (e) {} }
    return id;
  }

  function localSync({ room, role, onState, onCmd, onPhones, status, onViewers, onMirror, onCar, onStroke }) {
    const bc = new BroadcastChannel("sheep2027-" + room);
    status("online");
    if (role === "tv") {
      let last = null, lastM = null, lastCar = null, strokes = [];
      const seen = new Map(), views = new Map();
      const count = () => {
        const now = Date.now();
        for (const [k, t] of seen) if (now - t > 9000) seen.delete(k);
        for (const [k, v] of views) if (now - v.t > 9000) views.delete(k);
        onPhones && onPhones(seen.size); onViewers && onViewers(views.size, [...views.values()].filter(v => v.ready).length);
      };
      setInterval(count, 3000);
      bc.onmessage = ({ data }) => {
        if (data.t === "hello") { seen.set(data.id, Date.now()); count(); if (last) bc.postMessage({ t: "state", state: last }); }
        if (data.t === "vhello") {
          const isNew = !views.has(data.id); views.set(data.id, { t: Date.now(), ready: !!data.ready }); count();
          if (isNew && lastM) { bc.postMessage({ t: "mirror", m: lastM }); if (lastCar != null) bc.postMessage({ t: "car", p: lastCar }); strokes.forEach(x => bc.postMessage(x)); }
        }
        if (data.t === "cmd") onCmd && onCmd(data.cmd);
      };
      return {
        publish(state) { last = JSON.parse(JSON.stringify(state)); bc.postMessage({ t: "state", state: last }); },
        mirror(m) { lastM = JSON.parse(JSON.stringify(m)); bc.postMessage({ t: "mirror", m: lastM }); },
        car(p) { lastCar = p; bc.postMessage({ t: "car", p }); },
        stroke(sid, polys) { const x = { t: "stroke", r: sid, s: polys }; strokes.push(x); bc.postMessage(x); },
        clearStrokes() { strokes = []; },
        send() {}
      };
    }
    if (role === "viewer") {
      const id = "v" + Math.random().toString(36).slice(2, 8);
      let ready = false;
      bc.onmessage = ({ data }) => {
        if (data.t === "mirror") onMirror && onMirror(data.m);
        if (data.t === "car") onCar && onCar(data.p);
        if (data.t === "stroke") onStroke && onStroke(data.r, data.s);
      };
      const hello = () => bc.postMessage({ t: "vhello", id, ready });
      hello(); setInterval(hello, 3000);
      return { publish() {}, send() {}, reconnect: hello, ready() { ready = true; hello(); } };
    }
    const id = phoneId() + "-" + Math.random().toString(36).slice(2, 5);
    bc.onmessage = ({ data }) => { if (data.t === "state") onState && onState(data.state); };
    const hello = () => bc.postMessage({ t: "hello", id });
    hello(); setInterval(hello, 3000);
    return { publish() {}, reconnect: hello, send(cmd) { bc.postMessage({ t: "cmd", cmd: { ...cmd, from: id } }); } };
  }

  window.Sheep = S;
})();
