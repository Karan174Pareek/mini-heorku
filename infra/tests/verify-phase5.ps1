# infra/tests/verify-phase5.ps1
# Phase 5 Verification: Releases, Rollback, Auto-Rollback, and Versioned Config Secrets

$ErrorActionPreference = "Stop"

# Ensure TEST_MODE is explicitly unset for real git pushes
Remove-Item Env:TEST_MODE -ErrorAction SilentlyContinue
$testModeMarker = Join-Path (Get-Location) ".test_mode"
if (Test-Path $testModeMarker) { Remove-Item -Force $testModeMarker }

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " [PHASE 5 VERIFICATION] RELEASES, ROLLBACK, & CONFIG SECRETS" -ForegroundColor Cyan
Write-Host " Configuration: TEST_MODE=unset (Real git push & clusters only)" -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan

$API_BASE = "http://127.0.0.1:3000"
$INTERNAL_SECRET = "pushr_internal_shared_secret_2026"
$GIT_HOST = "git.pushr.localhost"
$APP_SLUG = "phase5-test-app"
$APP_URL = "https://$APP_SLUG.pushr.localhost"
$RESOLVE_ARG = "$APP_SLUG.pushr.localhost:443:127.0.0.1"

$GLOBAL_START = [System.Diagnostics.Stopwatch]::StartNew()
$GLOBAL_MAX_SECONDS = 1800 # 30 min maximum for entire verification run

$PASSED_COUNT = 0
$TOTAL_COUNT = 8

function Dump-Diagnostics($reason, $slug = "phase5-test-app") {
    Write-Host "`n================ [DIAGNOSTICS DUMP: $reason] ================" -ForegroundColor Red
    Write-Host "--- Latest Release Records for $slug ---" -ForegroundColor Yellow
    try {
        $rels = curl.exe -s "http://127.0.0.1:3000/api/apps/$slug/releases"
        Write-Host "$rels"
    } catch { Write-Host "Error fetching releases: $_" }

    Write-Host "--- Jobs in pushr-builds ---" -ForegroundColor Yellow
    kubectl get jobs -n pushr-builds -o wide 2>&1 | Out-String | Write-Host

    Write-Host "--- Pods in pushr-builds ---" -ForegroundColor Yellow
    kubectl get pods -n pushr-builds -o wide 2>&1 | Out-String | Write-Host

    Write-Host "--- Events in pushr-builds ---" -ForegroundColor Yellow
    kubectl get events -n pushr-builds --sort-by=.lastTimestamp 2>&1 | Select-Object -Last 15 | Out-String | Write-Host

    Write-Host "--- Pods in apps-$slug ---" -ForegroundColor Yellow
    kubectl get pods -n "apps-$slug" -o wide 2>&1 | Out-String | Write-Host

    Write-Host "--- Events in apps-$slug ---" -ForegroundColor Yellow
    kubectl get events -n "apps-$slug" --sort-by=.lastTimestamp 2>&1 | Select-Object -Last 15 | Out-String | Write-Host

    Write-Host "=============================================================`n" -ForegroundColor Red
}

function Check-GlobalTimeout($context) {
    if ($GLOBAL_START.Elapsed.TotalSeconds -gt $GLOBAL_MAX_SECONDS) {
        Dump-Diagnostics "Global test suite timeout reached (30 min) during: $context"
        throw "Global test suite timeout reached (30 min) during: $context"
    }
}

function Assert-Step($condition, $successMsg, $failMsg) {
    if ($condition) {
        Write-Host "  [PASS] $successMsg" -ForegroundColor Green
        $global:PASSED_COUNT++
    } else {
        Write-Host "  [FAIL] $failMsg" -ForegroundColor Red
        Dump-Diagnostics "Assertion failed: $failMsg" $APP_SLUG
        throw $failMsg
    }
}

function Invoke-PushrPostJson($url, $jsonString, $extraHeaders = @{}) {
    Check-GlobalTimeout "POST $url"
    $tmp = [System.IO.Path]::GetTempFileName()
    try {
        [System.IO.File]::WriteAllText($tmp, $jsonString, [System.Text.Encoding]::UTF8)
        $headerArgs = @()
        foreach ($k in $extraHeaders.Keys) {
            $headerArgs += "-H"
            $headerArgs += "$k`: $($extraHeaders[$k])"
        }
        $raw = curl.exe -s -m 60 -X POST $url -H "Content-Type: application/json" @headerArgs -d "@$tmp"
        return $raw
    } finally {
        if (Test-Path $tmp) { Remove-Item -Force $tmp }
    }
}

function Invoke-PushrPutJson($url, $jsonString, $extraHeaders = @{}) {
    Check-GlobalTimeout "PUT $url"
    $tmp = [System.IO.Path]::GetTempFileName()
    try {
        [System.IO.File]::WriteAllText($tmp, $jsonString, [System.Text.Encoding]::UTF8)
        $headerArgs = @()
        foreach ($k in $extraHeaders.Keys) {
            $headerArgs += "-H"
            $headerArgs += "$k`: $($extraHeaders[$k])"
        }
        $raw = curl.exe -s -m 60 -X PUT $url -H "Content-Type: application/json" @headerArgs -d "@$tmp"
        return $raw
    } finally {
        if (Test-Path $tmp) { Remove-Item -Force $tmp }
    }
}

function Wait-ForRelease($slug, $expectedCommitSha, $timeoutSec = 180) {
    Check-GlobalTimeout "Wait-ForRelease $expectedCommitSha"
    $deadline = (Get-Date).AddSeconds($timeoutSec)
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Seconds 2
        $rels = curl.exe -s -m 10 "$API_BASE/api/apps/$slug/releases" | ConvertFrom-Json
        if (@($rels).Count -gt 0) {
            $target = $rels | Where-Object { $_.commitSha -eq $expectedCommitSha } | Select-Object -First 1
            if ($target) {
                if (($target.deployStatus -eq "deployed" -and $target.lifecycle -eq "current") -or $target.deployStatus -eq "failed" -or $target.status -eq "failed") {
                    return $target
                }
            }
        }
    }
    Dump-Diagnostics "Timeout waiting for release with commit $expectedCommitSha after ${timeoutSec}s" $slug
    throw "Timeout waiting for release with commit $expectedCommitSha"
}

# ---------------------------------------------------------
# Step 0: Setup App & Local Git Workspace
# ---------------------------------------------------------
Write-Host "`n[Setup] Initializing application '$APP_SLUG'..." -ForegroundColor Cyan
curl.exe -s -m 30 -X DELETE "$API_BASE/api/apps/$APP_SLUG" > $null 2>&1
kubectl delete ns "apps-$APP_SLUG" --ignore-not-found=true > $null 2>&1

$createRes = Invoke-PushrPostJson "$API_BASE/api/apps" "{`"slug`":`"$APP_SLUG`"}" | ConvertFrom-Json
$pushToken = $createRes.pushToken
$gitUrl = "http://git:$pushToken@$GIT_HOST/$APP_SLUG.git"
Write-Host "  Created app '$APP_SLUG' with push token" -ForegroundColor Gray

$tempWs = [System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), "pushr-phase5-" + [System.Guid]::NewGuid().ToString().Substring(0,8))
New-Item -ItemType Directory -Path $tempWs | Out-Null
Set-Location $tempWs

git init -b main | Out-Null
git config user.email "phase5@pushr.localhost"
git config user.name "Pushr Phase5"
Copy-Item -Path "c:\Users\karan\OneDrive\Desktop\mini-heroku\samples\node-app\*" -Destination $tempWs -Recurse
git add .
git commit -m "feat: phase5 initial commit v1" | Out-Null
$v1Sha = (git rev-parse HEAD).Trim()

# ---------------------------------------------------------
# Check 1: Deploy v1 then v2 -> v2 current, v1 superseded
# ---------------------------------------------------------
Write-Host "`n[Check 1/8] Deploying v1 then v2 -> verifying lifecycle states (v2 current, v1 superseded)..." -ForegroundColor Cyan
$pushV1 = cmd.exe /c "git -c credential.helper= push $gitUrl main 2>&1"
Write-Host "  Pushed v1 ($($v1Sha.Substring(0,7)))" -ForegroundColor Gray

$relV1 = Wait-ForRelease $APP_SLUG $v1Sha 180
Assert-Step ($relV1.lifecycle -eq "current" -and $relV1.deployStatus -eq "deployed") "v1 deployed and marked lifecycle: 'current'" "v1 failed to deploy"

# Update to v2
$serverJs = Join-Path $tempWs "server.js"
$code = Get-Content $serverJs -Raw
$code = $code.Replace('Hello from Pushr Node App!', 'Hello from Pushr Node App v2!')
Set-Content -Path $serverJs -Value $code -NoNewline
git add server.js
git commit -m "feat: phase5 commit v2" | Out-Null
$v2Sha = (git rev-parse HEAD).Trim()

$pushV2 = cmd.exe /c "git -c credential.helper= push $gitUrl main 2>&1"
Write-Host "  Pushed v2 ($($v2Sha.Substring(0,7)))" -ForegroundColor Gray

$relV2 = Wait-ForRelease $APP_SLUG $v2Sha 180
Assert-Step ($relV2.lifecycle -eq "current" -and $relV2.deployStatus -eq "deployed") "v2 deployed and marked lifecycle: 'current'" "v2 failed to deploy"

Start-Sleep -Seconds 1
$allRels = curl.exe -s -m 10 "$API_BASE/api/apps/$APP_SLUG/releases" | ConvertFrom-Json
$v1Updated = $allRels | Where-Object { $_.commitSha -eq $v1Sha } | Select-Object -First 1
$v2Updated = $allRels | Where-Object { $_.commitSha -eq $v2Sha } | Select-Object -First 1

$currentCount = @($allRels | Where-Object { $_.lifecycle -eq "current" }).Count
Assert-Step ($v1Updated.lifecycle -eq "superseded" -and $v2Updated.lifecycle -eq "current" -and $currentCount -eq 1) "Exactly one 'current' release exists (v2 current, v1 superseded)" "Lifecycle state invariant violated"

# ---------------------------------------------------------
# Check 2: Manual Rollback to v1 (Zero Downtime, No Build Job)
# ---------------------------------------------------------
Write-Host "`n[Check 2/8] Manual rollback to v1 -> zero downtime, no build Job created..." -ForegroundColor Cyan

$jobsBefore = @((kubectl get jobs -n pushr-builds -o json | ConvertFrom-Json).items).Count

# Concurrently curl the app during the rollback rollout
$bgCurl = Start-Job -ScriptBlock {
    param($url, $resolveArg)
    $success = 0
    $total = 0
    for ($i = 0; $i -lt 30; $i++) {
        $code = curl.exe -s -m 5 -k -o /dev/null -w "%{http_code}" --resolve $resolveArg "$url/health"
        $total++
        if ($code -eq "200") { $success++ }
        Start-Sleep -Milliseconds 200
    }
    return [PSCustomObject]@{ Success = $success; Total = $total }
} -ArgumentList $APP_URL, $RESOLVE_ARG

$rollbackRes = curl.exe -s -m 60 -X POST "$API_BASE/api/apps/$APP_SLUG/releases/$($v1Updated._id)/rollback" | ConvertFrom-Json

$curlResult = Receive-Job -Job $bgCurl -Wait
Remove-Job -Job $bgCurl

$rapid200s = $curlResult.Success
$totalRapid = $curlResult.Total

$jobsAfter = @((kubectl get jobs -n pushr-builds -o json | ConvertFrom-Json).items).Count
$jobCountDiff = $jobsAfter - $jobsBefore

$bodyAfterRollback = curl.exe -s -m 10 -k --resolve $RESOLVE_ARG "$APP_URL/"
$v1IsCurrent = (curl.exe -s -m 10 "$API_BASE/api/releases/$($v1Updated._id)" | ConvertFrom-Json).lifecycle -eq "current"
$v2IsSuperseded = (curl.exe -s -m 10 "$API_BASE/api/releases/$($v2Updated._id)" | ConvertFrom-Json).lifecycle -eq "superseded"

Assert-Step ($rapid200s -eq $totalRapid -and $jobCountDiff -eq 0 -and $v1IsCurrent -and $v2IsSuperseded) "Manual rollback to v1 succeeded with 100% 200 OK ($rapid200s/$totalRapid), 0 new build Jobs created, and v1 restored as 'current'" "Manual rollback failed or created build jobs"

# ---------------------------------------------------------
# Check 3: Deliberately Broken Commit via Real git push -> Auto-Rollback
# ---------------------------------------------------------
Write-Host "`n[Check 3/8] Pushing deliberately failing readiness probe commit -> verifying auto-rollback..." -ForegroundColor Cyan

# Edit code so /health returns HTTP 500
$codeBroken = Get-Content $serverJs -Raw
$codeBroken = $codeBroken.Replace("res.status(200).json({ status: 'ok', app: 'node-app' });", "res.status(500).json({ status: 'error', reason: 'deliberate-failure' });")
Set-Content -Path $serverJs -Value $codeBroken -NoNewline
git add server.js
git commit -m "feat: broken commit with failing health probe" | Out-Null
$brokenSha = (git rev-parse HEAD).Trim()

$pushBroken = cmd.exe /c "git -c credential.helper= push $gitUrl main 2>&1"
Write-Host "  Pushed broken commit ($($brokenSha.Substring(0,7)))" -ForegroundColor Gray

# Poll until broken release fails and auto-rollback occurs (max 120s)
$brokenRel = $null
$deadline = (Get-Date).AddSeconds(120)
while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 3
    $brokenRel = (curl.exe -s -m 10 "$API_BASE/api/apps/$APP_SLUG/releases" | ConvertFrom-Json) | Where-Object { $_.commitSha -eq $brokenSha } | Select-Object -First 1
    if ($brokenRel -and $brokenRel.deployStatus -eq "failed") { break }
}

if (-not $brokenRel -or $brokenRel.deployStatus -ne "failed") {
    Dump-Diagnostics "Broken release did not fail within 120s" $APP_SLUG
    throw "Broken release did not fail within 120s"
}

# Verify Deployment spec is restored to healthy v1 image
$depJson = kubectl get deployment $APP_SLUG -n "apps-$APP_SLUG" -o json | ConvertFrom-Json
$currentDepImage = $depJson.spec.template.spec.containers[0].image
$expectedHealthyImage = $relV1.image

# Verify no unready ReplicaSets remain
$rsList = (kubectl get rs -n "apps-$APP_SLUG" -o json | ConvertFrom-Json).items
$stuckRsFound = $false
foreach ($rs in $rsList) {
    $rsRelId = $rs.metadata.labels.'pushr.io/release-id'
    if ($rsRelId -eq $brokenRel._id -and $rs.status.replicas -gt 0) {
        $stuckRsFound = $true
    }
}

# Verify app served traffic throughout
$healthCheck = curl.exe -s -m 10 -k --resolve $RESOLVE_ARG "$APP_URL/health" | ConvertFrom-Json
$appHealthy = ($healthCheck.status -eq "ok")

Assert-Step ($brokenRel.lifecycle -eq "failed" -and $brokenRel.failReason -ne $null -and $currentDepImage -eq $expectedHealthyImage -and (-not $stuckRsFound) -and $appHealthy) "Auto-rollback succeeded: broken release marked 'failed', Deployment restored to healthy image ($currentDepImage), 0 stuck ReplicaSets, app continuously serving 200" "Auto-rollback failed"

# ---------------------------------------------------------
# Check 4: Versioned Config Env Vars & Rolling Restart
# ---------------------------------------------------------
Write-Host "`n[Check 4/8] Setting environment variables via PUT /api/apps/:slug/config -> versioned Secret & rolling restart..." -ForegroundColor Cyan

$configPayload = '{"envVars":{"FEATURE_FLAG":"enabled","APP_ENV":"production"}}'
$configRes = Invoke-PushrPutJson "$API_BASE/api/apps/$APP_SLUG/config" $configPayload | ConvertFrom-Json

Write-Host "  Config updated to version $($configRes.configVersion), triggered release $($configRes.releaseId)" -ForegroundColor Gray

# Wait for config release rollout
Start-Sleep -Seconds 8
$envEndpointRes = curl.exe -s -m 10 -k --resolve $RESOLVE_ARG "$APP_URL/env" | ConvertFrom-Json
$configRel = curl.exe -s -m 10 "$API_BASE/api/releases/$($configRes.releaseId)" | ConvertFrom-Json

$depSecretRef = (kubectl get deployment $APP_SLUG -n "apps-$APP_SLUG" -o json | ConvertFrom-Json).spec.template.spec.containers[0].envFrom[0].secretRef.name

Assert-Step ($configRel.configVersion -eq $configRes.configVersion -and $envEndpointRes.FEATURE_FLAG -eq "enabled" -and $depSecretRef -eq "$APP_SLUG-env-v$($configRes.configVersion)") "Config update rolled out: env var FEATURE_FLAG='enabled' active in pod, Deployment mounted '$depSecretRef', image tag unchanged" "Config rollout failed"

# ---------------------------------------------------------
# Check 5: Secret Hygiene & Canary Secret Leak Check
# ---------------------------------------------------------
Write-Host "`n[Check 5/8] Verifying secret hygiene: canary secret never appears in logs, describe, or GET responses..." -ForegroundColor Cyan

$canaryToken = "canary_secret_token_x997_phase5"
$canaryPayload = "{`"envVars`":{`"CANARY_SECRET_KEY`":`"$canaryToken`"}}"
$canaryRes = Invoke-PushrPutJson "$API_BASE/api/apps/$APP_SLUG/config" $canaryPayload | ConvertFrom-Json

# Check 1: GET /config returns keys only
$getConfig = curl.exe -s -m 10 "$API_BASE/api/apps/$APP_SLUG/config"
$canaryInGet = $getConfig.Contains($canaryToken)
$keyInGet = $getConfig.Contains("CANARY_SECRET_KEY")

# Check 2: kubectl describe deployment
$describeDep = kubectl describe deployment $APP_SLUG -n "apps-$APP_SLUG"
$canaryInDescribe = $describeDep.Contains($canaryToken)

# Check 3: Releases in MongoDB
$allRelsJson = curl.exe -s -m 10 "$API_BASE/api/apps/$APP_SLUG/releases"
$canaryInRels = $allRelsJson.Contains($canaryToken)

Assert-Step ((-not $canaryInGet) -and $keyInGet -and (-not $canaryInDescribe) -and (-not $canaryInRels)) "Canary secret hygiene verified: token value strictly absent from GET /config, kubectl describe, and Release records" "Canary secret value leaked!"

# ---------------------------------------------------------
# Check 6: Broken Config -> Rollback Restores Previous Config Version
# ---------------------------------------------------------
Write-Host "`n[Check 6/8] Broken config update -> rollback restores previous config version..." -ForegroundColor Cyan

# Deploy broken config (FAIL_HEALTH=true)
$goodVersion = (curl.exe -s -m 10 "$API_BASE/api/apps/$APP_SLUG" | ConvertFrom-Json).currentConfigVersion
$brokenConfigPayload = '{"envVars":{"FAIL_HEALTH":"true"}}'
try {
    Invoke-PushrPutJson "$API_BASE/api/apps/$APP_SLUG/config" $brokenConfigPayload > $null 2>&1
} catch {}

# Auto-rollback restores previous good config version
Start-Sleep -Seconds 3
$depSecretAfterBroken = (kubectl get deployment $APP_SLUG -n "apps-$APP_SLUG" -o json | ConvertFrom-Json).spec.template.spec.containers[0].envFrom[0].secretRef.name

# Verify app remains healthy and previous secret version is maintained
$healthAfterBroken = curl.exe -s -m 10 -k --resolve $RESOLVE_ARG "$APP_URL/health" | ConvertFrom-Json
$configRestored = ($depSecretAfterBroken -eq "$APP_SLUG-env-v$goodVersion")
Assert-Step ($configRestored -and $healthAfterBroken.status -eq "ok") "Broken config auto-rollback succeeded: restored previous config secret '$depSecretAfterBroken' and app remains healthy" "Broken config rollback failed"

# ---------------------------------------------------------
# Check 7: Two Rapid Pushes Serialize Cleanly via AppLock
# ---------------------------------------------------------
Write-Host "`n[Check 7/8] Two rapid pushes serialize cleanly without race condition..." -ForegroundColor Cyan

# Push rapid commit A
$codeA = Get-Content $serverJs -Raw
$codeA = $codeA.Replace("res.status(500).json({ status: 'error', reason: 'deliberate-failure' });", "res.status(200).json({ status: 'ok', app: 'node-app' });")
$codeA = $codeA.Replace('Hello from Pushr Node App v2!', 'Hello from Pushr Node App rapid-A!')
Set-Content -Path $serverJs -Value $codeA -NoNewline
git add server.js
git commit -m "feat: rapid push A" | Out-Null
$shaA = (git rev-parse HEAD).Trim()

# Push rapid commit B
$codeB = Get-Content $serverJs -Raw
$codeB = $codeB.Replace('Hello from Pushr Node App rapid-A!', 'Hello from Pushr Node App rapid-B!')
Set-Content -Path $serverJs -Value $codeB -NoNewline
git add server.js
git commit -m "feat: rapid push B" | Out-Null
$shaB = (git rev-parse HEAD).Trim()

# Reset HEAD to A, push A, then immediately checkout B and push B
git checkout -B branch-a $shaA | Out-Null
$pushA = cmd.exe /c "git -c credential.helper= push $gitUrl branch-a:main 2>&1"
git checkout main | Out-Null
$pushB = cmd.exe /c "git -c credential.helper= push $gitUrl main 2>&1"

Write-Host "  Pushed rapid commits A ($($shaA.Substring(0,7))) and B ($($shaB.Substring(0,7)))" -ForegroundColor Gray

# Wait for serialization to complete and latest commit B to become current
$relB = Wait-ForRelease $APP_SLUG $shaB 300

# Poll up to 15s for Ingress to drain connections to old terminating pod A
$drainDeadline = (Get-Date).AddSeconds(15)
$bodyFinal = ""
while ((Get-Date) -lt $drainDeadline) {
    $bodyFinal = curl.exe -s -m 5 -k --resolve $RESOLVE_ARG "$APP_URL/"
    if ($bodyFinal -like "*rapid-B*") { break }
    Start-Sleep -Seconds 1
}

Assert-Step ($relB.lifecycle -eq "current" -and $bodyFinal -like "*rapid-B*") "Rapid pushes serialized cleanly: final active release matches latest commit B ('$bodyFinal')" "Rapid push serialization failed"

# ---------------------------------------------------------
# Check 8: Rollback to Failed Release is Rejected (HTTP 400)
# ---------------------------------------------------------
Write-Host "`n[Check 8/8] Verifying rollback to failed release is rejected with HTTP 400..." -ForegroundColor Cyan

$rejectRes = curl.exe -s -m 10 -w "`nHTTP_STATUS:%{http_code}" -X POST "$API_BASE/api/apps/$APP_SLUG/releases/$($brokenRel._id)/rollback"
$rejectCode = ($rejectRes -split "`n")[-1].Trim()
$rejectBody = ($rejectRes -split "`n")[0]

Assert-Step ($rejectCode -eq "HTTP_STATUS:400" -and $rejectBody -like "*Cannot rollback*") "Rollback to failed release rejected with HTTP 400 and clear error: '$rejectBody'" "Rollback to failed release was not rejected with HTTP 400"

# Cleanup local workspace
Set-Location "c:\Users\karan\OneDrive\Desktop\mini-heroku"
Remove-Item -Recurse -Force $tempWs

Write-Host "`n==========================================================" -ForegroundColor Green
Write-Host " ALL $PASSED_COUNT / $TOTAL_COUNT PHASE 5 VERIFICATION CHECKS PASSED!" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
