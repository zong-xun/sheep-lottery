/* 吳家除夕開運夜（刮刮樂版）：電視端（主控）。流程：選人 → 選一張刮刮卡 → 唸祝福 → 手機刮、電視同步刮開 → 揭曉。
   家人、獎品、祝福沿用福袋版的設定；遊戲進度另外存，兩個版本互不影響。 */
(function () {
  const Sh = window.Sheep, Sc = window.ScratchCard;
  const $ = id => document.getElementById(id);
  const esc = Sh.esc;
  Sh.injectDefs();
  Sc.injectTicket();

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const GAME_KEY = "scratch-game";
  // 觀看模式（?view=1&room=XXXX）：給不在現場的親戚看，畫面完全跟著主電視，不能操作、不存任何東西
  const VIEW = new URLSearchParams(location.search).has("view");
  if (VIEW) $("screen").classList.add("viewer");

  const RULES = [
    ["隨機選人", "電視隨機選出下一位抽獎的家人"],
    ["手機選卡", "輪到的人手機會震動，用自己的手機挑一張刮刮卡"],
    ["新年祝福", "先大聲唸出新年祝福，按確定才能刮"],
    ["刮開獎品", "用手指刮開銀漆，電視同步一起刮開"]
  ];

  // ---------- 設定、房號 ----------
  let settings = (!VIEW && store.get("sheep-settings", null)) || {
    members: Sh.DEFAULT_MEMBERS.slice(), prizesText: Sh.DEFAULT_PRIZES, blessings: Sh.DEFAULT_BLESSINGS.slice()
  };
  let room = VIEW ? Sh.roomFromUrl() : Sh.roomFromUrl() || store.get("scratch-room", "") || String(Math.floor(1000 + Math.random() * 9000));
  if (!VIEW) store.set("scratch-room", room);
  // 主控手機的密碼：只放在設定裡的主控 QR Code，一般 QR Code 和觀看頁都不會有
  const hostKey = VIEW ? "" : store.get("scratch-host-key", "") || Math.random().toString(36).slice(2, 10);
  if (!VIEW) store.set("scratch-host-key", hostKey);
  $("roomChip").textContent = (VIEW ? "觀看 · 房號 " : "房號 ") + (room || "----");

  const prizesDef = () => Sh.parsePrizes(settings.prizesText);
  // 加碼獎：金額、名稱分開設定，兩格都空白＝沒有加碼
  const bonusAmt = () => String(settings.bonusAmt || "").replace(/\D/g, "");
  const bonusName = () => String(settings.bonusName || "").trim();
  const hasBonus = () => !!(bonusAmt() || bonusName());
  const bonusPrize = () => bonusAmt() ? `${bonusAmt()} ${bonusName() || "加碼紅包"}` : bonusName();   // 卡片上：數字大字、名稱小字
  const bonusLabel = () => bonusAmt() ? `${bonusName() || "加碼紅包"} ${bonusAmt()}` : bonusName();   // 過場、名單上

  function newGame() {
    const cards = [];
    prizesDef().forEach(p => { for (let i = 0; i < p.qty; i++) cards.push(p.name); });
    // tids：每張卡固定的卡面編號（號碼＝tid+1），抽走一張其他卡不會改號
    return { phase: "intro", open: false, step: 0, bags: Sh.shuffle(cards), tids: cards.map((_, i) => i), tid: null, done: [], current: null, hit: 0, picked: null, blessing: "", prize: null, strokes: [], log: [] };
  }
  let G = VIEW ? null : store.get(GAME_KEY, null);
  if (!G || !Array.isArray(G.bags) || !G.phase) G = newGame();
  // 還在開場（卷軸）時重新整理，一律回到封面；遊戲開始後才需要接著上次
  if (!VIEW && G.phase === "intro") { G.open = false; G.step = 0; }
  if (!Array.isArray(G.strokes)) G.strokes = [];
  if (!Array.isArray(G.tids) || G.tids.length !== G.bags.length) G.tids = G.bags.map((_, i) => i);
  const cardNo = () => G.bz ? "加碼卡" : `${G.tid + 1} 號「${Sc.themeOf(G.tid).name}」`;

  const eligible = () => settings.members.filter(m => !G.done.includes(m));
  const isOver = () => !G.bags.length || !eligible().length;
  const leftOf = name => G.bags.filter(b => b === name).length;
  function topPrize() {
    const defs = prizesDef(); if (!defs.length) return null;
    const val = p => { const m = p.name.match(/\d[\d,]*/); return m ? parseInt(m[0].replace(/,/g, ""), 10) : -1; };
    return defs.slice().sort((a, b) => val(b) - val(a))[0].name;
  }
  const isBig = () => G.bz || (!!G.prize && G.prize === topPrize() && prizesDef().length > 1);
  const bonusPending = () => hasBonus() && !G.bzDone && !G.bz;

  function publicState() {
    const defs = prizesDef();
    return {
      v: 1, mode: "scratch", paused: !!resumeEl, phase: G.phase, open: G.open, step: G.step, steps: Sh.INTRO_PAGES.length,
      members: settings.members, done: G.done, current: G.current,
      bagsCount: G.bags.length, tids: G.tids, tid: G.tid, picked: G.picked, blessing: G.blessing,
      big: G.phase === "reveal" && isBig(), prize: G.prize,
      bz: !!G.bz, bonusLabel: G.bz || G.phase === "bonusIntro" ? bonusLabel() : "",
      last: G.phase === "reveal" && isOver(), log: G.phase === "scratch" ? G.log.slice(0, -1) : G.log,
      prizes: defs.map(p => ({ name: p.name, qty: p.qty, left: leftOf(p.name) })),
      viewers, viewersReady,
      total: Sh.prizeTotal(defs)
    };
  }

  // 給觀看端的完整畫面狀態。卡片順序（哪張是什麼獎）打亂成排序後的清單，只留各獎剩幾張
  function mirrorState() {
    return { members: settings.members, prizesText: settings.prizesText, bonusAmt: bonusAmt(), bonusName: bonusName(), phones, viewers, viewersReady, G: { ...G, bags: G.bags.slice().sort(), strokes: [] } };
  }

  // ---------- 同步 ----------
  let phones = 0, viewers = 0, viewersReady = 0, connected = false, offT = null, offShown = false, everOnline = false;
  let gotMirror = false, viewBusy = false, pendingM = null, vStrokes = { sid: null, list: [] }, started = !VIEW;
  const noSync = { publish() {}, send() {}, mirror() {}, car() {}, stroke() {}, clearStrokes() {} };
  const sync = VIEW && !room ? noSync : Sh.createSync({
    room, role: VIEW ? "viewer" : "tv",
    onCmd: remoteCmd,
    onPhones: n => { phones = n; renderConn(); const q = $("qrPhones"); if (q) q.outerHTML = phonesHTML(); if (!VIEW && G) sync.mirror(mirrorState()); },
    onViewers: (n, r) => { viewers = n; viewersReady = r | 0; renderConn(); refreshViewers(); if (!VIEW && G) { sync.publish(publicState()); sync.mirror(mirrorState()); } },
    onMirror: m => applyMirror(m),
    onCar: p => { carPos = p; if (car && G.phase === "choose") car.follow(p); },
    onStroke: (r, polys) => viewStroke(r, polys),
    onStatus: s => {
      clearTimeout(offT);
      if (s.startsWith("error:")) { showBanner(s.slice(6)); connected = false; }
      else {
        connected = s === "online";
        if (connected) { if (offShown) { offShown = false; $("banner").hidden = true; } everOnline = true; }
        else offT = setTimeout(() => { offShown = true; showBanner(everOnline ? "連線中斷，重新連線中…（請確認網路）" : "連不上網路，請確認有連到 Wi-Fi"); }, 1500);
      }
      renderConn();
    }
  });
  // 畫面開著時不讓電腦／平板自動睡著；從背景切回來馬上重新連線
  Sh.keepAwake(() => sync.reconnect && sync.reconnect());
  function commit() { if (VIEW) return; store.set(GAME_KEY, G); sync.publish(publicState()); sync.mirror(mirrorState()); }
  let saveT = null;
  const saveSoon = () => { if (!VIEW && !saveT) saveT = setTimeout(() => { saveT = null; store.set(GAME_KEY, G); }, 600); };
  function renderConn() {
    $("connDot").classList.toggle("on", connected);
    if (VIEW) { $("connText").textContent = "觀看模式・" + (!connected ? "未連線" : gotMirror ? "同步中" : "等待主電視"); return; }
    $("connText").textContent = (connected ? (Sh.isLocal() ? "本機測試" : "已連線") : "未連線") + " · 手機 " + phones + " 支" + (viewers ? ` · 觀看 ${viewers} 人（${viewersReady} 準備好）` : "");
  }
  let bannerTimer;
  function showBanner(msg, ms) {
    const b = $("banner"); b.textContent = msg; b.hidden = false;
    clearTimeout(bannerTimer); if (ms) bannerTimer = setTimeout(() => (b.hidden = true), ms);
  }

  // ---------- 指令 ----------
  // 手機送來的指令先檢查權限：主控手機什麼都能按；開場只有主控能按；
  // 選卡、祝福、刮卡只有「我是誰」裡有目前這一位的手機能按；換下一位＝主控或剛中獎的人
  const TURN_CMDS = ["go", "pick", "carousel", "confirm", "scratch", "reveal", "nextRound"];
  function allowed(c) {
    if (c.key && c.key === hostKey) return true;
    const me = Array.isArray(c.me) ? c.me : [];
    return TURN_CMDS.includes(c.type) && !!G.current && me.includes(G.current);
  }
  function remoteCmd(c) { if (c && c.type && allowed(c)) handleCmd(c); }
  function handleCmd(c) {
    if (VIEW || !c || !c.type || resumeEl) return;
    switch (c.type) {
      case "open": openScroll(); break;
      case "introPrev": introGo(-1); break;
      case "introNext": introGo(1); break;
      case "start": startGame(); break;
      case "go": goChoose(); break;
      case "pick": pick(+c.i); break;
      case "carousel": if (G.phase === "choose" && car && Math.abs(+c.p) < 1e6) { car.follow(+c.p); relayCar(+c.p); } break;
      case "confirm": confirmBlessing(); break;
      case "scratch": onScratch(c.s, false); break;
      case "reveal": finishScratch(); break;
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
  // ---------- 抽下一位：頭像輪盤 ----------
  // 頭像排成一條往左滑、越轉越慢。快停時隨機三種結局（直接停／停頓後再往前一格／停頓後晃一下不動），
  // 看停頓猜不到結果。停下後兩側頭像退開，中間金環彈一下、羊耳朵抖、飄彩帶。
  let spinTimer = null, spinToken = 0, spinTalk = null, justChosen = false;
  let spPos = 0, spSpread = 1, spProg = 0;
  const SP_SLOT = 10.2, SP_SPAN = 4;
  const spWait = ms => new Promise(r => { spinTimer = setTimeout(r, ms); });
  // 分頁在背景時瀏覽器會暫停 requestAnimationFrame，改用計時器讓輪盤照樣轉完（觀看端才等得到結果）
  const next = f => document.hidden ? setTimeout(() => f(performance.now()), 30) : requestAnimationFrame(f);
  function spAnim(tok, from, to, ms, ease, set = v => { spPos = v; }) {
    return new Promise(r => {
      const t0 = performance.now();
      const f = now => {
        if (tok !== spinToken) return r(false);
        const k = Math.min(1, (now - t0) / ms); set(from + (to - from) * ease(k)); spDraw();
        k < 1 ? next(f) : r(true);
      };
      next(f);
    });
  }
  const spEaseOut = k => 1 - Math.pow(1 - k, 3.2);
  const spBack = k => 1 + 3.2 * Math.pow(k - 1, 3) + 2.2 * Math.pow(k - 1, 2);
  function spSay(t, big) {
    const b = document.querySelector(".a-bubble"); if (!b) return;
    b.textContent = t; b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); b.classList.toggle("big", !!big);
  }
  function spStopTalk() { clearInterval(spinTalk); spinTalk = null; }
  async function startSelect() {
    clearTimeout(spinTimer); spStopTalk();
    const tok = ++spinToken;
    if (!G.bz && isOver()) { G.phase = "end"; G.current = null; render(); commit(); return; }
    const pool = G.bz ? settings.members.slice() : eligible();   // 加碼：全家都有機會
    const target = pool[Math.floor(Math.random() * pool.length)];
    const n = settings.members.length, tIdx = settings.members.indexOf(target);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let steps = ((tIdx - G.hit) % n + n) % n;
    if (!reduce) while (steps < 18) steps += n;   // 人少時也至少轉一段
    // 轉幾格、哪一種結局都記在 G.spin，觀看端照著重播同一段
    G.spin = { id: Date.now(), from: G.hit, steps, mode: Math.random() };
    G.phase = "spin"; G.current = null; G.picked = null; G.tid = null; G.prize = null; G.strokes = []; carPos = 0;
    spPos = G.hit; spSpread = 0; spProg = 0;
    render(); commit();
    if (!(await playSpin(tok, G.spin))) return;
    G.hit = tIdx; spPos = tIdx; spSpread = 0;
    G.current = target; G.phase = "chosen"; justChosen = true;
    render(); commit(); Sfx.chosen();
    spAnim(tok, 0, 1, 450, spEaseOut, v => { spSpread = v; });
  }
  async function playSpin(tok, sp) {
    const from = sp.from, end = sp.from + sp.steps, mode = sp.mode;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches && sp.steps) {
      const lines = ["咚咚咚咚…", "會是誰呢～", "快停了快停了！"]; let li = 0;
      spinTalk = setInterval(() => spSay(lines[li++ % lines.length]), 1100);
      await spWait(300);
      let ok;
      if (mode < .34) ok = await spAnim(tok, from, end, 3900, spEaseOut);
      else {
        const stopAt = mode < .67 ? end - 1 + .12 : end + .12;
        ok = await spAnim(tok, from, stopAt, 3600, spEaseOut);
        if (ok) { spStopTalk(); spSay("咦？還沒停…"); await spWait(700); ok = tok === spinToken; }
        if (ok && mode >= .67) ok = await spAnim(tok, spPos, end + .3, 260, k => k);
        if (ok) ok = await spAnim(tok, spPos, end, mode < .67 ? 620 : 420, spBack);
      }
      spStopTalk();
      if (!ok) return false;
    }
    return tok === spinToken;
  }
  function goChoose() {
    if (G.phase !== "chosen") return;
    if (G.bz) return startBonusScratch();
    G.phase = "choose"; render(); commit();
  }
  // ---------- 加碼 ----------
  // 全部抽完 → 「還有加碼！」過場（幾秒後自動開始）→ 金色輪盤抽全家 → 得主直接刮金色加碼卡（不選卡、不唸祝福）→ 揭曉 → 結束
  let bonusTimer = null;
  function startBonusIntro() {
    G.phase = "bonusIntro"; G.current = null; G.prize = null; G.tid = null;
    render(); commit(); Sfx.win(true);
    clearTimeout(bonusTimer);
    bonusTimer = setTimeout(beginBonusSpin, matchMedia("(prefers-reduced-motion: reduce)").matches ? 1500 : 4500);
  }
  function beginBonusSpin() { clearTimeout(bonusTimer); if (G.phase !== "bonusIntro") return; G.bz = true; startSelect(); }
  function startBonusScratch() {
    G.prize = bonusPrize(); G.tid = null; G.picked = null;
    G.log.push({ who: G.current, prize: bonusLabel(), bonus: true });
    G.strokes = []; G.sid = Date.now(); sync.clearStrokes();
    G.phase = "scratch"; render(); commit();
    Sfx.ready();
  }
  function pick(i) {
    if (G.phase !== "choose" || !(i >= 0 && i < G.bags.length)) return;
    const list = settings.blessings.length ? settings.blessings : Sh.DEFAULT_BLESSINGS;
    G.picked = i; G.tid = G.tids[i]; G.blessing = list[Math.floor(Math.random() * list.length)];
    // 先播「選定」動畫約 1.6 秒，再出現祝福
    G.phase = "picked"; render(); commit(); Sfx.ding();
    clearTimeout(pickTimer);
    pickTimer = setTimeout(() => { if (G.phase === "picked") { G.phase = "blessing"; render(); commit(); } }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 300 : 1600);
  }
  let pickTimer = null;
  function confirmBlessing() {
    if (G.phase !== "blessing") return;
    G.prize = G.bags.splice(G.picked, 1)[0];
    G.tids.splice(G.picked, 1);
    G.done.push(G.current);
    G.log.push({ who: G.current, prize: G.prize });
    G.strokes = []; G.sid = Date.now(); sync.clearStrokes();
    G.phase = "scratch"; render(); commit();
    Sfx.ready();
  }

  // ---------- 刮刮卡 ----------
  let pad = null, revealing = false, revealTimer = null, lastScratchSfx = 0;
  function onScratch(raw, fromTV) {
    if (G.phase !== "scratch" || revealing) return;
    const polys = Sc.sanitize(raw);
    if (!polys.length || G.strokes.length > 5000) return;
    G.strokes.push(...polys);
    sync.stroke(G.sid, polys);
    if (!fromTV && pad) pad.addSmooth(polys); // 手機傳來的依序畫出；電視自己刮的，Pad 已經畫過了
    const now = Date.now();
    if (now - lastScratchSfx > 90) { lastScratchSfx = now; Sfx.scratch(); }
    saveSoon();
    checkCoverage();
  }
  function checkCoverage() {
    const pct = pad ? pad.coverage() : 0;
    const bar = $("scPct"); if (bar) bar.style.setProperty("--p", Math.min(1, pct / Sc.THRESHOLD));
    if (pct >= Sc.THRESHOLD && !resumeEl && !VIEW) finishScratch();
  }
  // 刮開一定比例（或手機按「直接打開」）→ 銀漆淡出 → 揭曉
  function finishScratch() {
    if (G.phase !== "scratch" || revealing) return;
    revealing = true;
    if (pad) pad.fade();
    duck(true); Sfx.roll(.7);
    clearTimeout(revealTimer);
    revealTimer = setTimeout(() => {
      revealing = false;
      G.phase = "reveal"; render(); commit(); Sfx.win(isBig()); duck(false);
    }, 800);
  }
  function nextRound() {
    if (G.phase !== "reveal") return;
    if (G.bz) { G.bz = false; G.bzDone = true; G.phase = "end"; G.current = null; render(); commit(); return; }
    if (isOver() && bonusPending()) return startBonusIntro();
    startSelect();
  }

  function primary() {
    if (VIEW) return;
    const p = G.phase;
    if (p === "intro") { if (!G.open) openScroll(); else if (G.step < Sh.INTRO_PAGES.length - 1) introGo(1); else startGame(); }
    else if (p === "chosen") goChoose();
    else if (p === "choose") pick(car ? car.stop() : 0);
    else if (p === "blessing") confirmBlessing();
    else if (p === "scratch") finishScratch();
    else if (p === "reveal") nextRound();
    else if (p === "bonusIntro") beginBonusSpin();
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

  // ---------- 音效 ----------
  const Sfx = {
    ctx: null, noise: null,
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
    // 刮銀漆的沙沙聲
    scratch() {
      const c = musicOn && this.ac(); if (!c) return;
      if (!this.noise) {
        const len = Math.floor(c.sampleRate * .2), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noise = b;
      }
      const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; f.type = "bandpass"; f.frequency.value = 2600 + Math.random() * 1600; f.Q.value = .9;
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.16, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .15);
      s.connect(f); f.connect(g); g.connect(c.destination); s.start(t); s.stop(t + .17);
    },
    ready() { [784, 1047].forEach((f, i) => this.tone(f, .3, "triangle", .14, i * .1)); },
    ding() { this.drum(.5); [1319, 1760, 2093].forEach((f, i) => this.tone(f, .5, "sine", .16, i * .07)); },
    click() { this.tone(1500 + Math.random() * 200, .035, "square", .05); },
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

  // ---------- 畫面 ----------
  const stage = $("stage");
  function frame(withTitle = true) {
    return `<div class="couplet l"><span>${esc(Sh.COUPLETS[0])}</span></div><div class="couplet r"><span>${esc(Sh.COUPLETS[1])}</span></div>` +
      (withTitle ? `<svg class="a-lan l" viewBox="0 0 60 110" aria-hidden="true"><use href="#lanternC"/></svg><svg class="a-lan r" viewBox="0 0 60 110" aria-hidden="true"><use href="#lanternC"/></svg>
      <div class="plaque"><span>吳家除夕開運夜${G.bz ? "・加碼" : ""}</span></div>` : "");
  }
  const corners = () => ["tl", "tr", "bl", "br"].map(c => `<svg class="corner ${c}" viewBox="0 0 36 36" aria-hidden="true"><use href="#corner"/></svg>`).join("");
  const flap = () => `<svg class="flap" viewBox="0 0 360 24" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H360V6Q180 34 0 6Z"/></svg>`;

  function phoneUrl(host) {
    const cfg = window.SHEEP_CONFIG;
    let base = cfg.scratchPhoneUrl || "";
    if (!base && cfg.phoneUrl) base = cfg.phoneUrl.replace(/phone\.html(?=$|[?#])/, "scratch-phone.html");
    if (!base) base = new URL("scratch-phone.html", location.href).href;
    const u = new URL(base, location.href);
    u.searchParams.set("room", room);
    if (host) u.searchParams.set("key", hostKey);
    if (Sh.isLocal()) u.searchParams.set("local", "1");
    return u.href;
  }
  function qrImg(url) {
    if (!window.qrcode) return `<p class="qr-missing">QR Code 需要網路載入</p>`;
    const q = qrcode(0, "M"); q.addData(url); q.make();
    return `<img src="${q.createDataURL(8, 2)}" alt="手機掃碼網址" style="image-rendering:pixelated">`;
  }
  // 遠端觀看的人數：親戚在觀看頁按了「我準備好了」才算準備好
  const viewersHTML = () => `<span id="qrViewers" class="qr-viewers" ${viewers ? "" : "hidden"}>遠端觀看 ${viewers} 人${viewers ? (viewersReady >= viewers ? "，都準備好了！" : `，${viewersReady} 人準備好`) : ""}</span>`;
  const refreshViewers = () => { const q = $("qrViewers"); if (q) q.outerHTML = viewersHTML(); };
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
      body = `<p class="poem-head">— 三羊開泰 喜氣洋洋 —</p><p class="poem"><span>羊年吉祥福氣來</span><span>吳家開運旺整年</span><span>刮出一個好彩頭</span><span>金運財運全都來</span></p>`;
    } else if (pg.key === "prizes") {
      sub = `共 <span class="gold">${G.bags.length}</span> 張刮刮卡，刮走一張少一張！`;
      body = prizeCards();
    } else if (pg.key === "rules") {
      sub = "每個人用自己的手機，輪到誰誰就能按";
      body = `<div class="rule-row">${RULES.map((r, i) => `<div class="rule-card"><span class="n">${i + 1}</span><b>${r[0]}</b><span>${r[1]}</span></div>`).join("")}</div>`;
    } else {
      const url = phoneUrl();
      sub = "用手機相機掃描，打開刮刮樂遙控器";
      body = `<div class="qr-row"><div class="qr-box">${qrImg(url)}</div><div class="qr-info">
        <span>1. 每個人用自己的手機相機掃 QR Code</span><span>2. 選好「我是誰」，可以多選（幫小朋友一起勾）</span><span>3. 輪到你時手機會震動，就能選卡、刮卡</span>
        ${phonesHTML()}${viewersHTML()}<span class="url">${esc(url)}</span></div></div>`;
    }
    const last = G.step === Sh.INTRO_PAGES.length - 1;
    return `${corners()}<h2 class="scroll-title">${esc(pg.title)}</h2><p class="scroll-sub">${sub}</p><div class="scroll-body">${body}</div>
      <div class="scroll-foot"><div class="scroll-actions">
        <button class="g-btn ghost" data-act="introPrev" type="button" ${G.step === 0 ? "disabled" : ""}>上一頁</button>
        ${last ? `<button class="g-btn" data-act="start" type="button">活動開始</button>` : `<button class="g-btn" data-act="introNext" type="button">下一頁</button>`}
      </div><div class="dots">${Sh.INTRO_PAGES.map((_, i) => `<i class="${i === G.step ? "on" : ""}"></i>`).join("")}</div></div>`;
  }

  // 名字越長字越小，一律單行
  const nameSize = m => { const L = String(m).length; return `calc(${L <= 4 ? 9 : L <= 6 ? 7.4 : L <= 8 ? 6 : 5} * var(--u))`; };
  const spWinHTML = () => `<div class="sp-win"><div class="sp-glow"></div>
      <div class="sp-ring back"><i class="a-ear l"></i><i class="a-ear r"></i></div><div class="sp-track" id="spTrack"></div>
      <div class="sp-ring"><svg viewBox="0 0 170 170" aria-hidden="true"><use href="#ring"/></svg><div class="a-wool"><i></i><i></i><i></i></div></div></div>`;
  // 依 spPos 畫出中間前後各 SP_SPAN 個頭像；名字跟著中間那位換
  function spDraw() {
    const track = $("spTrack"); if (!track) return;
    const ms = settings.members, n = ms.length; if (!n) return;
    if (track.children.length !== SP_SPAN * 2 + 1) track.innerHTML = `<div class="sp-it"></div>`.repeat(SP_SPAN * 2 + 1);
    const scr = $("screen"), U = Math.min(scr.clientWidth / 100, scr.clientHeight / 100 * 16 / 9), c = Math.round(spPos);
    [...track.children].forEach((el, j) => {
      const idx = c - SP_SPAN + j, d = idx - spPos, ad = Math.abs(d), m = ms[(idx % n + n) % n];
      const t = Sh.avatarText(m); if (el.textContent !== t) el.textContent = t;
      el.classList.toggle("done", !G.bz && G.done.includes(m)); el.classList.toggle("c", ad < .5);
      if (ad > 3.6) { el.style.opacity = 0; return; }
      const sc = ad < 1 ? 1.57 - .57 * ad : Math.max(.74, 1 - .26 * (ad - 1));
      const push = ad < .5 ? 0 : Math.sign(d) * spSpread * 3.2;
      el.style.transform = `translateX(${(d * SP_SLOT + push) * U}px) scale(${ad < .5 ? sc : sc * (1 - .14 * spSpread)})`;
      el.style.opacity = ad > 1.6 ? Math.max(0, 1 - (ad - 1.6) * .45) * .8 : 1;
      el.style.zIndex = 10 - Math.round(ad);
    });
    const who = ms[(c % n + n) % n], b = $("bigname");
    if (b && b.dataset.w !== who) { b.dataset.w = who; b.textContent = who; b.style.fontSize = nameSize(who); if (G.phase === "spin") Sfx.tick(Math.min(1, spProg += .05)); }
  }
  const crNowHTML = tid => `<span class="cr-no">${tid + 1}</span>${esc(Sc.themeOf(tid).name)}`;
  // 選卡轉盤：跟著手機滑；電視也能用滑鼠拖、鍵盤左右
  let car = null, carPos = 0, lastTickSfx = 0;
  function mountCarousel(interactive) {
    car = new Sc.Carousel($("tvCar"), {
      n: G.bags.length, pos: carPos, interactive,
      card: i => Sc.themedTicket(G.tids[i]), label: i => Sc.themeLabel(G.tids[i]),
      onMove: p => { carPos = p; relayCar(); },
      onChange: (i, first) => {
        const now = $("crNow"); if (now) now.innerHTML = crNowHTML(G.tids[i]);
        if (!first && Date.now() - lastTickSfx > 35) { lastTickSfx = Date.now(); Sfx.click(); }
      },
      onPick: i => pick(i)
    });
    const orig = car._step;
    car._step = t => { orig(t); carPos = car.pos; relayCar(); };
  }
  // 轉盤位置轉給觀看端（每 0.1 秒最多一次，最後一個位置一定會送到）
  let carRelayAt = 0, carRelayT = null;
  function relayCar(to) {
    if (VIEW) return;
    const v = typeof to === "number" ? to : carPos;
    const send = () => { carRelayAt = Date.now(); sync.car(+v.toFixed(3)); };
    clearTimeout(carRelayT);
    if (Date.now() - carRelayAt > 100) send(); else carRelayT = setTimeout(send, 110);
  }
  function confetti(count = 46) {
    const c = ["#F2D27E", "#FFF4E0", "#FFB3C1", "#E8C170", "#FFFFFF"]; let h = "";
    for (let i = 0; i < count; i++) h += `<i style="left:${Math.random() * 100}%;background:${c[i % 5]};animation-duration:${2 + Math.random() * 2.5}s;animation-delay:${Math.random() * .8}s"></i>`;
    return `<div class="confetti">${h}</div>`;
  }

  function render() {
    if (pad) { pad.destroy(); pad = null; }
    if (car) { carPos = car.pos; car.destroy(); car = null; }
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
    let main = "", modal = "";
    if (p === "spin" || p === "chosen") {
      main = `<span class="a-eyebrow">${G.bz ? (p === "chosen" ? "加碼得主" : "加碼抽選中") : p === "chosen" ? "輪到你刮囉" : "下一位幸運兒"}</span>${spWinHTML()}
        <p class="a-name sp-name" id="bigname"></p>
        <p class="a-hint">${p === "chosen" ? (G.bz ? `請 <b>${who}</b> 在手機上按「開始刮加碼卡」` : `請 <b>${who}</b> 在手機上按「開始選卡」`) : G.bz ? "全家都有機會…" : "抽選中…"}</p>`;
    } else if (p === "choose" || p === "picked" || p === "blessing") {
      main = `<span class="a-eyebrow">${p === "choose" ? `${who}・請在手機上選一張刮刮卡` : `${who}・選了 ${esc(cardNo())}`}</span>
        <div class="tv-cr" id="tvCar"></div><p class="cr-now" id="crNow"></p>
        <p class="a-hint">${p === "choose" ? "左右滑動挑卡 · 用力一甩會轉好幾圈" : `${who} 選好了！`}</p>`;
    } else if (p === "scratch" || p === "reveal") {
      main = `<span class="a-eyebrow">${who}・選了 ${esc(cardNo())}</span>`;
    } else if (p === "end") {
      main = `<div class="st-end"><span class="st-eyebrow">吳家除夕開運夜</span><p class="st-end-b">圓滿結束</p><p class="st-pill">感謝大家的參與 · 祝大家羊運當頭 事事如意</p><div class="end-sheep">${Sh.sheep("e1")}${Sh.sheep("e2")}</div></div>`;
    }
    if (p === "picked") {
      const t = Sc.themeOf(G.tid);
      modal = `<div class="m-modal pick-modal"><div class="rays"></div>${confetti(40)}
        <div class="pick-fly" style="${Sc.themeStyle(t)}"><div class="pick-card">${Sc.themedTicket(G.tid)}</div></div>
        <p class="pick-name"><span>${who} 選了</span><b>${esc(t.name)}</b></p></div>`;
    } else if (p === "blessing") {
      modal = `<div class="m-modal"><div class="c-card">${corners()}
        <span class="st-eyebrow">新年祝福</span><span class="m-label">${who} 選了 ${esc(cardNo())}，請大聲唸出</span>
        <p class="m-bless">${Sh.blessHTML(G.blessing)}</p><span class="m-label">唸完按確定，就可以開始刮</span>
        <button class="g-btn" data-act="confirm" type="button">確定，開始刮</button></div></div>`;
    } else if (p === "scratch") {
      modal = `<div class="m-modal sc-modal"><div class="sc-big">
        <span class="sc-eyebrow">${who} 正在刮 ${esc(cardNo())}</span>
        ${Sc.cardHTML({ tid: G.tid, who: G.current, prize: G.prize, coat: true, coatId: "tvCoat", bonus: G.bz })}
        <div class="sc-meter" aria-hidden="true"><i id="scPct"></i></div>
        <p class="sc-tip">刮開一半就自動揭曉 · 電視上也可以用滑鼠刮 · 按 Enter 直接打開</p>
      </div></div>`;
    } else if (p === "reveal") {
      const over = isOver(), big = isBig();
      modal = `<div class="m-modal flash ${big ? "big" : ""}"><div class="rays"></div>${confetti(big ? 140 : 60)}
        <svg class="fc l" viewBox="0 0 60 420" aria-hidden="true"><use href="#firecracker"/></svg><svg class="fc r" viewBox="0 0 60 420" aria-hidden="true"><use href="#firecracker"/></svg>
        <div class="sc-big sc-reveal">
          <span class="sc-tag">${G.bz ? "加碼大獎" : big ? "頭獎" : "恭喜中獎"}</span><span class="sc-congrats">恭喜 ${who}</span>
          ${Sc.cardHTML({ tid: G.tid, who: G.current, prize: G.prize, coat: false, bonus: G.bz })}
          <button class="g-btn" data-act="nextRound" type="button">${G.bz || over ? "確定，看最終結果" : "確定，換下一位"}</button>
        </div>
        ${Sh.sheep("rv l")}${Sh.sheep("rv r")}</div>`;
    } else if (p === "bonusIntro") {
      modal = `<div class="m-modal bz-modal"><div class="rays"></div>${confetti(120)}
        <svg class="fc l" viewBox="0 0 60 420" aria-hidden="true"><use href="#firecracker"/></svg><svg class="fc r" viewBox="0 0 60 420" aria-hidden="true"><use href="#firecracker"/></svg>
        <div class="bz-box"><span class="bz-small">全部抽完了，但是⋯</span><div class="bz-title">還有加碼！</div>
          <div class="bz-prize">${esc(bonusLabel())}</div><span class="bz-note">全家每個人都有機會，包括已經中獎的</span></div>
        ${Sh.sheep("rv l")}${Sh.sheep("rv r")}</div>`;
    }
    const defs = prizesDef();
    // 還在刮：右欄先不透露這一張的獎項
    const hiding = p === "scratch";
    const shownLog = hiding ? G.log.slice(0, -1) : G.log;
    const shownLeft = name => leftOf(name) + (hiding && name === G.prize ? 1 : 0);
    // 底部資訊條：剩幾人幾張｜還有哪些獎（抽完的不顯示）｜最新中獎（放不下就自動輪播）
    const short = name => { const [num, rest] = Sh.splitPrize(name); return num || rest; };
    const inBonus = G.bz || p === "bonusIntro";
    const chips = inBonus ? `<span class="a-chip bz">${esc(bonusLabel())}<i>×${p === "reveal" || (p === "end") ? 0 : 1}</i></span>` : defs.map(d => [d, shownLeft(d.name)]).filter(([, q]) => q > 0)
      .map(([d, q]) => `<span class="a-chip">${esc(short(d.name))}<i>×${q}</i></span>`).join("");
    const wins = shownLog.slice().reverse().map(r => `<span class="a-win ${r.bonus ? "bz" : ""}">${esc(Sh.avatarText(r.who))}<b>${r.bonus ? "★" : ""}${esc(short(r.prize))}</b></span>`).join("");
    const bar = `<div class="a-bar">
      <div class="a-count">${inBonus ? `加碼 <b>${settings.members.length}</b> 人搶 <b>1</b> 份` : `剩 <b>${eligible().length}</b> 人 ・ <b>${G.bags.length + (hiding ? 1 : 0)}</b> 張`}</div><i class="a-sep"></i>
      <div class="a-chips">${chips || `<span class="a-chip">獎品全部抽完</span>`}</div><i class="a-sep"></i>
      <div class="a-ticker"><span class="a-lab">最新中獎</span><div class="a-track" id="aTrack"><div class="a-roll">${wins || `<span class="a-empty">還沒有人中獎</span>`}</div></div></div>
    </div>`;
    // 可愛裝飾：舞台背景的祥雲、梅花，資訊列兩端的小羊（會講話）和鞭炮
    const cloud = (pos, d) => `<svg class="a-cloud" style="${pos};animation-delay:${d}s" viewBox="0 0 120 60" aria-hidden="true"><use href="#cloud"/></svg>`;
    const blossom = (pos, d) => `<svg class="a-blos" style="${pos};animation-delay:${d}s" viewBox="0 0 40 40" aria-hidden="true">${Sc.motif("peony")}</svg>`;
    const deco = p === "end" ? "" : cloud("left:3%;top:8%", 0) + cloud("right:4%;top:14%", -3) + cloud("left:6%;bottom:10%", -1.5) + cloud("right:7%;bottom:8%", -4)
      + blossom("left:14%;top:40%", 0) + blossom("right:13%;top:46%", -2);
    const fx = p === "chosen" && justChosen; justChosen = false;
    const lines = G.bz ? { spin: "加碼會是誰呢？", chosen: fx ? "加碼是你的！" : "加碼加油～" } : { spin: "誰會是下一位呢？", chosen: fx ? "就是你！" : "換你囉～加油！", choose: "挑一張順眼的！", end: "新年快樂～" };
    const mic = p === "spin" || p === "chosen" ? `<svg class="sp-mic" viewBox="0 0 20 44" aria-hidden="true"><rect x="6" y="16" width="8" height="26" rx="3" fill="#333"/><circle cx="10" cy="10" r="9" fill="#C9C9C9" stroke="#888" stroke-width="1.5"/><path d="M3 8h14M3 12h14M5 4h10" stroke="#999" stroke-width="1"/></svg>` : "";
    const buddies = `${Sh.sheep("a-sheep l")}${Sh.sheep("a-sheep r")}${mic}${lines[p] ? `<div class="a-bubble ${fx ? "pop big" : ""}">${lines[p]}</div>` : ""}
      <svg class="a-fc l" viewBox="0 0 40 100" aria-hidden="true"><use href="#firecracker"/></svg><svg class="a-fc r" viewBox="0 0 40 100" aria-hidden="true"><use href="#firecracker"/></svg>`;
    const stCls = p === "spin" ? "spinning" : p === "chosen" ? `chosen ${fx ? "fx" : ""}` : "";
    stage.innerHTML = `${frame()}<section class="m-stage a-stage ${stCls}">${deco}${main}${fx ? `<div class="stage-burst">${confetti(50)}</div>` : ""}</section>${bar}${buddies}${modal}`;
    $("screen").classList.toggle("spinning", p === "spin");
    $("screen").classList.toggle("bonus", !!G.bz && p !== "end");
    if (p === "spin" || p === "chosen") { if (p === "chosen" && !fx) { spPos = G.hit; spSpread = 1; } spDraw(); }
    const track = $("aTrack");
    if (track && wins && track.scrollWidth > track.clientWidth + 2) {
      const roll = track.firstElementChild;
      roll.innerHTML = wins + `<span class="a-gap"></span>` + wins + `<span class="a-gap"></span>`;
      roll.classList.add("on"); roll.style.animationDuration = `${Math.max(8, shownLog.length * 3)}s`;
    }
    if (p === "choose") mountCarousel(!VIEW);
    else if (p === "picked" || p === "blessing") { mountCarousel(false); car.place(G.picked); car.root.classList.add("picked"); }
    if (p === "scratch") {
      pad = new Sc.Pad($("tvCoat"), { interactive: !VIEW, onStroke: polys => onScratch(polys, true) });
      if (G.strokes.length) pad.add(G.strokes);
      checkCoverage();
    }
  }

  stage.addEventListener("click", e => {
    if (VIEW) return;
    const a = e.target.closest("[data-act]");
    if (a && !a.disabled) { handleCmd({ type: a.dataset.act }); return; }
    const b = e.target.closest("[data-pick]");
    if (b) pick(+b.dataset.pick);
  });

  // ---------- 鍵盤／遙控 ----------
  document.addEventListener("keydown", e => {
    if (VIEW) { if (e.key === "m" || e.key === "M") toggleMusic(); return; }
    if (resumeEl) return;
    if (!$("settings").hidden) { if (e.key === "Escape") closeSettings(); return; }
    if (e.target.closest && e.target.closest("button") && (e.key === "Enter" || e.key === " ")) return;
    if (G.phase === "choose" && car && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); car.nudge(e.key === "ArrowLeft" ? -1 : 1); return; }
    if (e.key === "Enter" || e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); primary(); }
    else if (e.key === "ArrowLeft") introGo(-1);
    else if (e.key === "s" || e.key === "S") openSettings();
    else if (e.key === "m" || e.key === "M") toggleMusic();
  });

  // ---------- 設定（和福袋版共用家人、獎品、祝福） ----------
  function openSettings() {
    $("setMembers").value = settings.members.join("\n");
    $("setPrizes").value = settings.prizesText;
    $("setBlessings").value = settings.blessings.join("\n");
    $("setBonusAmt").value = bonusAmt(); $("setBonusName").value = bonusName();
    armReset(false);
    $("viewUrl").value = viewUrl(); $("viewCopy").textContent = "複製";
    $("viewQr").innerHTML = qrImg(viewUrl());
    $("hostQr").innerHTML = qrImg(phoneUrl(true)); $("hostUrl").value = phoneUrl(true);
    $("settings").hidden = false; $("setMembers").focus();
  }
  function closeSettings() { $("settings").hidden = true; }
  function restart() {
    clearTimeout(spinTimer); clearTimeout(revealTimer); clearTimeout(pickTimer); clearTimeout(bonusTimer); revealing = false;
    G = newGame(); sync.clearStrokes(); music(null); render(); commit(); closeSettings();
  }
  let armed = false;
  function armReset(on) { armed = on; $("setReset").textContent = on ? "再按一次，確定從頭開始" : "不改設定，從頭開始"; }
  function viewUrl() {
    const u = new URL("scratch-tv.html", location.href);
    u.search = ""; u.hash = "";
    u.searchParams.set("view", "1"); u.searchParams.set("room", room);
    if (Sh.isLocal()) u.searchParams.set("local", "1");
    return u.href;
  }
  $("viewCopy").onclick = async () => {
    const inp = $("viewUrl");
    try { await navigator.clipboard.writeText(inp.value); } catch (e) { inp.select(); document.execCommand("copy"); }
    $("viewCopy").textContent = "已複製！";
  };
  $("settingsBtn").onclick = openSettings;
  $("setClose").onclick = closeSettings;
  $("setReset").onclick = () => { if (!armed) return armReset(true); restart(); };
  $("setApply").onclick = () => {
    const members = $("setMembers").value.split("\n").map(s => s.trim()).filter(Boolean);
    const prizesText = $("setPrizes").value.trim();
    if (!members.length) { $("setMembers").focus(); return; }
    if (!Sh.parsePrizes(prizesText).length) { $("setPrizes").focus(); return; }
    settings = { members: [...new Set(members)], prizesText, blessings: $("setBlessings").value.split("\n").map(s => s.trim()).filter(Boolean),
      bonusAmt: $("setBonusAmt").value.replace(/\D/g, "").slice(0, 9), bonusName: $("setBonusName").value.trim().slice(0, 20) };
    store.set("sheep-settings", settings);
    restart();
  };

  // ---------- 觀看端：收到主電視的畫面狀態就照著畫，換階段時補上動畫和音效 ----------
  const arr = v => Array.isArray(v) ? v : v && typeof v === "object" ? Object.values(v) : [];
  const flushView = () => { viewBusy = false; if (pendingM) { const m = pendingM; pendingM = null; applyMirror(m); } };
  async function applyMirror(m) {
    if (!VIEW) return;
    if (viewBusy) { pendingM = m; return; }
    const first = !gotMirror; gotMirror = true;
    if (first) { $("banner").hidden = true; renderConn(); }
    const prev = G, g = m.G || {};
    settings = { ...settings, members: arr(m.members), prizesText: m.prizesText || "", bonusAmt: m.bonusAmt || "", bonusName: m.bonusName || "" };
    phones = m.phones | 0; viewers = m.viewers | 0; viewersReady = m.viewersReady | 0;
    // Firebase 會把 null 和空陣列拿掉，這裡補回來
    G = { phase: "intro", open: false, step: 0, tid: null, current: null, hit: 0, picked: null, blessing: "", prize: null, ...g };
    ["bags", "tids", "done", "log"].forEach(k => { G[k] = arr(g[k]); });
    G.strokes = vStrokes.sid != null && vStrokes.sid === G.sid ? vStrokes.list : [];
    const p = G.phase, pp = prev.phase;
    const w = p === "intro" ? (G.open ? "intro" : null) : "bgm";
    if (w !== want) { if (started) music(w); else want = w; }
    if (first) {
      if (p === "spin") { spPos = G.spin ? G.spin.from : G.hit; spSpread = 0; }
      render(); return;
    }
    if (p === "spin" && G.spin && (pp !== "spin" || !prev.spin || prev.spin.id !== G.spin.id)) {
      clearTimeout(spinTimer); spStopTalk();
      carPos = 0; spPos = G.spin.from; spSpread = 0; spProg = 0;
      render();
      viewBusy = true;
      await playSpin(++spinToken, G.spin);
      return flushView();
    }
    if (p === "chosen" && pp === "spin") {
      justChosen = true; spPos = G.hit; spSpread = 0;
      render(); Sfx.chosen();
      spAnim(spinToken, 0, 1, 450, spEaseOut, v => { spSpread = v; });
      return;
    }
    if (p === "reveal" && pp === "scratch" && pad) {
      viewBusy = true; pad.fade(); duck(true); Sfx.roll(.7);
      await new Promise(r => setTimeout(r, 800));
      duck(false); render(); Sfx.win(isBig());
      return flushView();
    }
    render();
    if (p === "picked" && pp !== "picked") Sfx.ding();
    if (p === "bonusIntro" && pp !== "bonusIntro") Sfx.win(true);
    if (p === "scratch" && pp !== "scratch") Sfx.ready();
  }
  function viewStroke(r, raw) {
    if (!VIEW) return;
    const polys = Sc.sanitize(raw); if (!polys.length) return;
    if (vStrokes.sid !== r) vStrokes = { sid: r, list: [] };
    vStrokes.list.push(...polys);
    if (G.sid !== r) return;
    G.strokes = vStrokes.list;
    if (G.phase === "scratch" && pad && !viewBusy) {
      pad.addSmooth(polys); checkCoverage();
      const now = Date.now(); if (now - lastScratchSfx > 90) { lastScratchSfx = now; Sfx.scratch(); }
    }
  }
  // 觀看端：先問「準備好了嗎」。按下去＝瀏覽器允許出聲音，同時回報主電視這位親戚準備好了
  function viewBoot() {
    render(); renderConn();
    addEventListener("resize", () => spDraw());
    if (!room) { showBanner("網址少了房號，請跟主持人要完整的觀看連結"); return; }
    showBanner(`正在連到房號 ${room} 的主電視…`);
    const gate = document.createElement("div");
    gate.className = "m-modal view-gate"; gate.style.zIndex = 40;
    gate.innerHTML = `<div class="m-card"><div class="m-card-head">歡迎收看吳家除夕開運夜</div>
      <div class="m-card-in"><p class="m-bless" style="font-size:calc(2.6 * var(--u))">準備好了嗎？</p>
      <span class="m-label">按下去就會通知家裡，畫面和音樂會跟著電視同步</span></div>
      <button class="m-btn" type="button" id="viewGo">我準備好了</button></div>`;
    $("screen").appendChild(gate);
    $("viewGo").onclick = () => { gate.remove(); started = true; Sfx.ac(); music(want); sync.ready && sync.ready(); };
    $("viewGo").focus();
  }

  // ---------- 啟動 ----------
  let resumeEl = null;
  function boot() {
    if (G.phase === "picked") G.phase = "blessing";
    render(); renderConn(); commit();
    addEventListener("resize", () => spDraw());
    if (G.phase === "bonusIntro") { clearTimeout(bonusTimer); bonusTimer = setTimeout(beginBonusSpin, 2500); }
    if (G.phase === "spin") startSelect();
    else if (G.phase !== "intro") want = "bgm";
    else if (G.open) want = "intro";
  }
  if (VIEW) {
    viewBoot();
  } else if (G.phase !== "intro") {
    const ended = G.phase === "end";
    resumeEl = document.createElement("div");
    resumeEl.className = "m-modal";
    resumeEl.style.zIndex = 40;
    resumeEl.innerHTML = `<div class="m-card"><div class="m-card-head">${ended ? "上次已經刮完了" : "上次還沒刮完"}</div>
      <div class="m-card-in"><span class="m-label">已刮 ${G.log.length} 人 · 剩 ${G.bags.length} 張刮刮卡</span>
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
  let idleT;
  const scr = $("screen");
  const wake = () => { scr.classList.add("awake"); clearTimeout(idleT); idleT = setTimeout(() => scr.classList.remove("awake"), 3000); };
  ["mousemove", "mousedown", "keydown"].forEach(ev => document.addEventListener(ev, wake));
  const syncPlaying = () => scr.classList.toggle("playing", G.phase !== "intro");
  const _render = render; render = function () { _render(); syncPlaying(); };
  syncPlaying();
  window.__scratchTV = { get G() { return G; }, primary, handleCmd, remoteCmd };
})();
