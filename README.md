# 吳家除夕開運夜・羊運當頭（2027）

電視／投影打開 `tv.html` 當大螢幕，全家共用一支手機掃 QR Code 當遙控器。

## 檔案

| 檔案 | 用途 |
|---|---|
| `tv.html` / `tv.js` | 電視畫面（主控，遊戲狀態只存在這台電視的瀏覽器） |
| `phone.html` / `phone.js` | 手機遙控器（掃 QR Code 開啟） |
| `shared.js` | 預設家人、獎品、祝福、圖示、同步 |
| `config.js` | Firebase 設定、手機網址 |
| `assets/` | 開場音樂 `intro.mp3`、遊戲音樂 `bgm.mp3`（沿用去年摸彩箱） |

## 流程

1. 捲軸開場（照去年摸彩箱）：按「開始」打開捲軸 → 開場詩 → 獎項清單 → 遊戲規則 → 手機掃碼連線 → 活動開始
2. 電視隨機選人，手機出現「就是你！」→ 按「開始抽籤」
3. 手機選一個福袋 → 電視與手機出現新年祝福，唸完按「確定」才揭曉
4. 揭曉獎品，按「確定，換下一位」→ 回到第 2 步。福袋抽完或每人都抽過就顯示總結果

## 刮刮樂版（另一種玩法）

電視打開 `scratch-tv.html`（不是 `tv.html`），手機一樣掃畫面上的 QR Code。福袋版完全沒動，兩個版本可以分開玩。

1. 開場、隨機選人和福袋版一樣
2. 手機左右滑動挑一張刮刮卡（3D 卡片牆、無限循環，電視同步滑動；用力一甩會轉好幾圈），按「選這張」→ 唸新年祝福 → 按「唸完了，開始刮」
3. 手機上用手指刮銀漆，電視上的卡片同步刮開；刮開一半就自動揭曉
4. 刮不動可以按手機上的「直接打開」；手機沒電時，電視上可以用滑鼠拖或 `←` `→` 挑卡、`Enter` 選定，用滑鼠刮或按 `Enter` 直接打開

| 檔案 | 用途 |
|---|---|
| `scratch-tv.html` / `scratch-tv.js` | 刮刮樂版電視畫面 |
| `scratch-phone.html` / `scratch-phone.js` | 刮刮樂版手機遙控器 |
| `scratch-card.js` | 刮漆、刮痕同步、算刮開幾成（電視和手機共用） |
| `scratch.css` | 刮刮卡樣式 |

- 每張卡有固定的號碼和卡面（16 種：金羊報喜、招財進寶、年年有餘…），只是外觀，獎品仍是隨機；卡面名稱在 `scratch-card.js` 的 `THEMES` 可改
- 家人名單、獎品、祝福和福袋版**共用**（任一版的「設定」改了，兩邊都會用新的）；抽獎進度、房號各自分開
- `config.js` 的 `phoneUrl` 有填的話，刮刮樂版會自動把 `phone.html` 換成 `scratch-phone.html`；也可以另外填 `scratchPhoneUrl`
- 本機測試：`scratch-tv.html?local=1`

## 第一次使用前：開放 Firebase 規則

去年的資料庫規則已過期（目前讀寫都回 Permission denied）。到 Firebase 主控台 → 專案 `lottery-box-70d2f` → Realtime Database → 規則，改成：

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "sheep2027": {
      "rooms": {
        "$room": { ".read": true, ".write": true }
      }
    }
  }
}
```

只開放 `sheep2027/rooms/` 這一層，其他路徑維持關閉。

## 上線（GitHub Pages）

手機要能打開網址，所以要放到網路上。照去年的做法：

1. 在 GitHub 建一個新 repo（例如 `sheep-lottery`），把這個資料夾的檔案推上去
2. repo 的 Settings → Pages → 選 main 分支
3. 電視打開 `https://<帳號>.github.io/sheep-lottery/tv.html`，手機掃畫面上的 QR Code

## 不連網測試

`tv.html?local=1` 會改用同一台電腦的分頁互通：先開電視頁，再到捲軸最後一頁點 QR Code 下面的網址，用另一個分頁開手機頁。

## 操作小抄

- 右上角「設定」（或按 `S`）：改家人名單、獎品數量、新年祝福；「從頭開始」會清掉這一輪紀錄
- `Enter` / `→` 下一步、`←` 上一頁、`M` 音樂開關
- 手機沒電時，電視上也能直接點福袋和按鈕
- 電視重新整理會接著上次進度，不會重抽
