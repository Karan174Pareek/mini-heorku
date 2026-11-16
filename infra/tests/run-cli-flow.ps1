# Pushr CLI End-to-End Execution Flow Verification
$ErrorActionPreference = "Continue"

$cli = "apps/cli/bin/pushr.js"
$testEmail = "cli-user-$((Get-Date).Ticks)@pushr.io"
$testPass = "CliPassword123!"
$testSlug = "cli-test-app-$((Get-Random -Minimum 1000 -Maximum 9999))"

Write-Host "=========================================================="
Write-Host "             PUSHR CLI INTERACTIVE FLOW VERIFICATION     "
Write-Host "=========================================================="

Write-Host "`n[STEP 1] pushr login (with automatic registration)"
node $cli login --email $testEmail --password $testPass

Write-Host "`n[STEP 2] pushr whoami"
node $cli whoami

Write-Host "`n[STEP 3] pushr apps:create $testSlug"
node $cli apps:create $testSlug

Write-Host "`n[STEP 4] pushr config:set $testSlug"
node $cli config:set $testSlug DATABASE_URL="postgres://user:secret@db.internal:5432/main" CACHE_TTL="3600"

Write-Host "`n[STEP 5] pushr config:get $testSlug"
node $cli config:get $testSlug

Write-Host "`n[STEP 6] pushr releases $testSlug"
node $cli releases $testSlug

Write-Host "`n[STEP 7] pushr rollback validation"
node $cli rollback $testSlug 000000000000000000000000

Write-Host "`n[STEP 8] pushr apps:list"
node $cli apps:list

Write-Host "`n=========================================================="
Write-Host "             PUSHR CLI FLOW VERIFICATION COMPLETE         "
Write-Host "=========================================================="
