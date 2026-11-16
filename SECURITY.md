# Security Policy

## Supported Versions

Only the latest release of Pushr receives active security updates.

| Version | Supported          |
| ------- | ------------------ |
| 1.0.x   | :white_check_mark: |
| < 1.0   | :x:                |

## Reporting a Vulnerability

If you discover a potential security vulnerability in Pushr, please report it responsibly:

1. **Do not disclose publicly**: Please avoid opening public GitHub issues, discussions, or pull requests for security vulnerabilities.
2. **Contact**: Email security reports directly to `karan@pushr.dev` (or the repository maintainer) with the subject line `[SECURITY] Pushr Vulnerability Report`.
3. **Include Details**:
   - Step-by-step reproduction instructions or a minimal proof of concept (PoC).
   - The affected subsystem (API control plane, Git server, Deployer, Builder, CLI, or Dashboard).
   - Potential impact and severity.
4. **Response Timeline**:
   - Acknowledgement within 48 hours.
   - Initial assessment and triage within 5 business days.
   - Patch release and disclosure timeline coordinated with the reporter.

---

## Security Architecture & Best Practices

Pushr implements defense-in-depth security principles across its subsystems:

### Credential Handling & Zero-Secrets Policy
- **No Hardcoded Secrets**: Real API keys, tokens, passwords, and private keys must never be committed to git repositories, embedded in container images, or hardcoded in manifests.
- **Environment & Secrets**: Configuration is managed via versioned Kubernetes Secrets (`<slug>-env-v<N>`) and loaded into workloads via `envFrom: secretRef`.
- **Placeholder Values**: `.env.example` contains only non-functional placeholders.
- **Constant-Time Comparison**: All token and shared secret comparisons in the control plane and Git server utilize `crypto.timingSafeEqual` over SHA-256 digests to prevent timing attacks.
- **Hashed Git Tokens**: Git push tokens are stored as SHA-256 hashes (`gitTokenHash`) in the control plane database; raw tokens are shown only upon generation.

### Workload Isolation & Hardening
- **Multi-Tenant Namespaces**: Every application runs in a dedicated Kubernetes namespace (`apps-<slug>`).
- **NetworkPolicy**: Direct pod-to-pod ingress/egress between tenant namespaces is blocked by default. Workloads can only receive ingress traffic routed from Traefik in `kube-system` and intra-namespace pods. Workloads can perform cluster CoreDNS resolution and external egress while being blocked from private cluster IP subnets.
- **Non-Root Execution**: Pods run with `runAsNonRoot: true`, `runAsUser: 1000`, `runAsGroup: 1000`, and `fsGroup: 1000`. Root execution (`uid 0`) is strictly prohibited.
- **Read-Only Root Filesystem**: Workload containers run with `readOnlyRootFilesystem: true`. Temporary file writes are restricted to dedicated `emptyDir` volumes mounted at `/tmp`.
- **Privilege Escalation Prevention**: `allowPrivilegeEscalation: false` and `capabilities: { drop: ['ALL'] }` are enforced across all application deployments.
- **Resource Boundaries**: `ResourceQuota` and `LimitRange` guard every namespace to prevent resource exhaustion, noisy-neighbor contention, or runaway allocations. Memory exhaustion triggers clean cgroup `OOMKilled` (exit code 137) without affecting neighboring workloads.
- **Rate Limiting & Security Headers**: Public endpoints are rate-limited via `express-rate-limit`. HTTP responses enforce strict security headers via `helmet` (`nosniff`, `SAMEORIGIN`, etc.).
