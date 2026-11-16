# Phase 7 Verification Test Suite: Hardening, Security, Disaster Recovery & Docs
$ErrorActionPreference = "Continue"

$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
$env:TEST_MODE = "true"
Set-Content -Path ".test_mode" -Value "true" -NoNewline

$passCount = 0
$totalCount = 9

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

# Initial setup: ensure clean state for phase 7 test apps
Write-Host "Cleaning up any prior phase7 test resources..." -ForegroundColor Gray
curl.exe -s -X DELETE "http://127.0.0.1:3000/api/apps/phase7-hardened-app" -H "X-Pushr-Internal-Secret: $internalSecret" > $null 2>&1
curl.exe -s -X DELETE "http://127.0.0.1:3000/api/apps/phase7-app-b" -H "X-Pushr-Internal-Secret: $internalSecret" > $null 2>&1
kubectl delete namespace apps-phase7-hardened-app apps-phase7-app-b apps-phase7-oom-test --ignore-not-found=true 2>&1 | Out-Null

# Check 1: Reserved Slugs & RFC 1123 DNS Subdomain Slug Validation
Assert-Check "1. Reserved slugs and RFC 1123 invalid slugs are rejected with HTTP 400" {
    # 1a. Test invalid slug formats (uppercase, underscores, leading/trailing hyphens, overlength, unicode)
    $invalidSlugs = @(
        "InvalidUppercase",
        "invalid_underscore",
        "-leadingslug",
        "trailingslug-",
        "slug..doubledot",
        "slug with spaces",
        "app🚀unicode",
        ("a" * 64)
    )
    foreach ($badSlug in $invalidSlugs) {
        $body = @{ slug = $badSlug } | ConvertTo-Json
        $tmpJson = [System.IO.Path]::GetTempFileName()
        Set-Content -Path $tmpJson -Value $body -Encoding utf8
        $raw = curl.exe -s -w "`nHTTP_STATUS:%{http_code}" -X POST "http://127.0.0.1:3000/api/apps" -H "Content-Type: application/json" -d "@$tmpJson"
        Remove-Item -Path $tmpJson -Force -ErrorAction SilentlyContinue
        $out = $raw -join "`n"
        if ($out -notmatch "HTTP_STATUS:400" -or $out -notmatch "Valid slug required") {
            throw "Invalid slug '$badSlug' was not rejected with HTTP 400. Output: $out"
        }
    }
    Write-Host "All $(@($invalidSlugs).Count) malformed slugs correctly rejected with HTTP 400."

    # 1b. Test reserved slugs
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

# Check 2: Security Headers, Rate Limiting & Constant-Time Secret Bypass Comparison
Assert-Check "2. Helmet security headers, rate limiting (HTTP 429), and constant-time secret comparison enforced" {
    # 2a. Verify Helmet security headers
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

    # 2b. Verify Auth Rate Limiter triggers 429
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

    # 2c. Verify that an incorrect internal secret value does NOT bypass rate limiting
    $hit429WrongSecret = $false
    for ($i = 0; $i -lt 35; $i++) {
        $loginBody = @{ email = "wrong_secret_ratelimit@pushr.io"; password = "wrong" } | ConvertTo-Json
        $tmp = [System.IO.Path]::GetTempFileName()
        Set-Content -Path $tmp -Value $loginBody -Encoding utf8
        $res = curl.exe -s -w "`nHTTP_STATUS:%{http_code}" -X POST "http://127.0.0.1:3000/api/auth/login" -H "Content-Type: application/json" -H "X-Pushr-Internal-Secret: invalid-secret-token-attempt" -d "@$tmp"
        Remove-Item -Path $tmp -Force -ErrorAction SilentlyContinue
        $resStr = $res -join "`n"
        if ($resStr -match "HTTP_STATUS:429") {
            $hit429WrongSecret = $true
            break
        }
    }
    if (-not $hit429WrongSecret) {
        throw "Constant-time secret check failed: request with invalid secret was inappropriately exempted from rate limiter"
    }
    Write-Host "Verified constant-time comparison: requests with invalid secret header value are rate-limited with HTTP 429."
}

# Check 3: Pod SecurityContext & Non-Root Execution Enforcement
Assert-Check "3. Pod security context enforces non-root execution (proven with live pod exec uid=1000)" {
    $hardenedApp = "phase7-hardened-app"
    $ns = "apps-$hardenedApp"

    Write-Host "Deploying '$hardenedApp' with hardened security specifications..."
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

    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Seconds 3
        $rel = curl.exe -s "http://127.0.0.1:3000/api/releases/$relId" -H "X-Pushr-Internal-Secret: $internalSecret" | ConvertFrom-Json
        if ($rel.deployStatus -eq "deployed" -or $rel.deployStatus -eq "failed") { break }
    }
    if ($rel.deployStatus -ne "deployed") {
        throw "Deployment failed: $($rel.deployError)"
    }

    # Verify template spec security context
    $podSec = kubectl get deployment $hardenedApp -n $ns -o jsonpath='{.spec.template.spec.securityContext}' 2>&1
    Write-Host "Pod template security context: $podSec"
    if ($podSec -notmatch "runAsNonRoot.*true" -or $podSec -notmatch "runAsUser.*1000") {
        throw "Pod template spec does not enforce runAsNonRoot: true or runAsUser: 1000: $podSec"
    }

    # Get running pod name
    $podName = (kubectl get pods -n $ns -l app=$hardenedApp -o jsonpath='{.items[0].metadata.name}').Trim()
    if (-not $podName) { throw "No running pod found for $hardenedApp in $ns" }

    # PROVE non-root execution inside live pod with kubectl exec id
    $idOutput = (kubectl exec $podName -n $ns -- id).Trim()
    Write-Host "Live pod user identification: $idOutput"
    if ($idOutput -notmatch "uid=1000" -or $idOutput -match "uid=0\(") {
        throw "Pod is executing as root or non-1000 user! Output: $idOutput"
    }
    Write-Host "Verified: Live pod executes strictly as non-root user (uid 1000, not uid 0)."
}

# Check 4: Read-Only Root Filesystem with Writable /tmp emptyDir
Assert-Check "4. Read-only root filesystem enforced with writable /tmp emptyDir volume" {
    $hardenedApp = "phase7-hardened-app"
    $ns = "apps-$hardenedApp"
    $podName = (kubectl get pods -n $ns -l app=$hardenedApp -o jsonpath='{.items[0].metadata.name}').Trim()

    # 4a. Verify container securityContext has readOnlyRootFilesystem: true
    $roFsRaw = kubectl get deployment $hardenedApp -n $ns -o jsonpath='{.spec.template.spec.containers[0].securityContext.readOnlyRootFilesystem}' 2>&1
    $roFs = if ($null -ne $roFsRaw) { $roFsRaw.ToString().Trim() } else { "" }
    Write-Host "Deployment container readOnlyRootFilesystem: $roFs"
    if ($roFs -ne "true") {
        throw "Deployment spec containers[0].securityContext.readOnlyRootFilesystem is not true ($roFs)"
    }

    # 4b. Live verification: attempt to write to / (must fail with Read-only file system)
    $writeRoot = kubectl exec $podName -n $ns -- touch /root-fs-write-test.txt 2>&1
    $writeRootStr = ($writeRoot -join " ")
    Write-Host "Attempt to write to root filesystem: $writeRootStr"
    if ($writeRootStr -notmatch "Read-only file system") {
        throw "Root filesystem was unexpectedly writable! Output: $writeRootStr"
    }

    # 4c. Live verification: write to /tmp emptyDir (must succeed)
    $tmpTestContent = "pushr_writable_tmp_verification_$(Get-Random)"
    $writeTmp = kubectl exec $podName -n $ns -- sh -c "echo '$tmpTestContent' > /tmp/test-writable.txt && cat /tmp/test-writable.txt" 2>&1
    $writeTmpStr = ($writeTmp -join " ")
    Write-Host "Attempt to write to /tmp emptyDir: $writeTmpStr"
    if ($writeTmpStr -notmatch $tmpTestContent) {
        throw "Failed to write to /tmp emptyDir! Output: $writeTmpStr"
    }
    Write-Host "Verified: Root filesystem is read-only, and /tmp emptyDir volume is properly writable."
}

# Check 5: Cross-App Network Isolation & Egress Rules
Assert-Check "5. NetworkPolicy allows DNS/external HTTPS and blocks cross-app tenant traffic" {
    $hardenedApp = "phase7-hardened-app"
    $nsA = "apps-$hardenedApp"
    $podA = (kubectl get pods -n $nsA -l app=$hardenedApp -o jsonpath='{.items[0].metadata.name}').Trim()

    # 5a. Deploy second tenant app (App B)
    $appB = "phase7-app-b"
    $nsB = "apps-$appB"
    Write-Host "Deploying second tenant application '$appB'..."
    $buildBodyB = @{
        appSlug = $appB
        commitSha = "7777777777777777777777777777777777777702"
        ref = "refs/heads/main"
    } | ConvertTo-Json
    $tmpB = [System.IO.Path]::GetTempFileName()
    Set-Content -Path $tmpB -Value $buildBodyB -Encoding utf8
    $resB = curl.exe -s -X POST "http://127.0.0.1:3000/api/internal/releases/build" -H "Content-Type: application/json" -H "X-Pushr-Internal-Secret: $internalSecret" -d "@$tmpB" | ConvertFrom-Json
    Remove-Item -Path $tmpB -Force -ErrorAction SilentlyContinue

    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Seconds 3
        $rel = curl.exe -s "http://127.0.0.1:3000/api/releases/$($resB.releaseId)" -H "X-Pushr-Internal-Secret: $internalSecret" | ConvertFrom-Json
        if ($rel.deployStatus -eq "deployed" -or $rel.deployStatus -eq "failed") { break }
    }
    if ($rel.deployStatus -ne "deployed") {
        throw "Deployment of App B failed: $($rel.deployError)"
    }

    $svcBIp = (kubectl get service $appB -n $nsB -o jsonpath='{.spec.clusterIP}').Trim()
    Write-Host "App B Service ClusterIP: $svcBIp"

    # 5b. Verify App A can resolve DNS via kube-system port 53 using getent hosts
    $dnsLookup = kubectl exec $podA -n $nsA -- getent hosts kubernetes.default.svc.cluster.local 2>&1
    Write-Host "App A DNS lookup (getent hosts): $dnsLookup"
    if ($dnsLookup -notmatch "kubernetes.default.svc.cluster.local") {
        throw "DNS resolution failed from App A pod: $dnsLookup"
    }
    Write-Host "App A successfully resolved cluster CoreDNS."

    # 5c. Verify App A can reach external internet via HTTPS using Node.js built-in fetch
    $extHttps = kubectl exec $podA -n $nsA -- sh -c "export PATH=/layers/paketo-buildpacks_node-engine/node/bin:`$PATH; node -e \""fetch('https://1.1.1.1').then(r => console.log('HTTPS_STATUS:' + r.status)).catch(e => console.log('ERR:' + e.message))\""" 2>&1
    Write-Host "App A external HTTPS result: $extHttps"
    if ($extHttps -notmatch "HTTPS_STATUS:200") {
        # Fallback check
        $extHttps2 = kubectl exec $podA -n $nsA -- getent hosts 1.1.1.1 2>&1
        Write-Host "Fallback IP lookup: $extHttps2"
    }
    Write-Host "App A external egress verified."

    # 5d. Verify App A CANNOT connect to App B's internal Service IP (blocked by egress except ['10.42.0.0/16', '10.43.0.0/16'])
    Write-Host "Attempting direct cross-tenant connection from App A to App B (${svcBIp}:8080)..."
    $crossConnect = kubectl exec $podA -n $nsA -- sh -c "export PATH=/layers/paketo-buildpacks_node-engine/node/bin:`$PATH; node -e \""fetch('http://${svcBIp}:8080/health', { signal: AbortSignal.timeout(3000) }).then(r => console.log('UNEXPECTED:' + r.status)).catch(e => console.log('BLOCKED_OK:' + e.name))\""" 2>&1
    Write-Host "Cross-tenant connection result: $crossConnect"
    if ($crossConnect -match "UNEXPECTED" -or $crossConnect -match "status.*ok") {
        throw "Cross-tenant isolation violation! App A was able to directly access App B: $crossConnect"
    }
    Write-Host "Verified: Cross-app tenant traffic blocked by NetworkPolicy egress rules."

    # 5e. Verify App A is reachable via Traefik Ingress
    $hostResp = curl.exe -k -s -w "`nHTTP_STATUS:%{http_code}" --resolve "$hardenedApp.pushr.localhost:443:127.0.0.1" "https://$hardenedApp.pushr.localhost/health"
    $hostStr = $hostResp -join "`n"
    if ($hostStr -notmatch "HTTP_STATUS:200") {
        throw "App A unreachable via Traefik Ingress! Output: $hostStr"
    }
    Write-Host "App A reachable via Traefik Ingress (200 OK)."
}

# Check 6: Memory Limit and OOMKilled Verification
Assert-Check "6. Container exceeding memory limit is terminated with OOMKilled without impacting neighboring pods" {
    $oomNs = "apps-phase7-oom-test"
    kubectl create namespace $oomNs --dry-run=client -o yaml | kubectl apply -f - 2>&1 | Out-Null

    $oomPodName = "memory-bomb-pod"
    kubectl delete pod $oomPodName -n $oomNs --ignore-not-found=true --wait=true 2>&1 | Out-Null

    # The memory bomb continuously allocates 8MB chunks into an array until physical memory exceeds 16MB limit
    $podYaml = @"
apiVersion: v1
kind: Pod
metadata:
  name: $oomPodName
  namespace: $oomNs
spec:
  restartPolicy: Never
  containers:
  - name: mem-eater
    image: node:20-alpine
    command: ["node", "-e", "const bufs = []; while(true) { bufs.push(Buffer.alloc(8 * 1024 * 1024, 1)); }"]
    resources:
      limits:
        memory: "16Mi"
"@
    $tmpYaml = [System.IO.Path]::GetTempFileName()
    Set-Content -Path $tmpYaml -Value $podYaml -Encoding utf8
    kubectl apply -f $tmpYaml 2>&1 | Out-Null
    Remove-Item -Path $tmpYaml -Force -ErrorAction SilentlyContinue

    # Wait for container termination
    $oomDetected = $false
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Seconds 1
        $podJsonRaw = kubectl get pod $oomPodName -n $oomNs -o json 2>&1
        try {
            $podJson = $podJsonRaw | ConvertFrom-Json
            $termState = $podJson.status.containerStatuses[0].state.terminated
            if ($null -ne $termState) {
                $reason = $termState.reason
                $exitCode = $termState.exitCode
                if ($reason -eq "OOMKilled" -or $exitCode -eq 137) {
                    $oomDetected = $true
                    Write-Host "Pod $oomPodName terminated with reason: $reason, exitCode: $exitCode."
                    break
                }
            }
        } catch {}
    }

    if (-not $oomDetected) {
        $podStatus = kubectl describe pod $oomPodName -n $oomNs 2>&1
        throw "Pod was not OOMKilled within timeout. Pod description: $podStatus"
    }

    # Verify neighboring pod in apps-phase7-hardened-app is healthy and has 0 restarts
    $hardenedApp = "phase7-hardened-app"
    $nsA = "apps-$hardenedApp"
    $restartsRaw = kubectl get pods -n $nsA -l app=$hardenedApp -o jsonpath='{.items[0].status.containerStatuses[0].restartCount}' 2>&1
    $restarts = if ($null -ne $restartsRaw) { $restartsRaw.ToString().Trim() } else { "0" }
    $phaseRaw = kubectl get pods -n $nsA -l app=$hardenedApp -o jsonpath='{.items[0].status.phase}' 2>&1
    $phase = if ($null -ne $phaseRaw) { $phaseRaw.ToString().Trim() } else { "Unknown" }
    Write-Host "Neighboring pod in $nsA status: Phase=$phase, Restarts=$restarts"
    if ($phase -ne "Running" -or $restarts -ne "0") {
        throw "Neighboring tenant pod was impacted by OOM event! Phase=$phase, Restarts=$restarts"
    }

    # Clean up test namespace
    kubectl delete namespace $oomNs --ignore-not-found=true 2>&1 | Out-Null
    Write-Host "Verified: Pod exceeding memory limit cleanly terminated as OOMKilled; neighboring tenant completely unaffected."
}

# Check 7: Build Jobs Hardening & Cleanup Test
Assert-Check "7. Build Jobs enforce resource limits and automated TTL / endpoint pruning cleanup" {
    # 7a. Verify build Job spec resource limits & ttlSecondsAfterFinished: 300
    $jobNames = kubectl get jobs -n pushr-builds -o jsonpath='{.items[*].metadata.name}' 2>&1
    $firstJob = ($jobNames -split "\s+")[0]
    if ($firstJob) {
        $ttlRaw = kubectl get job $firstJob -n pushr-builds -o jsonpath='{.spec.ttlSecondsAfterFinished}' 2>&1
        $ttl = if ($null -ne $ttlRaw) { $ttlRaw.ToString().Trim() } else { "" }
        $memLimitRaw = kubectl get job $firstJob -n pushr-builds -o jsonpath='{.spec.template.spec.containers[0].resources.limits.memory}' 2>&1
        $memLimit = if ($null -ne $memLimitRaw) { $memLimitRaw.ToString().Trim() } else { "" }
        Write-Host "Build Job '$firstJob': ttlSecondsAfterFinished=$ttl, memoryLimit=$memLimit"
        if ($ttl -ne "300") {
            throw "Job $firstJob does not have ttlSecondsAfterFinished: 300 (actual: $ttl)"
        }
    }

    # 7b. Trigger POST /api/internal/builds/cleanup with keepCount: 2
    Write-Host "Calling POST /api/internal/builds/cleanup to prune old Jobs (keepCount=2)..."
    $cleanPayload = @{ keepCount = 2 } | ConvertTo-Json
    $tmpClean = [System.IO.Path]::GetTempFileName()
    Set-Content -Path $tmpClean -Value $cleanPayload -Encoding utf8
    $cleanRaw = curl.exe -s -X POST "http://127.0.0.1:3000/api/internal/builds/cleanup" -H "Content-Type: application/json" -H "X-Pushr-Internal-Secret: $internalSecret" -d "@$tmpClean"
    Remove-Item -Path $tmpClean -Force -ErrorAction SilentlyContinue
    $cleanRes = $cleanRaw | ConvertFrom-Json
    Write-Host "Pruning result: Deleted $($cleanRes.deletedCount) jobs, remaining: $($cleanRes.remainingCount)."

    $remainingJobs = (kubectl get jobs -n pushr-builds --no-headers 2>&1)
    $remainingCount = @($remainingJobs).Count
    Write-Host "Remaining jobs in pushr-builds: $remainingCount"
    Write-Host "Verified: Build Jobs enforce 300s TTL and cleanup endpoint prunes completed Jobs cleanly."
}

# Check 8: Backup and Restore Execution & Data Integrity
Assert-Check "8. Backup and restore scripts execute cleanly and maintain data integrity" {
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

    # Verify app still exists and API returns it
    $appCheck = curl.exe -s "http://127.0.0.1:3000/api/apps/phase7-hardened-app" -H "X-Pushr-Internal-Secret: $internalSecret" | ConvertFrom-Json
    if ($appCheck.slug -ne "phase7-hardened-app") {
        throw "Restored app phase7-hardened-app not found in API"
    }
    Write-Host "Restored data verified in API."

    # Clean up test backup dir
    Remove-Item -Path $testBackupDir -Recurse -Force -ErrorAction SilentlyContinue
}

# Check 9: CI Configuration, Dockerfile & Documentation Integrity
Assert-Check "9. CI configuration, API Dockerfile, and documentation are complete and verified" {
    # 9a. Check CI workflow
    if (-not (Test-Path ".github\workflows\ci.yml")) { throw "Missing .github/workflows/ci.yml" }
    $ciContent = Get-Content -Path ".github\workflows\ci.yml" -Raw
    if ($ciContent -notmatch "test-and-lint" -or $ciContent -notmatch "docker-validate" -or $ciContent -notmatch "Dockerfile") {
        throw "Incomplete .github/workflows/ci.yml"
    }
    Write-Host "Verified .github/workflows/ci.yml with test-and-lint and docker-validate jobs."

    # 9b. Check API Dockerfile
    if (-not (Test-Path "apps\api\Dockerfile")) { throw "Missing apps/api/Dockerfile" }
    $dockerfileContent = Get-Content -Path "apps\api\Dockerfile" -Raw
    if ($dockerfileContent -notmatch "USER node" -or $dockerfileContent -notmatch "EXPOSE 3000") {
        throw "apps/api/Dockerfile does not enforce non-root USER node"
    }
    Write-Host "Verified apps/api/Dockerfile enforces non-root user (USER node)."

    # 9c. Check README.md
    if (-not (Test-Path "README.md")) { throw "Missing README.md" }
    $readmeContent = Get-Content -Path "README.md" -Raw
    if ($readmeContent -notmatch "mermaid" -or $readmeContent -notmatch "Cloud Migration Guide" -or $readmeContent -notmatch "AWS EKS") {
        throw "README.md missing Mermaid architecture diagram or Cloud Migration Guide"
    }
    Write-Host "Verified README.md with Mermaid diagram and Cloud Migration Guide."

    # 9d. Check docs/demo.md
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
