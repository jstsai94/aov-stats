# 更新網站：檢查 data.json，沒問題才上傳到 GitHub。由「更新網站.bat」呼叫。
# 只會 commit data.json，其他檔案的修改不會被帶上去。
param([string]$Site = 'https://jstsai94.github.io/aov-stats/', [int]$WaitSeconds = 120)

[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$ErrorActionPreference = 'Continue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)

$Me = '有錢有閒.'
# 允許公開的欄位。出現其他欄位就不上傳，避免私人資料外流
$ProfileKeys = 'name currRank maxRank allGames allWr allRankGames allRankWr seasonGames seasonWr seasonRankGames seasonRankWr updated' -split ' '
$HeroKeys = 'name hid allGames allWr allRankGames allRankWr seasonGames seasonWr seasonRankGames seasonRankWr kda gpm score rankKda rankGpm rankScore detail' -split ' '
$DetailKeys = 'mode g wr kda avg dmg taken gpm score min medals' -split ' '

function Stop-Update([string]$why) {
  Write-Host ''
  Write-Host "沒有上傳：$why" -ForegroundColor Yellow
  exit 1
}
function Get-Number($s) { [int](([string]$s) -replace '[^\d]', '') }
function Test-Detail($d) { [bool](@($d.heroes | Where-Object { $_.detail }).Count) }

# 上傳後等網站換成新資料
function Wait-Site([string]$updated) {
  if ($WaitSeconds -le 0) { return }
  Write-Host '已上傳，等網站更新（通常一分鐘左右）…'
  $end = (Get-Date).AddSeconds($WaitSeconds)
  while ((Get-Date) -lt $end) {
    try {
      $wc = New-Object Net.WebClient
      $wc.Encoding = [Text.Encoding]::UTF8
      $live = $wc.DownloadString($Site + 'data.json?t=' + (Get-Date).Ticks) | ConvertFrom-Json
      if ($live.profile.updated -eq $updated) { Write-Host "網站已更新：$Site" -ForegroundColor Green; return }
    } catch {}
    Start-Sleep -Seconds 5
  }
  Write-Host "已上傳成功，但網站還沒換成新資料。過幾分鐘再打開看看：$Site" -ForegroundColor Yellow
}
function Send-Commits([string]$updated) {
  git push --quiet origin main
  if ($LASTEXITCODE -ne 0) { Stop-Update '上傳到 GitHub 失敗。請確認網路正常，再點兩下重試；資料已經存好，不會遺失。' }
  Wait-Site $updated
}

Write-Host '檢查戰績資料…'
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Stop-Update '這台電腦找不到 Git。' }
if ((git rev-parse --abbrev-ref HEAD) -ne 'main') { Stop-Update '專案不在 main 分支，請找 Claude 處理。' }
git fetch --quiet origin main
if ($LASTEXITCODE -ne 0) { Stop-Update '連不上 GitHub。請確認網路正常，再試一次。' }
if ([int](git rev-list --count HEAD..origin/main) -gt 0) { Stop-Update 'GitHub 上有這台電腦沒有的修改，請找 Claude 處理。' }

# ---------- 讀取與檢查 ----------
if (-not (Test-Path -LiteralPath 'data.json')) { Stop-Update '資料夾裡沒有 data.json。' }
try {
  $text = [IO.File]::ReadAllText((Join-Path (Get-Location) 'data.json'), [Text.Encoding]::UTF8)
  $new = $text | ConvertFrom-Json -ErrorAction Stop
} catch { Stop-Update 'data.json 不是有效的檔案，請重新按書籤存一次。' }
$old = (git show HEAD:data.json) -join "`n" | ConvertFrom-Json

if (-not $new.profile -or -not $new.heroes) { Stop-Update 'data.json 缺少玩家或英雄資料，請重新按書籤存一次。' }
if ($new.profile.name -cne $Me) { Stop-Update "這是「$($new.profile.name)」的資料，不是「$Me」的。請到自己的玩家資訊頁重新抓。" }

git -c core.safecrlf=false diff --quiet HEAD -- data.json
if ($LASTEXITCODE -eq 0) {
  # 上次存好但沒傳成功的，這次補傳
  if ([int](git rev-list --count origin/main..HEAD) -gt 0) { Write-Host '補上傳上次沒傳成功的資料…'; Send-Commits $new.profile.updated; exit 0 }
  Stop-Update '戰績和網站上的一樣。請先按書籤，把 data.json 存到這個資料夾覆蓋舊檔。'
}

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
if ($text -match '(?i)\bUID\b|Acnt|信譽|簽名|登入時間') { Stop-Update "資料裡有不該公開的內容：$($Matches[0])。請找 Claude 處理。" }

$n = @($new.heroes).Count; $o = @($old.heroes).Count
if ($n -lt $o) { Stop-Update "只抓到 $n 隻英雄，上次有 $o 隻。請重新整理頁面再抓一次。" }
if ((Get-Number $new.profile.allGames) -lt (Get-Number $old.profile.allGames)) { Stop-Update "總場次比上次少（$($old.profile.allGames) → $($new.profile.allGames)），請重新抓一次。" }
if (-not @($new.heroes | Where-Object { $null -ne $_.allRankGames }).Count) { Stop-Update '沒有抓到排位資料，請重新整理頁面再抓一次。' }
if ([string]$new.profile.updated -notmatch '^\d{4}-\d\d-\d\d \d\d:\d\d$') { Stop-Update '資料沒有正確的時間，請重新抓一次。' }
if ([string]::CompareOrdinal($new.profile.updated, $old.profile.updated) -lt 0) { Stop-Update "這份資料（$($new.profile.updated)）比網站上的（$($old.profile.updated)）還舊。" }
if ((Test-Detail $old) -and -not (Test-Detail $new)) { Stop-Update '這份資料沒有輸出、承傷等細節，應該是用到舊版書籤。請換成新版書籤再抓一次。' }

# ---------- 摘要 ----------
Write-Host '檢查通過。' -ForegroundColor Green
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

# ---------- 上傳 ----------
git -c core.safecrlf=false commit --quiet -m "更新戰績 $($new.profile.updated.Substring(0, 10))" -- data.json
if ($LASTEXITCODE -ne 0) { Stop-Update '無法儲存這次更新，請找 Claude 處理。' }
Send-Commits $new.profile.updated
exit 0
