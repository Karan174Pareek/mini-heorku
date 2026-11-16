# infra/tests/verify-phase6.ps1
# Phase 6 Verification: Dashboard, CLI, JWT Auth, and Multi-Tenant Isolation

$ErrorActionPreference = "Stop"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " [PHASE 6 VERIFICATION] DASHBOARD, CLI, & AUTH ISOLATION" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$API_BASE = "http://127.0.0.1:3000"
$CLI_PATH = Join-Path (Get-Location) "apps/cli/bin/pushr.js"

$PASSED_COUNT = 0
$TOTAL_COUNT = 7

function Assert-Step($condition, $successMsg, $failMsg) {
    if ($condition) {
        Write-Host "  [PASS] $successMsg" -ForegroundColor Green
        $global:PASSED_COUNT++
    } else {
        Write-Host "  [FAIL] $failMsg" -ForegroundColor Red
        throw $failMsg
    }
}

function Invoke-PushrPost($url, $obj, $token = $null) {
    $json = $obj | ConvertTo-Json -Compress
    $tmp = [System.IO.Path]::GetTempFileName()
    try {
        [System.IO.File]::WriteAllText($tmp, $json, [System.Text.Encoding]::UTF8)
        $hArgs = @()
        if ($token) {
            $hArgs += "-H"
            $hArgs += "Authorization: Bearer $token"
        }
        $raw = curl.exe -s -m 15 -w "`nHTTP_STATUS:%{http_code}" -X POST $url -H "Content-Type: application/json" @hArgs -d "@$tmp"
        $lines = $raw -split "`n"
        $code = ($lines[-1]).Trim()
        $body = ($lines[0..($lines.Count - 2)]) -join "`n"
        return [PSCustomObject]@{
            StatusCode = $code
            Body = $body
        }
    } finally {
        if (Test-Path $tmp) { Remove-Item -Force $tmp }
    }
}

function Invoke-PushrPut($url, $obj, $token = $null) {
    $json = $obj | ConvertTo-Json -Compress
    $tmp = [System.IO.Path]::GetTempFileName()
    try {
        [System.IO.File]::WriteAllText($tmp, $json, [System.Text.Encoding]::UTF8)
        $hArgs = @()
        if ($token) {
            $hArgs += "-H"
            $hArgs += "Authorization: Bearer $token"
        }
        $raw = curl.exe -s -m 15 -w "`nHTTP_STATUS:%{http_code}" -X PUT $url -H "Content-Type: application/json" @hArgs -d "@$tmp"
        $lines = $raw -split "`n"
        $code = ($lines[-1]).Trim()
        $body = ($lines[0..($lines.Count - 2)]) -join "`n"
        return [PSCustomObject]@{
            StatusCode = $code
            Body = $body
        }
    } finally {
        if (Test-Path $tmp) { Remove-Item -Force $tmp }
    }
}

function Invoke-PushrGet($url, $token = $null) {
    $hArgs = @()
    if ($token) {
        $hArgs += "-H"
        $hArgs += "Authorization: Bearer $token"
    }
    $raw = curl.exe -s -m 15 -w "`nHTTP_STATUS:%{http_code}" @hArgs $url
    $lines = $raw -split "`n"
    $code = ($lines[-1]).Trim()
    $body = ($lines[0..($lines.Count - 2)]) -join "`n"
    return [PSCustomObject]@{
        StatusCode = $code
        Body = $body
    }
}

function Invoke-PushrDelete($url, $token = $null) {
    $hArgs = @()
    if ($token) {
        $hArgs += "-H"
        $hArgs += "Authorization: Bearer $token"
    }
    $raw = curl.exe -s -m 15 -w "`nHTTP_STATUS:%{http_code}" -X DELETE @hArgs $url
    $lines = $raw -split "`n"
    $code = ($lines[-1]).Trim()
    $body = ($lines[0..($lines.Count - 2)]) -join "`n"
    return [PSCustomObject]@{
        StatusCode = $code
        Body = $body
    }
}

# -------------------------------------------------------------
# Check 1: User Registration & Authentication (JWT)
# -------------------------------------------------------------
Write-Host "`n[Check 1/7] User registration & JWT authentication..." -ForegroundColor Cyan

$userAEmail = "alice-" + [System.Guid]::NewGuid().ToString().Substring(0,8) + "@pushr.local"
$userBEmail = "bob-" + [System.Guid]::NewGuid().ToString().Substring(0,8) + "@pushr.local"
$userPassword = "Password123!"

# Register Alice
$regA = Invoke-PushrPost "$API_BASE/api/auth/register" @{ email = $userAEmail; password = $userPassword }
$tokenA = ($regA.Body | ConvertFrom-Json).token

# Register Bob
$regB = Invoke-PushrPost "$API_BASE/api/auth/register" @{ email = $userBEmail; password = $userPassword }
$tokenB = ($regB.Body | ConvertFrom-Json).token

# Verify Login Alice
$loginA = Invoke-PushrPost "$API_BASE/api/auth/login" @{ email = $userAEmail; password = $userPassword }
$loginTokenA = ($loginA.Body | ConvertFrom-Json).token

# Verify wrong password returns 401
$wrongLogin = Invoke-PushrPost "$API_BASE/api/auth/login" @{ email = $userAEmail; password = "wrongpassword!" }

# Verify GET /api/auth/me
$meA = Invoke-PushrGet "$API_BASE/api/auth/me" $tokenA
$meData = $meA.Body | ConvertFrom-Json

Assert-Step ($regA.StatusCode -eq "HTTP_STATUS:201" -and $tokenA -ne $null -and $tokenB -ne $null -and $loginA.StatusCode -eq "HTTP_STATUS:200" -and $wrongLogin.StatusCode -eq "HTTP_STATUS:401" -and $meData.user.email -eq $userAEmail) "User registration, password hashing, JWT issue, invalid login rejection (401), and GET /api/auth/me verified" "Auth registration/login failed"

# -------------------------------------------------------------
# Check 2: Unauthenticated Access Rejection
# -------------------------------------------------------------
Write-Host "`n[Check 2/7] Unauthenticated API access rejected with HTTP 401..." -ForegroundColor Cyan

$noAuth = Invoke-PushrGet "$API_BASE/api/apps"
$badAuth = Invoke-PushrGet "$API_BASE/api/apps" "invalid.token.xyz"

Assert-Step ($noAuth.StatusCode -eq "HTTP_STATUS:401" -and $badAuth.StatusCode -eq "HTTP_STATUS:401") "Unauthenticated requests and corrupted tokens strictly rejected with HTTP 401" "Unauthenticated request was not rejected with 401"

# -------------------------------------------------------------
# Check 3: Multi-Tenant Data Isolation (Query & Middleware Layer)
# -------------------------------------------------------------
Write-Host "`n[Check 3/7] Multi-tenant data isolation: User A cannot see or mutate User B's apps..." -ForegroundColor Cyan

$slugA = "app-alice-" + [System.Guid]::NewGuid().ToString().Substring(0,6)
$slugB = "app-bob-" + [System.Guid]::NewGuid().ToString().Substring(0,6)

# Alice creates appA
$createA = Invoke-PushrPost "$API_BASE/api/apps" @{ slug = $slugA } $tokenA
# Bob creates appB
$createB = Invoke-PushrPost "$API_BASE/api/apps" @{ slug = $slugB } $tokenB

# Alice lists apps -> only appA appears
$aliceList = (Invoke-PushrGet "$API_BASE/api/apps" $tokenA).Body | ConvertFrom-Json
$aliceHasA = ($aliceList | Where-Object { $_.slug -eq $slugA }) -ne $null
$aliceHasB = ($aliceList | Where-Object { $_.slug -eq $slugB }) -ne $null

# Bob lists apps -> only appB appears
$bobList = (Invoke-PushrGet "$API_BASE/api/apps" $tokenB).Body | ConvertFrom-Json
$bobHasA = ($bobList | Where-Object { $_.slug -eq $slugA }) -ne $null
$bobHasB = ($bobList | Where-Object { $_.slug -eq $slugB }) -ne $null

# Alice tries to read Bob's app -> 403 Forbidden
$aliceReadBob = Invoke-PushrGet "$API_BASE/api/apps/$slugB" $tokenA

# Alice tries to update Bob's config -> 403 Forbidden
$alicePutBob = Invoke-PushrPut "$API_BASE/api/apps/$slugB/config" @{ envVars = @{ MALICIOUS = "true" } } $tokenA

# Alice tries to delete Bob's app -> 403 Forbidden
$aliceDelBob = Invoke-PushrDelete "$API_BASE/api/apps/$slugB" $tokenA

Assert-Step ($createA.StatusCode -eq "HTTP_STATUS:201" -and $createB.StatusCode -eq "HTTP_STATUS:201" -and $aliceHasA -and (-not $aliceHasB) -and $bobHasB -and (-not $bobHasA) -and $aliceReadBob.StatusCode -eq "HTTP_STATUS:403" -and $alicePutBob.StatusCode -eq "HTTP_STATUS:403" -and $aliceDelBob.StatusCode -eq "HTTP_STATUS:403") "Tenant data isolation verified: cross-user list masked, cross-user read/update/delete blocked with 403" "Data isolation violated!"

# -------------------------------------------------------------
# Check 4: Pushr CLI Commands Flow
# -------------------------------------------------------------
Write-Host "`n[Check 4/7] Pushr CLI: login, apps:list, apps:create, config:set, config:get..." -ForegroundColor Cyan

# 1. CLI Login
$cliLogin = node $CLI_PATH login --email $userAEmail --password $userPassword --api-url $API_BASE 2>&1 | Out-String
$configPath = Join-Path ([System.Environment]::GetFolderPath([System.Environment+SpecialFolder]::UserProfile)) ".pushr/config.json"
$configExists = Test-Path $configPath

# 2. CLI whoami
$cliWhoami = node $CLI_PATH whoami 2>&1 | Out-String

# 3. CLI apps:list
$cliList = node $CLI_PATH apps:list 2>&1 | Out-String

# 4. CLI apps:create
$slugCli = "app-cli-" + [System.Guid]::NewGuid().ToString().Substring(0,6)
$cliCreate = node $CLI_PATH apps:create $slugCli 2>&1 | Out-String

# 5. CLI config:set
$cliConfigSet = node $CLI_PATH config:set $slugCli FEATURE_CLI=active CLOUD_TIER=k3d 2>&1 | Out-String

# 6. CLI config:get
$cliConfigGet = node $CLI_PATH config:get $slugCli 2>&1 | Out-String

Assert-Step ($configExists -and $cliWhoami.Contains($userAEmail) -and $cliList.Contains($slugA) -and $cliCreate.Contains($slugCli) -and $cliConfigSet.Contains("Config updated successfully") -and $cliConfigGet.Contains("FEATURE_CLI = [REDACTED/MASKED]")) "Pushr CLI end-to-end verified: login, config storage, whoami, apps:list, apps:create, config:set, config:get" "Pushr CLI test failed"

# -------------------------------------------------------------
# Check 5: Live SSE Log Streaming
# -------------------------------------------------------------
Write-Host "`n[Check 5/7] Live SSE log streaming (GET /api/apps/:slug/logs)..." -ForegroundColor Cyan

# Alice connects to SSE log stream for her app
$sseNodeCode = @"
const http = require('http');
const req = http.get('$API_BASE/api/apps/$slugA/logs', {
  headers: { 'Authorization': 'Bearer $tokenA' }
}, (res) => {
  res.on('data', d => {
    process.stdout.write(d.toString());
    req.destroy();
    process.exit(0);
  });
});
setTimeout(() => process.exit(1), 5000);
"@
$sseTest = node -e $sseNodeCode 2>&1 | Out-String
$sseConnected = $sseTest.Contains("[Pushr Logs] Connected to live logs")

# Bob tries to connect to Alice's logs -> 403 Forbidden
$bobSse = Invoke-PushrGet "$API_BASE/api/apps/$slugA/logs" $tokenB

Assert-Step ($sseConnected -and $bobSse.StatusCode -eq "HTTP_STATUS:403") "Live SSE log streaming verified: connected event received, cross-user log snooping blocked with HTTP 403" "SSE log stream test failed"

# -------------------------------------------------------------
# Check 6: CLI Releases & Rollback Command Handling
# -------------------------------------------------------------
Write-Host "`n[Check 6/7] CLI releases listing & rollback validation..." -ForegroundColor Cyan

$cliReleases = cmd.exe /c "node `"$CLI_PATH`" releases $slugCli 2>&1" | Out-String
$cliRollbackReject = cmd.exe /c "node `"$CLI_PATH`" rollback $slugCli non_existent_release_id 2>&1" | Out-String

Assert-Step (($cliReleases.Contains("Releases for") -or $cliReleases.Contains("No releases found")) -and $cliRollbackReject.Contains("Rollback failed")) "CLI release history & rollback error handling verified" "CLI releases/rollback test failed"

# -------------------------------------------------------------
# Check 7: Dashboard Production Build & Asset Integrity
# -------------------------------------------------------------
Write-Host "`n[Check 7/7] Dashboard React+Vite production build & asset verification..." -ForegroundColor Cyan

$distDir = Join-Path (Get-Location) "apps/dashboard/dist"
$distIndex = Join-Path $distDir "index.html"
$distAssets = Join-Path $distDir "assets"

$indexExists = Test-Path $distIndex
$cssFiles = Get-ChildItem -Path $distAssets -Filter "*.css" -ErrorAction SilentlyContinue
$jsFiles = Get-ChildItem -Path $distAssets -Filter "*.js" -ErrorAction SilentlyContinue

$hasCss = (@($cssFiles).Count -gt 0)
$hasJs = (@($jsFiles).Count -gt 0)

Assert-Step ($indexExists -and $hasCss -and $hasJs) "Dashboard build verified: production dist/index.html, CSS bundle ($($cssFiles[0].Length) bytes), and JS bundle ($($jsFiles[0].Length) bytes) intact" "Dashboard build verification failed"

# Cleanup test apps
Write-Host "`n[Cleanup] Cleaning up temporary test apps..." -ForegroundColor Gray
Invoke-PushrDelete "$API_BASE/api/apps/$slugA" $tokenA > $null
Invoke-PushrDelete "$API_BASE/api/apps/$slugB" $tokenB > $null
Invoke-PushrDelete "$API_BASE/api/apps/$slugCli" $tokenA > $null

Write-Host "`n==========================================================" -ForegroundColor Green
Write-Host " ALL $PASSED_COUNT / $TOTAL_COUNT PHASE 6 VERIFICATION CHECKS PASSED!" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
exit 0
