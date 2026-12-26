// 雲端存檔：Google 登入 + Firestore 資料庫。遊戲規則仍在 index.html
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const button = document.getElementById("login");
const tell = text => document.getElementById("cloud").textContent = text;

if (typeof firebaseConfig === "undefined" || !firebaseConfig.apiKey) tell("尚未填入 Firebase 設定（單機模式）");
else start();

function start() {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app), db = getFirestore(app);
  let user = null, stop = null, ready = false, timer;
  const cloudDoc = () => doc(db, "pets", user.uid);

  async function upload() {
    try { await setDoc(cloudDoc(), { ...pet }); tell("✅ 已存到雲端"); return true; }
    catch (e) { tell("⚠️ 存檔失敗：" + e.code); return false; }
  }

  // 只有「做了動作」才存雲端，避免用完每天的免費寫入次數
  window.petChanged = () => {
    if (!ready) return;
    pet.owner = user.uid;
    pet.acted = Date.now();
    save();
    clearTimeout(timer);
    timer = setTimeout(upload, 1500);
  };
  ["feed","clean","train","fight","reset","skip"].forEach(id =>
    document.getElementById(id).addEventListener("click", window.petChanged));

  onAuthStateChanged(auth, current => {
    stop?.();
    clearTimeout(timer);
    user = current;
    ready = false;
    button.textContent = user ? "登出" : "用 Google 登入";
    if (!user) return tell("未登入：進度只存在這台裝置。登入只用來保存進度。");
    tell("讀取雲端存檔中…");
    stop = onSnapshot(cloudDoc(), { includeMetadataChanges: true }, snap => {
      // 只相信伺服器確認過的資料
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
      const cloud = snap.data();
      const mine = pet.owner === user.uid;
      ready = true;
      if (cloud && (!mine || cloud.acted > pet.acted)) {
        // 雲端比較新：先備份本機，再載入雲端
        try { localStorage.setItem("pixelbeast-backup", JSON.stringify(pet)); } catch (e) {}
        Object.assign(pet, cloud);
        tell("✅ 已載入雲端存檔");
        update();
      } else if (!cloud || cloud.acted < pet.acted) {
        // 不把別人帳號的怪獸存到你的帳號
        if (!cloud && pet.owner && !mine) Object.assign(pet, newPet());
        window.petChanged();
        update();
      } else tell("✅ 已同步");
    }, e => tell("⚠️ 讀不到雲端：" + e.code));
  });

  button.disabled = false;
  button.onclick = async () => {
    try {
      if (!user) return await signInWithPopup(auth, new GoogleAuthProvider());
      if (!ready) return await signOut(auth);
      clearTimeout(timer);
      if (!await upload()) return;      // 沒存好就不登出
      await signOut(auth);
      Object.assign(pet, newPet());     // 清掉本機，避免下一個人拿到你的怪獸
      delete pet.owner;
      delete pet.acted;
      update();
    } catch (e) { tell("⚠️ 登入失敗：" + e.code); }
  };
}
