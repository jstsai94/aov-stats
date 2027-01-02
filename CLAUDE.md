# 傳說對決英雄戰績網站

純靜態網站，部署在 GitHub Pages。使用者沒有程式背景，請用繁體中文、白話說明，一次給一個步驟。

## 檔案
- `README.md`：給使用者自己看的操作說明。更新流程、按鈕名稱或書籤有改時，要一起改。
- `index.html`：網頁本體，載入時讀取同資料夾的 `data.json`。
  「比較玩家」可並排最多 3 人的勝率，資料只在瀏覽器裡讀取，重新整理就清空。勝率最高的用金色，不用紅綠。
  對同一位英雄要用頭像 ID 第 3～5 碼（`heroCode`），不能用整個 ID，後段是造型，每個人可能不同。
- `data.json`：戰績資料，由 Chrome 書籤產生，不要手動改數字。
- `tailwind.css`：編譯好的樣式。改了 `index.html` 的 Tailwind class 之後要重新編譯：
  `npx tailwindcss@3 -c tools/tailwind.config.js -i tools/tailwind.in.css -o tailwind.css --minify`
- `tools/bookmarklet.src.js`：書籤原始碼；`tools/bookmarklet.txt`：貼進書籤網址欄的版本。
  改原始碼後，用 terser 壓成一行，把 `%`、`#`、反引號改成 `%25`、`%23`、`%60`，前面加 `javascript:`。
- `data.json` 每位英雄的 `detail`：點開英雄時顯示的細節，`season` 是本季、`all` 是生涯，每個模式一筆，`dmg` 輸出和 `taken` 承傷是場均。舊資料沒有這個欄位，網頁會提示重抓。
- `matches.json`：歷史戰績，由「抓歷史戰績」書籤併入，只增不減。網站只留最近約 50 場，所以這是唯一一份紀錄，絕對不能覆蓋、清空或重新產生。使用者已在 2027-01-02 同意公開。
  「歷史戰績」分頁只放 5v5（使用者決定），單挑和 3v3 留在檔案裡但不顯示，也不列入勝率；自訂對戰會列出但不算勝率。`time` 是開始時間。少於 5 場不算勝率。勝利金色、失敗淡紫，不用紅綠。
  網站給的頭像都是預設造型，自己的英雄改用 `data.json` 裡的造型（`mySkin`）；隊友和對手維持預設。
  還分不出排位和一般：目前抓到的 `排位分` 都是 0，所以照網站顯示 `map` 原文，不要猜。
  `allies`、`enemies` 每人有 `hid name kda gold dmg taken score items`，只存數字和英雄名，不存玩家名稱。2027-01-02 以前抓的場次可能只有 `hid name`。
  MVP：排行榜沒有標，使用者同意用隊內評分第一（`No.1`）代替，贏的是勝方 MVP、輸的是敗方 MVP（`mvpOf`）。和官方次數核對 19 場：標到的都對，但 11 次漏了 2 次。
  對位只做打野和輔助，而且只用專用裝備判斷（`GEAR`：打野 15xx、輔助 162xx），一隊剛好一個人有才算。其他路常常錯位，使用者決定不做，也不要改用系統分路來做。
- `seasons/index.json`：賽季清單，新的在前面。`from` 是開始時間（台灣時間，`YYYY-MM-DD` 或 `YYYY-MM-DD HH:MM`），只有最舊的一季可以留空；可以先寫好還沒開始的賽季，時間到了網頁才會切換，`update.ps1` 也會直接採用、不再詢問；`file` 是換季時留下的英雄戰績（同資料夾，內容是換季前最後一次上傳的 `data.json`）。歷史戰績用 `from` 分季。
  使用者說出下一季的開始時間時，在最前面加一筆 `{"from":"..."}`，不要加 `file`（換季時 `update.ps1` 會自己補）。
- `tools/history.src.js`：「抓歷史戰績」書籤原始碼；`tools/history-bookmarklet.txt`：貼進書籤的版本，壓縮方式同上。名稱格只讀頭像，不可讀文字，否則會存到別人的名字；信譽分也不存。
- `更新網站.bat`：使用者自己點兩下更新用，會呼叫 `tools/update.ps1` 檢查 `data.json` 和 `matches.json`，哪個有變就 commit 哪個並 push；任何一個有問題就都不上傳。本季場次歸零時會問新賽季的開始日期，並把上一季存進 `seasons`；你代為更新時用 `-SeasonStart YYYY-MM-DD` 帶入使用者說的日期。檢查規則和下面第 2、3 點相同，改其中一邊時另一邊也要改；書籤新增輸出欄位時，也要加進它的允許欄位清單。
  `update.ps1` 必須存成有 BOM 的 UTF-8，否則中文會變亂碼。使用者可能已經自己更新過，所以動手前先看 `git log`。

## 使用者說「更新戰績」時
1. 看 `data.json` 和 `matches.json` 哪個相對上次 commit 有變動，只更新有變的。都沒有的話，請使用者先到 AOV 排行榜按書籤：「抓傳說戰績」覆蓋 `data.json`，「抓歷史戰績」併入 `matches.json`。
2. 檢查 `data.json`，任何一項不符就停下來說明，不要 push：
   - 是有效的 JSON，有 `profile` 和 `heroes`。
   - `profile.name` 是「有錢有閒.」。不是的話，代表存到別人的資料。
   - `heroes` 數量和 `allGames` 沒有比上一版少。
   - `allRankGames` 不是全部為 `null`。
   - 沒有 UID、Acnt ID、信譽、簽名、登入時間。
   - 本季場次變少，或本季場次沒有跟著總場次一起增加，代表換季了：用 `tools/update.ps1` 更新，不要直接 commit。`seasons/index.json` 沒有先寫好時間的話，先問使用者，再加上 `-SeasonStart`。
3. 檢查 `matches.json`，不符也一樣停下來：
   - 是有效的 JSON，`player` 是「有錢有閒.」。
   - 上一版的每個 `id` 都還在，一場都不能少。
   - 沒有 UID、信譽，也沒有隊友或對手的名稱。
4. 只 commit 這兩個檔案，訊息用「更新戰績 YYYY-MM-DD」，日期取自 `profile.updated`；只有歷史戰績時用「更新歷史戰績 YYYY-MM-DD」，日期取自最新一場。然後 push。
5. 用兩三句話回報：本季場次與勝率的變化，以及變化最大的英雄。

## 規則
- 這個 repo 是公開的。不要 commit `aov_full_data.json` 或其他玩家的 JSON。
- 不要寫自動爬 AOV 排行榜的程式：網站有驗證機制，資料由使用者自己開頁面後按書籤取得。
- 外觀參考遊戲內的「玩家資料」介面：靛紫漸層底、淡紫標籤、香檳金重點、方正邊角。紅綠只用在勝率變化。
- 表格的固定表頭和英雄欄，背景一定要用不透明的顏色，否則捲動時字會透出來。
- 元流之子依英雄編號標職業（頭像 ID 第 3～5 碼：581 坦克、582 法師、584 射手），對照表在 `index.html` 的 `FLOWBORN`。
