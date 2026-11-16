const { getCoreApi, getAppsApi, getNetworkingApi, ensureNamespace, isNotFoundError } = require('../k8s');
const App = require('../../models/App');
const Release = require('../../models/Release');
const appLock = require('../appLock');
const configService = require('../configService');

class Deployer {
  /**
   * Helper to construct a standard Deployment manifest with isolated namespace,
   * versioned Secret envFrom, resource limits, rolling update strategy, and probes.
   */
  buildDeploymentManifest({ appSlug, namespace, image, configVersion, releaseId, shortSha, portNumber }) {
    const secretName = configService.getSecretName(appSlug, configVersion);

    return {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      metadata: {
        name: appSlug,
        namespace,
        labels: {
          app: appSlug,
          'pushr.io/app': appSlug,
        },
      },
      spec: {
        replicas: 2,
        minReadySeconds: 3,
        progressDeadlineSeconds: 30,
        strategy: {
          type: 'RollingUpdate',
          rollingUpdate: {
            maxSurge: 1,
            maxUnavailable: 0,
          },
        },
        selector: {
          matchLabels: {
            app: appSlug,
          },
        },
        template: {
          metadata: {
            labels: {
              app: appSlug,
              'pushr.io/app': appSlug,
              'pushr.io/release-id': String(releaseId),
              'pushr.io/commit-sha': String(shortSha),
            },
          },
          spec: {
            securityContext: {
              runAsNonRoot: true,
              runAsUser: 1000,
              runAsGroup: 1000,
              fsGroup: 1000,
            },
            terminationGracePeriodSeconds: 30,
            volumes: [
              {
                name: 'tmp-volume',
                emptyDir: {},
              },
            ],
            containers: [
              {
                name: appSlug,
                image,
                imagePullPolicy: 'IfNotPresent',
                securityContext: {
                  readOnlyRootFilesystem: true,
                  allowPrivilegeEscalation: false,
                  capabilities: {
                    drop: ['ALL'],
                  },
                },
                volumeMounts: [
                  {
                    name: 'tmp-volume',
                    mountPath: '/tmp',
                  },
                ],
                ports: [
                  {
                    containerPort: portNumber,
                    name: 'http',
                  },
                ],
                env: [
                  { name: 'PORT', value: String(portNumber) },
                  { name: 'TMPDIR', value: '/tmp' },
                  { name: 'PYTHONPYCACHEPREFIX', value: '/tmp' },
                ],
                envFrom: [
                  {
                    secretRef: {
                      name: secretName,
                    },
                  },
                ],
                resources: {
                  requests: {
                    cpu: '100m',
                    memory: '128Mi',
                  },
                  limits: {
                    cpu: '500m',
                    memory: '256Mi',
                  },
                },
                lifecycle: {
                  preStop: {
                    exec: {
                      command: ['/bin/sh', '-c', 'sleep 3'],
                    },
                  },
                },
                readinessProbe: {
                  httpGet: {
                    path: '/health',
                    port: portNumber,
                  },
                  initialDelaySeconds: 2,
                  periodSeconds: 2,
                  timeoutSeconds: 2,
                  failureThreshold: 3,
                },
                livenessProbe: {
                  httpGet: {
                    path: '/health',
                    port: portNumber,
                  },
                  initialDelaySeconds: 5,
                  periodSeconds: 5,
                  timeoutSeconds: 2,
                  failureThreshold: 3,
                },
              },
            ],
          },
        },
      },
    };
  }

  /**
   * Deploys a release by creating/updating Namespace, Deployment, Service, and Ingress.
   * Tracks rollout status until completion or timeout (default 120s).
   * All mutations are serialized per appSlug using appLock.
   *
   * @param {Object} release - Mongoose Release document
   * @param {Object} options - { onLog, timeoutMs }
   * @returns {Promise<Object>} - Deployment summary { status, appSlug, releaseId, url }
   */
  async deploy(release, options = {}) {
    const appSlug = release.appSlug;
    return await appLock.withLock(appSlug, async () => {
      return await this._deployInternal(release, options);
    });
  }

  async _deployInternal(release, options = {}) {
    const onLog = options.onLog || (() => {});
    const timeoutMs = options.timeoutMs || parseInt(process.env.ROLLOUT_TIMEOUT_SECONDS || process.env.DEPLOY_TIMEOUT_SECONDS || '120', 10) * 1000;
    const appSlug = release.appSlug;
    const namespace = `apps-${appSlug}`;

    onLog(`\n[Pushr Deployer] Starting deployment for app '${appSlug}' (release ${release._id || release.id})...\n`);

    // 1. Update release status to deploying
    release.deployStatus = 'deploying';
    await release.save();

    // 2. Fetch or create App record
    let app = await App.findOne({ slug: appSlug });
    if (!app) {
      app = new App({
        slug: appSlug,
        gitToken: 'default_token',
        envVars: {},
        currentConfigVersion: 1,
      });
      await app.save();
    }
    app.deployStatus = 'deploying';
    await app.save();

    const configVersion = release.configVersion || app.currentConfigVersion || 1;
    release.configVersion = configVersion;
    await release.save();

    try {
      // 3. Ensure per-app namespace exists and has hardening policies applied
      await ensureNamespace(namespace);
      await this.ensureNamespaceHardening(namespace, appSlug, onLog);
      onLog(`[Pushr Deployer] Ensured namespace '${namespace}' with security policies (NetworkPolicy, ResourceQuota, LimitRange).\n`);

      // 4. Ensure versioned Secret exists in k8s
      let envObj = await configService.getConfigVersion(appSlug, configVersion);
      if (!envObj || Object.keys(envObj).length === 0) {
        if (app.envVars) {
          envObj = typeof app.envVars.entries === 'function'
            ? Object.fromEntries(app.envVars.entries())
            : app.envVars;
        }
        await configService.saveConfigVersion(appSlug, configVersion, envObj);
        onLog(`[Pushr Deployer] Ensured versioned config secret '${appSlug}-env-v${configVersion}'.\n`);
      } else {
        onLog(`[Pushr Deployer] Using existing versioned config secret '${appSlug}-env-v${configVersion}'.\n`);
      }

      // 5. Resolve PORT
      let envPort = envObj.PORT || '8080';
      const portNumber = parseInt(envPort, 10) || 8080;

      // 6. Construct manifests
      const deploymentManifest = this.buildDeploymentManifest({
        appSlug,
        namespace,
        image: release.image,
        configVersion,
        releaseId: release._id || release.id,
        shortSha: release.shortSha || release.commitSha.substring(0, 7),
        portNumber,
      });

      const serviceManifest = {
        apiVersion: 'v1',
        kind: 'Service',
        metadata: {
          name: appSlug,
          namespace,
          labels: {
            app: appSlug,
          },
        },
        spec: {
          type: 'ClusterIP',
          selector: {
            app: appSlug,
          },
          ports: [
            {
              name: 'http',
              port: 80,
              targetPort: portNumber,
            },
          ],
        },
      };

      const host = `${appSlug}.pushr.localhost`;
      const ingressManifest = {
        apiVersion: 'networking.k8s.io/v1',
        kind: 'Ingress',
        metadata: {
          name: appSlug,
          namespace,
          annotations: {
            'cert-manager.io/cluster-issuer': 'pushr-selfsigned-issuer',
            'ingress.class': 'traefik',
          },
          labels: {
            app: appSlug,
          },
        },
        spec: {
          tls: [
            {
              hosts: [host],
              secretName: `${appSlug}-tls`,
            },
          ],
          rules: [
            {
              host,
              http: {
                paths: [
                  {
                    path: '/',
                    pathType: 'Prefix',
                    backend: {
                      service: {
                        name: appSlug,
                        port: {
                          number: 80,
                        },
                      },
                    },
                  },
                ],
              },
            },
          ],
        },
      };

      const coreApi = await getCoreApi();
      const appsApi = await getAppsApi();
      const networkingApi = await getNetworkingApi();

      // 7. Apply Service
      try {
        const existingSvc = await coreApi.readNamespacedService({ name: appSlug, namespace });
        const existingBody = existingSvc.body || existingSvc;
        serviceManifest.spec.clusterIP = existingBody.spec.clusterIP;
        serviceManifest.metadata.resourceVersion = existingBody.metadata.resourceVersion;
        await coreApi.replaceNamespacedService({ name: appSlug, namespace, body: serviceManifest });
        onLog(`[Pushr Deployer] Updated Service '${appSlug}'.\n`);
      } catch (err) {
        if (isNotFoundError(err)) {
          await coreApi.createNamespacedService({ namespace, body: serviceManifest });
          onLog(`[Pushr Deployer] Created Service '${appSlug}'.\n`);
        } else {
          throw err;
        }
      }

      // 8. Apply Deployment
      try {
        const existingDep = await appsApi.readNamespacedDeployment({ name: appSlug, namespace });
        const existingBody = existingDep.body || existingDep;
        deploymentManifest.metadata.resourceVersion = existingBody.metadata.resourceVersion;
        await appsApi.replaceNamespacedDeployment({ name: appSlug, namespace, body: deploymentManifest });
        onLog(`[Pushr Deployer] Updated Deployment '${appSlug}' (image: ${release.image}, config v${configVersion}).\n`);
      } catch (err) {
        if (isNotFoundError(err)) {
          await appsApi.createNamespacedDeployment({ namespace, body: deploymentManifest });
          onLog(`[Pushr Deployer] Created Deployment '${appSlug}' (image: ${release.image}, config v${configVersion}).\n`);
        } else {
          throw err;
        }
      }

      // 9. Apply Ingress
      try {
        const existingIng = await networkingApi.readNamespacedIngress({ name: appSlug, namespace });
        const existingBody = existingIng.body || existingIng;
        ingressManifest.metadata.resourceVersion = existingBody.metadata.resourceVersion;
        await networkingApi.replaceNamespacedIngress({ name: appSlug, namespace, body: ingressManifest });
        onLog(`[Pushr Deployer] Updated Ingress '${appSlug}'.\n`);
      } catch (err) {
        if (isNotFoundError(err)) {
          await networkingApi.createNamespacedIngress({ namespace, body: ingressManifest });
          onLog(`[Pushr Deployer] Created Ingress '${appSlug}'.\n`);
        } else {
          throw err;
        }
      }

      // 10. Watch Rollout Status
      onLog(`[Pushr Deployer] Watching rollout for '${appSlug}' (timeout ${timeoutMs / 1000}s)...\n`);
      const startTime = Date.now();
      let rolloutSuccess = false;
      let failureReason = null;

      while (Date.now() - startTime < timeoutMs) {
        await new Promise((r) => setTimeout(r, 2000));
        const depRes = await appsApi.readNamespacedDeployment({ name: appSlug, namespace });
        const dep = depRes.body || depRes;

        const generation = dep.metadata?.generation || 1;
        const observedGeneration = dep.status?.observedGeneration || 0;
        const replicas = dep.spec?.replicas || 2;
        const updatedReplicas = dep.status?.updatedReplicas || 0;
        const readyReplicas = dep.status?.readyReplicas || 0;
        const availableReplicas = dep.status?.availableReplicas || 0;

        if (
          observedGeneration >= generation &&
          updatedReplicas === replicas &&
          readyReplicas === replicas &&
          availableReplicas === replicas
        ) {
          rolloutSuccess = true;
          break;
        }

        const conditions = dep.status?.conditions || [];
        const progressingCond = conditions.find((c) => c.type === 'Progressing');
        if (progressingCond && progressingCond.status === 'False' && progressingCond.reason === 'ProgressDeadlineExceeded') {
          failureReason = `ProgressDeadlineExceeded: ${progressingCond.message}`;
          break;
        }

        // Check for crashing pods
        try {
          const podsRes = await coreApi.listNamespacedPod({
            namespace,
            labelSelector: `app=${appSlug}`,
          });
          const pods = podsRes.body?.items || podsRes.items || [];
          for (const pod of pods) {
            const statuses = pod.status?.containerStatuses || [];
            for (const s of statuses) {
              if (s.state?.waiting && s.state.waiting.reason === 'CrashLoopBackOff') {
                failureReason = `Pod ${pod.metadata.name} entered CrashLoopBackOff: ${s.state.waiting.message || ''}`;
                break;
              }
            }
            if (failureReason) break;
          }
          if (failureReason) break;
        } catch (_) {}
      }

      if (!rolloutSuccess) {
        const errMessage = failureReason || `Rollout timed out after ${timeoutMs / 1000}s. New pods failed readiness probe.`;
        throw new Error(errMessage);
      }

      // 11. Rollout succeeded: update lifecycle states
      // Supersede previously current releases first
      await Release.updateMany(
        {
          appSlug,
          lifecycle: 'current',
          _id: { $ne: release._id },
        },
        {
          $set: { lifecycle: 'superseded' },
        }
      );

      const deployedAt = new Date();
      release.deployStatus = 'deployed';
      release.deployedAt = deployedAt;
      release.deployError = null;
      release.lifecycle = 'current';
      await release.save();

      app.currentRelease = release._id;
      app.deployStatus = 'deployed';
      app.deployedAt = deployedAt;
      app.currentConfigVersion = configVersion;
      app.envVars = envObj;
      await app.save();

      onLog(`[Pushr Deployer] Rollout successful! App live at https://${host}\n`);

      return {
        status: 'deployed',
        appSlug,
        releaseId: release._id,
        url: `https://${host}`,
        deployedAt,
      };
    } catch (err) {
      onLog(`[Pushr Deployer ERROR] Deployment failed: ${err.message}\n`);
      release.deployStatus = 'failed';
      release.deployError = err.message;
      release.failReason = err.message;
      release.lifecycle = 'failed';
      await release.save();

      // Auto-rollback to last healthy release if available
      await this._performAutoRollback(app, release, onLog);

      throw err;
    }
  }

  /**
   * Automatically rolls back to the last healthy release, cleaning up any stuck ReplicaSets
   * and restoring the Deployment pod template (image and config).
   */
  async _performAutoRollback(app, failedRelease, onLog = () => {}) {
    const appSlug = app.slug;
    const namespace = `apps-${appSlug}`;

    try {
      const appsApi = await getAppsApi();

      // Find the last healthy release
      let healthyRelease = null;
      if (app.currentRelease && app.currentRelease.toString() !== (failedRelease._id || failedRelease.id).toString()) {
        healthyRelease = await Release.findById(app.currentRelease);
      }
      if (!healthyRelease || healthyRelease.deployStatus !== 'deployed') {
        healthyRelease = await Release.findOne({
          appSlug,
          lifecycle: { $in: ['current', 'superseded'] },
          deployStatus: 'deployed',
          image: { $ne: null },
          _id: { $ne: failedRelease._id },
        }).sort({ deployedAt: -1, createdAt: -1 });
      }

      if (!healthyRelease) {
        onLog(`[Pushr Auto-Rollback] No previous healthy release found for '${appSlug}'.\n`);
        app.deployStatus = 'failed';
        await app.save();
        return;
      }

      onLog(`[Pushr Auto-Rollback] Rolling back Deployment '${appSlug}' to healthy release ${healthyRelease._id} (commit: ${healthyRelease.shortSha}, image: ${healthyRelease.image}, config v${healthyRelease.configVersion || 1})...\n`);

      // 1. Revert Deployment pod template to healthy release
      let envPort = '8080';
      if (app.envVars) {
        envPort = (typeof app.envVars.get === 'function' ? app.envVars.get('PORT') : app.envVars.PORT) || '8080';
      }
      const portNumber = parseInt(envPort, 10) || 8080;

      const revertedManifest = this.buildDeploymentManifest({
        appSlug,
        namespace,
        image: healthyRelease.image,
        configVersion: healthyRelease.configVersion || 1,
        releaseId: healthyRelease._id,
        shortSha: healthyRelease.shortSha,
        portNumber,
      });

      try {
        const existingDep = await appsApi.readNamespacedDeployment({ name: appSlug, namespace });
        const existingBody = existingDep.body || existingDep;
        revertedManifest.metadata.resourceVersion = existingBody.metadata.resourceVersion;
        await appsApi.replaceNamespacedDeployment({ name: appSlug, namespace, body: revertedManifest });
        onLog(`[Pushr Auto-Rollback] Successfully replaced Deployment with healthy release image ${healthyRelease.image}.\n`);
      } catch (applyErr) {
        onLog(`[Pushr Auto-Rollback ERROR] Failed to replace Deployment: ${applyErr.message}\n`);
      }

      // 2. Clean up any stuck ReplicaSets created by the failed release
      try {
        const rsList = await appsApi.listNamespacedReplicaSet({ namespace, labelSelector: `app=${appSlug}` });
        const replicaSets = rsList.body?.items || rsList.items || [];
        for (const rs of replicaSets) {
          const rsLabels = rs.metadata?.labels || {};
          const rsRelId = rsLabels['pushr.io/release-id'];
          const failedRelIdStr = (failedRelease._id || failedRelease.id).toString();

          if (rsRelId === failedRelIdStr || (rs.spec?.template?.spec?.containers?.[0]?.image === failedRelease.image && failedRelease.image !== healthyRelease.image)) {
            onLog(`[Pushr Auto-Rollback] Removing unready ReplicaSet ${rs.metadata.name}...\n`);
            try {
              await appsApi.deleteNamespacedReplicaSet({ name: rs.metadata.name, namespace });
            } catch (_) {}
          }
        }
      } catch (rsErr) {
        console.warn(`[Auto-Rollback] Warning during ReplicaSet cleanup: ${rsErr.message}`);
      }

      // 3. Keep healthy release as current and app status healthy
      healthyRelease.lifecycle = 'current';
      await healthyRelease.save();

      app.currentRelease = healthyRelease._id;
      app.deployStatus = 'deployed';
      const healthyConfigVer = healthyRelease.configVersion || 1;
      app.currentConfigVersion = healthyConfigVer;
      const healthyEnv = await configService.getConfigVersion(appSlug, healthyConfigVer);
      app.envVars = healthyEnv;
      await app.save();

      onLog(`[Pushr Auto-Rollback] Auto-rollback complete. Healthy release ${healthyRelease._id} restored as current.\n`);
    } catch (rbErr) {
      console.error(`[Pushr Auto-Rollback ERROR] Failed to complete auto-rollback: ${rbErr.message}`);
      app.deployStatus = 'failed';
      await app.save();
    }
  }

  /**
   * Applies NetworkPolicy, ResourceQuota, and LimitRange to the app namespace
   * for zero-trust multi-tenant workload isolation and resource bounding.
   */
  async ensureNamespaceHardening(namespace, appSlug, onLog = () => {}) {
    const coreApi = await getCoreApi();
    const networkingApi = await getNetworkingApi();

    // 1. NetworkPolicy: deny cross-app traffic; allow Traefik ingress & DNS egress
    const networkPolicyManifest = {
      apiVersion: 'networking.k8s.io/v1',
      kind: 'NetworkPolicy',
      metadata: {
        name: 'isolation-policy',
        namespace,
        labels: {
          app: appSlug,
          'pushr.io/app': appSlug,
        },
      },
      spec: {
        podSelector: {},
        policyTypes: ['Ingress', 'Egress'],
        ingress: [
          {
            _from: [
              {
                namespaceSelector: {
                  matchLabels: {
                    'kubernetes.io/metadata.name': 'kube-system',
                  },
                },
              },
              {
                podSelector: {},
              },
            ],
            from: [
              {
                namespaceSelector: {
                  matchLabels: {
                    'kubernetes.io/metadata.name': 'kube-system',
                  },
                },
              },
              {
                podSelector: {},
              },
            ],
          },
        ],
        egress: [
          {
            to: [
              {
                namespaceSelector: {
                  matchLabels: {
                    'kubernetes.io/metadata.name': 'kube-system',
                  },
                },
              },
            ],
            ports: [
              { protocol: 'UDP', port: 53 },
              { protocol: 'TCP', port: 53 },
            ],
          },
          {
            to: [
              {
                ipBlock: {
                  cidr: '0.0.0.0/0',
                  except: [
                    '10.42.0.0/16',
                    '10.43.0.0/16',
                  ],
                },
              },
            ],
          },
        ],
      },
    };

    try {
      const existingNp = await networkingApi.readNamespacedNetworkPolicy({ name: 'isolation-policy', namespace });
      const existingBody = existingNp.body || existingNp;
      networkPolicyManifest.metadata.resourceVersion = existingBody.metadata.resourceVersion;
      await networkingApi.replaceNamespacedNetworkPolicy({ name: 'isolation-policy', namespace, body: networkPolicyManifest });
      onLog(`[Pushr Deployer] Updated NetworkPolicy 'isolation-policy' in '${namespace}'.\n`);
    } catch (err) {
      if (isNotFoundError(err)) {
        await networkingApi.createNamespacedNetworkPolicy({ namespace, body: networkPolicyManifest });
        onLog(`[Pushr Deployer] Created NetworkPolicy 'isolation-policy' in '${namespace}'.\n`);
      } else {
        throw err;
      }
    }

    // 2. ResourceQuota: bound compute and memory consumption per namespace
    const resourceQuotaManifest = {
      apiVersion: 'v1',
      kind: 'ResourceQuota',
      metadata: {
        name: 'default-quota',
        namespace,
        labels: {
          app: appSlug,
          'pushr.io/app': appSlug,
        },
      },
      spec: {
        hard: {
          'requests.cpu': '2',
          'requests.memory': '2Gi',
          'limits.cpu': '4',
          'limits.memory': '4Gi',
          pods: '10',
        },
      },
    };

    try {
      const existingQuota = await coreApi.readNamespacedResourceQuota({ name: 'default-quota', namespace });
      const existingBody = existingQuota.body || existingQuota;
      resourceQuotaManifest.metadata.resourceVersion = existingBody.metadata.resourceVersion;
      await coreApi.replaceNamespacedResourceQuota({ name: 'default-quota', namespace, body: resourceQuotaManifest });
      onLog(`[Pushr Deployer] Updated ResourceQuota 'default-quota' in '${namespace}'.\n`);
    } catch (err) {
      if (isNotFoundError(err)) {
        await coreApi.createNamespacedResourceQuota({ namespace, body: resourceQuotaManifest });
        onLog(`[Pushr Deployer] Created ResourceQuota 'default-quota' in '${namespace}'.\n`);
      } else {
        throw err;
      }
    }

    // 3. LimitRange: set default container resource requests & limits
    const limitRangeManifest = {
      apiVersion: 'v1',
      kind: 'LimitRange',
      metadata: {
        name: 'default-limits',
        namespace,
        labels: {
          app: appSlug,
          'pushr.io/app': appSlug,
        },
      },
      spec: {
        limits: [
          {
            type: 'Container',
            default: {
              cpu: '500m',
              memory: '512Mi',
            },
            defaultRequest: {
              cpu: '100m',
              memory: '128Mi',
            },
          },
        ],
      },
    };

    try {
      const existingLr = await coreApi.readNamespacedLimitRange({ name: 'default-limits', namespace });
      const existingBody = existingLr.body || existingLr;
      limitRangeManifest.metadata.resourceVersion = existingBody.metadata.resourceVersion;
      await coreApi.replaceNamespacedLimitRange({ name: 'default-limits', namespace, body: limitRangeManifest });
      onLog(`[Pushr Deployer] Updated LimitRange 'default-limits' in '${namespace}'.\n`);
    } catch (err) {
      if (isNotFoundError(err)) {
        await coreApi.createNamespacedLimitRange({ namespace, body: limitRangeManifest });
        onLog(`[Pushr Deployer] Created LimitRange 'default-limits' in '${namespace}'.\n`);
      } else {
        throw err;
      }
    }
  }
}

const deployer = new Deployer();
module.exports = deployer;
