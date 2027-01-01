/* 吳家除夕開運夜（福袋版）：電視端（主控）。完整遊戲狀態只存在這台電視，手機只送指令。 */
(function () {
  const Sh = window.Sheep;
  const $ = id => document.getElementById(id);
  const esc = Sh.esc;
  Sh.injectDefs();

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  // ---------- 設定、房號 ----------
  let settings = store.get("sheep-settings", null) || {
    members: Sh.DEFAULT_MEMBERS.slice(), prizesText: Sh.DEFAULT_PRIZES, blessings: Sh.DEFAULT_BLESSINGS.slice()
  };
  let room = Sh.roomFromUrl() || store.get("sheep-room", "") || String(Math.floor(1000 + Math.random() * 9000));
  store.set("sheep-room", room);
  $("roomChip").textContent = "房號 " + room;

  const prizesDef = () => Sh.parsePrizes(settings.prizesText);

  function newGame() {
    const bags = [];
    prizesDef().forEach(p => { for (let i = 0; i < p.qty; i++) bags.push(p.name); });
    return { phase: "intro", open: false, step: 0, bags: Sh.shuffle(bags), done: [], current: null, hit: 0, picked: null, blessing: "", prize: null, log: [] };
  }
  let G = store.get("sheep-game", null);
  if (!G || !Array.isArray(G.bags) || !G.phase) G = newGame();

  const eligible = () => settings.members.filter(m => !G.done.includes(m));
  const isOver = () => !G.bags.length || !eligible().length;
  const leftOf = name => G.bags.filter(b => b === name).length;
  // 頭獎：名稱裡數字最大的獎；沒有數字就取清單第一個
  function topPrize() {
    const defs = prizesDef(); if (!defs.length) return null;
    const val = p => { const m = p.name.match(/\d[\d,]*/); return m ? parseInt(m[0].replace(/,/g, ""), 10) : -1; };
    return defs.slice().sort((a, b) => val(b) - val(a))[0].name;
  }
  const isBig = () => !!G.prize && G.prize === topPrize() && prizesDef().length > 1;

  function publicState() {
    const defs = prizesDef();
    return {
      v: 1, paused: !!resumeEl, phase: G.phase, open: G.open, step: G.step, steps: Sh.INTRO_PAGES.length,
      members: settings.members, done: G.done, current: G.current,
      bagsCount: G.bags.length, picked: G.picked, blessing: G.blessing,
      big: G.phase === "reveal" && isBig(), prize: G.phase === "opening" ? null : G.prize, prizeLeft: G.prize ? leftOf(G.prize) : 0,
      last: G.phase === "reveal" && isOver(), log: G.phase === "opening" ? G.log.slice(0, -1) : G.log,
      prizes: defs.map(p => ({ name: p.name, qty: p.qty, left: leftOf(p.name) })),
      total: Sh.prizeTotal(defs)
    };
  }

  // ---------- 同步 ----------
  let phones = 0, connected = false;
  const sync = Sh.createSync({
    room, role: "tv",
    onCmd: handleCmd,
    onPhones: n => { phones = n; renderConn(); const q = $("qrPhones"); if (q) q.outerHTML = phonesHTML(); },
    onStatus: s => {
      if (s.startsWith("error:")) { showBanner(s.slice(6)); connected = false; }
      else { connected = s === "online"; }
      renderConn();
    }
  });
  function commit() { store.set("sheep-game", G); sync.publish(publicState()); }
  function renderConn() {
    $("connDot").classList.toggle("on", connected);
    $("connText").textContent = (connected ? (Sh.isLocal() ? "本機測試" : "已連線") : "未連線") + " · 手機 " + phones + " 支";
  }
  let bannerTimer;
  function showBanner(msg, ms) {
    const b = $("banner"); b.textContent = msg; b.hidden = false;
    clearTimeout(bannerTimer); if (ms) bannerTimer = setTimeout(() => (b.hidden = true), ms);
  }

  // ---------- 指令 ----------
  function handleCmd(c) {
    if (!c || !c.type || resumeEl) return;
    switch (c.type) {
      case "open": openScroll(); break;
      case "introPrev": introGo(-1); break;
      case "introNext": introGo(1); break;
      case "start": startGame(); break;
      case "go": goChoose(); break;
      case "pick": pick(+c.i); break;
      case "confirm": confirmBlessing(); break;
      case "nextRound": nextRound(); break;
    }
  }
  function openScroll() { if (G.phase !== "intro" || G.open) return; G.open = true; G.step = 0; music("intro"); render(); commit(); }
  function introGo(d) {
    if (G.phase !== "intro" || !G.open) return;
    G.step = Math.max(0, Math.min(Sh.INTRO_PAGES.length - 1, G.step + d)); render(); commit();
  }
  function startGame() {
    if (G.phase !== "intro" || !G.open || G.step !== Sh.INTRO_PAGES.length - 1) return;
    music("bgm"); startSelect();
  }
  let spinTimer = null;
  function startSelect() {
    clearTimeout(spinTimer);
    if (isOver()) { G.phase = "end"; G.current = null; render(); commit(); return; }
    const pool = eligible();
    const target = pool[Math.floor(Math.random() * pool.length)];
    const n = settings.members.length, tIdx = settings.members.indexOf(target);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let steps = ((tIdx - G.hit) % n + n) % n + (reduce ? 0 : n * 2);
    if (!steps) steps = n;
    let i = 0;
    G.phase = "spin"; G.current = null; G.picked = null; G.prize = null;
    render(); commit();
    const tick = () => {
      G.hit = (G.hit + 1) % n; i++;
      renderStrip(); Sfx.tick(i / steps);
      if (i < steps) spinTimer = setTimeout(tick, reduce ? 15 : 55 + Math.pow(i / steps, 3) * 420);
      else spinTimer = setTimeout(() => { G.current = target; G.phase = "chosen"; render(); commit(); Sfx.chosen(); }, 500);
    };
    spinTimer = setTimeout(tick, 400);
  }
  function goChoose() { if (G.phase !== "chosen") return; G.phase = "choose"; render(); commit(); }
  function pick(i) {
    if (G.phase !== "choose" || !(i >= 0 && i < G.bags.length)) return;
    const list = settings.blessings.length ? settings.blessings : Sh.DEFAULT_BLESSINGS;
    G.picked = i; G.blessing = list[Math.floor(Math.random() * list.length)];
    G.phase = "blessing"; render(); commit();
  }
  function confirmBlessing() {
    if (G.phase !== "blessing") return;
    G.prize = G.bags.splice(G.picked, 1)[0];
    G.done.push(G.current);
    G.log.push({ who: G.current, prize: G.prize });
    // 先搖福袋＋鼓聲約 2.4 秒，再揭曉
    G.phase = "opening"; render(); commit();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    duck(true); Sfx.roll(2.3);
    clearTimeout(openTimer);
    openTimer = setTimeout(() => { G.phase = "reveal"; render(); commit(); Sfx.win(isBig()); duck(false); }, reduce ? 300 : 2400);
  }
  let openTimer = null;
  function nextRound() { if (G.phase !== "reveal") return; startSelect(); }

  function primary() {
    const p = G.phase;
    if (p === "intro") { if (!G.open) openScroll(); else if (G.step < Sh.INTRO_PAGES.length - 1) introGo(1); else startGame(); }
    else if (p === "chosen") goChoose();
    else if (p === "choose") pick(Math.floor(Math.random() * G.bags.length));
    else if (p === "blessing") confirmBlessing();
    else if (p === "reveal") nextRound();
  }

  // ---------- 音樂 ----------
  let musicOn = store.get("sheep-music", true), want = null;
  const intro = $("introMusic"), bgm = $("bgMusic");
  intro.volume = .5; bgm.volume = .45;
  function music(which) {
    want = which;
    intro.pause(); bgm.pause();
    if (!musicOn || !which) return;
    const el = which === "intro" ? intro : bgm;
    el.play().catch(() => showBanner("瀏覽器擋住了音樂，點一下電視畫面就會播放", 6000));
  }
  $("musicBtn").textContent = "音樂：" + (musicOn ? "開" : "關");
  function toggleMusic() { musicOn = !musicOn; store.set("sheep-music", musicOn); $("musicBtn").textContent = "音樂：" + (musicOn ? "開" : "關"); music(want); }
  $("musicBtn").onclick = toggleMusic;
  $("screen").addEventListener("click", () => { Sfx.ac(); if (musicOn && want && (want === "intro" ? intro : bgm).paused) music(want); });
  function duck(on) { bgm.volume = on ? .12 : .45; intro.volume = on ? .12 : .5; }

  // ---------- 音效（Web Audio 合成：選人木魚聲、揭曉鼓聲、中獎音階；跟著「音樂」開關） ----------
  const Sfx = {
    ctx: null,
    ac() {
      try {
        if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (this.ctx.state === "suspended") this.ctx.resume();
      } catch (e) {}
      return this.ctx;
    },
    tone(freq, dur, type, vol, when = 0) {
      const c = musicOn && this.ac(); if (!c) return;
      const t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + .03);
    },
    drum(vol, when = 0) {
      const c = musicOn && this.ac(); if (!c) return;
      const t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(48, t + .16);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .22);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .25);
    },
    tick(progress) { this.tone(1100 - progress * 300, .06, "triangle", .14); this.drum(.12); },
    chosen() { this.drum(.8); this.drum(.6, .14); [659, 988].forEach((f, i) => this.tone(f, .45, "triangle", .16, .05 + i * .12)); },
    roll(sec) { const n = Math.round(sec * 14); for (let k = 0; k < n; k++) this.drum(.12 + .5 * k / n, k * sec / n * (1 - .25 * k / n)); },
    win(big) {
      const notes = big ? [523, 659, 784, 1047, 784, 1047, 1319, 1568] : [523, 659, 784, 1047];
      this.drum(.9); this.tone(130, 1.4, "sawtooth", .08);
      notes.forEach((f, i) => this.tone(f, big ? .5 : .4, "triangle", .2, .08 + i * .11));
      if (big) [0.3, 0.6, 0.9].forEach(w => this.drum(.85, w));
    }
  };

  // ---------- 畫面（C 版：現代年味 —— 春聯、燈籠、紅包、窗花＋過年小羊） ----------
  const stage = $("stage");
  // 外框：左右春聯、燈籠、標題橫批、兩隻抱紅包的小羊
  function frame(withTitle = true) {
    return `<div class="couplet l"><span>${esc(Sh.COUPLETS[0])}</span></div><div class="couplet r"><span>${esc(Sh.COUPLETS[1])}</span></div>` +
      (withTitle ? `<svg class="lantern l" viewBox="0 0 60 110" aria-hidden="true"><use href="#lanternC"/></svg><svg class="lantern r" viewBox="0 0 60 110" aria-hidden="true"><use href="#lanternC"/></svg>
      <div class="plaque"><span>吳家除夕開運夜</span></div>${Sh.sheep("sl")}${Sh.sheep("sr")}` : "");
  }
  const corners = () => ["tl", "tr", "bl", "br"].map(c => `<svg class="corner ${c}" viewBox="0 0 36 36" aria-hidden="true"><use href="#corner"/></svg>`).join("");
  const flap = () => `<svg class="flap" viewBox="0 0 360 24" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H360V6Q180 34 0 6Z"/></svg>`;

  function phoneUrl() {
    const base = window.SHEEP_CONFIG.phoneUrl || new URL("phone.html", location.href).href;
    const u = new URL(base, location.href);
    u.searchParams.set("room", room);
    if (Sh.isLocal()) u.searchParams.set("local", "1");
    return u.href;
  }
  function qrImg(url) {
    if (!window.qrcode) return `<p class="qr-missing">QR Code 需要網路載入</p>`;
    const q = qrcode(0, "M"); q.addData(url); q.make();
    return `<img src="${q.createDataURL(8, 2)}" alt="手機掃碼網址" style="image-rendering:pixelated">`;
  }
  const phonesHTML = () => `<span id="qrPhones" class="${phones ? "phones-ok" : "phones-no"}">${phones ? `手機已連線 ${phones} 支，可以開始了！` : "等待手機連線…"}</span>`;

  function prizeCards() {
    return `<div class="prize-row">${prizesDef().map(p => {
      const q = leftOf(p.name), [num, rest] = Sh.splitPrize(p.name);
      return `<div class="prize-card ${q ? "" : "out"}">${flap()}<span class="qty">×${q}</span>${num ? `<b class="pc-num">${esc(num)}</b><span class="pc-txt">${esc(rest)}</span>` : `<b class="pc-name">${esc(p.name)}</b>`}</div>`;
    }).join("")}</div>`;
  }

  function introPage() {
    const pg = Sh.INTRO_PAGES[G.step], total = Sh.prizeTotal(prizesDef());
    let sub = "", body = "";
    if (pg.key === "open") {
      sub = total ? `今年總獎金高達 <span class="gold">${total.toLocaleString()}</span> 元！` : "今年好禮滿滿，人人有機會！";
      body = `<p class="poem-head">— 三羊開泰 喜氣洋洋 —</p><p class="poem"><span>羊年吉祥福氣來</span><span>吳家開運旺整年</span><span>摸彩抽出好彩頭</span><span>金運財運全都來</span></p>`;
    } else if (pg.key === "prizes") {
      sub = `共 <span class="gold">${G.bags.length}</span> 個福袋，抽走一個少一個！`;
      body = prizeCards();
    } else if (pg.key === "rules") {
      sub = "全家共用一支手機，輪到誰就交給誰";
      body = `<div class="rule-row">${Sh.RULES.map((r, i) => `<div class="rule-card"><span class="n">${i + 1}</span><b>${r[0]}</b><span>${r[1]}</span></div>`).join("")}</div>`;
    } else {
      const url = phoneUrl();
      sub = "用手機相機掃描，打開抽獎遙控器";
      body = `<div class="qr-row"><div class="qr-box">${qrImg(url)}</div><div class="qr-info">
        <span>1. 手機相機對準 QR Code，點開連結</span><span>2. 手機出現「已連線」就完成</span><span>3. 按「活動開始」，手機交給第一位抽獎的家人</span>
        ${phonesHTML()}<span class="url">${esc(url)}</span></div></div>`;
    }
    const last = G.step === Sh.INTRO_PAGES.length - 1;
    return `${corners()}<h2 class="scroll-title">${esc(pg.title)}</h2><p class="scroll-sub">${sub}</p><div class="scroll-body">${body}</div>
      <div class="scroll-foot"><div class="scroll-actions">
        <button class="g-btn ghost" data-act="introPrev" type="button" ${G.step === 0 ? "disabled" : ""}>上一頁</button>
        ${last ? `<button class="g-btn" data-act="start" type="button">活動開始</button>` : `<button class="g-btn" data-act="introNext" type="button">下一頁</button>`}
      </div><div class="dots">${Sh.INTRO_PAGES.map((_, i) => `<i class="${i === G.step ? "on" : ""}"></i>`).join("")}</div></div>`;
  }

  // 名字越長字越小，避免有綽號的長名字擠成兩行
  const nameSize = m => `calc(${String(m).length <= 4 ? 7.4 : String(m).length <= 6 ? 6 : 4.6} * var(--u))`;
  function stripHTML() {
    const n = settings.members.length, half = Math.min(2, Math.floor((n - 1) / 2));
    let h = "";
    for (let o = -half; o <= half; o++) {
      const idx = ((G.hit + o) % n + n) % n, m = settings.members[idx];
      const av = `<div class="av">${esc(Sh.avatarText(m))}</div>`;
      h += `<div class="who ${o === 0 ? "c" : ""} ${G.done.includes(m) ? "done" : ""}">${o === 0 ? `<div class="ringwrap"><svg class="ring" viewBox="0 0 170 170" aria-hidden="true"><use href="#ring"/></svg>${av}</div>` : av}<span>${esc(m)}</span></div>`;
    }
    return h;
  }
  function renderStrip() {
    const s = $("strip"); if (!s) return;
    s.innerHTML = stripHTML();
    const b = $("bigname"); if (b) { b.textContent = settings.members[G.hit]; b.style.fontSize = nameSize(settings.members[G.hit]); }
  }
  function bagGrid() {
    const n = G.bags.length;
    const cols = Sh.bagCols(n);
    const rows = Math.ceil(n / cols);
    const t = Math.min(10, 46 / cols, 27 / rows);
    return `<div class="bags" style="--cols:${cols};--t:calc(${t.toFixed(2)} * var(--u))">${G.bags.map((_, i) =>
      `<button type="button" class="bag-tile ${G.picked === i ? "picked" : G.picked != null ? "dim" : ""}" data-pick="${i}" aria-label="第 ${i + 1} 號福袋">${Sh.bag()}<span class="bag-no">${i + 1}</span></button>`).join("")}</div>`;
  }
  function confetti(count = 46) {
    const c = ["#F2D27E", "#FFF4E0", "#FFB3C1", "#E8C170", "#FFFFFF"]; let h = "";
    for (let i = 0; i < count; i++) h += `<i style="left:${Math.random() * 100}%;background:${c[i % 5]};animation-duration:${2 + Math.random() * 2.5}s;animation-delay:${Math.random() * .8}s"></i>`;
    return `<div class="confetti">${h}</div>`;
  }
  function prizeShow(name) {
    const [num, rest] = Sh.splitPrize(name);
    return num ? `<span class="env-num">${esc(num)}</span><span class="env-txt">${esc(rest)}</span>` : `<span class="env-name">${esc(name)}</span>`;
  }

  function render() {
    const p = G.phase, who = esc(G.current || "");
    if (p === "intro") {
      let wrap = $("scroll");
      if (!wrap) {
        stage.innerHTML = `${frame(false)}<div class="scroll-wrap" id="scroll">
          <div class="scroll-panel left"></div><div class="scroll-panel right"></div>
          <div class="scroll-closed"><div class="closed-sheep">${Sh.sheep("cs1")}${Sh.sheep("cs2")}</div><div class="cover-title"><h1>吳家除夕開運夜</h1><div class="cover-coins"><span>羊</span><span>運</span><span>當</span><span>頭</span></div></div><button class="seal-btn" data-act="open" type="button">開始</button></div>
          <div class="scroll-content" id="scrollContent"></div></div>`;
        wrap = $("scroll");
        if (G.open) { wrap.querySelectorAll("*").forEach(e => (e.style.transition = "none")); wrap.classList.add("open"); requestAnimationFrame(() => wrap.querySelectorAll("*").forEach(e => (e.style.transition = ""))); }
      }
      wrap.classList.toggle("open", G.open);
      $("scrollContent").innerHTML = G.open ? introPage() : "";
      return;
    }
    // 主畫面：上方橫批、左邊抽獎區（米色卡）、右邊三個紅包（剩餘人數／剩餘獎項／中獎紀錄）；祝福與中獎用彈窗
    let main = "", modal = "";
    if (p === "spin" || p === "chosen") {
      main = `<span class="st-eyebrow">${p === "chosen" ? "輪到你抽囉" : "下一位幸運兒"}</span>
        <div class="strip" id="strip">${stripHTML()}</div>
        <p class="big-name" id="bigname" style="font-size:${nameSize(p === "chosen" ? G.current : settings.members[G.hit])}">${p === "chosen" ? who : esc(settings.members[G.hit])}</p>
        <p class="st-pill">${p === "chosen" ? `請把手機交給 ${who}，按「開始抽籤」` : "抽選中…"}</p>`;
    } else if (p === "choose" || p === "blessing" || p === "opening" || p === "reveal") {
      main = `<span class="st-eyebrow">${p === "choose" ? "請在手機上選一個福袋" : `選了第 ${G.picked + 1} 號福袋`}</span><p class="st-who">輪到：${who}</p>${bagGrid()}`;
    } else if (p === "end") {
      main = `<div class="st-end"><span class="st-eyebrow">吳家除夕開運夜</span><p class="st-end-b">圓滿結束</p><p class="st-pill">感謝大家的參與 · 祝大家羊運當頭 事事如意</p><div class="end-sheep">${Sh.sheep("e1")}${Sh.sheep("e2")}</div></div>`;
    }
    if (p === "blessing") {
      modal = `<div class="m-modal"><div class="c-card">${corners()}
        <span class="st-eyebrow">新年祝福</span><span class="m-label">${who} 選了第 ${G.picked + 1} 號福袋，請大聲唸出</span>
        <p class="m-bless">${Sh.blessHTML(G.blessing)}</p><span class="m-label">唸完按確定，揭曉獎品</span>
        <button class="g-btn" data-act="confirm" type="button">確定，看獎品</button></div></div>`;
    } else if (p === "opening") {
      modal = `<div class="m-modal opening"><div class="glow"></div><div class="open-bag">${Sh.bag()}</div><p class="open-txt">${who} 的福袋揭曉中…</p></div>`;
    } else if (p === "reveal") {
      const over = isOver(), big = isBig();
      modal = `<div class="m-modal flash ${big ? "big" : ""}"><div class="rays"></div>${confetti(big ? 140 : 60)}
        <svg class="fc l" viewBox="0 0 60 420" aria-hidden="true"><use href="#firecracker"/></svg><svg class="fc r" viewBox="0 0 60 420" aria-hidden="true"><use href="#firecracker"/></svg>
        <div class="envelope"><svg class="env-flap" viewBox="0 0 520 130" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H520V40Q260 150 0 40Z"/></svg>
          <div class="seal">福</div>
          <span class="env-tag">${big ? "頭獎" : "恭喜中獎"}</span><span class="env-who">恭喜 ${who}</span>
          <div class="env-prize">${prizeShow(G.prize)}</div>
          <button class="g-btn" data-act="nextRound" type="button">${over ? "確定，看最終結果" : "確定，換下一位"}</button></div>
        ${Sh.sheep("rv l")}${Sh.sheep("rv r")}</div>`;
    }
    const defs = prizesDef();
    // 揭曉動畫進行中：右欄先不透露這一包的獎項
    const hiding = p === "opening";
    const shownLog = hiding ? G.log.slice(0, -1) : G.log;
    const shownLeft = name => leftOf(name) + (hiding && name === G.prize ? 1 : 0);
    const side = `<aside class="m-side">
      <div class="hb hb-count">${flap()}<div><span class="hb-t">剩餘人數</span><b>${eligible().length}</b></div><div><span class="hb-t">剩餘福袋</span><b>${G.bags.length}</b></div></div>
      <div class="hb">${flap()}<span class="hb-t">剩餘獎項</span>${defs.map(d => { const q = shownLeft(d.name); return `<div class="hb-row ${q ? "" : "out"}"><span>${esc(d.name)}</span><i></i><b>${q ? "×" + q : "抽完"}</b></div>`; }).join("")}</div>
      <div class="hb hb-log">${flap()}<span class="hb-t">中獎紀錄</span><ol>${shownLog.slice().reverse().map(r => `<li><span>${esc(r.who)}</span><b>${esc(r.prize)}</b></li>`).join("") || `<li class="m-empty">抽中的獎品會列在這裡</li>`}</ol></div>
    </aside>`;
    stage.innerHTML = `${frame()}<div class="m-body"><section class="m-stage">${corners()}${main}</section>${side}</div>${modal}`;
  }

  stage.addEventListener("click", e => {
    const a = e.target.closest("[data-act]");
    if (a && !a.disabled) { handleCmd({ type: a.dataset.act }); return; }
    const b = e.target.closest("[data-pick]");
    if (b) pick(+b.dataset.pick);
  });

  // ---------- 鍵盤／遙控 ----------
  document.addEventListener("keydown", e => {
    if (resumeEl) return;
    if (!$("settings").hidden) { if (e.key === "Escape") closeSettings(); return; }
    if (e.target.closest && e.target.closest("button") && (e.key === "Enter" || e.key === " ")) return;
    if (e.key === "Enter" || e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); primary(); }
    else if (e.key === "ArrowLeft") introGo(-1);
    else if (e.key === "s" || e.key === "S") openSettings();
    else if (e.key === "m" || e.key === "M") toggleMusic();
  });

  // ---------- 設定 ----------
  function openSettings() {
    $("setMembers").value = settings.members.join("\n");
    $("setPrizes").value = settings.prizesText;
    $("setBlessings").value = settings.blessings.join("\n");
    armReset(false);
    $("settings").hidden = false; $("setMembers").focus();
  }
  function closeSettings() { $("settings").hidden = true; }
  function restart() {
    clearTimeout(spinTimer);
    G = newGame(); music(null); render(); commit(); closeSettings();
  }
  let armed = false;
  function armReset(on) { armed = on; $("setReset").textContent = on ? "再按一次，確定從頭開始" : "不改設定，從頭開始"; }
  $("settingsBtn").onclick = openSettings;
  $("setClose").onclick = closeSettings;
  $("setReset").onclick = () => { if (!armed) return armReset(true); restart(); };
  $("setApply").onclick = () => {
    const members = $("setMembers").value.split("\n").map(s => s.trim()).filter(Boolean);
    const prizesText = $("setPrizes").value.trim();
    if (!members.length) { $("setMembers").focus(); return; }
    if (!Sh.parsePrizes(prizesText).length) { $("setPrizes").focus(); return; }
    settings = { members: [...new Set(members)], prizesText, blessings: $("setBlessings").value.split("\n").map(s => s.trim()).filter(Boolean) };
    store.set("sheep-settings", settings);
    restart();
  };

  // ---------- 啟動 ----------
  let resumeEl = null;
  function boot() {
    if (G.phase === "opening") G.phase = "reveal";
    render(); renderConn(); commit();
    if (G.phase === "spin") startSelect();
    else if (G.phase !== "intro") want = "bgm";
    else if (G.open) want = "intro";
  }
  // 上次的遊戲還在（不在開場）→ 先問要繼續還是重新開場
  if (G.phase !== "intro") {
    const ended = G.phase === "end";
    resumeEl = document.createElement("div");
    resumeEl.className = "m-modal";
    resumeEl.style.zIndex = 40;
    resumeEl.innerHTML = `<div class="m-card"><div class="m-card-head">${ended ? "上次已經抽完了" : "上次還沒抽完"}</div>
      <div class="m-card-in"><span class="m-label">已抽 ${G.log.length} 人 · 剩 ${G.bags.length} 個福袋</span>
      <p class="m-bless" style="font-size:calc(2.4 * var(--u))">${ended ? "要重新開場，再玩一輪嗎？" : "要接著上次繼續，還是從開場重新開始？"}</p></div>
      <div style="display:flex;gap:calc(1.6 * var(--u));flex-wrap:wrap;justify-content:center">
        <button class="m-btn" id="resNew" type="button">重新開場</button>
        ${ended ? `<button class="m-btn" id="resGo" type="button" style="background:linear-gradient(135deg,#ffe066,#f4b400);color:#7a0000">看上次結果</button>` : `<button class="m-btn" id="resGo" type="button" style="background:linear-gradient(135deg,#3c9a5f,#2f7d4a);color:#fff">繼續上次</button>`}
      </div></div>`;
    $("screen").appendChild(resumeEl);
    const close = () => { resumeEl.remove(); resumeEl = null; };
    $("resNew").onclick = () => { close(); G = newGame(); boot(); };
    $("resGo").onclick = () => { close(); boot(); };
    render(); renderConn(); commit();
    (ended ? $("resNew") : $("resGo")).focus();
  } else {
    boot();
  }
  // 遊戲中右上角的小按鈕自動淡掉，滑鼠一動就出現
  let idleT;
  const scr = $("screen");
  const wake = () => { scr.classList.add("awake"); clearTimeout(idleT); idleT = setTimeout(() => scr.classList.remove("awake"), 3000); };
  ["mousemove", "mousedown", "keydown"].forEach(ev => document.addEventListener(ev, wake));
  const syncPlaying = () => scr.classList.toggle("playing", G.phase !== "intro");
  const _render = render; render = function () { _render(); syncPlaying(); };
  syncPlaying();
  window.__sheepTV = { get G() { return G; }, primary, handleCmd };
})();
