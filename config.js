// 同步設定：沿用去年摸彩箱的 Firebase 專案，資料放在 sheep2027/ 底下，不會動到去年的資料。
// Firebase 主控台 → Realtime Database → 規則，需允許 sheep2027 路徑讀寫（見 README.md）。
window.SHEEP_CONFIG = {
  firebase: {
    apiKey: "AIzaSyA8SZpzjbCCaq45MhBej1-I_qkY-_QiS-g",
    authDomain: "lottery-box-70d2f.firebaseapp.com",
    databaseURL: "https://lottery-box-70d2f-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "lottery-box-70d2f",
    storageBucket: "lottery-box-70d2f.firebasestorage.app",
    messagingSenderId: "853905847089",
    appId: "1:853905847089:web:034d76f6e3794dbf84b610"
  },
  dbRoot: "sheep2027",
  // 手機要打開的網址。留空 = 自動用電視頁同一個資料夾的 phone.html。
  // 電視用 localhost 開的話，請改成區網 IP 或 GitHub Pages 網址，例如：
  // "https://zong-xun.github.io/sheep-lottery/phone.html"
  phoneUrl: ""
};
