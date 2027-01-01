# 傳說對決英雄戰績網站

純靜態網站，部署在 GitHub Pages。使用者沒有程式背景，請用繁體中文、白話說明，一次給一個步驟。

## 檔案
- `index.html`：網頁本體，載入時讀取同資料夾的 `data.json`。
  「比較玩家」可並排最多 3 人的勝率，資料只在瀏覽器裡讀取，重新整理就清空。勝率最高的用金色，不用紅綠。
  對同一位英雄要用頭像 ID 第 3～5 碼（`heroCode`），不能用整個 ID，後段是造型，每個人可能不同。
- `data.json`：戰績資料，由 Chrome 書籤產生，不要手動改數字。
- `tailwind.css`：編譯好的樣式。改了 `index.html` 的 Tailwind class 之後要重新編譯：
  `npx tailwindcss@3 -c tools/tailwind.config.js -i tools/tailwind.in.css -o tailwind.css --minify`
- `tools/bookmarklet.src.js`：書籤原始碼；`tools/bookmarklet.txt`：貼進書籤網址欄的版本。
  改原始碼後，用 terser 壓成一行，把 `%`、`#`、反引號改成 `%25`、`%23`、`%60`，前面加 `javascript:`。
- `data.json` 每位英雄的 `detail`：點開英雄時顯示的細節，`season` 是本季、`all` 是生涯，每個模式一筆，`dmg` 輸出和 `taken` 承傷是場均。舊資料沒有這個欄位，網頁會提示重抓。
- `更新網站.bat`：使用者自己點兩下更新用，會呼叫 `tools/update.ps1` 檢查 `data.json`、只 commit 這個檔案並 push。檢查規則和下面第 2 點相同，改其中一邊時另一邊也要改；書籤新增輸出欄位時，也要加進它的允許欄位清單。
  `update.ps1` 必須存成有 BOM 的 UTF-8，否則中文會變亂碼。使用者可能已經自己更新過，所以動手前先看 `git log`。

## 使用者說「更新戰績」時
1. 確認 `data.json` 相對上次 commit 有變動。沒有的話，請使用者先到 AOV 排行榜按書籤，並存到這個資料夾覆蓋 `data.json`。
2. 檢查，任何一項不符就停下來說明，不要 push：
   - 是有效的 JSON，有 `profile` 和 `heroes`。
   - `profile.name` 是「有錢有閒.」。不是的話，代表存到別人的資料。
   - `heroes` 數量和 `allGames` 沒有比上一版少。
   - `allRankGames` 不是全部為 `null`。
   - 沒有 UID、Acnt ID、信譽、簽名、登入時間。
3. 只 commit `data.json`，訊息用「更新戰績 YYYY-MM-DD」，日期取自 `profile.updated`，然後 push。
4. 用兩三句話回報：本季場次與勝率的變化，以及變化最大的英雄。

## 規則
- 這個 repo 是公開的。不要 commit `aov_full_data.json` 或其他玩家的 JSON。
- 不要寫自動爬 AOV 排行榜的程式：網站有驗證機制，資料由使用者自己開頁面後按書籤取得。
- 外觀參考遊戲內的「玩家資料」介面：靛紫漸層底、淡紫標籤、香檳金重點、方正邊角。紅綠只用在勝率變化。
- 表格的固定表頭和英雄欄，背景一定要用不透明的顏色，否則捲動時字會透出來。
- 元流之子依英雄編號標職業（頭像 ID 第 3～5 碼：581 坦克、582 法師、584 射手），對照表在 `index.html` 的 `FLOWBORN`。
