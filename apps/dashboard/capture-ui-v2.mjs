import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../../docs/evidence/screenshots/ui-v2');
fs.mkdirSync(outDir, { recursive: true });

const DASHBOARD_URL = 'http://127.0.0.1:5173';
const API_URL = 'http://127.0.0.1:3000';
const INTERNAL_SECRET = 'pushr_internal_shared_secret_2026';

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    localStorage.setItem('pushr_theme', t);
    document.documentElement.setAttribute('data-theme', t);
  }, theme);
  await page.waitForTimeout(150);
}

async function shot(page, name) {
  const filePath = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: filePath });
  console.log(`[ui-v2] Saved ${name}.png`);
}

function initAndPushRepo(appSlug, pushToken, opts = {}) {
  const { broken = false, version = 'v1' } = opts;
  const tmpRepo = path.join(os.tmpdir(), `pushr-uiv2-${appSlug}-${Date.now().toString(36)}`);
  fs.mkdirSync(tmpRepo, { recursive: true });
  execSync('git init -b main', { cwd: tmpRepo, stdio: 'ignore' });
  execSync('git config user.email "uiv2@pushr.io"', { cwd: tmpRepo, stdio: 'ignore' });
  execSync('git config user.name "Pushr UIv2"', { cwd: tmpRepo, stdio: 'ignore' });

  fs.writeFileSync(
    path.join(tmpRepo, 'package.json'),
    JSON.stringify({ name: appSlug, version: '1.0.0', scripts: { start: 'node server.js' } }, null, 2)
  );

  if (broken) {
    // Valid build that deliberately fails readiness probe (/health returns 500) so rollout marks failed
    fs.writeFileSync(
      path.join(tmpRepo, 'server.js'),
      `const http = require('http');
const port = process.env.PORT || 3000;
http.createServer((req, res) => {
  res.writeHead(500, { 'Content-Type': 'text/plain' });
  res.end('probe-fail');
}).listen(port, () => console.log('Broken probe server listening on ' + port));\n`
    );
  } else {
    fs.writeFileSync(
      path.join(tmpRepo, 'server.js'),
      `const http = require('http');
const port = process.env.PORT || 3000;
http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', version: '${version}' }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Pushr ${appSlug} ${version}');
}).listen(port, () => console.log('Listening on ' + port + ' (${version})'));\n`
    );
  }

  fs.writeFileSync(
    path.join(tmpRepo, 'Dockerfile'),
    `FROM node:20-alpine
WORKDIR /app
COPY package.json server.js ./
EXPOSE 3000
CMD ["node", "server.js"]\n`
  );

  execSync('git add .', { cwd: tmpRepo, stdio: 'ignore' });
  execSync(`git commit -m "chore: ${broken ? 'broken probe' : version}"`, { cwd: tmpRepo, stdio: 'ignore' });

  const pushUrl = `http://git:${pushToken}@git.pushr.localhost/${appSlug}.git`;
  execSync(`git -c credential.helper= push ${pushUrl} main`, { cwd: tmpRepo, stdio: 'ignore' });
  fs.rmSync(tmpRepo, { recursive: true, force: true });
}

async function waitForReleaseDone(appSlug, minCount = 1) {
  for (let i = 0; i < 80; i++) {
    const res = await fetch(`${API_URL}/api/apps/${appSlug}/releases`, {
      headers: { 'X-Pushr-Internal-Secret': INTERNAL_SECRET },
    });
    const rels = await res.json();
    if (Array.isArray(rels) && rels.length >= minCount) {
      const latest = rels[0];
      if (['deployed', 'failed'].includes(latest.deployStatus) || latest.status === 'failed') {
        return rels;
      }
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`Timed out waiting for release on ${appSlug}`);
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // 1. Login page (desktop dark/light + mobile dark)
  await page.goto(`${DASHBOARD_URL}/login`);
  await page.waitForSelector('h1:has-text("Pushr Operations Console")', { timeout: 10000 });
  await setTheme(page, 'dark');
  await shot(page, '01-login-desktop-dark');
  await setTheme(page, 'light');
  await shot(page, '02-login-desktop-light');
  await page.setViewportSize({ width: 390, height: 844 });
  await setTheme(page, 'dark');
  await shot(page, '03-login-mobile-dark');
  await page.setViewportSize({ width: 1440, height: 900 });

  // Register fresh user via UI
  const ts = Date.now().toString(36);
  const email = `uiv2-${ts}@pushr.io`;
  const password = 'Password123!';
  await page.click('button:has-text("Register here")');
  await page.fill('#auth-email', email);
  await page.fill('#auth-password', password);
  await page.click('button[type="submit"]');
  await page.waitForSelector('[data-testid="apps-empty-state"]', { timeout: 15000 });

  // 2. Empty state (desktop dark + mobile dark)
  await setTheme(page, 'dark');
  await shot(page, '04-empty-desktop-dark');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, '05-empty-mobile-dark');
  await page.setViewportSize({ width: 1440, height: 900 });

  // 3. Error state via intercepted /api/apps 500
  await page.route('**/api/apps', (route) => {
    if (route.request().method() === 'GET') {
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Control plane database connection timed out' }),
      });
    } else {
      route.continue();
    }
  });
  await page.click('button[aria-label="Refresh applications"]');
  await page.waitForSelector('[data-testid="apps-error-banner"]', { timeout: 5000 });
  await shot(page, '06-error-desktop-dark');
  await setTheme(page, 'light');
  await shot(page, '07-error-desktop-light');
  await page.unroute('**/api/apps');
  await setTheme(page, 'dark');

  // 4. Create App 1 via UI flow (Step 1 + Step 2 screenshots)
  const app1 = `api-core-${ts.slice(-4)}`;
  const app2 = `worker-edge-${ts.slice(-4)}`;
  await page.click('[data-testid="create-app-btn"]');
  await page.waitForSelector('#app-slug-input', { timeout: 5000 });
  await page.fill('#app-slug-input', app1);
  await shot(page, '08-create-step1-desktop-dark');
  await page.click('button:has-text("Create Application")');
  await page.waitForSelector('text=/pushr_tok_/', { timeout: 10000 });
  await shot(page, '09-create-step2-desktop-dark');

  const tok1 = (await page.locator('text=/pushr_tok_/').first().innerText()).trim();

  // Create App 2 via API using user's JWT so Apps List has 2 apps
  const jwt = await page.evaluate(() => localStorage.getItem('pushr_token'));
  const res2 = await fetch(`${API_URL}/api/apps`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: JSON.stringify({ slug: app2 }),
  });
  const data2 = await res2.json();
  const tok2 = data2.pushToken;

  // Push v1 to app1 (deployed), push v1 to app2 (deployed), then push broken Dockerfile build or failing probe to app1
  //Wait: faster failed release = broken Dockerfile (Kaniko fails in ~20s vs 120s rollout timeout!)
  console.log(`[ui-v2] Pushing v1 for ${app1} and ${app2}...`);
  initAndPushRepo(app1, tok1, { version: 'v1' });
  initAndPushRepo(app2, tok2, { version: 'v1' });
  await waitForReleaseDone(app1, 1);
  await waitForReleaseDone(app2, 1);

  // Trigger config update on app1 to produce a superseded v1 + current v2 release
  await fetch(`${API_URL}/api/apps/${app1}/config`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: JSON.stringify({ envVars: { LOG_LEVEL: 'info', SERVICE_MODE: 'production' } }),
  });
  await waitForReleaseDone(app1, 2);

  // Push a broken Dockerfile to app1 so release #3 is a genuine failed release!
  const tmpFail = path.join(os.tmpdir(), `pushr-uiv2-fail-${Date.now().toString(36)}`);
  fs.mkdirSync(tmpFail, { recursive: true });
  execSync('git init -b main', { cwd: tmpFail, stdio: 'ignore' });
  execSync('git config user.email "uiv2@pushr.io"', { cwd: tmpFail, stdio: 'ignore' });
  execSync('git config user.name "Pushr UIv2"', { cwd: tmpFail, stdio: 'ignore' });
  fs.writeFileSync(path.join(tmpFail, 'Dockerfile'), 'FROM node:20-alpine\nRUN nonexistent_command_fail_on_purpose\n');
  execSync('git add .', { cwd: tmpFail, stdio: 'ignore' });
  execSync('git commit -m "chore: broken dockerfile"', { cwd: tmpFail, stdio: 'ignore' });
  execSync(`git -c credential.helper= push --force http://git:${tok1}@git.pushr.localhost/${app1}.git main`, { cwd: tmpFail, stdio: 'pipe' });
  fs.rmSync(tmpFail, { recursive: true, force: true });
  await waitForReleaseDone(app1, 3);

  // 5. Apps List with 2 real apps (desktop dark/light + mobile dark/light)
  await page.goto(`${DASHBOARD_URL}/apps`);
  await page.waitForSelector(`[data-testid="app-row-${app1}"]`, { timeout: 10000 });
  await page.waitForSelector(`[data-testid="app-row-${app2}"]`, { timeout: 10000 });
  await setTheme(page, 'dark');
  await shot(page, '10-apps-list-desktop-dark');
  await setTheme(page, 'light');
  await shot(page, '11-apps-list-desktop-light');
  await page.setViewportSize({ width: 390, height: 844 });
  await setTheme(page, 'dark');
  await shot(page, '12-apps-list-mobile-dark');
  await setTheme(page, 'light');
  await shot(page, '13-apps-list-mobile-light');
  await page.setViewportSize({ width: 1440, height: 900 });

  // Ctrl+K Command Palette
  await setTheme(page, 'dark');
  await page.keyboard.press('Control+k');
  await page.waitForSelector('input[placeholder*="Jump to app"]', { timeout: 5000 });
  await shot(page, '14-command-palette-desktop-dark');
  await page.keyboard.press('Escape');

  // 6. App Detail — Release Timeline (includes failed, current, and superseded!)
  await page.goto(`${DASHBOARD_URL}/apps/${app1}`);
  await page.waitForSelector('[data-testid="release-timeline"]', { timeout: 10000 });
  await setTheme(page, 'dark');
  await shot(page, '15-release-timeline-desktop-dark');
  await setTheme(page, 'light');
  await shot(page, '16-release-timeline-desktop-light');
  await page.setViewportSize({ width: 390, height: 844 });
  await setTheme(page, 'dark');
  await shot(page, '17-release-timeline-mobile-dark');
  await page.setViewportSize({ width: 1440, height: 900 });

  // 7. Build Log Viewer (click Build Log on real initial Kaniko build release at index 2)
  await page.locator('button:has-text("Build Log")').nth(2).click();
  await page.waitForSelector('[data-testid="log-viewer"]', { timeout: 5000 });
  await page.waitForTimeout(2000);
  await setTheme(page, 'dark');
  await shot(page, '18-build-logs-desktop-dark');
  await setTheme(page, 'light');
  await shot(page, '19-build-logs-desktop-light');

  // 8. Env Editor with staged row & unsaved-changes bar
  await page.click('[role="tab"]:has-text("Environment Config")');
  await page.waitForSelector('[data-testid="env-editor"]', { timeout: 5000 });
  await page.fill('input[placeholder*="KEY"]', 'QUEUE_CONCURRENCY');
  await page.fill('input[placeholder*="VALUE"]', '8');
  await page.click('button:has-text("Add Row")');
  await page.waitForSelector('[data-testid="unsaved-env-bar"]', { timeout: 5000 });
  await setTheme(page, 'dark');
  await shot(page, '20-env-editor-desktop-dark');
  await setTheme(page, 'light');
  await shot(page, '21-env-editor-desktop-light');
  await page.setViewportSize({ width: 390, height: 844 });
  await setTheme(page, 'dark');
  await shot(page, '22-env-editor-mobile-dark');
  await page.setViewportSize({ width: 1440, height: 900 });

  // 9. Rollback Dialog (desktop dark/light + mobile dark)
  await page.click('[role="tab"]:has-text("Releases")');
  await page.waitForSelector('[data-testid="release-timeline"]', { timeout: 5000 });
  const rollbackBtns = page.locator('button:has-text("Rollback"):not([disabled])');
  await rollbackBtns.first().click();
  await page.waitForSelector('text=Confirm Rollback', { timeout: 5000 });
  await setTheme(page, 'dark');
  await shot(page, '23-rollback-dialog-desktop-dark');
  await setTheme(page, 'light');
  await shot(page, '24-rollback-dialog-desktop-light');
  await page.setViewportSize({ width: 390, height: 844 });
  await setTheme(page, 'dark');
  await shot(page, '25-rollback-dialog-mobile-dark');

  await browser.close();
  console.log('[ui-v2] Successfully captured all 25 screenshots!');
}

run().catch((err) => {
  console.error('[ui-v2 ERROR]', err);
  process.exit(1);
});
