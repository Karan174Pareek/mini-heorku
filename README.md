# Pushr 🚀

A lightweight, push-to-deploy Platform-as-a-Service (PaaS) built on local Kubernetes (k3d), Node.js, and Cloud Native Buildpacks.

Push code via `git push pushr main` and have your app automatically built, containerized, hardened, deployed, and routed to `https://<app>.pushr.localhost` with automatic TLS and zero downtime.

---

## Architecture Overview

```mermaid
graph TD
    subgraph Developer Workflow
        Dev[Developer] -->|git push pushr main| GitServer[Pushr Git Server<br/>Smart HTTP / Linux Container]
        Dev -->|pushr CLI / REST API| API[Pushr Control Plane API<br/>Node.js + Express]
        Dev -->|Browser UI| Dashboard[Pushr Dashboard<br/>React + Vite + Tailwind]
    end

    subgraph Authentication & Storage
        API --> DB[(MongoDB Mongoose<br/>Users, Apps, Releases)]
        GitServer --> PVC[(Persistent Repos Volume<br/>Bare Git Repositories)]
        GitServer -->|Async Post-Receive Hook| API
    end

    subgraph Build Engine
        API --> BuildQueue[BuildQueue<br/>Per-App FIFO Serialization]
        BuildQueue -->|Kaniko Strategy| KanikoJob[Kaniko K8s Job<br/>Dockerfile Auto-Build]
        BuildQueue -->|Paketo Strategy| PaketoJob[Paketo Buildpack Job<br/>Auto-Detecting Language]
        KanikoJob -->|Push image:tag| Registry[Local Registry<br/>k3d-pushr-registry:5000]
        PaketoJob -->|Push image:tag| Registry
    end

    subgraph Deployer & Kubernetes Cluster
        API --> AppLock[AppLock<br/>Per-App Mutex]
        AppLock --> Deployer[Deployer Service]
        Deployer -->|Ensure Namespace| K8sNS[Per-App Namespace<br/>apps-appslug]
        Deployer -->|Hardening Policies| NetPol[NetworkPolicy<br/>Isolation Policy]
        Deployer -->|Resource Limits| Quota[ResourceQuota & LimitRange]
        Deployer -->|Versioned Config| Secret[Immutable Secret<br/>appslug-env-vN]
        Deployer -->|Rolling Update Pods| Dep[K8s Deployment<br/>SecurityContext: Non-Root]
        Deployer -->|ClusterIP Service| Svc[K8s Service :80]
        Deployer -->|Ingress Route| Ing[K8s Ingress]
    end

    subgraph Edge & Routing
        Traefik[Traefik Ingress Controller] -->|https://slug.pushr.localhost| Dep
        CertManager[cert-manager] -->|TLS Certificates| Traefik
    end
```

---

## Key Features

1. **Push-to-Deploy**: True Heroku DX via Git Smart HTTP. Pushes over HTTP Basic authentication trigger asynchronous background builds in < 5 seconds.
2. **Auto-Detecting Builder**: Uses **Kaniko** if a `Dockerfile` exists, or **Cloud Native Buildpacks (Paketo)** if language source code (Node.js, Python, etc.) is provided.
3. **Zero-Downtime Rolling Updates**: Configured with `maxSurge: 1`, `maxUnavailable: 0`, readiness/liveness probes, and graceful termination hooks.
4. **Automated & Manual Rollbacks**: Failed deployments automatically revert both the container image and environment configuration to the last healthy release.
5. **Versioned Config Secrets**: Environment variables are stored as immutable Kubernetes Secrets (`<slug>-env-v<N>`). Secret values are masked and never logged.
6. **Multi-Tenant Security Hardening**:
   - Per-app isolated namespaces (`apps-<slug>`).
   - `NetworkPolicy` blocking cross-tenant and cross-app pod traffic.
   - `ResourceQuota` and `LimitRange` bounding CPU and memory per application.
   - Non-root pod execution (`runAsNonRoot: true`, `runAsUser: 1000`, `allowPrivilegeEscalation: false`).
   - Rate limiting on public auth endpoints (`express-rate-limit`) and security headers (`helmet`).
   - Reserved app slugs (`api`, `admin`, `system`, `pushr`, etc.).
7. **Real-time Observability**: Live Server-Sent Events (SSE) streaming pod logs directly to the CLI and Web Dashboard.
8. **Disaster Recovery**: Automated backup and restore scripts for MongoDB metadata and Git bare repositories (`backup.ps1` / `restore.ps1`).

---

## Quickstart

### Prerequisites
- **Docker Desktop** (with WSL2 backend on Windows or Hyper-V)
- **Node.js** (v20+)
- **k3d** & **kubectl**

### Bootstrapping Infrastructure
```bash
# Using Make
make up

# Or via PowerShell on Windows
powershell -ExecutionPolicy Bypass -File infra/scripts/up.ps1
```

### Starting the Control Plane API
```bash
cd apps/api
npm install
npm start
```

### Accessing the Dashboard
```bash
cd apps/dashboard
npm install
npm run dev
# Open http://localhost:5173
```

### CLI Quick Reference

```bash
# Register a new account
node apps/cli/bin/pushr.js register --email user@example.com --password mypassword

# Log in
node apps/cli/bin/pushr.js login --email user@example.com --password mypassword

# Create an app
node apps/cli/bin/pushr.js apps:create my-app

# Set environment variables
node apps/cli/bin/pushr.js config:set my-app PORT=8080 KEY=VALUE

# View real-time logs
node apps/cli/bin/pushr.js logs my-app

# List releases & rollback
node apps/cli/bin/pushr.js releases my-app
node apps/cli/bin/pushr.js rollback my-app <RELEASE_ID>
```

---

## Web Dashboard

Pushr includes a developer-first React + Vite dashboard designed as a calm operations control room with Tailwind CSS and self-hosted IBM Plex typography (`@fontsource/ibm-plex-sans` and `@fontsource/ibm-plex-mono`). It features warm graphite dark (`#111110`) and warm paper light (`#F6F6F3`) themes, dense service tables, vertical release timelines, live Server-Sent Events (SSE) runtime and Kaniko/Paketo build logs, staged immutable environment secret management, and confirmation-diff deployment rollbacks.

### Dashboard Overview
![Dashboard Overview](docs/evidence/screenshots/ui-v2/10-apps-list-desktop-dark.png)

---

### Dashboard Tour & Visual Capabilities

| 1. Applications Table (Light Mode) | 2. App Provisioning & Git Push Setup |
|:---:|:---:|
| ![Apps List Light Mode](docs/evidence/screenshots/ui-v2/11-apps-list-desktop-light.png) | ![Create App Git Setup](docs/evidence/screenshots/ui-v2/09-create-step2-desktop-dark.png) |
| *Warm paper light mode with status indicators, live ingress URL copy, active release SHA chips, and `Ctrl+K` command palette.* | *Instant namespace provisioning with copyable Git Smart HTTP remote setup and SHA-256 hashed push token.* |

| 3. Vertical Release Timeline | 4. Live SSE & ANSI Build Log Terminal |
|:---:|:---:|
| ![Release Timeline](docs/evidence/screenshots/ui-v2/15-release-timeline-desktop-dark.png) | ![ANSI Build Logs](docs/evidence/screenshots/ui-v2/18-build-logs-desktop-dark.png) |
| *Per-release pipeline stage strip (`queued` → `building` → `deploying` → `live`), inline failure reasons, and current/superseded markers.* | *Monospace terminal panel supporting runtime SSE streams and historical ANSI-colored Kaniko/Paketo build logs with search, follow/pause, and download.* |

| 5. Staged Environment Secrets | 6. Confirmation-Diff Rollback Dialog |
|:---:|:---:|
| ![Environment Editor](docs/evidence/screenshots/ui-v2/20-env-editor-desktop-dark.png) | ![Rollback Dialog](docs/evidence/screenshots/ui-v2/23-rollback-dialog-desktop-dark.png) |
| *Masked secret values stored as immutable Kubernetes Secrets (`<slug>-env-v<N>`) with staged diff preview before creating release `vN`.* | *Safety confirmation dialog showing exact image SHA and config version changes (`vN` → target) without triggering a rebuild.* |

| 7. Quick Jump Command Palette (`Ctrl+K`) | 8. Developer Authentication |
|:---:|:---:|
| ![Command Palette](docs/evidence/screenshots/ui-v2/14-command-palette-desktop-dark.png) | ![Developer Sign In](docs/evidence/screenshots/ui-v2/01-login-desktop-dark.png) |
| *Keyboard-driven navigation across applications, creation flow, and theme switching.* | *JWT authentication with server-side rate limiting and isolated per-tenant sessions.* |

---

## Verification Evidence & Documentation

Every phase in Pushr is backed by automated, reproducible verification test suites executed against live Kubernetes infrastructure:

- **Architectural Decision Records**: [docs/decisions.md](docs/decisions.md) (ADR 0001 through ADR 0008)
- **Interactive Walkthrough Guide**: [docs/demo.md](docs/demo.md)
- **Phase 1 Verification**: [docs/evidence/phase1-20261115.txt](docs/evidence/phase1-20261115.txt) — 4 / 4 checks passed (Cluster, Traefik, cert-manager, registry)
- **Phase 2 Verification**: [docs/evidence/phase2-20261116.txt](docs/evidence/phase2-20261116.txt) — 10 / 10 checks passed (Smart HTTP git server, token auth, async post-receive hook, auto-deploy)
- **Phase 3 Verification**: [docs/evidence/phase2-20261116.txt](docs/evidence/phase2-20261116.txt) — 6 / 6 checks passed (Kaniko & Paketo build strategies, registry push, SSE logs)
- **Phase 4 Verification**: [docs/evidence/phase2-20261116.txt](docs/evidence/phase2-20261116.txt) — 6 / 6 checks passed (Per-app namespace isolation, zero-downtime rolling update, failed probe detection, idempotent apply)
- **Phase 5 Verification**: [docs/evidence/phase5-20261116.txt](docs/evidence/phase5-20261116.txt) — 8 / 8 checks passed (Versioned config secrets, auto-rollback, deployment mutation lock, rapid push serialization)
- **Phase 6 Verification**: [docs/evidence/phase6-20261205.txt](docs/evidence/phase6-20261205.txt) — 7 / 7 checks passed (JWT auth, multi-tenant isolation, CLI flow, dashboard production build)
- **Phase 7 Verification**: [docs/evidence/phase7-20261116.txt](docs/evidence/phase7-20261116.txt) — 9 / 9 checks passed (NetworkPolicy egress, OOMKilled verification, non-root execution, read-only rootfs, resource limits, slug validation, backup/restore, CI)
- **CLI Flow Evidence**: [docs/evidence/cli-flow.txt](docs/evidence/cli-flow.txt)
- **Demo Script Execution**: [docs/evidence/demo-run.txt](docs/evidence/demo-run.txt)

---

## Known Limitations

Pushr is engineered as a robust, developer-first local PaaS. When deploying outside a development workstation, keep the following known tradeoffs in mind:

1. **In-Memory Per-App Mutation Locks (`AppLock`)**: Deployments, rollbacks, and config changes are serialized per application using an in-process JavaScript mutex. For high availability horizontally scaled API replicas, replace this with a distributed lock mechanism such as **Redis Redlock** or the **Kubernetes Lease API**.
2. **Single-Node Local Cluster (`k3d`)**: The default setup runs on a single Docker-based k3s control-plane node. Pod scheduling, resource quotas, and CPU/memory contention share the local machine's Docker engine.
3. **Local Container Registry**: Images are pushed to an insecure local registry container (`localhost:5001` on host, `k3d-pushr-registry:5000` in cluster). In production, configure an authenticated external registry (AWS ECR, GCP Artifact Registry, or Harbor) with IAM Workload Identity.
4. **Local Ephemeral Git Repos**: Git bare repositories are stored on a local Kubernetes PersistentVolume (`/repos`). In a multi-node production deployment, back this with a distributed shared file system (AWS EFS or GCP Filestore) so any Git server pod can access repositories across availability zones.

---

## Backup & Disaster Recovery

Pushr includes standalone automated backup and restore workflows:

```powershell
# Create a full snapshot of MongoDB and Git repositories
powershell -ExecutionPolicy Bypass -File infra/scripts/backup.ps1 -BackupDir backup/snapshot-1

# Restore the cluster state from a snapshot
powershell -ExecutionPolicy Bypass -File infra/scripts/restore.ps1 -BackupDir backup/snapshot-1
```

---

## Production Tradeoffs & Cloud Migration Guide

Pushr is designed with production-parity architectural patterns. Migrating from a local single-node cluster to managed cloud infrastructure (AWS EKS or GCP GKE) requires only replacing local adapters with cloud-native primitives:

| Component | Local Implementation (Pushr) | Production Cloud Migration (AWS / GCP) |
|---|---|---|
| **Kubernetes Cluster** | `k3d` (k3s in Docker) | **AWS EKS** or **Google Cloud GKE** managed control plane with autoscaling worker node groups. |
| **Ingress Controller** | Built-in Traefik with self-signed `ClusterIssuer` | **AWS Load Balancer Controller** (ALB) or **Ingress-NGINX** with **cert-manager** ACME (Let's Encrypt) or AWS Certificate Manager (ACM). |
| **Container Registry** | Local container registry (`localhost:5001` / `k3d-pushr-registry:5000`) | **Amazon ECR** or **Google Artifact Registry** with IAM Workload Identity authentication. |
| **Database** | Standalone MongoDB (`127.0.0.1:27017`) | **Amazon DocumentDB** or **MongoDB Atlas** with multi-AZ replication, encryption at rest, and automated snapshots. |
| **Git Repos Volume** | Local Kubernetes PVC (`hostPath` / `local-path`) | **Amazon EFS** (Elastic File System) via EFS CSI driver or **Google Cloud Filestore** for multi-writer persistent storage across availability zones. |
| **Mutation Lock** | In-memory `AppLock` mutex | **Redis Redlock** (via ElastiCache / MemoryStore) or **Kubernetes Lease API** distributed locks for horizontally scaled API replicas. |
| **Build Execution** | Local builder pods running on cluster nodes | Dedicated ephemeral build nodes using **AWS Fargate** or **GKE Autopilot** pods to prevent noisy-neighbor CPU starvation during compilation. |

### Switching cert-manager to Let's Encrypt (Production)
Replace `pushr-selfsigned-issuer` with:
```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: pushr-letsencrypt-issuer
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: devops@yourdomain.com
    privateKeySecretRef:
      name: letsencrypt-account-key
    solvers:
    - http01:
        ingress:
          class: traefik
```
Deployments will automatically acquire production Let's Encrypt certificates by updating the `cert-manager.io/cluster-issuer` ingress annotation.
