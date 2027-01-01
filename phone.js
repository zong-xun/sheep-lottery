/* 吳家除夕開運夜（福袋版）：手機端（遙控器）。只顯示電視送來的狀態，按鈕送指令給電視。 */
(function () {
  const Sh = window.Sheep;
  const $ = id => document.getElementById(id);
  const esc = Sh.esc;
  Sh.injectDefs();

  const room = Sh.roomFromUrl();
  const main = $("main");
  let st = null, online = false, busy = false;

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
    // 電視若沒回應（例如規則不允許），3 秒後解鎖按鈕
    setTimeout(() => { if (busy) { busy = false; render(); } }, 3000);
  }

  const wait = (msg, icon = true) => `<div class="p-wait">${icon ? Sh.bag() : ""}<span>${msg}</span><span class="ldots"><i></i><i></i><i></i></span></div>`;

  function render() {
    $("dot").classList.toggle("on", online && !!st);
    if (online) $("conn").textContent = st ? "已連線 · 房號 " + room : "等待電視…";
    if (!st) { main.innerHTML = wait("正在連到電視…"); return; }
    const p = st.phase, who = esc(st.current || "");
    let h = "";
    if (st.paused) {
      main.innerHTML = `<div class="p-card">${Sh.bag("icon")}<p class="big">已連線！</p><p>電視在問要「繼續上次」<br>還是「重新開場」，<br>請在電視上選擇。</p></div>`;
      $("foot").textContent = "全家共用的抽獎手機";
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
      h = `<div class="p-card">${Sh.sheep("p-sheep")}<p class="big">就是你！<br>【${who}】</p><p class="note">請把手機交給 ${who}</p><button class="pbtn gold" data-c="go">開始抽籤</button></div>`;
    } else if (p === "choose") {
      const n = st.bagsCount, cols = Sh.bagCols(n);
      h = `<div style="width:100%;display:grid;justify-items:center"><p class="p-hint">${who}，選一個福袋！</p><p class="p-sub">排法和電視一樣，號碼也一樣</p>
        <div class="p-grid" style="--pc:${cols}">${Array.from({ length: n }, (_, i) => `<button class="p-bag" data-c="pick" data-i="${i}" aria-label="第 ${i + 1} 號福袋">${Sh.bag()}<span class="bag-no">${i + 1}</span></button>`).join("")}</div></div>`;
    } else if (p === "blessing") {
      h = `<div class="p-card"><span class="p-tag">第 ${st.picked + 1} 號福袋</span><p class="note">請 ${who} 大聲唸出新年祝福</p><p class="bless-txt">${Sh.blessHTML(st.blessing)}</p><p class="note">唸完按確定，電視就會揭曉獎品</p><button class="pbtn" data-c="confirm">唸完了，確定</button></div>`;
    } else if (p === "opening") {
      h = `<div class="p-wait p-shake">${Sh.bag()}<span>福袋揭曉中，請看電視！</span><span class="ldots"><i></i><i></i><i></i></span></div>`;
    } else if (p === "reveal") {
      h = `<div class="p-card ${st.big ? "big" : ""}"><span class="p-tag">${st.big ? "頭獎" : "恭喜中獎"}</span><p>恭喜 ${who} 獲得</p>${(([n, t]) => n ? `<p class="p-num">${esc(n)}</p><p class="big">${esc(t)}</p>` : `<p class="big">${esc(st.prize)}</p>`)(Sh.splitPrize(st.prize))}
        <button class="pbtn gold" data-c="nextRound">${st.last ? "確定，看最終結果" : "確定，換下一位"}</button></div>`;
    } else if (p === "end") {
      const log = st.log || [];
      h = `<div class="p-card"><p class="big">活動圓滿結束</p><p class="note">${log.length} 人抽中獎品，羊年行運 事事如意！</p>
        <div class="p-results">${log.map(r => `<div><span>${esc(r.who)}</span><b>${esc(r.prize)}</b></div>`).join("")}</div></div>`;
    }
    main.innerHTML = h;
    $("foot").innerHTML = st.current && ["chosen", "choose", "blessing", "opening", "reveal"].includes(p) ? `現在輪到：<b>${who}</b>` : "全家共用的抽獎手機";
  }

  main.addEventListener("click", e => {
    const b = e.target.closest("[data-c]");
    if (!b || b.disabled) return;
    send(b.dataset.c, b.dataset.i != null ? { i: +b.dataset.i } : undefined);
  });

  render();
})();
