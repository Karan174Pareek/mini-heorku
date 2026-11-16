# Architecture Decision Records (ADRs)

## ADR 1: Local Kubernetes Cluster with k3d

### Context
Pushr requires a fast, reproducible local Kubernetes cluster for push-to-deploy workflows. Options considered:
- `minikube`
- `kind`
- `k3d` (k3s in Docker)

### Decision
We use **k3d**.

### Rationale
1. **Speed & Resource Efficiency**: k3s is stripped of legacy cloud providers and has a sub-30-second boot time.
2. **Built-in Traefik Ingress**: k3s ships with Traefik ingress controller enabled out of the box, reducing bootstrap complexity.
3. **Integrated Container Registry**: k3d provides native multi-cluster registry support (`k3d registry create`), automatically creating bridge networks and resolving internal DNS names (`k3d-pushr-registry:5000` internally, exposed at `localhost:5001` on host) for seamless pod image pulling without complicated self-signed registry certificates.

---

## ADR 2: TLS Management & cert-manager Configuration

### Context
Pushr deploys user applications to `https://<app>.pushr.localhost`. Local development requires automatic TLS termination with minimal friction.

### Decision
We use **cert-manager** with a local **self-signed `ClusterIssuer`** (`pushr-selfsigned-issuer`).

### Rationale
1. **Automated Lifecycle**: Ingress resources annotated with `cert-manager.io/cluster-issuer: pushr-selfsigned-issuer` automatically have certificates issued and secrets mounted.
2. **Production Parity**: Switching to Let's Encrypt in production requires only swapping the `ClusterIssuer` to ACME HTTP-01 or DNS-01, leaving application Ingress definitions completely identical.

### Switching to Let's Encrypt (Production)
To switch to Let's Encrypt, replace the `ClusterIssuer` with:
```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: pushr-letsencrypt-issuer
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: admin@yourdomain.com
    privateKeySecretRef:
      name: letsencrypt-account-key
    solvers:
    - http01:
        ingress:
          class: traefik
```
And change the ingress annotation in deployments to `cert-manager.io/cluster-issuer: pushr-letsencrypt-issuer`.

---

## ADR 3: Containerized Git Server & POSIX Hook Compatibility

### Context
Running a Git Smart HTTP server directly on Windows hosts introduces cross-platform filesystem issues:
- Git hooks (`post-receive`) require POSIX execution semantics (`chmod +x`), which are not natively supported on Windows NTFS/FAT without MSYS/Cygwin wrappers.
- Windows CRLF line endings cause `\r\n` syntax errors when `/bin/sh` or `/bin/bash` attempts to execute hook shebangs.
- Path separators (`\` vs `/`) and process spawning differ between Windows and Linux.

### Decision
The Pushr Git server **always runs inside a Linux container** (and as a Kubernetes Pod in cluster mode), never directly on the Windows host.
- **Bare Repos Storage**: Backed by a dedicated Docker named volume (`pushr-repos`) during local container execution, and a PersistentVolumeClaim (`repos-pvc`) when deployed to Kubernetes.
- **Hook Scripts**:
  - Authored strictly with LF line endings (`eol=lf` enforced in `.gitattributes`).
  - Permissions are set to `chmod 755` inside the Linux container filesystem upon hook instantiation.
  - Shebangs use `#!/bin/sh` or `#!/usr/bin/env bash` supported in standard Alpine/Debian base images.
- **Control Plane Notification**: The `post-receive` hook inside the container dispatches an HTTP POST to the control plane API (`http://pushr-api:3000/api/internal/releases/build`) passing the repository slug, old SHA, new SHA, and ref.

---

## ADR 4: In-Memory Per-App Mutation Lock & Versioned Config Secrets

### Context
Concurrent operations on the same application (e.g. rapid git pushes, config variable updates, manual or automated rollbacks) can trigger race conditions when modifying Kubernetes Deployments, Services, and Secrets. Additionally, environment variables containing sensitive credentials must be versioned, rollback-safe, and never exposed in logs or plaintext spec descriptions.

### Decision
1. **Per-App Mutation Lock**:
   - All mutating operations (git push deployment, manual rollback, config update, auto-rollback) are serialized per application slug via an asynchronous in-memory mutex (`AppLock`).
   - **Single-Instance Limitation**: The in-memory lock is scoped to the single running instance of the Pushr control plane API. In a distributed multi-replica deployment of the control plane, this lock would be replaced with a distributed lock manager (e.g., Redis Redlock or Kubernetes Lease objects).

2. **Versioned Config Secrets**:
   - Every configuration state change is immutable and stored as a dedicated Kubernetes Secret named `<slug>-env-v<N>` in the app's isolated namespace `apps-<slug>`.
   - Application Deployments mount config via `envFrom: [{ secretRef: { name: '<slug>-env-v<N>' } }]`.
   - Secret values are never exposed in Deployment manifests, `kubectl describe deployment` outputs, API logs, or `GET /config` API responses (which return variable keys only).
   - Deployer and rollback logic restores both container image and config version atomically.
   - Pushr retains the last 10 versioned Secrets per app, pruning older versions automatically.


