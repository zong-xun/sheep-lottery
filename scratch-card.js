/* 吳家除夕開運夜（刮刮樂版）：刮漆核心（電視、手機共用）
   座標一律用 0–1000 的比例值傳送，電視和手機畫面大小不同，刮痕位置還是一樣。 */
(function () {
  // 刮刮樂版開場第一頁的標題（福袋版維持 shared.js 裡的原標題）
  if (window.Sheep && Array.isArray(window.Sheep.INTRO_PAGES)) {
    window.Sheep.INTRO_PAGES = window.Sheep.INTRO_PAGES.map(p => p.key === "open" ? { ...p, title: "吳家除夕開運夜 開跑！" } : p);
  }
  const BRUSH = 0.12;          // 筆刷粗細＝刮區寬度的比例
  const COV_W = 120, COV_H = 60; // 算「刮開幾成」用的小畫布（刮區固定 2:1）
  const MAX_POLY = 400;

  const clamp = v => Math.max(0, Math.min(1000, Math.round(v)));

  // 銀漆：電視和手機畫一樣的圖
  function paintCoating(ctx, w, h) {
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#F1F3F6"); g.addColorStop(.42, "#BCC3CB"); g.addColorStop(.56, "#D3D8DE"); g.addColorStop(1, "#8E97A2");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const dot = w * .006;
    for (let i = 0; i < 320; i++) {
      ctx.fillStyle = rnd() < .5 ? "rgba(255,255,255,.4)" : "rgba(80,90,102,.16)";
      ctx.fillRect(rnd() * w, rnd() * h, dot, dot);
    }
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.translate(w / 2, h / 2); ctx.rotate(-0.12);
    ctx.fillStyle = "rgba(90,100,112,.22)";
    ctx.font = `900 ${Math.round(h * .1)}px "Noto Sans TC", "PingFang TC", sans-serif`;
    for (let r = -3; r <= 3; r++) for (let c = -3; c <= 3; c++) {
      if (r === 0) continue;
      ctx.fillText("刮開看獎品", c * w * .34 + (r % 2 ? w * .17 : 0), r * h * .24);
    }
    ctx.fillStyle = "rgba(78,86,98,.62)";
    ctx.font = `900 ${Math.round(h * .2)}px "Noto Serif TC", "Songti TC", serif`;
    ctx.fillText("刮 開 這 裡", 0, 0);
    ctx.restore();
  }

  function erase(ctx, w, h, p) {
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.lineWidth = BRUSH * w;
    ctx.fillStyle = ctx.strokeStyle = "#000";
    const X = i => p[i] / 1000 * w, Y = i => p[i + 1] / 1000 * h;
    if (p.length === 2) {
      ctx.beginPath(); ctx.arc(X(0), Y(0), BRUSH * w / 2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(X(0), Y(0));
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(X(i), Y(i));
      ctx.stroke();
    }
    ctx.restore();
  }

  // 收到的刮痕先檢查格式（Firebase 有時把陣列變成物件）
  function sanitize(polys) {
    const list = Array.isArray(polys) ? polys : polys && typeof polys === "object" ? Object.values(polys) : [];
    const out = [];
    for (const raw of list) {
      const arr = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.values(raw) : null;
      if (!arr || arr.length < 2 || arr.length % 2 || arr.length > MAX_POLY) continue;
      const p = arr.map(Number);
      if (p.some(v => !Number.isFinite(v))) continue;
      out.push(p.map(clamp));
    }
    return out;
  }

  function Pad(canvas, opts = {}) {
    this.c = canvas;
    this.ctx = canvas.getContext("2d");
    this.cov = document.createElement("canvas");
    this.cov.width = COV_W; this.cov.height = COV_H;
    this.covCtx = this.cov.getContext("2d", { willReadFrequently: true });
    this.covCtx.fillStyle = "#000"; this.covCtx.fillRect(0, 0, COV_W, COV_H);
    this.strokes = [];
    this.opts = opts;
    this.resize();
    if (window.ResizeObserver) { this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => this.resize());
    if (opts.interactive) this.bind();
  }
  Pad.prototype.resize = function () {
    const w = this.c.clientWidth, h = this.c.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (this.c.width !== W || this.c.height !== H || !this.painted) { this.c.width = W; this.c.height = H; }
    paintCoating(this.ctx, W, H);
    this.painted = true;
    for (const p of this.strokes) erase(this.ctx, W, H, p);
  };
  // 畫上刮痕（自己刮的或對方傳來的）
  Pad.prototype.add = function (polys) {
    for (const p of polys) {
      this.strokes.push(p);
      erase(this.ctx, this.c.width, this.c.height, p);
      erase(this.covCtx, COV_W, COV_H, p);
    }
  };
  // 對方傳來的刮痕：依手指移動的順序在 SMOOTH_MS 內一段一段畫出來，看起來像手指在滑，不會一格一格跳。
  // 「刮開多少」的計算用的小畫布馬上畫完整，自動揭曉不會因此變慢。
  const SMOOTH_MS = 50;
  Pad.prototype.addSmooth = function (polys) {
    const segs = [];
    for (const p of polys) {
      this.strokes.push(p);
      erase(this.covCtx, COV_W, COV_H, p);
      if (p.length <= 4) segs.push(p);
      else for (let i = 0; i + 3 < p.length; i += 2) segs.push([p[i], p[i + 1], p[i + 2], p[i + 3]]);
    }
    if (!segs.length || this.disabled) { segs.forEach(q => erase(this.ctx, this.c.width, this.c.height, q)); return; }
    this.queue = (this.queue || []).concat(segs);
    this.qRate = this.queue.length / SMOOTH_MS;   // 每毫秒畫幾段：排隊中的全部在 SMOOTH_MS 內畫完
    if (!this.qRaf) {
      if (!this._drain) this._drain = this.drain.bind(this);
      this.qT = performance.now();
      this.qRaf = requestAnimationFrame(this._drain);
    }
  };
  Pad.prototype.drain = function (now) {
    const dt = Math.max(0, now - this.qT); this.qT = now;
    let n = Math.max(1, Math.ceil(dt * this.qRate));
    const W = this.c.width, H = this.c.height;
    while (n-- > 0 && this.queue.length) erase(this.ctx, W, H, this.queue.shift());
    this.qRaf = this.queue.length ? requestAnimationFrame(this._drain) : null;
  };
  // 已刮開的比例 0–1
  Pad.prototype.coverage = function () {
    const d = this.covCtx.getImageData(0, 0, COV_W, COV_H).data;
    let clear = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 128) clear++;
    return clear / (COV_W * COV_H);
  };
  Pad.prototype.fade = function () { this.disabled = true; this.c.classList.add("gone"); };
  Pad.prototype.destroy = function () {
    this.disabled = true;
    if (this.qRaf) cancelAnimationFrame(this.qRaf);
    this.qRaf = null; this.queue = [];
    if (this.ro) this.ro.disconnect();
    clearTimeout(this.t);
    if (this.unbind) this.unbind();
  };
  // 手指／滑鼠刮：邊刮邊畫，每 0.05 秒把新的刮痕整批交給 onStroke（送去電視）
  const SEND_MS = 50;
  Pad.prototype.bind = function () {
    const c = this.c;
    let down = false, last = null, pend = null, fresh = false, pid = null;
    const pt = e => {
      const r = c.getBoundingClientRect();
      return [clamp((e.clientX - r.left) / r.width * 1000), clamp((e.clientY - r.top) / r.height * 1000)];
    };
    const flush = () => {
      this.t = null;
      const out = [];
      if (pend && (pend.length > 2 || fresh)) out.push(pend);
      fresh = false;
      pend = down && last ? last.slice() : null;
      if (out.length && this.opts.onStroke) this.opts.onStroke(out);
      if (down) this.t = setTimeout(flush, SEND_MS);
    };
    const onDown = e => {
      if (this.disabled || down) return;
      e.preventDefault();
      try { c.setPointerCapture(e.pointerId); } catch (err) {}
      down = true; pid = e.pointerId; last = pt(e); pend = last.slice(); fresh = true;
      this.add([last.slice()]);
      clearTimeout(this.t); this.t = setTimeout(flush, SEND_MS);
      if (this.opts.onStart) this.opts.onStart();
    };
    const onMove = e => {
      if (!down || e.pointerId !== pid || this.disabled) return;
      e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of (evs.length ? evs : [e])) {
        const p = pt(ev);
        if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 8) continue;
        this.add([[last[0], last[1], p[0], p[1]]]);
        last = p;
        if (pend.length >= MAX_POLY - 2) { flush(); }
        pend.push(p[0], p[1]);
      }
    };
    const onUp = e => {
      if (!down || e.pointerId !== pid) return;
      down = false; clearTimeout(this.t); flush();
    };
    const stop = e => e.preventDefault();
    c.addEventListener("pointerdown", onDown);
    c.addEventListener("pointermove", onMove);
    c.addEventListener("pointerup", onUp);
    c.addEventListener("pointercancel", onUp);
    c.addEventListener("touchstart", stop, { passive: false });
    c.addEventListener("touchmove", stop, { passive: false });
    c.addEventListener("contextmenu", stop);
    this.unbind = () => {
      c.removeEventListener("pointerdown", onDown);
      c.removeEventListener("pointermove", onMove);
      c.removeEventListener("pointerup", onUp);
      c.removeEventListener("pointercancel", onUp);
    };
  };

  // 刮刮卡外觀（電視、手機共用）
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function prizeHTML(name) {
    const m = String(name || "").match(/^(.*?)(\d[\d,]*)\s*(.*)$/);
    return m ? `<span class="sc-num">${esc(m[2])}</span><span class="sc-txt">${esc((m[1] + m[3]).trim())}</span>`
      : `<span class="sc-name">${esc(name)}</span>`;
  }
  // 加碼卡：金色、號碼圈改成 ★
  const BONUS_THEME = { name: "加碼大獎", c1: "#C98A12", c2: "#7A4B06", bg: "#FFF4C9", m: "coin" };
  function cardHTML({ tid, who, prize, coat, coatId, foot, bonus }) {
    const t = bonus ? BONUS_THEME : themeOf(tid);
    return `<div class="sc-wrap"><div class="sc-card ${bonus ? "bonus" : ""}" style="${themeStyle(t)}">
      <div class="sc-head"><span class="sc-no">${bonus ? "★" : tid + 1}</span><span class="sc-motif"><svg viewBox="0 0 40 40" aria-hidden="true">${motif(t.m)}</svg></span><b>${esc(t.name)}</b><span class="sc-whom">${esc(who)}</span></div>
      <div class="sc-area"><div class="sc-prize">${prizeHTML(prize)}</div>${coat ? `<canvas class="sc-coat" id="${coatId}" aria-label="銀漆刮開區"></canvas>` : ""}</div>
      ${foot ? `<div class="sc-foot">${foot}</div>` : ""}
    </div></div>`;
  }

  // ---------- 卡面：每張刮刮卡有自己的名字、配色、圖案（只是外觀，跟獎品無關） ----------
  const THEMES = [
    { name: "金羊報喜", c1: "#D61A31", c2: "#8E0A1F", bg: "#FFE7B8", m: "sheep" },
    { name: "招財進寶", c1: "#B9800F", c2: "#6E4504", bg: "#FFF1C9", m: "ingot" },
    { name: "年年有餘", c1: "#0F7C78", c2: "#06504D", bg: "#D9F3EC", m: "fish" },
    { name: "花開富貴", c1: "#D6407A", c2: "#8C1846", bg: "#FFE0EA", m: "peony" },
    { name: "福星高照", c1: "#6B3FA0", c2: "#3E1F66", bg: "#EBDDFB", m: "star" },
    { name: "鴻運當頭", c1: "#E5531A", c2: "#8F2D06", bg: "#FFE3CF", m: "lantern" },
    { name: "大吉大利", c1: "#E07B00", c2: "#8A4600", bg: "#FFEACB", m: "orange" },
    { name: "五福臨門", c1: "#B3122E", c2: "#6E0716", bg: "#FFE1D6", m: "fu" },
    { name: "步步高升", c1: "#2F7D4A", c2: "#174A2A", bg: "#DDF2DF", m: "bamboo" },
    { name: "吉祥如意", c1: "#1F5FA8", c2: "#0E3566", bg: "#DCE9FA", m: "cloud" },
    { name: "財源滾滾", c1: "#9C6B12", c2: "#5A3B05", bg: "#FCEBC2", m: "coin" },
    { name: "心想事成", c1: "#C2185B", c2: "#760C36", bg: "#FDDDE9", m: "knot" },
    { name: "萬事亨通", c1: "#00838F", c2: "#004E56", bg: "#D3F1F4", m: "firecracker" },
    { name: "喜氣洋洋", c1: "#E53935", c2: "#8E1512", bg: "#FFE2DF", m: "envelope" },
    { name: "金玉滿堂", c1: "#7B5A1E", c2: "#45300A", bg: "#F6EACB", m: "jade" },
    { name: "平安喜樂", c1: "#3949AB", c2: "#1A237E", bg: "#E0E4FA", m: "apple" }
  ];
  const themeOf = tid => THEMES[((tid | 0) % THEMES.length + THEMES.length) % THEMES.length];
  const themeStyle = t => `--tc1:${t.c1};--tc2:${t.c2};--tbg:${t.bg}`;
  const G1 = "#F2C14E", G2 = "#C9963A";
  // 圖案都畫在 40×40 的格子裡
  function motif(m) {
    switch (m) {
      case "sheep": return `<use href="#sheep" x="1" y="2" width="38" height="36"/>`;
      case "ingot": return `<path d="M3 19 Q6 31 20 32 Q34 31 37 19 Q30 24 20 24 Q10 24 3 19Z" fill="${G2}"/><ellipse cx="20" cy="19" rx="9" ry="7" fill="${G1}"/><path d="M3 19 Q10 23 20 23 Q30 23 37 19 Q34 27 20 28 Q6 27 3 19Z" fill="${G1}"/><ellipse cx="17" cy="16" rx="3" ry="2" fill="#FFF3C4"/>`;
      case "fish": return `<path d="M4 20 Q15 7 28 20 Q15 33 4 20Z" fill="#E8432E"/><path d="M27 20 L37 11 L34 20 L37 29Z" fill="#F07A3A"/><path d="M13 15 q3 5 0 10 M18 14 q3 6 0 12" stroke="#FFC58A" stroke-width="1.4" fill="none"/><circle cx="9" cy="18" r="1.8" fill="#fff"/><circle cx="9" cy="18" r=".9" fill="#222"/>`;
      case "peony": return `${[0, 72, 144, 216, 288].map(r => `<ellipse cx="20" cy="10" rx="7" ry="9" fill="#F06292" transform="rotate(${r} 20 20)"/>`).join("")}${[36, 108, 180, 252, 324].map(r => `<ellipse cx="20" cy="13" rx="5" ry="6" fill="#F8A5C2" transform="rotate(${r} 20 20)"/>`).join("")}<circle cx="20" cy="20" r="4.5" fill="${G1}"/>`;
      case "star": return `<path d="M20 3 L24.7 14.6 L37 15.3 L27.5 23.2 L30.6 35.3 L20 28.6 L9.4 35.3 L12.5 23.2 L3 15.3 L15.3 14.6Z" fill="${G1}" stroke="${G2}" stroke-width="1.5" stroke-linejoin="round"/>`;
      case "lantern": return `<use href="#lanternC" x="9" y="0" width="22" height="40"/>`;
      case "orange": return `<circle cx="20" cy="22" r="14" fill="#F59B1B"/><circle cx="15" cy="17" r="3.5" fill="#FFC56B" opacity=".7"/><path d="M20 9 q2 -5 8 -5 q-1 6 -8 5Z" fill="#3E8E41"/><circle cx="20" cy="9" r="1.6" fill="#5B3A1A"/>`;
      case "fu": return `<rect x="8" y="8" width="24" height="24" rx="2" fill="#D61A31" stroke="${G1}" stroke-width="1.5" transform="rotate(45 20 20)"/><text x="20" y="26.5" font-size="17" text-anchor="middle" font-weight="900" fill="${G1}" font-family="Noto Serif TC,Songti TC,serif" transform="rotate(180 20 20.5)">福</text>`;
      case "bamboo": return `<g fill="#3E9A55"><rect x="12" y="4" width="5" height="33" rx="2"/><rect x="22" y="9" width="5" height="28" rx="2"/></g><g stroke="#1E5E31" stroke-width="1.2"><path d="M12 14h5M12 25h5M22 18h5M22 28h5"/></g><path d="M17 13 q7 -4 11 -2 q-6 3 -11 2Z M27 17 q6 -2 9 1 q-5 1 -9 -1Z M12 22 q-6 -3 -9 -1 q5 3 9 1Z" fill="#5BBF6E"/>`;
      case "cloud": return `<path d="M5 26 q-3 -8 5 -9 q1 -8 9 -6 q4 -7 11 -2 q8 -1 7 7 q5 3 0 10 Z" fill="#fff" stroke="#3B6FB6" stroke-width="2"/><path d="M13 23 q3 -4 7 -1 M22 21 q4 -5 8 0" stroke="#3B6FB6" stroke-width="1.6" fill="none"/>`;
      case "coin": return `<circle cx="20" cy="20" r="15" fill="${G1}" stroke="${G2}" stroke-width="2"/><circle cx="20" cy="20" r="11" fill="none" stroke="${G2}" stroke-width="1"/><rect x="16" y="16" width="8" height="8" fill="#8A5A12"/><g font-size="6" font-weight="900" fill="#8A5A12" text-anchor="middle" font-family="Noto Serif TC,serif"><text x="20" y="13">招</text><text x="20" y="31">財</text><text x="11.5" y="22">進</text><text x="28.5" y="22">寶</text></g>`;
      case "knot": return `<g transform="rotate(45 20 15)" fill="none" stroke="#D61A31" stroke-width="2.6"><rect x="12" y="7" width="16" height="16" rx="2"/><path d="M12 12h16M12 18h16M17 7v16M23 7v16"/></g><path d="M20 27v4" stroke="#D61A31" stroke-width="2.6"/><path d="M16 31 h8 l-1 2 h-6z" fill="${G1}"/><path d="M17 33 v6 M20 33 v7 M23 33 v6" stroke="#D61A31" stroke-width="1.6"/>`;
      case "firecracker": return `<path d="M20 2 v6" stroke="${G2}" stroke-width="1.5"/>${[[8, -16], [20, 0], [32, 16]].map(([x, r]) => `<g transform="rotate(${r} ${x} 22)"><rect x="${x - 5}" y="10" width="10" height="26" rx="2" fill="#D61A31"/><rect x="${x - 5}" y="12" width="10" height="3" fill="${G1}"/><rect x="${x - 5}" y="31" width="10" height="3" fill="${G1}"/></g>`).join("")}<path d="M20 2 l2 3 3 .5 -2 2 .5 3 -3.5 -1.5 -3.5 1.5 .5 -3 -2 -2 3 -.5z" fill="#FFD54F"/>`;
      case "envelope": return `<rect x="9" y="4" width="22" height="32" rx="3" fill="#D61A31" stroke="${G2}" stroke-width="1"/><path d="M9 8 L20 18 L31 8" fill="#B3141B"/><circle cx="20" cy="19" r="5" fill="${G1}"/><text x="20" y="22" font-size="6.5" text-anchor="middle" font-weight="900" fill="#A3161C" font-family="Noto Serif TC,serif">福</text>`;
      case "jade": return `<circle cx="20" cy="20" r="15" fill="#5FB98A" stroke="#2E7D57" stroke-width="2"/><circle cx="20" cy="20" r="5.5" fill="var(--tbg, #F6EACB)" stroke="#2E7D57" stroke-width="1.5"/><path d="M11 13 q4 -5 10 -5" stroke="#B8F0D2" stroke-width="2" fill="none" stroke-linecap="round"/>`;
      case "apple": return `<path d="M20 12 C10 6 2 14 6 25 C9 34 15 37 20 34 C25 37 31 34 34 25 C38 14 30 6 20 12Z" fill="#E53935"/><path d="M20 12 q0 -5 3 -8" stroke="#5B3A1A" stroke-width="2" fill="none"/><path d="M22 7 q6 -4 10 0 q-6 3 -10 0Z" fill="#43A047"/><ellipse cx="13" cy="18" rx="2.5" ry="4" fill="#FF8A80" opacity=".7"/>`;
    }
    return "";
  }
  // 選卡轉盤上的那張卡（直式，100×120）
  function themedTicket(tid) {
    const t = themeOf(tid);
    return `<svg viewBox="0 0 100 120" aria-hidden="true">
      <rect x="2.5" y="2.5" width="95" height="115" rx="9" fill="${t.c1}" stroke="#E8C170" stroke-width="3"/>
      <rect x="8" y="8" width="84" height="104" rx="6" fill="none" stroke="#F2D27E" stroke-opacity=".55" stroke-width="1.2" stroke-dasharray="3 2.5"/>
      <text x="50" y="30" font-size="15" text-anchor="middle" font-weight="900" fill="#FFE9A8" letter-spacing="1" font-family="Noto Serif TC,Songti TC,serif">${esc(t.name)}</text>
      <circle cx="50" cy="61" r="22" fill="${t.bg}" stroke="#E8C170" stroke-width="2.2"/>
      <g transform="translate(32 43) scale(.9)">${motif(t.m)}</g>
      <rect x="14" y="90" width="72" height="18" rx="4" fill="url(#silverG)"/>
      <text x="50" y="103" font-size="9" text-anchor="middle" font-weight="900" fill="#5B6470" letter-spacing="3" font-family="Noto Sans TC,PingFang TC,sans-serif">刮開有獎</text>
    </svg><span class="bag-no">${(tid | 0) + 1}</span>`;
  }
  const themeLabel = tid => `${(tid | 0) + 1} 號・${themeOf(tid).name}`;

  // 選卡用的小卡圖示
  const TICKET = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <symbol id="ticket" viewBox="0 0 100 100">
      <g transform="rotate(-4 50 50)">
        <rect x="8" y="18" width="84" height="66" rx="7" fill="#D61A31" stroke="#E8C170" stroke-width="3"/>
        <path d="M9.5 34 V25 a5.5 5.5 0 0 1 5.5 -5.5 h70 a5.5 5.5 0 0 1 5.5 5.5 V34 Z" fill="url(#goldG)"/>
        <text x="58" y="31" font-size="11" text-anchor="middle" font-weight="900" fill="#8E0A1F" font-family="Noto Sans TC,PingFang TC,sans-serif">刮刮樂</text>
        <rect x="17" y="41" width="66" height="34" rx="4" fill="url(#silverG)"/>
        <text x="50" y="65" font-size="20" text-anchor="middle" font-weight="900" fill="#6B7480" font-family="Noto Sans TC,PingFang TC,sans-serif">? ? ?</text>
        <path d="M66 46 l12 -9 l6 7 l-12 9 z" fill="#F2C14E" stroke="#A87622" stroke-width="1.2"/>
      </g>
    </symbol></defs></svg>`;
  const ticket = (cls = "") => `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><use href="#ticket"/></svg>`;
  const injectTicket = () => document.body.insertAdjacentHTML("afterbegin", TICKET);

  // ---------- 選卡轉盤：3D 卡片牆，左右無限循環 ----------
  // pos 是「第幾張」的連續值（不取餘數，可以一直往左右加），中間那張＝round(pos) 對 n 取餘數。
  // 手機把 pos 傳給電視，電視用 follow() 平滑跟上，所以兩邊看到的是同一個位置。
  const mod = (a, n) => ((a % n) + n) % n;
  const FRICTION = 1.4;   // 甩出去後的減速（越小轉越久）
  const MAX_V = 40;       // 最快每秒幾張
  const SNAP_V = 1.8;     // 慢到這個速度就對齊到最近一張

  function Carousel(root, opts = {}) {
    this.root = root; this.opts = opts;
    this.n = Math.max(1, opts.n | 0);
    this.pos = opts.pos || 0; this.v = 0; this.target = this.pos; this.mode = "idle";
    this.R = 4;
    root.classList.add("cr");
    root.innerHTML = `<div class="cr-stage"></div>`;
    this.stage = root.firstChild;
    this.slots = [];
    for (let s = 0; s < this.R * 2 + 2; s++) {
      const el = document.createElement("div");
      el.className = "cr-card";
      el._idx = null;
      this.stage.appendChild(el); this.slots.push(el);
    }
    this.lastIdx = null;
    this._step = this._step.bind(this);
    this.measure(); this.draw();
    if (window.ResizeObserver) { this.ro = new ResizeObserver(() => { this.measure(); this.draw(); }); this.ro.observe(root); }
    if (opts.interactive) this.bind();
  }
  Carousel.prototype.measure = function () { this.cw = this.slots[0].offsetWidth || 100; this.sp = this.cw * .62; };
  Carousel.prototype.current = function () { return mod(Math.round(this.pos), this.n); };
  Carousel.prototype.draw = function () {
    const n = this.n, base = Math.floor(this.pos), center = Math.round(this.pos);
    for (let s = 0; s < this.slots.length; s++) {
      const el = this.slots[s], abs = base + s - this.R, d = abs - this.pos, ad = Math.abs(d), idx = mod(abs, n);
      el.hidden = n === 1 && abs !== center;
      el.dataset.abs = abs; el.dataset.i = idx;
      if (el._idx !== idx) { el._idx = idx; el.innerHTML = this.opts.card ? this.opts.card(idx) : themedTicket(idx); }
      const x = Math.sign(d) * (Math.min(ad, 1) * this.sp + Math.max(0, ad - 1) * this.sp * .6);
      const z = -Math.min(ad, 4.5) * this.cw * .42;
      const rot = Math.max(-60, Math.min(60, -d * 36));
      el.style.transform = `translate(-50%, -50%) translateX(${x.toFixed(1)}px) perspective(${(this.cw * 4).toFixed(0)}px) translateZ(${z.toFixed(1)}px) rotateY(${rot.toFixed(1)}deg)`;
      el.style.zIndex = 100 - Math.round(ad * 10);
      el.style.opacity = ad > 3.2 ? Math.max(0, 4.2 - ad).toFixed(2) : "";
      el.classList.toggle("on", ad < .5);
      el.setAttribute("aria-label", this.opts.label ? this.opts.label(idx) : `第 ${idx + 1} 號刮刮卡`);
    }
    const cur = this.current();
    if (cur !== this.lastIdx) {
      const first = this.lastIdx === null;
      this.lastIdx = cur;
      if (this.opts.onChange) this.opts.onChange(cur, first);
    }
  };
  Carousel.prototype._kick = function () {
    if (this.raf) return;
    this.t0 = performance.now();
    this.raf = requestAnimationFrame(this._step);
  };
  Carousel.prototype._step = function (t) {
    const dt = Math.min(.05, Math.max(0, (t - this.t0) / 1000)); this.t0 = t;
    if (this.mode === "coast") {
      this.pos += this.v * dt;
      this.v *= Math.exp(-FRICTION * dt);
      if (Math.abs(this.v) < SNAP_V) { this.mode = "snap"; this.target = Math.round(this.pos + this.v * .3); }
    } else if (this.mode === "snap" || this.mode === "follow") {
      const k = this.mode === "snap" ? 10 : 9;
      this.pos += (this.target - this.pos) * (1 - Math.exp(-k * dt));
      if (Math.abs(this.target - this.pos) < .002) {
        this.pos = this.target;
        const was = this.mode; this.mode = "idle";
        if (was === "snap" && this.opts.onSettle) this.opts.onSettle(this.pos);
      }
    }
    this.draw();
    if (this.opts.onMove && this.mode !== "follow") this.opts.onMove(this.pos);
    this.raf = this.mode === "idle" || this.mode === "drag" ? null : requestAnimationFrame(this._step);
  };
  // 電視跟著手機的位置
  Carousel.prototype.follow = function (p) {
    if (!Number.isFinite(p)) return;
    if (Math.abs(p - this.pos) > 20) this.pos = p - Math.sign(p - this.pos) * 3;
    this.target = p; this.mode = "follow"; this._kick();
  };
  Carousel.prototype.goTo = function (abs) { this.target = abs; this.mode = "snap"; this._kick(); };
  Carousel.prototype.nudge = function (d) {
    const from = this.mode === "snap" ? this.target : Math.round(this.pos);
    this.goTo(from + d);
  };
  // 停在目前最靠近中間的那張，回傳它的號碼（0 起算）
  Carousel.prototype.stop = function () {
    const r = Math.round(this.pos);
    this.v = 0; this.goTo(r);
    return mod(r, this.n);
  };
  // 直接擺到第 i 張（選最近的那一圈，不用轉一大圈）
  Carousel.prototype.place = function (i) {
    const r = Math.round(this.pos);
    let d = mod(i - mod(r, this.n), this.n);
    if (d > this.n / 2) d -= this.n;
    this.pos = this.target = r + d; this.mode = "idle"; this.draw();
  };
  Carousel.prototype.destroy = function () {
    this.disabled = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
    if (this.ro) this.ro.disconnect();
  };
  Carousel.prototype.bind = function () {
    const root = this.root;
    let drag = null;
    root.addEventListener("pointerdown", e => {
      if (this.disabled || drag) return;
      e.preventDefault();
      try { root.setPointerCapture(e.pointerId); } catch (err) {}
      if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
      const t = performance.now();
      drag = { id: e.pointerId, x: e.clientX, pos: this.pos, moved: 0, samples: [[t, e.clientX]], el: e.target.closest(".cr-card") };
      this.mode = "drag"; this.v = 0;
    });
    root.addEventListener("pointermove", e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, t = performance.now();
      drag.moved = Math.max(drag.moved, Math.abs(dx));
      drag.samples.push([t, e.clientX]);
      while (drag.samples.length > 2 && t - drag.samples[0][0] > 100) drag.samples.shift();
      if (this.n > 1) { this.pos = drag.pos - dx / this.sp; this.draw(); if (this.opts.onMove) this.opts.onMove(this.pos); }
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null;
      if (d.moved < 8) { // 點一下：點中間那張＝選它；點旁邊的＝轉過去
        this.mode = "idle";
        if (d.el && !d.el.hidden) {
          const abs = +d.el.dataset.abs;
          if (Math.abs(abs - this.pos) < .5) { this.goTo(abs); if (this.opts.onPick) this.opts.onPick(mod(abs, this.n)); }
          else this.goTo(abs);
        } else this.goTo(Math.round(this.pos));
        return;
      }
      const s0 = d.samples[0], s1 = d.samples[d.samples.length - 1];
      const vx = s1[0] > s0[0] ? (s1[1] - s0[1]) / (s1[0] - s0[0]) * 1000 : 0;
      this.v = Math.max(-MAX_V, Math.min(MAX_V, -vx / this.sp));
      if (this.n > 1 && Math.abs(this.v) > SNAP_V) this.mode = "coast";
      else { this.mode = "snap"; this.target = Math.round(this.pos); }
      this._kick();
    };
    root.addEventListener("pointerup", end);
    root.addEventListener("pointercancel", end);
    root.addEventListener("touchmove", e => e.preventDefault(), { passive: false });
    root.addEventListener("contextmenu", e => e.preventDefault());
  };

  window.ScratchCard = { Pad, Carousel, sanitize, cardHTML, prizeHTML, ticket, injectTicket, themedTicket, themeOf, themeStyle, themeLabel, motif, THRESHOLD: 0.5 };
})();
