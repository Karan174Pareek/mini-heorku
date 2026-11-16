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

Pushr includes a developer-first React + Vite dashboard built with the **`ui-pro-max`** design system and Tailwind CSS. It delivers glassmorphic aesthetics, deep obsidian surfaces, real-time observability via Server-Sent Events (SSE), immutable secret management, and one-click deployment rollbacks.

### Dashboard Overview
![Dashboard Overview](docs/evidence/screenshots/02-dashboard-home.png)

---

### Dashboard Tour & Visual Capabilities

| 1. Developer Authentication | 2. Application Provisioning & Git Credentials |
|:---:|:---:|
| ![Login Screen](docs/evidence/screenshots/01-login.png) | ![App Created](docs/evidence/screenshots/03-app-created.png) |
| *JWT authentication with rate limiting and secure session management.* | *Instant namespace provisioning, copyable Git remote URL, and SHA-256 hashed push token.* |

| 3. Live SSE Container Log Streaming | 4. Versioned Environment Secrets |
|:---:|:---:|
| ![Live Log Streaming](docs/evidence/screenshots/04-live-logs.png) | ![Configuration and Releases](docs/evidence/screenshots/05-config-release.png) |
| *macOS-styled terminal streaming pod stdout/stderr directly from Kubernetes with auto-scroll and search.* | *Environment variables stored as immutable Kubernetes Secrets (`<slug>-env-v<N>`) triggering zero-downtime rolling updates.* |

| 5. One-Click Rollback Modal | 6. Rollback Completed & Active Release |
|:---:|:---:|
| ![Rollback Modal](docs/evidence/screenshots/06-rollback-modal.png) | ![Rollback Succeeded](docs/evidence/screenshots/07-rollback-success.png) |
| *Safety confirmation dialog displaying target commit SHA and config version without requiring image rebuilds.* | *Instant traffic restoration to healthy release with active status indicators and automatic pod template reversion.* |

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
- **Phase 6 Verification**: [docs/evidence/phase6-20261116.txt](docs/evidence/phase6-20261116.txt) — 7 / 7 checks passed (JWT auth, multi-tenant isolation, CLI flow, dashboard production build)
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
