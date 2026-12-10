# SimTrust 파일럿 6장 (SimTrust-폼B-v2-파일럿-실행안내.md 6-1~6-6)을 명령 한 줄로 돌린다.
#   1단계: powershell -ExecutionPolicy Bypass -File "C:\Users\kangs\오픈소스\자료함\설문\파일럿_6장.ps1" -Step 1
#          압축 풀기(6-1) -> count(6-2) -> count --detail(6-3) -> make(6-4). 끝나면 김승하에게 보낼 시트 경로가 찍힌다
#   2단계: 김승하가 돌려준 _채움 시트와 코드북 CSV를 C:\Users\kangs\Downloads\파일럿코딩 에 넣고 -Step 2
#          import(6-5) -> params(6-5) -> 김민우에게 카톡으로 보낼 블록(6-6, 파일로는 안 남긴다)
# 이 파일은 저장소에 올리지 않는다(내 PC 경로가 들어 있다). 응답 원문은 이 창에만 뜬다.
# Claude에게는 각 단계 맨 끝 "Claude에게 보낼 줄"만 준다(안내서 6-6 마지막 항목, 사전등록 98행).
param(
    [Parameter(Mandatory = $true)][ValidateSet("1", "2")][string]$Step,
    [string]$Zip = "C:\Users\kangs\Downloads\[파일럿] 공모전·대회·인턴·취업 공고 서비스 사용 경험 설문.csv.zip",
    [string]$Unzip = "C:\Users\kangs\Downloads\파일럿응답",
    [string]$Out = "C:\Users\kangs\Downloads\파일럿코딩",
    [string]$Code = "C:\Users\kangs\오픈소스\simtrust-pilot",
    [string]$Repo = "C:\Users\kangs\오픈소스\simtrust",
    [string]$Commit = "dd0754e",
    [string]$AcceptFewM = "",     # 1단계: M이 3 미만인데 김민우와 "있는 인원으로 넘기기"로 정했을 때 그 사유(안내서 6-2)
    [string]$Sheet = "",          # 2단계: 비우면 $Out에서 이름에 _채움이 든 CSV 1개(여러 개면 멈춘다)
    [string]$Codebook = "",       # 2단계: 비우면 $Out에서 sheet_·human_codes_·_채움이 아닌 CSV 1개
    [string]$AcceptLowKappa = "", # 2단계: kappa 0.6 미만일 때 김민우와 정한 사유(안내서 6-5)
    [switch]$TestNoGit            # 시험용: git 폴더가 아닌 코드 폴더로 돌린다. 실제 파일럿에는 쓰지 않는다
)

# 검사 줄에서 예외가 나면 그 검사를 건너뛰지 말고 멈춘다. git·python을 부르는 함수 안에서만 Continue로 둔다
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$env:PYTHONIOENCODING = "utf-8"
$Map = "링커리어=linkareer,에브리커리어(캠퍼스픽)=campuspick"   # 안내서 6-2: count·make·params에 꼭 넣는다

# [멈춤] 줄에는 집계 숫자가 들어갈 수 있다. 3~5명이면 한 사람 답에 가까워서 Claude에게는 말로만 전한다(안내서 190행)
function Stop-Here([string]$msg, [string]$tell = "Claude에게는 숫자를 빼고 어느 검사에서 멈췄는지만 말로 전한다") {
    Write-Host ""
    Write-Host "[멈춤] $msg" -ForegroundColor Red
    Write-Host "  ($tell)" -ForegroundColor DarkGray
    exit 1
}

# 상대경로는 지금 PowerShell 폴더 기준 절대경로로 바꾼다. 응답이 들어가는 폴더는 오픈소스 폴더 밖이어야 한다(안내서 6-1 5번)
function Full([string]$p) { $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($p).TrimEnd('\') }
$Zip = Full $Zip; $Unzip = Full $Unzip; $Out = Full $Out; $Code = Full $Code; $Repo = Full $Repo
$Forbidden = "C:\Users\kangs\오픈소스"
foreach ($pp in $Unzip, $Out) {
    if ($pp -ieq $Forbidden -or $pp.StartsWith("$Forbidden\", [StringComparison]::OrdinalIgnoreCase)) {
        Stop-Here "응답이 들어가는 폴더를 오픈소스 폴더 안에 둘 수 없다: $pp"
    }
}
$State = Join-Path $Out "pilot_state.json"   # 1단계 숫자를 2단계 확인에 쓴다

# 파이썬 찾기 (안내서 6-2: python이 안 잡히면 py)
$Py = $null
foreach ($cand in "python", "py") { if (Get-Command $cand -ErrorAction SilentlyContinue) { $Py = $cand; break } }
if (-not $Py) { Stop-Here "python도 py도 없다" }

# dd0754e 폴더 준비 (안내서 6-2). 폴더가 없으면 worktree를 만든다. 확인한 커밋을 돌려준다
function Use-Code {
    $ErrorActionPreference = "Continue"   # git이 stderr에 쓰는 안내 줄 때문에 멈추지 않게
    if (-not (Test-Path -LiteralPath $Code)) {
        Write-Host "폴더 만들기: git worktree add $Code $Commit"
        git -C $Repo worktree add $Code $Commit | Out-Host
        if ($LASTEXITCODE -ne 0) { Stop-Here "worktree를 못 만들었다. 위 git 메시지를 본다(커밋이 없다고 하면 먼저 git -C `"$Repo`" fetch origin)" }
    }
    if (-not (Test-Path -LiteralPath (Join-Path $Code ".git"))) {
        if ($TestNoGit) { Write-Host "(시험용: 커밋 확인 안 함)" -ForegroundColor Yellow; return "확인 안 함(시험)" }
        Stop-Here "$Code 가 git 폴더가 아니라 커밋을 확인할 수 없다"
    }
    $head = "$(git -C $Code rev-parse HEAD)".Trim()
    if ($LASTEXITCODE -ne 0 -or -not $head.StartsWith($Commit)) { Stop-Here "$Code 폴더가 $Commit 이 아니라 '$head' 다" }
    # .gitignore에 __pycache__/·private/가 있어서 추적 안 되는 파일이 뜨면 끼어든 파일이다(scripts/ 안 .py는 표준 모듈을 가릴 수 있다)
    $dirty = @(git -C $Code status --porcelain)
    if ($LASTEXITCODE -ne 0) { Stop-Here "git status가 실패했다. $Code 폴더를 확인한다" }
    if ($dirty.Count -gt 0) { Stop-Here "$Code 안에서 고친 파일이 있어서 $Commit 그대로가 아니다: $($dirty -join ', ')" }
    return $head
}

# form_to_sheet.py를 돌리고 출력을 화면에 보여준 뒤 줄 배열로 돌려준다. 오류면 멈춘다
function Run-Py([string[]]$a, [string]$hint = "") {
    $ErrorActionPreference = "Continue"   # python의 [입력 오류]는 stderr로 나온다. 종료코드로 판단한다
    Push-Location -LiteralPath $Code
    try { $o = @(& $Py scripts/form_to_sheet.py @a); $rc = $LASTEXITCODE } finally { Pop-Location }
    $o | ForEach-Object { Write-Host $_ }
    if ($rc -ne 0) { Stop-Here "form_to_sheet.py가 오류로 끝났다(종료코드 $rc). 위 [오류]·[입력 오류] 줄을 안내서의 그 단계 설명과 맞춰 본다. $hint" "Claude에게는 위 [오류]·[입력 오류] 줄만 가져온다. 오류 문구에는 응답 원문이 안 찍힌다(안내서 6-5)" }
    return , $o
}

function Get-One([string[]]$lines, [string]$pattern, [string]$what) {
    $m = [regex]::Match(($lines -join "`n"), $pattern)
    if (-not $m.Success) { Stop-Here "출력에서 '$what' 줄을 못 찾았다" }
    return $m.Groups[1].Value
}

if ($Step -eq "1") {
    # 6-1: 응답 받기 끄기와 CSV 내려받기는 브라우저에서 먼저 한다
    if (-not (Test-Path -LiteralPath $Zip)) { Stop-Here "zip이 없다: $Zip (이름이 다르면 -Zip `"zip 경로`"를 붙여 다시 돌린다)" }
    if (-not ([IO.Path]::GetFileName($Zip)).StartsWith("[파일럿]")) { Stop-Here "zip 이름이 [파일럿]으로 시작하지 않는다. 본 폼 CSV일 수 있다" }
    $zips = @(Get-ChildItem -LiteralPath ([IO.Path]::GetDirectoryName($Zip)) -File -Filter *.zip | Where-Object { $_.Name.StartsWith("[파일럿]") })
    if ($zips.Count -gt 1) { Stop-Here "zip 폴더에 [파일럿] zip이 $($zips.Count)개다. 다시 내려받으면 브라우저가 이름에 (1)을 붙인다. 지금 쓸 zip 하나만 남기고 나머지는 지운 뒤, 남긴 zip 이름이 기본값과 다르면 -Zip `"남긴 zip 경로`"를 붙여 다시 돌린다" }

    # 실행마다 새 폴더에 푼다. 예전 CSV가 남아 있어도 섞이지 않고, 풀기가 실패하면 바로 멈춘다
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $runDir = Join-Path $Unzip (Get-Date -Format "yyyyMMdd-HHmmss")
    try {
        [IO.Directory]::CreateDirectory($runDir) | Out-Null
        [IO.Compression.ZipFile]::ExtractToDirectory($Zip, $runDir, [Text.Encoding]::UTF8)
    } catch { Stop-Here "압축을 못 풀었다: $($_.Exception.Message)" }
    $found = @(Get-ChildItem -LiteralPath $runDir -Recurse -File -Filter *.csv)
    if ($found.Count -ne 1) { Stop-Here "zip 안 CSV가 $($found.Count)개다. 1개여야 한다: $runDir" }
    if (-not $found[0].Name.StartsWith("[파일럿]")) { Stop-Here "CSV 이름이 [파일럿]으로 시작하지 않는다: $($found[0].Name) (안내서 6-1 4번)" }
    $csv = $found[0].FullName
    $head = Use-Code

    Write-Host "`n== 6-2 응답 수 (count) ==" -ForegroundColor Cyan
    $cnt = Run-Py @("count", "--responses", $csv, "--service-map", $Map)
    $N = [int](Get-One $cnt "\[응답 수\] 응답 CSV (\d+)줄" "[응답 수]")
    $M = [int](Get-One $cnt "시트에 넣을 응답자 (\d+)명" "[응답 수]")
    if ($N -gt 10) { Stop-Here "응답 CSV가 ${N}줄이다. 10을 넘으면 본 응답 CSV다. 이 CSV로는 더 돌리지 않는다(안내서 6-2)" }
    if ($M -lt 3) {
        if (-not $AcceptFewM) { Stop-Here "시트에 넣을 응답자가 ${M}명이다. 3명 미만이면 김민우와 먼저 정한다(안내서 6-2 마지막 항목). 있는 인원으로 넘기기로 정했으면 -AcceptFewM `"사유`"를 붙여 다시 돌린다" }
        Write-Host "(응답자 ${M}명으로 넘긴다. 김민우와 정한 사유: $AcceptFewM)" -ForegroundColor Yellow
    }

    Write-Host "`n== 6-3 안 써본 비율 (count --detail) ==" -ForegroundColor Cyan
    $det = Run-Py @("count", "--detail", "--responses", $csv, "--service-map", $Map)
    $nouse = [regex]::Matches(($det -join "`n"), "(?m)^\s+F\d 4-3: .*?안 써봤다 (\d+)")
    if ($nouse.Count -ne 4) { Stop-Here "F1~F4 4-3 줄이 4개가 아니라 $($nouse.Count)개다" }
    $A = 0; foreach ($x in $nouse) { $A += [int]$x.Groups[1].Value }   # 안내서 6-5: params의 '안 써본 칸 A개'와 같아야 한다
    $rate = Get-One $det "안 써본 비율: (\S+) \(" "안 써본 비율"
    $rough = Get-One $det "공통 이유 비율 \(참고용 대략값\): (\S+) =" "공통 이유 비율 (참고용 대략값)"

    Write-Host "`n== 6-4 정리 시트 (make) ==" -ForegroundColor Cyan
    New-Item -ItemType Directory -Force -Path $Out | Out-Null
    # 응답이 지난번 1단계와 똑같으면 시트를 새로 만들지 않는다. 새로 만들면 이름(시각)이 바뀌어 김승하가 돌려준 시트가 2단계에서 막힌다
    $hash = (Get-FileHash -LiteralPath $csv -Algorithm SHA256).Hash
    $prev = if (Test-Path -LiteralPath $State) { Get-Content -LiteralPath $State -Raw -Encoding UTF8 | ConvertFrom-Json } else { $null }
    if ($prev -and $prev.csv_sha256 -eq $hash -and $prev.sheet -and (Test-Path -LiteralPath $prev.sheet)) {
        $K = [int]$prev.K; $sheetOut = $prev.sheet
        Write-Host "  응답이 지난번 1단계와 같아서 시트를 새로 만들지 않는다: $sheetOut"
    } else {
        # PowerShell 변수는 대소문자를 안 가린다($k와 $K가 같은 변수). 출력 변수는 이름을 따로 둔다
        $mk = Run-Py @("make", "--responses", $csv, "--service-map", $Map, "--out", $Out)
        $K = [int](Get-One $mk "정리 시트 (\d+)줄" "정리 시트")
        $sheetOut = Get-One $mk "출력: (.+?\.csv)" "출력"
    }

    # 6-6 마감 대비(코드가 11/16 23:59까지 안 올 때 넘길 값). None이면 common을 뺀다
    $fallback = if ($rough -eq "None") { "p_nouse=$rate" } else { "p_nouse=$rate,common=$rough" }
    [ordered]@{
        step1_at = (Get-Date -Format "yyyy-MM-ddTHH:mm:ss"); commit = $head; csv = $csv; csv_sha256 = $hash; unzip = $Unzip; zip = $Zip
        N = $N; M = $M; few_m_reason = $AcceptFewM; K = $K; A = $A; nouse_rate = $rate; common_rough = $rough
        sheet = $sheetOut; fallback_pilot = $fallback
    } | ConvertTo-Json | Set-Content -LiteralPath $State -Encoding UTF8

    Write-Host "`n================ 1단계 끝 ================" -ForegroundColor Green
    Write-Host "김승하에게 보낼 파일(이것 하나만): $sheetOut"
    Write-Host "  같이 전할 것은 안내서 6-4 '김승하에게 같이 전할 것'. CSV·zip은 아무에게도 안 보낸다"
    Write-Host "  돌려받을 것: 파일 이름 끝에 _채움을 붙인 시트 + 코딩에 쓴 코드북 CSV -> $Out 에 넣고 -Step 2"
    Write-Host "코드가 11/16(월) 23:59까지 안 오면 김민우에게 넘길 줄: --pilot `"$fallback`" (대략값이라 한계로 적는다, 안내서 6-6)"
    Write-Host "돌릴 때마다 $Unzip 아래에 CSV 사본이 하나씩 생긴다. 6-7 정리 때 이 폴더째 지운다"
    Write-Host ""
    $tag = if ($TestNoGit) { " (시험, 커밋 미확인)" } else { "" }
    Write-Host "Claude에게 보낼 줄: 1단계 통과$tag" -ForegroundColor Green
    exit 0
}

if ($Step -eq "2") {
    # 1단계 기록과 같은 CSV·커밋으로 돈다
    if (-not (Test-Path -LiteralPath $State)) { Stop-Here "1단계 기록이 없다: $State (1단계부터 돌린다)" }
    $s = Get-Content -LiteralPath $State -Raw -Encoding UTF8 | ConvertFrom-Json
    # 빈 칸이 있으면 아래 검사가 빈 문자열로 통과해 버린다(.NET은 $null을 ""로 받는다). 먼저 다 있는지 본다
    foreach ($f in "commit", "csv", "csv_sha256", "unzip", "zip", "sheet", "N", "M", "K", "A", "nouse_rate") {
        if ($null -eq $s.$f -or "$($s.$f)" -eq "") { Stop-Here "1단계 기록($State)에 $f 칸이 없다. 1단계부터 다시 돌린다" }
    }
    $csv = $s.csv
    if (-not (Test-Path -LiteralPath $csv)) { Stop-Here "1단계 때 쓴 CSV가 없다: $csv (1단계부터 다시 돌린다)" }
    if (-not ([IO.Path]::GetFileName($csv)).StartsWith("[파일럿]") -or -not $csv.StartsWith("$($s.unzip)\")) { Stop-Here "1단계 기록의 CSV가 1단계에서 푼 [파일럿] CSV가 아니다: $csv (1단계부터 다시 돌린다)" }
    $head = Use-Code
    if ($head -ne $s.commit) { Stop-Here "1단계 커밋($($s.commit))과 지금 폴더 커밋($head)이 다르다" }

    # 김승하가 돌려준 _채움 시트와 코드북 CSV 고르기 (안내서 6-5 첫 문단)
    # 맥에서 온 파일은 이름이 NFD라 그대로 비교하면 안 걸린다. 이름은 NFC로 바꿔서 본다
    $csvs = @(Get-ChildItem -LiteralPath $Out -File -Filter *.csv)
    $isFilled = { param($f) $f.Name.Normalize() -like "*_채움*" }
    if ($Sheet) { $Sheet = Full $Sheet } else {
        $c = @($csvs | Where-Object { & $isFilled $_ })
        if ($c.Count -ne 1) { Stop-Here "$Out 에 이름에 _채움이 든 시트가 $($c.Count)개다. 김승하가 돌려준 시트 하나만 두거나 -Sheet `"경로`"를 붙인다" }
        $Sheet = $c[0].FullName
    }
    # 이번 1단계에서 만든 시트에 코드를 붙인 것이어야 한다. 1단계를 다시 돌린 뒤 옛 _채움 시트를 넣으면 숫자가 맞아도 다른 응답의 코드다
    $base = [IO.Path]::GetFileNameWithoutExtension($s.sheet).Normalize()
    if (-not ([IO.Path]::GetFileName($Sheet)).Normalize().StartsWith($base)) { Stop-Here "시트 이름이 이번 1단계 시트($base)로 시작하지 않는다: $([IO.Path]::GetFileName($Sheet)). 응답이 바뀌어 1단계 시트가 새로 생긴 거면 새 시트를 김승하에게 다시 보낸다. 김승하가 이름 앞부분을 바꾼 거면 보낸 이름 끝에 _채움만 붙여 다시 달라고 한다. 이름을 직접 바꾸지 않는다" }
    if ($Codebook) { $Codebook = Full $Codebook } else {
        $c = @($csvs | Where-Object { $nm = $_.Name.Normalize(); -not ($nm.StartsWith("sheet_") -or $nm.StartsWith("human_codes_") -or ($nm -like "*_채움*")) })
        if ($c.Count -ne 1) { Stop-Here "코드북 CSV를 못 골랐다(후보 $($c.Count)개: $(($c | ForEach-Object Name) -join ', ')). 김승하가 같이 돌려준 코드북 하나만 두거나 -Codebook `"경로`"를 붙인다" }
        $Codebook = $c[0].FullName
    }
    if ($Sheet.StartsWith("$Forbidden\", [StringComparison]::OrdinalIgnoreCase)) { Stop-Here "응답이 든 시트를 오픈소스 폴더 안에 두면 안 된다: $Sheet" }
    Write-Host "시트: $Sheet"
    Write-Host "코드북: $Codebook"

    Write-Host "`n== 6-5 가져오기 (import) ==" -ForegroundColor Cyan
    $ia = @("import", "--sheet", $Sheet, "--codebook", $Codebook, "--out", $Out)
    if ($AcceptLowKappa) { $ia += @("--accept-low-kappa", $AcceptLowKappa) }
    $imp = Run-Py $ia "빈칸·쉼표·utf-8 오류면 김승하에게 돌려보내고, kappa가 0.6에 못 미친다고 나오면 김민우와 정한 뒤 -AcceptLowKappa `"사유`"를 붙여 다시 돌린다(안내서 6-5 '멈췄을 때')."
    $K2 = [int](Get-One $imp "\[가져오기\] 시트 (\d+)줄" "[가져오기]")
    if ($K2 -ne [int]$s.K) { Stop-Here "가져온 시트가 ${K2}줄인데 1단계 정리 시트는 $($s.K)줄이다. 줄이 지워졌거나 다른 시트다. 김승하에게 확인한다(안내서 6-5)" }
    $kappaLine = Get-One $imp "(두 정리 담당 일치율 [^\n]+)" "일치율"
    $human = Get-One $imp "출력: (.+?\.csv)" "출력"

    Write-Host "`n== 6-5 파일럿 값 (params) ==" -ForegroundColor Cyan
    $par = Run-Py @("params", "--responses", $csv, "--human", $human, "--codebook", $Codebook, "--service-map", $Map)
    $A2 = [int](Get-One $par "안 써본 칸 (\d+)개" "[파일럿 값]")
    if ($A2 -ne [int]$s.A) { Stop-Here "params의 안 써본 칸이 ${A2}개인데 6-3의 '안 써봤다' 합은 $($s.A)개다. 시트 줄이 빠졌거나 다른 시트다(안내서 6-5)" }
    $rate2 = Get-One $par '안 써본 비율 \(4-3 "안 써봤다"만\): (\S+)' "안 써본 비율"
    if ($rate2 -ne $s.nouse_rate) { Stop-Here "params의 안 써본 비율 $rate2 가 6-3의 $($s.nouse_rate)와 다르다. --service-map이나 CSV가 다르다(안내서 6-5)" }
    $excl = Get-One $par "제외 코드: (\d+)개" "제외 코드"
    $pilot = Get-One $par '--pilot "([^"]+)"' "--pilot"

    # 6-6 김민우에게 넘길 것. 파일로 남기지 않고 카톡에 붙일 블록만 찍는다. __ 칸은 강선우가 채운다
    $lines = @(
        "[SimTrust 파일럿 값]",
        "--pilot `"$pilot`"",
        "- 돌린 커밋: $head",
        "- 코드 붙인 사람: __명 (혼자 붙였으면 kappa 1.0은 두 사람이 맞춘 값이 아니다)",
        "- $kappaLine",
        "- 제외 코드: ${excl}개 (params가 판정 계산기처럼 이미 뺐다)"
    )
    if ($s.few_m_reason) { $lines += "- 응답자 $($s.M)명(3명 미만)으로 넘긴 사유: $($s.few_m_reason). 인원은 결과 보고서 한계로 적는다" }
    if ($AcceptLowKappa) { $lines += "- kappa 0.6 미만인데 그대로 쓴 사유: $AcceptLowKappa" }
    $lines += "- 사본 검사: Apps Script 로그 '검사 통과'. 응답자 화면 대조(11/12)는 문항·페이지 23개·설명·보기가 같고, 화면 맨 위 제목만 '[파일럿] '로 보였다(본 폼은 전체 제목). 사전등록 변경 기록 11/12에 한계로 적음"

    Write-Host "`n================ 2단계 끝 ================" -ForegroundColor Green
    Write-Host "김민우에게 카톡으로 보낼 것 (아래 블록을 복사해서 __ 칸을 채운다):" -ForegroundColor Green
    $lines | ForEach-Object { Write-Host "  $_" }
    Write-Host "값을 넘긴 뒤 6-7 정리: $($s.unzip) 폴더, $Out 폴더, $($s.zip) 을 지우고 휴지통을 비운다. 코드 폴더는 git -C `"$Repo`" worktree remove `"$Code`""
    Write-Host ""
    $tag = if ($TestNoGit) { " (시험, 커밋 미확인)" } else { "" }
    Write-Host "Claude에게 보낼 줄: --pilot `"$pilot`"$tag" -ForegroundColor Green
    exit 0
}
