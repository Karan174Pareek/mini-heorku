const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const mongoose = require('mongoose');
const { spawn } = require('child_process');
const App = require('../models/App');
const Release = require('../models/Release');
const { getAppsApi } = require('../services/k8s');
const gitServerClient = require('../services/gitServerClient');
const appLock = require('../services/appLock');
const configService = require('../services/configService');
const deployer = require('../services/deployer/Deployer');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const RESERVED_SLUGS = new Set([
  'api', 'admin', 'git', 'internal', 'pushr', 'system', 'dashboard', 'auth',
  'health', 'metrics', 'config', 'root', 'kube-system', 'default', 'kube-public',
  'kube-node-lease', 'cert-manager', 'pushr-system', 'pushr-builds', 'pushr-registry'
]);

/**
 * Checks if the caller has permission to view or mutate the target app.
 * Internal secret callers are always allowed.
 * Authenticated users must be the app's owner if ownerId is set.
 */
function verifyAppOwnership(app, req) {
  if (req.isInternal) return true;
  if (!app) return false;
  if (app.ownerId) {
    if (!req.user || app.ownerId.toString() !== req.user.userId) {
      return false;
    }
  }
  return true;
}

/**
 * POST /api/apps
 * Creates a new application record, initializes the bare git repo with post-receive hook,
 * and returns the push token (stored hashed).
 */
router.post('/', optionalAuth, async (req, res) => {
  try {
    const { slug } = req.body;
    if (!slug || typeof slug !== 'string' || slug.length > 63 || !/^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$/.test(slug)) {
      return res.status(400).json({ error: 'Valid slug required: 1-63 lowercase alphanumeric characters and hyphens, starting and ending with an alphanumeric character (no uppercase, underscores, or unicode)' });
    }

    if (RESERVED_SLUGS.has(slug)) {
      return res.status(400).json({ error: `Slug '${slug}' is reserved and cannot be used for an application` });
    }

    let app = await App.findOne({ slug });
    if (app) {
      return res.status(409).json({ error: `App '${slug}' already exists` });
    }

    // Generate cryptographically secure push token
    const rawToken = `pushr_tok_${crypto.randomBytes(16).toString('hex')}`;
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    app = new App({
      slug,
      ownerId: req.user ? req.user.userId : null,
      gitTokenHash: tokenHash,
      envVars: {},
      currentConfigVersion: 1,
    });
    await app.save();

    // Initialize bare repo on PVC and install executable LF hook
    await gitServerClient.initRepo(slug);

    res.status(201).json({
      message: 'App created successfully',
      slug,
      gitUrl: `http://git.pushr.localhost/${slug}.git`,
      pushToken: rawToken,
    });
  } catch (err) {
    console.error('Error creating app:', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/apps
 * Lists applications accessible to the current caller.
 * Users see only their own apps. Internal callers see all apps.
 */
router.get('/', optionalAuth, async (req, res) => {
  try {
    if (!req.isInternal && !req.user) {
      return res.status(401).json({ error: 'Unauthorized: Missing or invalid Authorization header' });
    }
    let query = {};
    if (!req.isInternal && req.user) {
      query = { ownerId: req.user.userId };
    }
    const apps = await App.find(query).populate('currentRelease').sort({ createdAt: -1 });
    res.json(apps);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/apps/:slug
 * Retrieves app details including current release and deployment status.
 */
router.get('/:slug', optionalAuth, async (req, res) => {
  try {
    const app = await App.findOne({ slug: req.params.slug }).populate('currentRelease');
    if (!app) {
      return res.status(404).json({ error: 'App not found' });
    }
    if (!verifyAppOwnership(app, req)) {
      return res.status(403).json({ error: 'Forbidden: you do not have permission to access this application' });
    }
    res.json({
      slug: app.slug,
      currentRelease: app.currentRelease,
      currentConfigVersion: app.currentConfigVersion || 1,
      deployStatus: app.deployStatus,
      deployedAt: app.deployedAt,
      url: `https://${app.slug}.pushr.localhost`,
      createdAt: app.createdAt,
      updatedAt: app.updatedAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/apps/:slug/releases
 * Lists releases for an app, newest first. Preserves metadata for at least the last 10 releases.
 */
router.get('/:slug/releases', optionalAuth, async (req, res) => {
  try {
    const app = await App.findOne({ slug: req.params.slug });
    if (!app) {
      return res.status(404).json({ error: 'App not found' });
    }
    if (!verifyAppOwnership(app, req)) {
      return res.status(403).json({ error: 'Forbidden: you do not have permission to access this application' });
    }
    const releases = await Release.find({ appSlug: req.params.slug }).sort({ createdAt: -1 });
    res.json(releases);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/apps/:slug/releases/:id/rollback
 * Manual rollback: redeploys the target release image and config version with NO rebuild Job.
 * Rolled-back release becomes current, previous becomes superseded.
 * Rejects rollback to releases that failed or never deployed with HTTP 400.
 */
router.post('/:slug/releases/:id/rollback', optionalAuth, async (req, res) => {
  const { slug, id } = req.params;
  try {
    return await appLock.withLock(slug, async () => {
      const app = await App.findOne({ slug });
      if (!app) {
        return res.status(404).json({ error: 'App not found' });
      }
      if (!verifyAppOwnership(app, req)) {
        return res.status(403).json({ error: 'Forbidden: you do not have permission to access this application' });
      }

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ error: 'Release not found for this app' });
      }

      const release = await Release.findById(id);
      if (!release || release.appSlug !== slug) {
        return res.status(404).json({ error: 'Release not found for this app' });
      }

      // Reject rollback to a release that failed build or deploy
      if (release.status !== 'succeeded' || !release.image || release.deployStatus === 'failed' || release.lifecycle === 'failed') {
        return res.status(400).json({
          error: 'Cannot rollback to a release that failed or never deployed successfully',
        });
      }

      // Redeploy stored image & config with NO rebuild
      const deployResult = await deployer.deploy(release);

      return res.json({
        message: 'Rollback complete',
        appSlug: slug,
        releaseId: release._id,
        status: release.deployStatus,
        lifecycle: release.lifecycle,
        configVersion: release.configVersion,
        ...deployResult,
      });
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/apps/:slug/config
 * Returns keys only; values are never exposed.
 */
router.get('/:slug/config', optionalAuth, async (req, res) => {
  const { slug } = req.params;
  try {
    const app = await App.findOne({ slug });
    if (!app) {
      return res.status(404).json({ error: 'App not found' });
    }
    if (!verifyAppOwnership(app, req)) {
      return res.status(403).json({ error: 'Forbidden: you do not have permission to access this application' });
    }
    const version = app.currentConfigVersion || 1;
    const keys = await configService.getConfigKeys(slug, version);
    return res.json({
      appSlug: slug,
      configVersion: version,
      keys,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/apps/:slug/config
 * Sets or updates configuration variables, creates a new Secret version `<slug>-env-v<N>`,
 * and triggers a rolling restart with a new release record referencing the new config version.
 * Secret values never appear in logs.
 */
router.put('/:slug/config', optionalAuth, async (req, res) => {
  const { slug } = req.params;
  const updates = req.body.envVars || req.body || {};
  try {
    return await appLock.withLock(slug, async () => {
      let app = await App.findOne({ slug });
      if (!app) {
        return res.status(404).json({ error: 'App not found' });
      }
      if (!verifyAppOwnership(app, req)) {
        return res.status(403).json({ error: 'Forbidden: you do not have permission to access this application' });
      }

      const currentMap = app.envVars ? (typeof app.envVars.entries === 'function' ? Object.fromEntries(app.envVars.entries()) : app.envVars) : {};
      const newMap = { ...currentMap };
      for (const [k, v] of Object.entries(updates)) {
        if (v !== undefined && v !== null) {
          newMap[k] = String(v);
        }
      }
      const nextVersion = (app.currentConfigVersion || 1) + 1;

      // Save versioned Secret in K8s for nextVersion
      await configService.saveConfigVersion(slug, nextVersion, newMap);

      let newRelease = null;
      if (app.currentRelease) {
        const currentRel = await Release.findById(app.currentRelease);
        if (currentRel && currentRel.image) {
          newRelease = new Release({
            appSlug: slug,
            commitSha: currentRel.commitSha,
            shortSha: currentRel.shortSha,
            ref: currentRel.ref,
            strategy: currentRel.strategy,
            image: currentRel.image,
            digest: currentRel.digest,
            configVersion: nextVersion,
            status: 'succeeded',
            deployStatus: 'deploying',
            lifecycle: 'pending',
          });
          await newRelease.save();

          await deployer.deploy(newRelease);
        }
      } else {
        app.envVars = newMap;
        app.currentConfigVersion = nextVersion;
        await app.save();
      }

      const keys = Object.keys(newMap);
      return res.json({
        message: 'Configuration updated successfully',
        configVersion: nextVersion,
        keys,
        releaseId: newRelease ? newRelease._id : null,
      });
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * DELETE /api/apps/:slug/config/:key and DELETE /api/apps/:slug/config
 * Removes an env var, increments config version, and triggers a rolling update.
 */
const handleConfigDelete = async (req, res) => {
  const { slug } = req.params;
  const keyToDelete = req.params.key || req.body.key || req.query.key;
  if (!keyToDelete) {
    return res.status(400).json({ error: 'Key to delete is required' });
  }

  try {
    return await appLock.withLock(slug, async () => {
      let app = await App.findOne({ slug });
      if (!app) {
        return res.status(404).json({ error: 'App not found' });
      }
      if (!verifyAppOwnership(app, req)) {
        return res.status(403).json({ error: 'Forbidden: you do not have permission to access this application' });
      }

      const currentMap = app.envVars ? (typeof app.envVars.entries === 'function' ? Object.fromEntries(app.envVars.entries()) : app.envVars) : {};
      delete currentMap[keyToDelete];
      const nextVersion = (app.currentConfigVersion || 1) + 1;

      // Save versioned Secret in K8s for nextVersion
      await configService.saveConfigVersion(slug, nextVersion, currentMap);

      let newRelease = null;
      if (app.currentRelease) {
        const currentRel = await Release.findById(app.currentRelease);
        if (currentRel && currentRel.image) {
          newRelease = new Release({
            appSlug: slug,
            commitSha: currentRel.commitSha,
            shortSha: currentRel.shortSha,
            ref: currentRel.ref,
            strategy: currentRel.strategy,
            image: currentRel.image,
            digest: currentRel.digest,
            configVersion: nextVersion,
            status: 'succeeded',
            deployStatus: 'deploying',
            lifecycle: 'pending',
          });
          await newRelease.save();

          await deployer.deploy(newRelease);
        }
      } else {
        app.envVars = currentMap;
        app.currentConfigVersion = nextVersion;
        await app.save();
      }

      return res.json({
        message: `Key '${keyToDelete}' deleted successfully`,
        configVersion: nextVersion,
        keys: Object.keys(currentMap),
        releaseId: newRelease ? newRelease._id : null,
      });
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

router.delete('/:slug/config/:key', optionalAuth, handleConfigDelete);
router.delete('/:slug/config', optionalAuth, handleConfigDelete);

/**
 * GET /api/apps/:slug/logs
 * Streams live pod logs via Server-Sent Events (SSE).
 */
router.get('/:slug/logs', optionalAuth, async (req, res) => {
  try {
    const slug = req.params.slug;
    const app = await App.findOne({ slug });
    if (!app) {
      return res.status(404).json({ error: 'App not found' });
    }
    if (!verifyAppOwnership(app, req)) {
      return res.status(403).json({ error: 'Forbidden: you do not have permission to access this application' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (res.flushHeaders) res.flushHeaders();

    res.write(`data: ${JSON.stringify({ log: `[Pushr Logs] Connected to live logs for '${slug}'` })}\n\n`);

    const tail = parseInt(req.query.tail || '50', 10);
    const kLogs = spawn('kubectl', [
      'logs',
      '-f',
      '-n', `apps-${slug}`,
      '-l', `app=${slug}`,
      `--tail=${tail}`,
    ]);

    kLogs.stdout.on('data', (chunk) => {
      const lines = chunk.toString().split('\n');
      for (const line of lines) {
        if (line.trim().length > 0) {
          res.write(`data: ${JSON.stringify({ log: line })}\n\n`);
        }
      }
    });

    kLogs.stderr.on('data', (chunk) => {
      const msg = chunk.toString().trim();
      if (msg) {
        res.write(`data: ${JSON.stringify({ log: `[info] ${msg}` })}\n\n`);
      }
    });

    kLogs.on('close', (code) => {
      res.write(`data: ${JSON.stringify({ log: `[Pushr Logs] Stream ended (code ${code})` })}\n\n`);
      res.end();
    });

    req.on('close', () => {
      try {
        kLogs.kill();
      } catch (_) {}
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/apps/:slug/status
 * Queries live Kubernetes Deployment status for the app.
 */
router.get('/:slug/status', optionalAuth, async (req, res) => {
  try {
    const appSlug = req.params.slug;
    const app = await App.findOne({ slug: appSlug });
    if (!app) {
      return res.status(404).json({ error: 'App not found' });
    }
    if (!verifyAppOwnership(app, req)) {
      return res.status(403).json({ error: 'Forbidden: you do not have permission to access this application' });
    }

    const namespace = `apps-${appSlug}`;
    const appsApi = await getAppsApi();

    let deployment = null;
    try {
      const depRes = await appsApi.readNamespacedDeployment({ name: appSlug, namespace });
      deployment = depRes.body || depRes;
    } catch (err) {
      if (err?.response?.statusCode === 404 || err?.statusCode === 404 || err?.code === 404) {
        return res.status(404).json({ error: `Deployment '${appSlug}' not found in namespace '${namespace}'` });
      }
      throw err;
    }

    res.json({
      appSlug,
      namespace,
      replicas: deployment.spec?.replicas || 0,
      updatedReplicas: deployment.status?.updatedReplicas || 0,
      readyReplicas: deployment.status?.readyReplicas || 0,
      availableReplicas: deployment.status?.availableReplicas || 0,
      conditions: deployment.status?.conditions || [],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * DELETE /api/apps/:slug
 * Deletes an application, its releases, and its bare repo.
 */
router.delete('/:slug', optionalAuth, async (req, res) => {
  try {
    const slug = req.params.slug;
    const app = await App.findOne({ slug });
    if (!app) {
      return res.status(404).json({ error: 'App not found' });
    }
    if (!verifyAppOwnership(app, req)) {
      return res.status(403).json({ error: 'Forbidden: you do not have permission to access this application' });
    }

    await App.findOneAndDelete({ slug });
    await Release.deleteMany({ appSlug: slug });
    await gitServerClient.deleteRepo(slug);
    res.json({ message: `App '${slug}' deleted successfully` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
