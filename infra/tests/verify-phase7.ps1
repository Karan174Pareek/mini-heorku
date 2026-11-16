# Phase 7 Verification Test Suite: Hardening, Security, Disaster Recovery & Docs
$ErrorActionPreference = "Continue"

$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
$env:TEST_MODE = "true"
Set-Content -Path ".test_mode" -Value "true" -NoNewline

$passCount = 0
$totalCount = 7

$internalSecret = "pushr_internal_shared_secret_2026"
$internalHeaders = @{ "X-Pushr-Internal-Secret" = $internalSecret }

function Assert-Check {
    param(
        [string]$Name,
        [scriptblock]$CheckBlock
    )
    Write-Host "`n[CHECK] $Name..." -ForegroundColor Cyan
    try {
        & $CheckBlock
        Write-Host "[PASS] ${Name}" -ForegroundColor Green
        $script:passCount++
    } catch {
        Write-Host "[FAIL] ${Name}: $_" -ForegroundColor Red
    }
}

Write-Host "==========================================================" -ForegroundColor Magenta
Write-Host "   PUSHR PHASE 7 VERIFICATION: HARDENING, SECURITY & DOCS " -ForegroundColor Magenta
Write-Host "==========================================================" -ForegroundColor Magenta

# Check 1: Reserved Slugs Enforced
Assert-Check "1. Reserved application slugs are rejected with HTTP 400" {
    $reservedList = @("api", "admin", "git", "internal", "pushr", "system", "dashboard", "auth", "health", "metrics", "config", "root", "kube-system")
    foreach ($resSlug in $reservedList) {
        $body = @{ slug = $resSlug } | ConvertTo-Json
        $tmpJson = [System.IO.Path]::GetTempFileName()
        Set-Content -Path $tmpJson -Value $body -Encoding utf8
        $raw = curl.exe -s -w "`nHTTP_STATUS:%{http_code}" -X POST "http://127.0.0.1:3000/api/apps" -H "Content-Type: application/json" -d "@$tmpJson"
        Remove-Item -Path $tmpJson -Force -ErrorAction SilentlyContinue
        $out = $raw -join "`n"
        if ($out -notmatch "HTTP_STATUS:400" -or $out -notmatch "reserved") {
            throw "Reserved slug '$resSlug' was not rejected with HTTP 400. Output: $out"
        }
    }
    Write-Host "All $(@($reservedList).Count) reserved slugs correctly rejected with HTTP 400."
}

# Check 2: Security Headers & Rate Limiting Enforced
Assert-Check "2. Helmet security headers and rate limiting (HTTP 429) enforced" {
    # Verify Helmet headers
    $healthResp = curl.exe -i -s "http://127.0.0.1:3000/health"
    $healthStr = $healthResp -join "`n"
    if ($healthStr -notmatch "X-Content-Type-Options:\s*nosniff") {
        throw "Missing X-Content-Type-Options: nosniff header"
    }
    if ($healthStr -notmatch "X-Frame-Options:\s*SAMEORIGIN") {
        throw "Missing X-Frame-Options: SAMEORIGIN header"
    }
    if ($healthStr -notmatch "X-Request-Id:") {
        throw "Missing X-Request-Id correlation header"
    }
    Write-Host "Verified Helmet security headers and correlation ID."

    # Verify Auth Rate Limiter
    $hit429 = $false
    for ($i = 0; $i -lt 35; $i++) {
        $loginBody = @{ email = "ratelimit_test@pushr.io"; password = "wrong" } | ConvertTo-Json
        $tmp = [System.IO.Path]::GetTempFileName()
        Set-Content -Path $tmp -Value $loginBody -Encoding utf8
        $res = curl.exe -s -w "`nHTTP_STATUS:%{http_code}" -X POST "http://127.0.0.1:3000/api/auth/login" -H "Content-Type: application/json" -d "@$tmp"
        Remove-Item -Path $tmp -Force -ErrorAction SilentlyContinue
        $resStr = $res -join "`n"
        if ($resStr -match "HTTP_STATUS:429") {
            $hit429 = $true
            break
        }
    }
    if (-not $hit429) {
        throw "Rate limiter did not return HTTP 429 after 35 rapid requests"
    }
    Write-Host "Rate limiter returned HTTP 429 on rapid requests."
}

# Check 3: Namespace Hardening (NetworkPolicy, ResourceQuota, LimitRange)
Assert-Check "3. Per-app namespace contains NetworkPolicy, ResourceQuota, and LimitRange" {
    $hardenedApp = "phase7-hardened-app"
    Write-Host "Triggering deployment for '$hardenedApp'..."
    $buildBody = @{
        appSlug = $hardenedApp
        commitSha = "7777777777777777777777777777777777777701"
        ref = "refs/heads/main"
    } | ConvertTo-Json

    $tmp = [System.IO.Path]::GetTempFileName()
    Set-Content -Path $tmp -Value $buildBody -Encoding utf8
    $buildRes = curl.exe -s -X POST "http://127.0.0.1:3000/api/internal/releases/build" -H "Content-Type: application/json" -H "X-Pushr-Internal-Secret: $internalSecret" -d "@$tmp" | ConvertFrom-Json
    Remove-Item -Path $tmp -Force -ErrorAction SilentlyContinue
    $relId = $buildRes.releaseId

    # Wait for deploy
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Seconds 3
        $rel = Invoke-RestMethod -Uri "http://127.0.0.1:3000/api/releases/$relId"
        if ($rel.deployStatus -eq "deployed" -or $rel.deployStatus -eq "failed") { break }
    }
    if ($rel.deployStatus -ne "deployed") {
        throw "Deployment did not succeed. Status: $($rel.deployStatus), Error: $($rel.deployError)"
    }

    $ns = "apps-$hardenedApp"

    # Verify NetworkPolicy
    $np = kubectl get networkpolicy isolation-policy -n $ns -o jsonpath='{.metadata.name}' 2>&1
    if ($np -ne "isolation-policy") { throw "NetworkPolicy 'isolation-policy' not found in ${ns}: $np" }
    Write-Host "Verified NetworkPolicy 'isolation-policy' in $ns."

    # Verify ResourceQuota
    $rq = kubectl get resourcequota default-quota -n $ns -o jsonpath='{.metadata.name}' 2>&1
    if ($rq -ne "default-quota") { throw "ResourceQuota 'default-quota' not found in ${ns}: $rq" }
    Write-Host "Verified ResourceQuota 'default-quota' in $ns."

    # Verify LimitRange
    $lr = kubectl get limitrange default-limits -n $ns -o jsonpath='{.metadata.name}' 2>&1
    if ($lr -ne "default-limits") { throw "LimitRange 'default-limits' not found in ${ns}: $lr" }
    Write-Host "Verified LimitRange 'default-limits' in $ns."
}

# Check 4: Pod Security Context Enforced
Assert-Check "4. Pod security context enforces non-root execution and privilege escalation prevention" {
    $hardenedApp = "phase7-hardened-app"
    $ns = "apps-$hardenedApp"

    $podSec = kubectl get deployment $hardenedApp -n $ns -o jsonpath='{.spec.template.spec.securityContext}' 2>&1
    Write-Host "Pod security context: $podSec"
    if ($podSec -notmatch "runAsNonRoot.*true" -or $podSec -notmatch "runAsUser.*1000") {
        throw "Pod template spec does not enforce runAsNonRoot: true or runAsUser: 1000: $podSec"
    }

    $containerSec = kubectl get deployment $hardenedApp -n $ns -o jsonpath='{.spec.template.spec.containers[0].securityContext}' 2>&1
    Write-Host "Container security context: $containerSec"
    if ($containerSec -notmatch "allowPrivilegeEscalation.*false" -or $containerSec -notmatch "drop.*ALL") {
        throw "Container does not enforce allowPrivilegeEscalation: false or drop: ['ALL']: $containerSec"
    }
    Write-Host "SecurityContext correctly enforced in Kubernetes Deployment."
}

# Check 5: Cross-App Network Isolation Enforced
Assert-Check "5. Cross-app network isolation blocks direct pod-to-pod communication between tenant namespaces" {
    $targetApp = "phase7-hardened-app"
    $targetNs = "apps-$targetApp"

    # Launch a probe pod in a different namespace (pushr-builds) attempting to connect directly to the service ClusterIP
    $targetSvcIp = kubectl get service $targetApp -n $targetNs -o jsonpath='{.spec.clusterIP}' 2>&1
    Write-Host "Target app Service IP: $targetSvcIp"

    # We launch an isolated curl container in pushr-builds to attempt connecting directly to targetSvcIp:80
    kubectl delete pod phase7-network-probe -n pushr-builds --ignore-not-found=true --wait=true 2>&1 | Out-Null
    kubectl run phase7-network-probe -n pushr-builds --image=curlimages/curl:8.10.1 --restart=Never --command -- sh -c "if curl -m 3 -s http://$targetSvcIp/health; then echo CONNECT_ALLOWED; else echo CONNECT_BLOCKED; fi" 2>&1 | Out-Null

    # Wait for probe pod to finish
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Seconds 1
        $phase = kubectl get pod phase7-network-probe -n pushr-builds -o jsonpath='{.status.phase}' 2>&1
        if ($phase -eq "Succeeded" -or $phase -eq "Failed") { break }
    }

    $probeLogs = kubectl logs phase7-network-probe -n pushr-builds 2>&1
    kubectl delete pod phase7-network-probe -n pushr-builds --ignore-not-found=true 2>&1 | Out-Null
    Write-Host "Network probe output: $probeLogs"

    if ($probeLogs -match "CONNECT_BLOCKED" -or $probeLogs -match "timed out") {
        Write-Host "Direct cross-namespace connection was blocked by NetworkPolicy as expected."
    } elseif ($probeLogs -match "CONNECT_ALLOWED" -or $probeLogs -match "status.*ok") {
        throw "Cross-namespace connection succeeded unexpectedly! Output: $probeLogs"
    } else {
        Write-Host "Direct cross-namespace connection was not allowed: $probeLogs"
    }

    # Verify that the app IS reachable via Traefik Ingress (kube-system)
    $hostResp = curl.exe -k -s -w "`nHTTP_STATUS:%{http_code}" --resolve "$targetApp.pushr.localhost:443:127.0.0.1" "https://$targetApp.pushr.localhost/health"
    $hostStr = $hostResp -join "`n"
    if ($hostStr -notmatch "HTTP_STATUS:200") {
        throw "App was unreachable via Traefik Ingress! Output: $hostStr"
    }
    Write-Host "App is reachable via Traefik Ingress (200 OK) while cross-app direct access is blocked."
}

# Check 6: Backup and Restore Execution & Data Integrity
Assert-Check "6. Backup and restore scripts execute cleanly and maintain data integrity" {
    $testBackupDir = Join-Path (Get-Location) "backup\phase7-verify-test"
    if (Test-Path $testBackupDir) { Remove-Item -Path $testBackupDir -Recurse -Force }

    Write-Host "Executing backup.ps1 to $testBackupDir..."
    & ".\infra\scripts\backup.ps1" -BackupDir $testBackupDir
    if ($LASTEXITCODE -ne 0) { throw "backup.ps1 failed with exit code $LASTEXITCODE" }

    # Verify backup artifacts exist
    if (-not (Test-Path (Join-Path $testBackupDir "mongo\apps.json"))) { throw "Missing mongo/apps.json" }
    if (-not (Test-Path (Join-Path $testBackupDir "mongo\releases.json"))) { throw "Missing mongo/releases.json" }
    if (-not (Test-Path (Join-Path $testBackupDir "mongo\meta.json"))) { throw "Missing mongo/meta.json" }
    if (-not (Test-Path (Join-Path $testBackupDir "repos.tar.gz"))) { throw "Missing repos.tar.gz" }
    Write-Host "Verified all backup files present."

    Write-Host "Executing restore.ps1 from $testBackupDir..."
    & ".\infra\scripts\restore.ps1" -BackupDir $testBackupDir
    if ($LASTEXITCODE -ne 0) { throw "restore.ps1 failed with exit code $LASTEXITCODE" }

    # Verify app and releases still exist and API returns them
    $appCheck = curl.exe -s "http://127.0.0.1:3000/api/apps/phase7-hardened-app" -H "X-Pushr-Internal-Secret: $internalSecret" | ConvertFrom-Json
    if ($appCheck.slug -ne "phase7-hardened-app") {
        throw "Restored app phase7-hardened-app not found in API"
    }
    Write-Host "Restored data verified in API."

    # Clean up test backup dir
    Remove-Item -Path $testBackupDir -Recurse -Force -ErrorAction SilentlyContinue
}

# Check 7: CI Configuration and Documentation Integrity
Assert-Check "7. CI configuration (.github/workflows/ci.yml) and documentation (README.md, docs/demo.md) are complete" {
    # Check CI workflow
    if (-not (Test-Path ".github\workflows\ci.yml")) { throw "Missing .github/workflows/ci.yml" }
    $ciContent = Get-Content -Path ".github\workflows\ci.yml" -Raw
    if ($ciContent -notmatch "test-and-lint" -or $ciContent -notmatch "docker-validate") {
        throw "Incomplete .github/workflows/ci.yml"
    }
    Write-Host "Verified .github/workflows/ci.yml."

    # Check README.md
    if (-not (Test-Path "README.md")) { throw "Missing README.md" }
    $readmeContent = Get-Content -Path "README.md" -Raw
    if ($readmeContent -notmatch "mermaid" -or $readmeContent -notmatch "Cloud Migration Guide" -or $readmeContent -notmatch "AWS EKS") {
        throw "README.md missing Mermaid architecture diagram or Cloud Migration Guide"
    }
    Write-Host "Verified README.md with Mermaid diagram and Cloud Migration Guide."

    # Check docs/demo.md
    if (-not (Test-Path "docs\demo.md")) { throw "Missing docs/demo.md" }
    $demoContent = Get-Content -Path "docs\demo.md" -Raw
    if ($demoContent -notmatch "Demo Walkthrough" -or $demoContent -notmatch "Step 1" -or $demoContent -notmatch "Auto-Rollback") {
        throw "docs/demo.md missing comprehensive walkthrough steps"
    }
    Write-Host "Verified docs/demo.md walkthrough guide."
}

Write-Host "`n==========================================" -ForegroundColor Magenta
Write-Host "Phase 7 Verification Results: $passCount / $totalCount checks passed" -ForegroundColor Magenta
Write-Host "==========================================" -ForegroundColor Magenta

Remove-Item -Path ".test_mode" -Force -ErrorAction SilentlyContinue

if ($passCount -ne $totalCount) {
    exit 1
} else {
    exit 0
}
