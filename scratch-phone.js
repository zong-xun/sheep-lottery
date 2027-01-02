/* 吳家除夕開運夜（刮刮樂版）：手機端。每個人用自己的手機，先選「我是誰」（可多選），輪到自己才能按。
   網址帶 key＝主控手機，任何時候都能操作。刮的時候每 0.05 秒把刮痕送給電視，電視決定何時揭曉。 */
(function () {
  const Sh = window.Sheep, Sc = window.ScratchCard;
  const $ = id => document.getElementById(id);
  const esc = Sh.esc;
  Sh.injectDefs();
  Sc.injectTicket();

  const room = Sh.roomFromUrl();
  const main = $("main");
  const hostKey = (new URLSearchParams(location.search).get("key") || "").replace(/[^a-z0-9]/gi, "").slice(0, 20);
  const isHost = !!hostKey;
  // 我是誰：存在這支手機，每個房號分開記
  const ME_KEY = "scratch-me-" + room;
  let me = [];
  try { me = JSON.parse(localStorage.getItem(ME_KEY) || "[]"); if (!Array.isArray(me)) me = []; } catch (e) { me = []; }
  let picking = null;          // 正在選身份時，暫存勾選的名字
  let buzzedFor = "";          // 這一輪已經震動提醒過
  const saveMe = () => { try { localStorage.setItem(ME_KEY, JSON.stringify(me)); } catch (e) {} };
  let st = null, online = false, busy = false, lastJ = "", offT = null, everOnline = false;
  let pad = null, padKey = "";
  let car = null, carKey = "", sendT = null, lastSend = 0;
  // 轉盤位置：最多每 0.08 秒送一次給電視，停下來時再補送最後位置
  function sendPos(p, final) {
    clearTimeout(sendT);
    const go = () => { lastSend = Date.now(); sync.send(cmd("carousel", { p: +p.toFixed(3) })); };
    if (final || Date.now() - lastSend > 80) go(); else sendT = setTimeout(go, 80 - (Date.now() - lastSend));
  }

  if (!room) {
    main.innerHTML = `<div class="p-card"><p class="big">找不到房號</p><p class="note">請用手機相機重新掃描電視上的 QR Code。</p></div>`;
    $("conn").textContent = "未連線";
    return;
  }

  const sync = Sh.createSync({
    room, role: "phone",
    // 內容一樣就不重畫（本機測試模式每 3 秒會重送一次）
    onState: s => { const j = JSON.stringify(s); if (j === lastJ && !busy) return; lastJ = j; st = s; busy = false; render(); },
    onStatus: s => {
      clearTimeout(offT);
      if (s.startsWith("error:")) { $("err").textContent = s.slice(6); $("err").hidden = false; online = false; }
      else {
        online = s === "online";
        if (online) { $("err").hidden = true; everOnline = true; }
        // 斷線超過 1.5 秒才跳提示（剛打開網頁還在連線時不要閃一下）
        else offT = setTimeout(() => { $("err").textContent = everOnline ? "連線中斷，重新連線中…（請確認網路，抽獎頁面保持開著）" : "連不上網路，請確認手機有連到 Wi-Fi 或行動網路"; $("err").hidden = false; }, 1500);
      }
      $("dot").classList.toggle("on", online && !!st);
      $("conn").textContent = online ? (st ? "已連線 · 房號 " + room : "等待電視…") : "連線中斷";
    }
  });
  // 抽獎頁開著時不自動鎖螢幕；從背景切回來馬上重新連線
  Sh.keepAwake(() => sync.reconnect && sync.reconnect());

  // 每個指令都帶上「我是誰」和主控密碼，電視用來判斷能不能按
  const cmd = (type, extra) => ({ type, ...extra, me, ...(isHost ? { key: hostKey } : {}) });
  function send(type, extra) {
    if (busy) return;
    busy = true;
    main.querySelectorAll("button").forEach(b => (b.disabled = true));
    if (navigator.vibrate) navigator.vibrate(30);
    sync.send(cmd(type, extra));
    setTimeout(() => { if (busy) { busy = false; render(); } }, 3000);
  }

  // 目前這張卡的名稱（加碼卡沒有號碼）
  const cardLabel = () => st.bz ? "★ 加碼卡" : Sc.themeLabel(st.tid);
  const wait = (msg, icon = true) => `<div class="p-wait">${icon ? Sc.ticket() : ""}<span>${msg}</span><span class="ldots"><i></i><i></i><i></i></span></div>`;

  function render() {
    $("dot").classList.toggle("on", online && !!st);
    if (online) $("conn").textContent = st ? "已連線 · 房號 " + room : "等待電視…";
    const p = st && st.phase, who = esc((st && st.current) || "");
    const key = st ? st.picked + "|" + st.current : "";
    // 正在刮：同一張卡不要重畫，不然刮痕會消失
    if (p === "scratch" && !st.paused && pad && padKey === key) {
      main.querySelectorAll("button").forEach(b => (b.disabled = busy));
      return;
    }
    if (pad) { pad.destroy(); pad = null; padKey = ""; }
    // 正在選卡：轉盤不要重畫
    if (p === "choose" && !st.paused && car && carKey === key + "|" + st.bagsCount) {
      main.querySelectorAll("button").forEach(b => (b.disabled = busy));
      return;
    }
    if (car) { car.destroy(); car = null; carKey = ""; clearTimeout(sendT); }

    if (!st) { main.innerHTML = wait("正在連到電視…"); return; }
    const members = Array.isArray(st.members) ? st.members : [];
    const done = Array.isArray(st.done) ? st.done : [];
    // 名單改過的話，拿掉已經不在名單上的名字
    if (me.some(n => !members.includes(n)) && members.length) { me = me.filter(n => members.includes(n)); saveMe(); }
    renderMe();
    if (!isHost && (picking || !me.length)) {
      const sig = members.join("|") + "#" + done.join("|");
      if (!(picking && main.querySelector(".p-pick") && main.dataset.sig === sig)) { renderPicker(members, done); main.dataset.sig = sig; }
      return;
    }
    main.dataset.sig = "";
    const mine = isHost || (!!st.current && me.includes(st.current));
    const turn = ["chosen", "choose", "picked", "blessing", "scratch", "reveal"].includes(p);
    // 輪到自己：震動提醒一次
    const turnKey = st.current + "|" + done.length;
    if (!isHost && p === "chosen" && mine && buzzedFor !== turnKey) { buzzedFor = turnKey; if (navigator.vibrate) navigator.vibrate([220, 120, 220, 120, 320]); }
    $("foot").innerHTML = isHost ? "主控手機 · 任何時候都能操作" : st.current && turn ? `現在輪到：<b>${who}</b>` : "吳家除夕開運夜";
    if (!isHost && !st.paused && (p === "intro" || (turn && !mine))) { main.innerHTML = waitHTML(p, who, members, done); return; }
    let h = "";
    if (st.paused) {
      main.innerHTML = `<div class="p-card">${Sc.ticket("icon")}<p class="big">已連線！</p><p>電視在問要「繼續上次」<br>還是「重新開場」，<br>請在電視上選擇。</p></div>`;
      return;
    }
    if (p === "intro") {
      if (!st.open) {
        h = `<div class="p-card">${Sh.sheep("p-sheep")}<p class="big">已連線！</p><p>電視準備好了，<br>按下開始打開捲軸。</p>${viewersLine()}<button class="pbtn gold" data-c="open">開始</button></div>`;
      } else {
        const pg = Sh.INTRO_PAGES[st.step] || {}, last = st.step === st.steps - 1;
        h = `<div class="p-card"><p class="note">開場介紹 ${st.step + 1} / ${st.steps}</p><p class="big">${esc(pg.title)}</p>
          ${last ? `<p>大家都連上了嗎？<br>手機已連線的人數在電視上</p>` : `<p>請看電視畫面</p>`}${viewersLine()}
          <div class="p-row"><button class="pbtn ghost" data-c="introPrev" ${st.step === 0 ? "disabled" : ""}>上一頁</button>
          ${last ? `<button class="pbtn" data-c="start">活動開始</button>` : `<button class="pbtn gold" data-c="introNext">下一頁</button>`}</div></div>`;
      }
    } else if (p === "bonusIntro") {
      h = `<div class="p-card big"><span class="p-tag">還有加碼</span><p class="big">全部抽完了，<br>但是還有加碼！</p><p class="p-win" style="font-size:34px">${esc(st.bonusLabel || "")}</p><p class="note">全家每個人都有機會，請看電視</p></div>`;
    } else if (p === "spin") {
      h = wait("正在抽下一位，請看電視");
    } else if (p === "chosen") {
      h = st.bz
        ? `<div class="p-card big">${Sh.sheep("p-sheep")}<p class="big">加碼是你的！<br>【${who}】</p><p class="note">${isHost ? `主控手機可以幫 ${who} 按` : "按下去就直接刮加碼卡"}</p><button class="pbtn gold p-pulse" data-c="go">開始刮加碼卡</button></div>`
        : `<div class="p-card big">${Sh.sheep("p-sheep")}<p class="big">輪到你了！<br>【${who}】</p><p class="note">${isHost ? `主控手機可以幫 ${who} 按` : "請看電視，按下開始選卡"}</p><button class="pbtn gold p-pulse" data-c="go">開始選卡</button></div>`;
    } else if (p === "choose") {
      h = `<div class="p-choose"><p class="p-hint">${who}，選一張刮刮卡！</p><p class="p-sub">左右滑動挑一張 · 用力一甩會轉好幾圈</p>
        <div class="p-cr" id="car"></div>
        <p class="cr-now" id="crNow"></p>
        <button class="pbtn gold" data-c="pickNow">選這張</button></div>`;
    } else if (p === "picked") {
      const t = Sc.themeOf(st.tid);
      h = `<div class="p-picked" style="${Sc.themeStyle(t)}"><div class="pick-card">${Sc.themedTicket(st.tid)}</div>
        <p class="pick-name"><span>你選了</span><b>${esc(t.name)}</b></p></div>`;
    } else if (p === "blessing") {
      h = `<div class="p-card"><span class="p-tag">${esc(Sc.themeLabel(st.tid))}</span><p class="note">請 ${who} 大聲唸出新年祝福</p><p class="bless-txt">${Sh.blessHTML(st.blessing)}</p><p class="note">唸完按確定，就可以開始刮</p><button class="pbtn" data-c="confirm">唸完了，開始刮</button></div>`;
    } else if (p === "scratch") {
      h = `<div class="p-card sc-p"><span class="p-tag">${esc(cardLabel())}</span>
        <p class="note">用手指刮開銀色區域<br>刮開一半，電視就會揭曉</p>
        ${Sc.cardHTML({ tid: st.tid, who: st.current, prize: st.prize, coat: true, coatId: "coat", bonus: st.bz })}
        <button class="pbtn ghost" data-c="reveal">刮不動？直接打開</button></div>`;
    } else if (p === "reveal") {
      h = `<div class="p-card sc-p ${st.big ? "big" : ""}"><span class="p-tag">${st.bz ? "加碼大獎" : st.big ? "頭獎" : "恭喜中獎"}</span><p>恭喜 ${who} 獲得</p>
        ${Sc.cardHTML({ tid: st.tid, who: st.current, prize: st.prize, coat: false, bonus: st.bz })}
        <button class="pbtn gold" data-c="nextRound">${st.last ? "確定，看最終結果" : "確定，換下一位"}</button></div>`;
    } else if (p === "end") {
      const log = st.log || [];
      h = `<div class="p-card"><p class="big">活動圓滿結束</p><p class="note">${log.filter(r => !r.bonus).length} 人刮中獎品${log.some(r => r.bonus) ? "，還有加碼大獎" : ""}，羊年行運 事事如意！</p>
        <div class="p-results">${log.map(r => `<div class="${r.bonus ? "bz" : ""}"><span>${r.bonus ? "★ 加碼・" : ""}${esc(r.who)}</span><b>${esc(r.prize)}</b></div>`).join("")}</div></div>`;
    }
    main.innerHTML = h;
    if (p === "choose") {
      const tids = Array.isArray(st.tids) && st.tids.length === st.bagsCount ? st.tids : Array.from({ length: st.bagsCount }, (_, i) => i);
      carKey = key + "|" + st.bagsCount;
      car = new Sc.Carousel($("car"), {
        n: st.bagsCount, pos: 0, interactive: true,
        card: i => Sc.themedTicket(tids[i]), label: i => Sc.themeLabel(tids[i]),
        onMove: pos => sendPos(pos, false),
        onSettle: pos => sendPos(pos, true),
        onChange: (i, first) => { $("crNow").innerHTML = `<span class="cr-no">${tids[i] + 1}</span>${esc(Sc.themeOf(tids[i]).name)}`; if (!first && navigator.vibrate) navigator.vibrate(4); },
        onPick: i => { sendPos(car.pos, true); send("pick", { i }); }
      });
    }
    if (p === "scratch") {
      padKey = key;
      pad = new Sc.Pad($("coat"), {
        interactive: true,
        onStroke: polys => sync.send(cmd("scratch", { s: polys })),
        onStart: () => { if (navigator.vibrate) navigator.vibrate(8); }
      });
    }
  }

  // 主控手機開場時看得到遠端親戚準備好了沒
  function viewersLine() {
    const n = st.viewers | 0, r = st.viewersReady | 0;
    if (!n) return "";
    return `<div class="p-lock p-viewers ${r >= n ? "ok" : ""}">遠端觀看 ${n} 人${r >= n ? "，都準備好了！" : `，${r} 人準備好`}</div>`;
  }
  // ---------- 我是誰 ----------
  function renderMe() {
    const bar = $("me");
    if (isHost) { bar.hidden = false; bar.innerHTML = `<span class="p-host">主控</span>`; return; }
    bar.hidden = !me.length || !!picking;
    const names = me.length > 3 ? `${me.slice(0, 3).map(esc).join("、")} 等 ${me.length} 人` : me.map(esc).join("、");
    bar.innerHTML = `<span class="p-me-t">我是：<b>${names}</b></span><button type="button" id="meChange">換人</button>`;
  }
  function renderPicker(members, done) {
    if (!picking) picking = me.slice();
    const n = picking.length;
    main.innerHTML = `<div class="p-card p-pick"><p class="big">你是誰？</p><p class="note">可以多選，例如幫家裡的小朋友一起勾</p>
      <div class="p-who-grid">${members.map(m => {
        const on = picking.includes(m), d = done.includes(m);
        return `<button type="button" class="p-who ${on ? "on" : ""} ${d ? "done" : ""}" data-who="${esc(m)}" aria-pressed="${on}">${esc(m)}${d ? "<small>已抽</small>" : ""}</button>`;
      }).join("")}</div>
      <button type="button" class="pbtn gold" id="meOk" ${n ? "" : "disabled"}>${n ? `確定（已選 ${n} 位）` : "請至少選一位"}</button>
      ${me.length ? `<button type="button" class="pbtn ghost" id="meCancel">取消</button>` : ""}</div>`;
    $("foot").textContent = "選好之後，輪到你時手機會震動";
  }
  // 沒輪到（或開場）時的等待畫面
  function waitHTML(p, who, members, done) {
    const total = members.length, prog = `<div class="p-prog"><div class="bar"><i style="width:${total ? Math.round(done.length / total * 100) : 0}%"></i></div><span>已抽 ${done.length} / ${total} 人 · 剩 ${st.bagsCount} 張刮刮卡</span></div>`;
    if (p === "intro") {
      return `<div class="p-card">${Sh.sheep("p-sheep")}<p class="big">已連線！</p><p>${st.open ? "開場介紹中，請看電視" : "等主持人按開始"}</p><p class="note">輪到你時手機會震動提醒</p></div>`;
    }
    if (p === "choose") return wait(`${who} 正在選卡`) ;
    if (p === "picked" || p === "blessing") return wait(`${who} 選了 ${esc(cardLabel())}<br>正在唸新年祝福`);
    if (p === "scratch") return wait(`${who} 正在刮 ${esc(cardLabel())}<br><small>請看電視</small>`);
    if (p === "reveal") {
      const [num, rest] = Sh.splitPrize(st.prize || "");
      return `<div class="p-card big"><span class="p-tag">${st.bz ? "加碼大獎" : st.big ? "頭獎" : "恭喜中獎"}</span><p>恭喜 ${who} 刮到</p><p class="p-win">${esc(num || rest)}</p>${num ? `<p class="note">${esc(rest)}</p>` : ""}<div class="p-lock">等主持人或 ${who} 按「換下一位」</div></div>`;
    }
    return `<div class="p-card"><p class="note">現在輪到</p><div class="p-av">${esc(Sh.avatarText(st.current || ""))}</div><p class="big">${who}</p>
      <div class="p-lock">還沒輪到你，輪到時手機會<b>震動提醒</b></div>${prog}</div>`;
  }
  $("me").addEventListener("click", e => { if (e.target.id === "meChange") { picking = me.slice(); render(); } });

  main.addEventListener("click", e => {
    const w = e.target.closest("[data-who]");
    if (w && picking) {
      const n = w.dataset.who;
      picking = picking.includes(n) ? picking.filter(x => x !== n) : [...picking, n];
      if (navigator.vibrate) navigator.vibrate(8);
      // 只改這顆按鈕和確定鈕，不重畫整張卡（不然卡片會一直重新淡入）
      const on = picking.includes(n); w.classList.toggle("on", on); w.setAttribute("aria-pressed", on);
      const ok = $("meOk"), k = picking.length; ok.disabled = !k; ok.textContent = k ? `確定（已選 ${k} 位）` : "請至少選一位";
      return;
    }
    if (e.target.id === "meOk" && picking && picking.length) { me = picking; picking = null; saveMe(); render(); return; }
    if (e.target.id === "meCancel") { picking = null; render(); return; }
    const b = e.target.closest("[data-c]");
    if (!b || b.disabled) return;
    if (b.dataset.c === "pickNow") { if (car) { const i = car.stop(); sendPos(Math.round(car.pos), true); send("pick", { i }); } return; }
    send(b.dataset.c, b.dataset.i != null ? { i: +b.dataset.i } : undefined);
  });

  render();
})();
