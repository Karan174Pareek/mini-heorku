#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const https = require('https');
const readline = require('readline');
const { exec } = require('child_process');

const CONFIG_DIR = path.join(os.homedir(), '.pushr');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

function ensureConfigDir() {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  }
}

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, 'utf8');
      return JSON.parse(data);
    }
  } catch (_) {}
  return { apiUrl: process.env.PUSHR_API_URL || 'http://127.0.0.1:3000' };
}

function saveConfig(cfg) {
  ensureConfigDir();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), { mode: 0o600 });
}

function getApiUrl() {
  const cfg = loadConfig();
  return process.env.PUSHR_API_URL || cfg.apiUrl || 'http://127.0.0.1:3000';
}

function getToken() {
  const cfg = loadConfig();
  return process.env.PUSHR_TOKEN || cfg.token || null;
}

async function apiRequest(endpoint, options = {}) {
  const baseUrl = getApiUrl();
  const url = `${baseUrl}${endpoint}`;
  const token = getToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token && !headers['Authorization'] && !headers['authorization']) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const fetchOptions = {
    method: options.method || 'GET',
    headers,
  };

  if (options.body) {
    fetchOptions.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }

  const res = await fetch(url, fetchOptions);
  let json = null;
  const text = await res.text();
  try {
    json = JSON.parse(text);
  } catch (_) {
    json = { raw: text };
  }

  return { status: res.status, ok: res.ok, data: json };
}

async function promptInput(question, isPassword = false) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

// -------------------------------------------------------------
// CLI Commands
// -------------------------------------------------------------

async function cmdLogin(args) {
  let email = null;
  let password = null;
  let apiUrl = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--email' && args[i + 1]) email = args[++i];
    if (args[i] === '--password' && args[i + 1]) password = args[++i];
    if (args[i] === '--api-url' && args[i + 1]) apiUrl = args[++i];
  }

  if (apiUrl) {
    const cfg = loadConfig();
    cfg.apiUrl = apiUrl;
    saveConfig(cfg);
  }

  if (!email) email = await promptInput('Email: ');
  if (!password) password = await promptInput('Password: ', true);

  if (!email || !password) {
    console.error('Error: Email and password are required.');
    process.exit(1);
  }

  // Try login
  let res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });

  // If login fails with 401, check if user needs registration
  if (!res.ok) {
    console.log(`Login failed (${res.data.error || res.status}). Attempting registration...`);
    res = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: { email, password },
    });
  }

  if (!res.ok) {
    console.error(`Authentication error: ${res.data.error || 'Failed to authenticate'}`);
    process.exit(1);
  }

  const token = res.data.token;
  const cfg = loadConfig();
  cfg.token = token;
  cfg.email = email;
  if (apiUrl) cfg.apiUrl = apiUrl;
  saveConfig(cfg);

  console.log(`Successfully logged in as ${email}!`);
  console.log(`Token saved with restricted permissions (0600) to ${CONFIG_FILE}`);
}

async function cmdWhoami() {
  const res = await apiRequest('/api/auth/me');
  if (!res.ok) {
    console.error(`Error: Not logged in or token expired (${res.data.error || res.status}). Run 'pushr login'.`);
    process.exit(1);
  }
  console.log(`Logged in as: ${res.data.user?.email || 'authenticated user'} (ID: ${res.data.user?._id || res.data.user?.id || 'n/a'})`);
}

async function cmdLogout() {
  const cfg = loadConfig();
  delete cfg.token;
  delete cfg.email;
  saveConfig(cfg);
  console.log('Logged out successfully.');
}

async function cmdAppsCreate(args) {
  const slug = args[0];
  if (!slug) {
    console.error('Usage: pushr apps:create <slug>');
    process.exit(1);
  }

  const res = await apiRequest('/api/apps', {
    method: 'POST',
    body: { slug },
  });

  if (!res.ok) {
    console.error(`Error creating app '${slug}': ${res.data.error || res.status}`);
    process.exit(1);
  }

  console.log(`\n=== App '${slug}' Created Successfully! ===`);
  console.log(`  Git Remote : ${res.data.gitUrl}`);
  console.log(`  Push Token : ${res.data.pushToken}`);
  console.log(`  Public URL : https://${slug}.pushr.localhost\n`);
  console.log('To deploy, add the git remote to your project repository:');
  console.log(`  git remote add pushr http://git:${res.data.pushToken}@git.pushr.localhost/${slug}.git`);
  console.log(`  git push pushr main\n`);
}

async function cmdAppsList() {
  const res = await apiRequest('/api/apps');
  if (!res.ok) {
    console.error(`Error listing apps: ${res.data.error || res.status}`);
    process.exit(1);
  }

  const apps = Array.isArray(res.data) ? res.data : [];
  if (apps.length === 0) {
    console.log('No applications found. Create one with: pushr apps:create <slug>');
    return;
  }

  console.log('\n=== Your Applications ===\n');
  console.log('SLUG'.padEnd(24) + 'STATUS'.padEnd(14) + 'CONFIG VER'.padEnd(14) + 'URL');
  console.log('-'.repeat(80));
  for (const app of apps) {
    const slug = (app.slug || '').padEnd(24);
    const status = (app.deployStatus || 'pending').padEnd(14);
    const cfgVer = `v${app.currentConfigVersion || 1}`.padEnd(14);
    const url = `https://${app.slug}.pushr.localhost`;
    console.log(`${slug}${status}${cfgVer}${url}`);
  }
  console.log('');
}

async function cmdReleases(args) {
  const slug = args[0];
  if (!slug) {
    console.error('Usage: pushr releases <slug>');
    process.exit(1);
  }

  const res = await apiRequest(`/api/apps/${slug}/releases`);
  if (!res.ok) {
    console.error(`Error fetching releases for '${slug}': ${res.data.error || res.status}`);
    process.exit(1);
  }

  const releases = Array.isArray(res.data) ? res.data : [];
  if (releases.length === 0) {
    console.log(`No releases found for '${slug}'.`);
    return;
  }

  console.log(`\n=== Releases for '${slug}' ===\n`);
  console.log('RELEASE ID'.padEnd(28) + 'COMMIT'.padEnd(12) + 'LIFECYCLE'.padEnd(14) + 'DEPLOY STATUS'.padEnd(16) + 'CONFIG VER'.padEnd(12) + 'CREATED AT');
  console.log('-'.repeat(105));
  for (const rel of releases) {
    const id = (rel._id || '').padEnd(28);
    const commit = (rel.shortSha || (rel.commitSha ? rel.commitSha.substring(0, 7) : 'n/a')).padEnd(12);
    const lifecycle = (rel.lifecycle || 'n/a').padEnd(14);
    const deployStatus = (rel.deployStatus || rel.status || 'n/a').padEnd(16);
    const cfgVer = `v${rel.configVersion || 1}`.padEnd(12);
    const date = rel.createdAt ? new Date(rel.createdAt).toLocaleString() : 'n/a';
    console.log(`${id}${commit}${lifecycle}${deployStatus}${cfgVer}${date}`);
  }
  console.log('');
}

async function cmdRollback(args) {
  const slug = args[0];
  const releaseId = args[1];
  if (!slug || !releaseId) {
    console.error('Usage: pushr rollback <slug> <releaseId>');
    process.exit(1);
  }

  console.log(`Triggering rollback for app '${slug}' to release ${releaseId}...`);
  const res = await apiRequest(`/api/apps/${slug}/releases/${releaseId}/rollback`, {
    method: 'POST',
  });

  if (!res.ok) {
    console.error(`Rollback failed: ${res.data.error || res.status}`);
    process.exit(1);
  }

  console.log(`Successfully rolled back '${slug}' to release ${releaseId}!`);
  console.log(`  Lifecycle     : ${res.data.lifecycle}`);
  console.log(`  Config Version: v${res.data.configVersion || 1}`);
  console.log(`  Active URL    : ${res.data.url || `https://${slug}.pushr.localhost`}`);
}

async function cmdConfigSet(args) {
  const slug = args[0];
  const pairs = args.slice(1);

  if (!slug || pairs.length === 0) {
    console.error('Usage: pushr config:set <slug> KEY=VALUE [KEY2=VALUE2 ...]');
    process.exit(1);
  }

  const envVars = {};
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) {
      console.error(`Invalid pair '${pair}'. Format must be KEY=VALUE`);
      process.exit(1);
    }
    const key = pair.substring(0, idx).trim();
    const val = pair.substring(idx + 1);
    envVars[key] = val;
  }

  console.log(`Updating configuration for '${slug}' (${Object.keys(envVars).join(', ')})...`);
  const res = await apiRequest(`/api/apps/${slug}/config`, {
    method: 'PUT',
    body: { envVars },
  });

  if (!res.ok) {
    console.error(`Config update failed: ${res.data.error || res.status}`);
    process.exit(1);
  }

  console.log(`Config updated successfully!`);
  console.log(`  New Version : v${res.data.configVersion}`);
  console.log(`  Active Keys : ${(res.data.keys || []).join(', ')}`);
  console.log(`  Rolling restart triggered.`);
}

async function cmdConfigGet(args) {
  const slug = args[0];
  if (!slug) {
    console.error('Usage: pushr config:get <slug>');
    process.exit(1);
  }

  const res = await apiRequest(`/api/apps/${slug}/config`);
  if (!res.ok) {
    console.error(`Error fetching config for '${slug}': ${res.data.error || res.status}`);
    process.exit(1);
  }

  console.log(`\n=== Configuration Keys for '${slug}' (Version: v${res.data.configVersion || 1}) ===`);
  const keys = res.data.keys || [];
  if (keys.length === 0) {
    console.log('  No environment variables configured.');
  } else {
    for (const k of keys) {
      console.log(`  ${k} = [REDACTED/MASKED]`);
    }
  }
  console.log('');
}

async function cmdLogs(args) {
  const slug = args[0];
  let tail = 50;
  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--tail' && args[i + 1]) tail = parseInt(args[++i], 10);
  }

  if (!slug) {
    console.error('Usage: pushr logs <slug> [--tail <lines>]');
    process.exit(1);
  }

  const baseUrl = getApiUrl();
  const token = getToken();
  const url = `${baseUrl}/api/apps/${slug}/logs?tail=${tail}`;

  console.log(`Connecting to live logs for '${slug}' (tail: ${tail})...\n`);

  const reqOptions = {
    headers: {
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  };

  const client = baseUrl.startsWith('https') ? https : http;
  const req = client.get(url, reqOptions, (res) => {
    if (res.statusCode !== 200) {
      console.error(`Failed to stream logs (HTTP ${res.statusCode})`);
      res.pipe(process.stderr);
      return;
    }

    let buffer = '';
    res.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop(); // keep remainder

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const parsed = JSON.parse(line.substring(6));
            if (parsed.log) {
              process.stdout.write(`${parsed.log}\n`);
            }
          } catch (_) {
            process.stdout.write(`${line.substring(6)}\n`);
          }
        }
      }
    });

    res.on('end', () => {
      console.log('\n[Log stream ended]');
    });
  });

  req.on('error', (err) => {
    console.error('Log stream connection error:', err.message);
  });

  process.on('SIGINT', () => {
    req.destroy();
    console.log('\nDisconnected from logs.');
    process.exit(0);
  });
}

async function cmdOpen(args) {
  const slug = args[0];
  if (!slug) {
    console.error('Usage: pushr open <slug>');
    process.exit(1);
  }

  const url = `https://${slug}.pushr.localhost`;
  console.log(`Opening ${url}...`);

  const cmd = process.platform === 'win32' ? `start ${url}` : process.platform === 'darwin' ? `open ${url}` : `xdg-open ${url}`;
  exec(cmd);
}

function showHelp() {
  console.log(`
Pushr CLI - Developer-first PaaS on Kubernetes

USAGE:
  pushr <command> [arguments...]

COMMANDS:
  login                     Authenticate with Pushr API and store credentials
  whoami                    Display currently logged-in user
  logout                    Clear stored authentication credentials
  apps:create <slug>        Create a new application and bare git repository
  apps:list                 List all applications owned by your account
  releases <slug>           List release history and deployment lifecycle
  rollback <slug> <id>      Roll back application to a specific release ID
  config:set <slug> K=V...  Set environment variables and trigger rolling update
  config:get <slug>         List configured environment variable keys
  logs <slug> [--tail N]    Stream live container logs via SSE
  open <slug>               Open live app URL in browser
  help                      Show this help message

OPTIONS:
  --api-url <url>           Override API base URL (default: http://127.0.0.1:3000)
  --email <email>           Email for non-interactive login
  --password <password>     Password for non-interactive login
`);
}

// -------------------------------------------------------------
// Entry Point
// -------------------------------------------------------------

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'help';
  const cmdArgs = args.slice(1);

  try {
    switch (command) {
      case 'login':
        await cmdLogin(cmdArgs);
        break;
      case 'whoami':
        await cmdWhoami();
        break;
      case 'logout':
        await cmdLogout();
        break;
      case 'apps:create':
      case 'create':
        await cmdAppsCreate(cmdArgs);
        break;
      case 'apps:list':
      case 'apps':
        await cmdAppsList();
        break;
      case 'releases':
        await cmdReleases(cmdArgs);
        break;
      case 'rollback':
        await cmdRollback(cmdArgs);
        break;
      case 'config:set':
        await cmdConfigSet(cmdArgs);
        break;
      case 'config:get':
        await cmdConfigGet(cmdArgs);
        break;
      case 'logs':
        await cmdLogs(cmdArgs);
        break;
      case 'open':
        await cmdOpen(cmdArgs);
        break;
      case 'help':
      case '--help':
      case '-h':
      default:
        showHelp();
        break;
    }
  } catch (err) {
    console.error('Fatal CLI Error:', err.message);
    process.exit(1);
  }
}

main();
