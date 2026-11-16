# Pushr: 3-Minute Interactive Demo Walkthrough 🚀

Experience how Pushr provides a full Heroku-like PaaS developer experience locally on Kubernetes.

---

## Prerequisites
Before starting, ensure Pushr infrastructure and API are running:
```powershell
# 1. Start cluster and services (if not already running)
powershell -ExecutionPolicy Bypass -File infra/scripts/up.ps1

# 2. Start Pushr Control Plane API
cd apps/api
npm start
```

---

## Step 1: User Registration & CLI Authentication (30 seconds)

Pushr features native multi-tenancy with JWT authentication. Register and log in using the CLI:

```powershell
# From the project root or CLI directory
node apps/cli/bin/pushr.js register --email demo@pushr.io --password SecretPassword123!

# Log in (generates a secure session token stored at ~/.pushr/config.json)
node apps/cli/bin/pushr.js login --email demo@pushr.io --password SecretPassword123!

# Verify your session
node apps/cli/bin/pushr.js whoami
```

**Expected output:**
```text
Logged in as: demo@pushr.io (ID: ...)
```

---

## Step 2: Create an Application (15 seconds)

Create an application and obtain its secure Git remote and push token:

```powershell
node apps/cli/bin/pushr.js apps:create my-demo-app
```

**Expected output:**
```text
✔ Created application: my-demo-app
Git Remote URL: https://git.pushr.localhost/my-demo-app.git
Push Token:     pushr_tok_...
Web URL:        https://my-demo-app.pushr.localhost
```

---

## Step 3: Deploy Code via Git Push (45 seconds)

Push code to your app just like Heroku:

```powershell
# Enter the sample node application directory
cd samples/node-app

# Initialize git repository (if not already initialized)
git init -b main
git config user.email "demo@pushr.io"
git config user.name "Demo User"
git add .
git commit -m "Initial commit"

# Set Git remote using push token credentials
git remote remove pushr 2>$null
git remote add pushr https://pushr:YOUR_PUSH_TOKEN@git.pushr.localhost/my-demo-app.git

# Push to deploy!
git -c http.sslVerify=false push pushr main
```

**What happens behind the scenes:**
1. Git Smart HTTP server verifies your token in constant time.
2. The asynchronous POSIX `post-receive` hook notifies the Pushr Control Plane API.
3. Pushr automatically detects that no Dockerfile is present and dispatches a **Cloud Native Buildpack (Paketo)** build job in `pushr-builds`.
4. The generated container image is pushed to the local registry.
5. The **Deployer** applies the per-app isolated namespace (`apps-my-demo-app`), NetworkPolicy, ResourceQuota, versioned Secret (`my-demo-app-env-v1`), Service, Ingress, and Deployment.

---

## Step 4: Verify Live App with Automatic TLS (15 seconds)

Open the app or test it directly via curl:

```powershell
# Check health endpoint
curl.exe -k https://my-demo-app.pushr.localhost/health
```

**Expected response:**
```json
{"status":"ok","app":"node-sample","time":"..."}
```

---

## Step 5: Live Streaming Pod Logs (15 seconds)

Stream real-time Server-Sent Events (SSE) logs directly from your Kubernetes pods:

```powershell
node apps/cli/bin/pushr.js logs my-demo-app
```

You can also view these live logs in the web dashboard at `http://localhost:5173`.

---

## Step 6: Config Management with Versioned Secrets (20 seconds)

Set environment variables safely without leaking secrets into manifests or logs:

```powershell
# Set an environment variable
node apps/cli/bin/pushr.js config:set my-demo-app GREETING="Welcome to Pushr PaaS"

# View configured keys (values are securely masked)
node apps/cli/bin/pushr.js config:get my-demo-app
```

Pushr automatically generates `my-demo-app-env-v2`, links it to the Deployment, and performs a zero-downtime rolling restart.

---

## Step 7: Auto-Rollback on Broken Release (30 seconds)

Pushr guards against bad deployments:

```powershell
# Inject an intentionally failing readiness probe via config
node apps/cli/bin/pushr.js config:set my-demo-app FAIL_HEALTH="true"
```

**Observation:**
1. Kubernetes readiness probes fail for the new pods.
2. Pushr Deployer detects the rollout timeout.
3. **Auto-Rollback triggers instantly**: the Deployment spec and config version revert to the previous healthy release (`v2`).
4. Throughout the failed rollout and rollback, your app continues serving requests with 0 dropped packets!

---

## Step 8: View Releases & Manual Rollback (15 seconds)

```powershell
# List release history
node apps/cli/bin/pushr.js releases my-demo-app

# Roll back to any previous successful release
node apps/cli/bin/pushr.js rollback my-demo-app <RELEASE_ID>
```

🎉 **Demo Complete!** You have experienced the complete lifecycle of push-to-deploy, zero-downtime rolling updates, versioned config secrets, and automated rollbacks on Kubernetes.
