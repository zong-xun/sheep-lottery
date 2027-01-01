/* 吳家除夕開運夜（刮刮樂版）：手機端（遙控器）。刮的時候每 0.1 秒把刮痕送給電視，電視決定何時揭曉。 */
(function () {
  const Sh = window.Sheep, Sc = window.ScratchCard;
  const $ = id => document.getElementById(id);
  const esc = Sh.esc;
  Sh.injectDefs();
  Sc.injectTicket();

  const room = Sh.roomFromUrl();
  const main = $("main");
  let st = null, online = false, busy = false;
  let pad = null, padKey = "";
  let car = null, carKey = "", sendT = null, lastSend = 0;
  // 轉盤位置：最多每 0.08 秒送一次給電視，停下來時再補送最後位置
  function sendPos(p, final) {
    clearTimeout(sendT);
    const go = () => { lastSend = Date.now(); sync.send({ type: "carousel", p: +p.toFixed(3) }); };
    if (final || Date.now() - lastSend > 80) go(); else sendT = setTimeout(go, 80 - (Date.now() - lastSend));
  }

  if (!room) {
    main.innerHTML = `<div class="p-card"><p class="big">找不到房號</p><p class="note">請用手機相機重新掃描電視上的 QR Code。</p></div>`;
    $("conn").textContent = "未連線";
    return;
  }

  const sync = Sh.createSync({
    room, role: "phone",
    onState: s => { st = s; busy = false; render(); },
    onStatus: s => {
      if (s.startsWith("error:")) { $("err").textContent = s.slice(6); $("err").hidden = false; online = false; }
      else { online = s === "online"; if (online) $("err").hidden = true; }
      $("dot").classList.toggle("on", online && !!st);
      $("conn").textContent = online ? (st ? "已連線 · 房號 " + room : "等待電視…") : "連線中斷";
    }
  });

  function send(type, extra) {
    if (busy) return;
    busy = true;
    main.querySelectorAll("button").forEach(b => (b.disabled = true));
    if (navigator.vibrate) navigator.vibrate(30);
    sync.send({ type, ...extra });
    setTimeout(() => { if (busy) { busy = false; render(); } }, 3000);
  }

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
    let h = "";
    if (st.paused) {
      main.innerHTML = `<div class="p-card">${Sc.ticket("icon")}<p class="big">已連線！</p><p>電視在問要「繼續上次」<br>還是「重新開場」，<br>請在電視上選擇。</p></div>`;
      $("foot").textContent = "全家共用的刮刮樂手機";
      return;
    }
    if (p === "intro") {
      if (!st.open) {
        h = `<div class="p-card">${Sh.sheep("p-sheep")}<p class="big">已連線！</p><p>電視準備好了，<br>按下開始打開捲軸。</p><button class="pbtn gold" data-c="open">開始</button></div>`;
      } else {
        const pg = Sh.INTRO_PAGES[st.step] || {}, last = st.step === st.steps - 1;
        h = `<div class="p-card"><p class="note">開場介紹 ${st.step + 1} / ${st.steps}</p><p class="big">${esc(pg.title)}</p>
          ${last ? `<p>大家都看完了嗎？<br>按「活動開始」，<br>手機交給第一位抽獎的人。</p>` : `<p>請看電視畫面</p>`}
          <div class="p-row"><button class="pbtn ghost" data-c="introPrev" ${st.step === 0 ? "disabled" : ""}>上一頁</button>
          ${last ? `<button class="pbtn" data-c="start">活動開始</button>` : `<button class="pbtn gold" data-c="introNext">下一頁</button>`}</div></div>`;
      }
    } else if (p === "spin") {
      h = wait("正在抽下一位，請看電視");
    } else if (p === "chosen") {
      h = `<div class="p-card">${Sh.sheep("p-sheep")}<p class="big">就是你！<br>【${who}】</p><p class="note">請把手機交給 ${who}</p><button class="pbtn gold" data-c="go">開始選卡</button></div>`;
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
      h = `<div class="p-card sc-p"><span class="p-tag">${esc(Sc.themeLabel(st.tid))}</span>
        <p class="note">用手指刮開銀色區域<br>刮開一半，電視就會揭曉</p>
        ${Sc.cardHTML({ tid: st.tid, who: st.current, prize: st.prize, coat: true, coatId: "coat" })}
        <button class="pbtn ghost" data-c="reveal">刮不動？直接打開</button></div>`;
    } else if (p === "reveal") {
      h = `<div class="p-card sc-p ${st.big ? "big" : ""}"><span class="p-tag">${st.big ? "頭獎" : "恭喜中獎"}</span><p>恭喜 ${who} 獲得</p>
        ${Sc.cardHTML({ tid: st.tid, who: st.current, prize: st.prize, coat: false })}
        <button class="pbtn gold" data-c="nextRound">${st.last ? "確定，看最終結果" : "確定，換下一位"}</button></div>`;
    } else if (p === "end") {
      const log = st.log || [];
      h = `<div class="p-card"><p class="big">活動圓滿結束</p><p class="note">${log.length} 人刮中獎品，羊年行運 事事如意！</p>
        <div class="p-results">${log.map(r => `<div><span>${esc(r.who)}</span><b>${esc(r.prize)}</b></div>`).join("")}</div></div>`;
    }
    main.innerHTML = h;
    $("foot").innerHTML = st.current && ["chosen", "choose", "picked", "blessing", "scratch", "reveal"].includes(p) ? `現在輪到：<b>${who}</b>` : "全家共用的刮刮樂手機";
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
        onStroke: polys => sync.send({ type: "scratch", s: polys }),
        onStart: () => { if (navigator.vibrate) navigator.vibrate(8); }
      });
    }
  }

  main.addEventListener("click", e => {
    const b = e.target.closest("[data-c]");
    if (!b || b.disabled) return;
    if (b.dataset.c === "pickNow") { if (car) { const i = car.stop(); sendPos(Math.round(car.pos), true); send("pick", { i }); } return; }
    send(b.dataset.c, b.dataset.i != null ? { i: +b.dataset.i } : undefined);
  });

  render();
})();
