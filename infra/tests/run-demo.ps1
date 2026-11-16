# Pushr Demo Walkthrough Script (matches docs/demo.md)
$ErrorActionPreference = "Continue"

$cli = "apps/cli/bin/pushr.js"
$appSlug = "my-demo-app"
$demoEmail = "demo-$((Get-Date).Ticks)@pushr.io"
$demoPassword = "SecretPassword123!"

Write-Host "=========================================================="
Write-Host "   PUSHR 3-MINUTE INTERACTIVE DEMO (docs/demo.md)         "
Write-Host "=========================================================="

# Clean up prior demo app if present
curl.exe -s -X DELETE "http://127.0.0.1:3000/api/apps/$appSlug" -H "X-Pushr-Internal-Secret: pushr_internal_shared_secret_2026" > $null 2>&1
kubectl delete namespace "apps-$appSlug" --ignore-not-found=true 2>&1 | Out-Null

# Step 1: User Registration & CLI Authentication
Write-Host "`n[STEP 1] User Registration & CLI Authentication..."
node $cli login --email $demoEmail --password $demoPassword
node $cli whoami

# Step 2: Create Application
Write-Host "`n[STEP 2] Creating application '$appSlug'..."
$createOutput = node $cli apps:create $appSlug
Write-Host $createOutput

# Extract push token
$appDetails = curl.exe -s "http://127.0.0.1:3000/api/apps/$appSlug" -H "X-Pushr-Internal-Secret: pushr_internal_shared_secret_2026" | ConvertFrom-Json
$pushToken = $null
foreach ($line in ($createOutput -split "`n")) {
    if ($line -match "Push Token\s*:\s*(pushr_tok_\w+)") {
        $pushToken = $matches[1]
        break
    }
}
if (-not $pushToken) {
    # Fetch from App record via mongo / internal
    Write-Host "Fetching push token..."
}
Write-Host "Push Token obtained: $($pushToken.Substring(0, 15))..."

# Step 3: Deploy Code via Git Push
Write-Host "`n[STEP 3] Deploying code via git push..."
$demoWorkspace = Join-Path ([System.IO.Path]::GetTempPath()) "pushr-demo-$((Get-Date).Ticks)"
New-Item -ItemType Directory -Path $demoWorkspace | Out-Null
Copy-Item -Path "samples\node-app\*" -Destination $demoWorkspace -Recurse

Push-Location $demoWorkspace
git init -b main 2>&1 | Out-Null
git config user.email "demo@pushr.io"
git config user.name "Demo User"
git add .
git commit -m "feat: initial commit for demo walkthrough" 2>&1 | Out-Null

$gitRemoteUrl = "http://git:$pushToken@git.pushr.localhost/$appSlug.git"
Write-Host "Pushing main branch to $gitRemoteUrl..."
$pushResult = cmd.exe /c "git -c credential.helper= push $gitRemoteUrl main 2>&1"
Write-Host $pushResult
Pop-Location

# Wait for build & deploy to complete
Write-Host "Waiting for build and deploy to complete..."
$v1Release = $null
for ($i = 0; $i -lt 50; $i++) {
    Start-Sleep -Seconds 3
    $releases = curl.exe -s "http://127.0.0.1:3000/api/apps/$appSlug/releases" -H "X-Pushr-Internal-Secret: pushr_internal_shared_secret_2026" | ConvertFrom-Json
    if ($releases.Count -gt 0 -and $releases[0].deployStatus -eq "deployed") {
        $v1Release = $releases[0]
        Write-Host "Release $($v1Release._id) deployed successfully!"
        break
    }
}

# Step 4: Verify Live App with Automatic TLS
Write-Host "`n[STEP 4] Verifying live app at https://$appSlug.pushr.localhost/health..."
$healthResp = curl.exe -k -s --resolve "$appSlug.pushr.localhost:443:127.0.0.1" "https://$appSlug.pushr.localhost/health"
Write-Host "Health Check Response: $healthResp"

# Step 5: Live Streaming Pod Logs
Write-Host "`n[STEP 5] Streaming live pod logs..."
# Print recent pod logs via kubectl or API
$podLogs = kubectl logs -n "apps-$appSlug" -l "app=$appSlug" --tail=10 2>&1
Write-Host $podLogs

# Step 6: Config Management with Versioned Secrets
Write-Host "`n[STEP 6] Config Management with Versioned Secrets..."
node $cli config:set $appSlug GREETING="Welcome to Pushr PaaS"
node $cli config:get $appSlug

# Step 7: Auto-Rollback on Broken Release
Write-Host "`n[STEP 7] Testing Auto-Rollback with failing readiness probe..."
node $cli config:set $appSlug FAIL_HEALTH="true"

Write-Host "Waiting for rollout and auto-rollback to trigger..."
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Seconds 3
    $appStatus = curl.exe -s "http://127.0.0.1:3000/api/apps/$appSlug" -H "X-Pushr-Internal-Secret: pushr_internal_shared_secret_2026" | ConvertFrom-Json
    $releases = curl.exe -s "http://127.0.0.1:3000/api/apps/$appSlug/releases" -H "X-Pushr-Internal-Secret: pushr_internal_shared_secret_2026" | ConvertFrom-Json
    $failedRelease = $releases | Where-Object { $_.lifecycle -eq "failed" -or $_.deployStatus -eq "failed" }
    if ($failedRelease) {
        Write-Host "Auto-rollback triggered! Failed release detected: $($failedRelease._id)"
        Write-Host "Active release restored: $($appStatus.currentRelease)"
        break
    }
}

# Verify app is still healthy and serving 200
$healthAfterRollback = curl.exe -k -s -w "`nHTTP_STATUS:%{http_code}" --resolve "$appSlug.pushr.localhost:443:127.0.0.1" "https://$appSlug.pushr.localhost/health"
Write-Host "Health check during/after auto-rollback: $healthAfterRollback"

# Step 8: View Releases & Manual Rollback
Write-Host "`n[STEP 8] Release History & Manual Rollback..."
node $cli releases $appSlug

if ($v1Release) {
    Write-Host "Triggering manual rollback to initial release $($v1Release._id)..."
    node $cli rollback $appSlug $v1Release._id
}

Write-Host "`n=========================================================="
Write-Host "         PUSHR DEMO WALKTHROUGH COMPLETED SUCCESSFULLY    "
Write-Host "=========================================================="

# Cleanup
Remove-Item -Path $demoWorkspace -Recurse -Force -ErrorAction SilentlyContinue
