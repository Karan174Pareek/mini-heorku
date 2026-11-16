const { getCoreApi, ensureNamespace, isNotFoundError } = require('./k8s');

/**
 * Service for managing versioned Kubernetes Secrets per app.
 * Each configuration version is stored as a Secret named `<slug>-env-v<N>`
 * in the app's isolated namespace `apps-<slug>`.
 * Retains the last 10 configuration versions.
 */
class ConfigService {
  getSecretName(slug, version) {
    return `${slug}-env-v${version || 1}`;
  }

  /**
   * Creates or updates a versioned Secret in apps-<slug>.
   *
   * @param {string} slug - App slug
   * @param {number} version - Config version number
   * @param {Object} envVars - Key-value environment variables
   */
  async saveConfigVersion(slug, version, envVars = {}) {
    const namespace = `apps-${slug}`;
    await ensureNamespace(namespace);

    const secretName = this.getSecretName(slug, version);
    const coreApi = await getCoreApi();

    // Convert all values to base64 for Secret data
    const data = {};
    for (const [key, val] of Object.entries(envVars)) {
      if (val !== undefined && val !== null) {
        data[String(key)] = Buffer.from(String(val)).toString('base64');
      }
    }

    const secretManifest = {
      apiVersion: 'v1',
      kind: 'Secret',
      metadata: {
        name: secretName,
        namespace,
        labels: {
          app: slug,
          'pushr.io/app': slug,
          'pushr.io/config-version': String(version),
        },
      },
      type: 'Opaque',
      data,
    };

    try {
      const existing = await coreApi.readNamespacedSecret({ name: secretName, namespace });
      const existingBody = existing.body || existing;
      secretManifest.metadata.resourceVersion = existingBody.metadata.resourceVersion;
      await coreApi.replaceNamespacedSecret({ name: secretName, namespace, body: secretManifest });
    } catch (err) {
      if (isNotFoundError(err)) {
        await coreApi.createNamespacedSecret({ namespace, body: secretManifest });
      } else {
        throw err;
      }
    }

    // Retain only the last 10 versions
    await this.pruneOldVersions(slug, version);
  }

  /**
   * Retrieves key-value pairs for a specific config version.
   *
   * @param {string} slug
   * @param {number} version
   * @returns {Promise<Object>}
   */
  async getConfigVersion(slug, version) {
    const namespace = `apps-${slug}`;
    const secretName = this.getSecretName(slug, version);
    const coreApi = await getCoreApi();

    try {
      const res = await coreApi.readNamespacedSecret({ name: secretName, namespace });
      const secret = res.body || res;
      const rawData = secret.data || {};
      const decoded = {};
      for (const [key, b64] of Object.entries(rawData)) {
        decoded[key] = Buffer.from(b64, 'base64').toString('utf8');
      }
      return decoded;
    } catch (err) {
      if (isNotFoundError(err)) {
        return {};
      }
      throw err;
    }
  }

  /**
   * Returns only the variable keys for a specific config version (values masked/omitted).
   *
   * @param {string} slug
   * @param {number} version
   * @returns {Promise<string[]>}
   */
  async getConfigKeys(slug, version) {
    const config = await this.getConfigVersion(slug, version);
    return Object.keys(config);
  }

  /**
   * Deletes secrets older than 10 versions back.
   */
  async pruneOldVersions(slug, currentVersion) {
    if (currentVersion <= 10) return;
    const namespace = `apps-${slug}`;
    const coreApi = await getCoreApi();

    const pruneBelowVersion = currentVersion - 10;
    for (let v = 1; v <= pruneBelowVersion; v++) {
      const oldSecret = this.getSecretName(slug, v);
      try {
        await coreApi.deleteNamespacedSecret({ name: oldSecret, namespace });
      } catch (err) {
        if (!isNotFoundError(err)) {
          console.warn(`Could not prune old secret ${oldSecret}:`, err.message);
        }
      }
    }
  }
}

const configService = new ConfigService();
module.exports = configService;

