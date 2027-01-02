# 更新網站：檢查 data.json（英雄戰績）和 matches.json（歷史戰績），沒問題才上傳到 GitHub。由「更新網站.bat」呼叫。
# 哪個有變就更新哪個。只會 commit 這兩個檔案（換季時再加上 seasons 資料夾），其他檔案的修改不會被帶上去。
# SeasonStart：換季時新賽季的開始時間（YYYY-MM-DD，可加 HH:mm）。seasons/index.json 已經先寫好就不用給；都沒有才會當場詢問。
param([string]$Site = 'https://jstsai94.github.io/aov-stats/', [int]$WaitSeconds = 120, [string]$SeasonStart = '')

[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$ErrorActionPreference = 'Continue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)

$Me = '有錢有閒.'
# 允許公開的欄位。出現其他欄位就不上傳，避免私人資料外流
$ProfileKeys = 'name currRank maxRank allGames allWr allRankGames allRankWr seasonGames seasonWr seasonRankGames seasonRankWr updated' -split ' '
$HeroKeys = 'name hid allGames allWr allRankGames allRankWr seasonGames seasonWr seasonRankGames seasonRankWr kda gpm score rankKda rankGpm rankScore detail' -split ' '
$DetailKeys = 'mode g wr kda avg dmg taken gpm score min medals' -split ' '
$MatchKeys = 'player matches id time win map sec kda hero me allies enemies hid name gold dmg taken score items' -split ' '
# 書籤拆不開數字時，會保留有「|」的原始欄位名稱；戰力變化是排位賽才會有內容的欄位
$MeKeys = '評分(名次)', 'K / D / A', '裝備', '輸出', '承傷', '經濟', '補兵', '控場', '治療', '塔傷', '排位分', '排位分(額外)', '分路(系統判定)',
  '輸出 | 承傷 | 經濟', '補兵 | 控場 | 治療 | 塔傷', '排位積分變化', '戰力變化', '戰力變化詳情'
$Private = '(?i)\bUID\b|Acnt|信譽|簽名|登入時間'

function Stop-Update([string]$why) {
  Write-Host ''
  Write-Host "沒有上傳：$why" -ForegroundColor Yellow
  exit 1
}
function Get-Number($s) { [int](([string]$s) -replace '[^\d]', '') }
function Test-Detail($d) { [bool](@($d.heroes | Where-Object { $_.detail }).Count) }

function Read-Text([string]$file) { [IO.File]::ReadAllText((Join-Path (Get-Location) $file), [Text.Encoding]::UTF8) }
function Get-Plain([string]$s) { $s.Replace("`r", '').Trim([char]0xFEFF, "`n", ' ') }
function Test-Tracked([string]$file) { [bool](git ls-tree --name-only HEAD -- $file) }
function Test-Changed([string]$file) {
  if (-not (Test-Tracked $file)) { return (Test-Path -LiteralPath $file) }
  git -c core.safecrlf=false diff --quiet HEAD -- $file
  return ($LASTEXITCODE -ne 0)
}

# 上傳後等網站換成新資料：兩個檔案都和這台電腦的一樣才算完成
function Wait-Site {
  if ($WaitSeconds -le 0) { return }
  Write-Host '已上傳，等網站更新（通常一分鐘左右）…'
  $left = @('data.json', 'matches.json' | Where-Object { Test-Tracked $_ })
  $end = (Get-Date).AddSeconds($WaitSeconds)
  while ((Get-Date) -lt $end) {
    $left = @($left | Where-Object {
      try {
        $wc = New-Object Net.WebClient
        $wc.Encoding = [Text.Encoding]::UTF8
        (Get-Plain $wc.DownloadString($Site + $_ + '?t=' + (Get-Date).Ticks)) -cne (Get-Plain (Read-Text $_))
      } catch { $true }
    })
    if (-not $left.Count) { Write-Host "網站已更新：$Site" -ForegroundColor Green; return }
    Start-Sleep -Seconds 5
  }
  Write-Host "已上傳成功，但網站還沒換成新資料。過幾分鐘再打開看看：$Site" -ForegroundColor Yellow
}
function Send-Commits {
  git push --quiet origin main
  if ($LASTEXITCODE -ne 0) { Stop-Update '上傳到 GitHub 失敗。請確認網路正常，再點兩下重試；資料已經存好，不會遺失。' }
  Wait-Site
}

Write-Host '檢查戰績資料…'
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Stop-Update '這台電腦找不到 Git。' }
if ((git rev-parse --abbrev-ref HEAD) -ne 'main') { Stop-Update '專案不在 main 分支，請找 Claude 處理。' }
git fetch --quiet origin main
if ($LASTEXITCODE -ne 0) { Stop-Update '連不上 GitHub。請確認網路正常，再試一次。' }
if ([int](git rev-list --count HEAD..origin/main) -gt 0) { Stop-Update 'GitHub 上有這台電腦沒有的修改，請找 Claude 處理。' }

# ---------- 換季 ----------
# 把上一季最後一次上傳的英雄戰績留在 seasons 資料夾，並記下新賽季的開始日期。
# 這裡只準備內容，等全部檢查完才寫入檔案
$script:season = $null
function Save-Season($old, $new, [int]$oldS, [int]$newS) {
  $from = [string]$old.profile.updated; $to = [string]$new.profile.updated; $last = $from.Substring(0, 10)
  try { $list = @((Read-Text 'seasons/index.json' | ConvertFrom-Json -ErrorAction Stop).seasons) } catch { Stop-Update '賽季紀錄 seasons/index.json 讀不到，請找 Claude 處理。' }
  if (-not $list.Count) { Stop-Update '賽季紀錄 seasons/index.json 是空的，請找 Claude 處理。' }
  $first = [string]$list[0].from
  if ([string]::CompareOrdinal($first, $to) -gt 0) { Stop-Update "本季場次已經歸零，但賽季紀錄寫的換季時間（$first）還沒到，請找 Claude 處理。" }
  if ($list.Count -gt 1 -and -not $list[1].file -and [string]::CompareOrdinal($first, $from) -gt 0) {
    # 換季時間已經先寫好了，直接用
    $start = $first
    $list = @($list | Select-Object -Skip 1)
  } else {
    $start = $SeasonStart
    if (-not $start) {
      Write-Host ''
      Write-Host "本季場次從 $oldS 變成 $newS，看起來換季了。" -ForegroundColor Yellow
      Write-Host '新賽季是哪一天開始的？請輸入日期，例如 2027-03-25，再按 Enter。知道幾點的話可以寫 2027-03-25 05:00。'
      Write-Host '如果沒有換季，直接按 Enter，這次就不會上傳。'
      $start = Read-Host '開始日期'
    }
    $start = ([string]$start).Trim()
    if (-not $start) { Stop-Update '本季場次變少了，但沒有換季。請重新整理排行榜頁面，再抓一次。' }
    $day = [datetime]::MinValue
    if (-not [datetime]::TryParseExact($start, [string[]]('yyyy-MM-dd', 'yyyy-MM-dd HH:mm'), [Globalization.CultureInfo]::InvariantCulture, 'None', [ref]$day)) { Stop-Update "看不懂日期「$start」。請再點兩下重試，格式要像 2027-03-25。" }
    if ([string]::CompareOrdinal($start.Substring(0, 10), $last) -lt 0 -or [string]::CompareOrdinal($start, $to) -gt 0) {
      Stop-Update "新賽季的日期應該在上次更新（$from）到這次更新（$to）之間，請確認後再試一次。"
    }
  }
  $file = "$last.json"
  if (Test-Path -LiteralPath "seasons/$file") { Stop-Update "上一季的戰績 seasons/$file 已經存在，請找 Claude 處理。" }
  $rows = @("{`"from`":`"$start`"}", "{`"from`":`"$($list[0].from)`",`"file`":`"$file`"}")
  foreach ($x in @($list | Select-Object -Skip 1)) { $rows += if ($x.file) { "{`"from`":`"$($x.from)`",`"file`":`"$($x.file)`"}" } else { "{`"from`":`"$($x.from)`"}" } }
  $script:season = @{ File = $file; Start = $start; Index = "{`n`"seasons`": [`n" + ($rows -join ",`n") + "`n]`n}`n" }
}
function Write-Season {
  $enc = New-Object Text.UTF8Encoding $false
  $root = (Get-Location).Path
  [IO.File]::WriteAllText((Join-Path $root "seasons/$($script:season.File)"), ((git show HEAD:data.json) -join "`n") + "`n", $enc)
  [IO.File]::WriteAllText((Join-Path $root 'seasons/index.json'), $script:season.Index, $enc)
  Write-Host "已保留上一季的英雄戰績，新賽季從 $($script:season.Start) 開始。" -ForegroundColor Green
}

# ---------- 英雄戰績 data.json ----------
# 檢查通過時回傳資料時間，不通過就直接停止
function Test-Data {
  try {
    $text = Read-Text 'data.json'
    $new = $text | ConvertFrom-Json -ErrorAction Stop
  } catch { Stop-Update 'data.json 不是有效的檔案，請重新按書籤存一次。' }
  $old = (git show HEAD:data.json) -join "`n" | ConvertFrom-Json

  if (-not $new.profile -or -not $new.heroes) { Stop-Update 'data.json 缺少玩家或英雄資料，請重新按書籤存一次。' }
  if ($new.profile.name -cne $Me) { Stop-Update "這是「$($new.profile.name)」的資料，不是「$Me」的。請到自己的玩家資訊頁重新抓。" }

  $extra = @($new.PSObject.Properties.Name | Where-Object { $_ -notin 'profile', 'heroes' })
  $extra += @($new.profile.PSObject.Properties.Name | Where-Object { $_ -notin $ProfileKeys })
  foreach ($h in $new.heroes) {
    $extra += @($h.PSObject.Properties.Name | Where-Object { $_ -notin $HeroKeys })
    if ($h.detail) {
      $extra += @($h.detail.PSObject.Properties.Name | Where-Object { $_ -notin 'season', 'all' })
      foreach ($m in @($h.detail.season) + @($h.detail.all)) { if ($m) { $extra += @($m.PSObject.Properties.Name | Where-Object { $_ -notin $DetailKeys }) } }
    }
  }
  if ($extra.Count) { Stop-Update "資料裡有不該公開的欄位：$(($extra | Select-Object -Unique) -join '、')。請找 Claude 處理。" }
  if ($text -match $Private) { Stop-Update "資料裡有不該公開的內容：$($Matches[0])。請找 Claude 處理。" }

  $n = @($new.heroes).Count; $o = @($old.heroes).Count
  if ($n -lt $o) { Stop-Update "只抓到 $n 隻英雄，上次有 $o 隻。請重新整理頁面再抓一次。" }
  if ((Get-Number $new.profile.allGames) -lt (Get-Number $old.profile.allGames)) { Stop-Update "總場次比上次少（$($old.profile.allGames) → $($new.profile.allGames)），請重新抓一次。" }
  if (-not @($new.heroes | Where-Object { $null -ne $_.allRankGames }).Count) { Stop-Update '沒有抓到排位資料，請重新整理頁面再抓一次。' }
  if ([string]$new.profile.updated -notmatch '^\d{4}-\d\d-\d\d \d\d:\d\d$') { Stop-Update '資料沒有正確的時間，請重新抓一次。' }
  if ([string]::CompareOrdinal($new.profile.updated, $old.profile.updated) -lt 0) { Stop-Update "這份資料（$($new.profile.updated)）比網站上的（$($old.profile.updated)）還舊。" }
  if ((Test-Detail $old) -and -not (Test-Detail $new)) { Stop-Update '這份資料沒有輸出、承傷等細節，應該是用到舊版書籤。請換成新版書籤再抓一次。' }

  # 同一季裡，本季場次會和總場次一起增加。沒有跟上就是換季歸零了
  $oldS = Get-Number $old.profile.seasonGames; $newS = Get-Number $new.profile.seasonGames
  $played = (Get-Number $new.profile.allGames) - (Get-Number $old.profile.allGames)
  if ($newS -lt $oldS -or ($oldS -gt 0 -and $newS -le $played)) { Save-Season $old $new $oldS $newS }

  Write-Host '英雄戰績檢查通過。' -ForegroundColor Green
  Write-Host "本季場次：$($old.profile.seasonGames) → $($new.profile.seasonGames)"
  Write-Host "本季勝率：$($old.profile.seasonWr) → $($new.profile.seasonWr)"
  $before = @{}
  foreach ($h in $old.heroes) { $before[[string]$h.hid] = $h }
  $top = $null; $topDiff = -1
  foreach ($h in $new.heroes) {
    $p = $before[[string]$h.hid]
    if (-not $p -or $p.seasonGames -eq $h.seasonGames -or $null -eq $p.seasonWr -or $null -eq $h.seasonWr) { continue }
    $diff = [Math]::Abs($h.seasonWr - $p.seasonWr)
    if ($diff -gt $topDiff) { $top = $h; $topDiff = $diff }
  }
  if ($top) { Write-Host "變化最大：$($top.name)，本季勝率 $($before[[string]$top.hid].seasonWr)% → $($top.seasonWr)%" }
  if (-not (Test-Detail $new)) { Write-Host '提醒：這份資料沒有輸出、承傷等細節，換成新版書籤才抓得到。' -ForegroundColor Yellow }
  return [string]$new.profile.updated
}

# ---------- 歷史戰績 matches.json ----------
# 網站只留最近約 50 場，這個檔案是唯一一份紀錄，所以舊場次一場都不能少
function Test-Matches {
  try {
    $text = Read-Text 'matches.json'
    $new = $text | ConvertFrom-Json -ErrorAction Stop
  } catch { Stop-Update 'matches.json 不是有效的檔案。請先不要再併入，找 Claude 處理。' }
  if ($new.player -cne $Me) { Stop-Update "matches.json 是「$($new.player)」的紀錄，不是「$Me」的。請找 Claude 處理。" }
  $list = @($new.matches | Where-Object { $_ })
  if (-not $list.Count) { Stop-Update 'matches.json 裡沒有任何場次。請找 Claude 處理，先不要再按書籤。' }

  # 直接從文字找出所有欄位名稱，場次很多時才不會太慢。player 只能出現在最外層一次
  $extra = @{}; $ids = @{}; $latest = ''; $players = 0
  $known = New-Object 'Collections.Generic.HashSet[string]' (, [string[]]($MatchKeys + $MeKeys))
  foreach ($t in [regex]::Matches($text, '"((?:[^"\\]|\\.)*)"(\s*:)?')) {
    if (-not $t.Groups[2].Success) { continue }
    $p = $t.Groups[1].Value
    if (-not $known.Contains($p)) { $extra[$p] = 1 }
    if ($p -ceq 'player' -and ++$players -gt 1) { $extra[$p] = 1 }
  }
  foreach ($m in $list) {
    if (-not $m.id -or [string]$m.time -notmatch '^\d{4}-\d\d-\d\d \d\d:\d\d') { Stop-Update 'matches.json 有場次缺少編號或時間，請找 Claude 處理。' }
    if ($ids.ContainsKey([string]$m.id)) { Stop-Update "matches.json 有重複的場次（$($m.time)），請找 Claude 處理。" }
    $ids[[string]$m.id] = 1
    if ([string]::CompareOrdinal([string]$m.time, $latest) -gt 0) { $latest = [string]$m.time }
  }
  if ($extra.Count) { Stop-Update "歷史戰績裡有不該公開的欄位：$(@($extra.Keys) -join '、')。請找 Claude 處理。" }
  if ($text -match $Private) { Stop-Update "歷史戰績裡有不該公開的內容：$($Matches[0])。請找 Claude 處理。" }

  $before = 0
  if (Test-Tracked 'matches.json') {
    $old = (git show HEAD:matches.json) -join "`n" | ConvertFrom-Json
    $before = @($old.matches).Count
    $lost = @($old.matches | Where-Object { -not $ids.ContainsKey([string]$_.id) })
    if ($lost.Count) { Stop-Update "歷史戰績少了 $($lost.Count) 場以前的紀錄（例如 $($lost[0].time)）。請先不要再按書籤，找 Claude 救回來。" }
  }
  Write-Host '歷史戰績檢查通過。' -ForegroundColor Green
  Write-Host "歷史戰績：$before 場 → $($list.Count) 場，最新一場 $($latest.Substring(0, 16))"
  return $latest
}

# ---------- 看哪個檔案有變 ----------
if (-not (Test-Path -LiteralPath 'data.json')) { Stop-Update '資料夾裡沒有 data.json。' }
if ((Test-Tracked 'matches.json') -and -not (Test-Path -LiteralPath 'matches.json')) { Stop-Update '資料夾裡的 matches.json 不見了。這是唯一一份歷史戰績，請找 Claude 救回來。' }
$files = @('data.json', 'matches.json' | Where-Object { Test-Changed $_ })
if (-not $files.Count) {
  # 上次存好但沒傳成功的，這次補傳
  if ([int](git rev-list --count origin/main..HEAD) -gt 0) { Write-Host '補上傳上次沒傳成功的資料…'; Send-Commits; exit 0 }
  Stop-Update '兩種戰績都和網站上的一樣。請先按書籤，把英雄戰績存成 data.json，或把歷史戰績併入 matches.json。'
}

# 兩個都檢查完才上傳；任何一個有問題，就都不上傳
$times = @()
if ($files -contains 'data.json') { $times += Test-Data }
if ($files -contains 'matches.json') { $times += Test-Matches }
$title = if ($files -contains 'data.json') { '更新戰績' } else { '更新歷史戰績' }

# ---------- 上傳 ----------
if ($script:season) { Write-Season; $files += "seasons/$($script:season.File)", 'seasons/index.json' }
git -c core.safecrlf=false add -- $files
git -c core.safecrlf=false commit --quiet -m "$title $($times[0].Substring(0, 10))" -- $files
if ($LASTEXITCODE -ne 0) { Stop-Update '無法儲存這次更新，請找 Claude 處理。' }
Send-Commits
exit 0
