const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const App = require('../models/App');
const Release = require('../models/Release');
const { getAppsApi } = require('../services/k8s');
const gitServerClient = require('../services/gitServerClient');
const appLock = require('../services/appLock');
const configService = require('../services/configService');
const deployer = require('../services/deployer/Deployer');

/**
 * POST /api/apps
 * Creates a new application record, initializes the bare git repo with post-receive hook,
 * and returns the push token (stored hashed).
 */
router.post('/', async (req, res) => {
  try {
    const { slug } = req.body;
    if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
      return res.status(400).json({ error: 'Valid slug (lowercase alphanumeric with hyphens) is required' });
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
 * Lists all applications.
 */
router.get('/', async (req, res) => {
  try {
    const apps = await App.find().populate('currentRelease').sort({ createdAt: -1 });
    res.json(apps);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/apps/:slug
 * Retrieves app details including current release and deployment status.
 */
router.get('/:slug', async (req, res) => {
  try {
    const app = await App.findOne({ slug: req.params.slug }).populate('currentRelease');
    if (!app) {
      return res.status(404).json({ error: 'App not found' });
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
router.get('/:slug/releases', async (req, res) => {
  try {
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
 * Rejects rollback to releases that never built successfully with HTTP 400.
 */
router.post('/:slug/releases/:id/rollback', async (req, res) => {
  const { slug, id } = req.params;
  try {
    return await appLock.withLock(slug, async () => {
      const app = await App.findOne({ slug });
      if (!app) {
        return res.status(404).json({ error: 'App not found' });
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
router.get('/:slug/config', async (req, res) => {
  const { slug } = req.params;
  try {
    const app = await App.findOne({ slug });
    if (!app) {
      return res.status(404).json({ error: 'App not found' });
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
router.put('/:slug/config', async (req, res) => {
  const { slug } = req.params;
  const updates = req.body.envVars || req.body || {};
  try {
    return await appLock.withLock(slug, async () => {
      let app = await App.findOne({ slug });
      if (!app) {
        return res.status(404).json({ error: 'App not found' });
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

          // deployer.deploy will handle updating app.envVars and app.currentConfigVersion on success,
          // or autoRollback will restore healthy release and healthy config on failure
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
        message: `Key '${keyToDelete}' deleted`,
        configVersion: nextVersion,
        keys: Object.keys(currentMap),
        releaseId: newRelease ? newRelease._id : null,
      });
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

router.delete('/:slug/config/:key', handleConfigDelete);
router.delete('/:slug/config', handleConfigDelete);

/**
 * GET /api/apps/:slug/status
 * Queries live Kubernetes Deployment status for the app.
 */
router.get('/:slug/status', async (req, res) => {
  try {
    const appSlug = req.params.slug;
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
router.delete('/:slug', async (req, res) => {
  try {
    const slug = req.params.slug;
    await App.findOneAndDelete({ slug });
    await Release.deleteMany({ appSlug: slug });
    await gitServerClient.deleteRepo(slug);
    res.json({ message: `App '${slug}' deleted successfully` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
