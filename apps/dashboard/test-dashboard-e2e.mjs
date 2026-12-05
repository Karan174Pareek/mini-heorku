import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const screenshotsDir = path.resolve(__dirname, '../../docs/evidence/screenshots');
if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir, { recursive: true });
}

async function run() {
  console.log('[Playwright E2E] Launching headless browser...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  // Accept any alert/dialog automatically
  page.on('dialog', async (dialog) => {
    console.log(`[Playwright E2E] Alert dialog: "${dialog.message()}"`);
    await dialog.accept();
  });

  console.log('[Playwright E2E] Step 1: Navigating to Dashboard at http://127.0.0.1:5173...');
  await page.goto('http://127.0.0.1:5173');
  await page.waitForLoadState('networkidle');

  // Capture 01-login.png
  await page.screenshot({ path: path.join(screenshotsDir, '01-login.png') });
  console.log('[Playwright E2E] Saved 01-login.png');

  // Register a new test user
  const email = `e2e-${Date.now().toString(36)}@pushr.io`;
  const password = 'SuperSecretPassword123!';

  const registerLink = page.locator('button:has-text("Register here")');
  if (await registerLink.isVisible()) {
    await registerLink.click();
  }

  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');

  // Wait for main dashboard to appear
  await page.waitForSelector('h1:has-text("Applications")', { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(screenshotsDir, '02-dashboard-home.png') });
  console.log('[Playwright E2E] Saved 02-dashboard-home.png');

  // Step 2: Create application
  const appSlug = `e2e-app-${Date.now().toString(36).substring(0, 5)}`;
  console.log(`[Playwright E2E] Step 2: Creating app '${appSlug}'...`);

  const createBtn = page.locator('[data-testid="create-app-btn"], a:has-text("Create App"), a:has-text("Create First App")').first();
  await createBtn.click();
  await page.waitForSelector('input[placeholder*="my-awesome-service"]', { timeout: 5000 });
  await page.fill('input[placeholder*="my-awesome-service"]', appSlug);
  await page.click('button:has-text("Create Application")');

  // Modal with push token appears
  await page.waitForSelector('text=Git Remote URL', { timeout: 10000 });
  await page.screenshot({ path: path.join(screenshotsDir, '03-app-created.png') });
  console.log('[Playwright E2E] Saved 03-app-created.png');

  // Extract push token
  const tokenElement = page.locator('text=/pushr_tok_/').first();
  await tokenElement.waitFor({ state: 'visible', timeout: 5000 });
  const pushToken = (await tokenElement.innerText()).trim();
  console.log(`[Playwright E2E] Got push token: ${pushToken.substring(0, 15)}...`);

  // Step 3: Push real git commit to trigger real build & auto-deploy
  console.log(`[Playwright E2E] Initializing local test repository for '${appSlug}'...`);
  const tmpRepo = path.join(os.tmpdir(), `pushr-e2e-${Date.now().toString(36)}`);
  fs.mkdirSync(tmpRepo, { recursive: true });
  execSync('git init -b main', { cwd: tmpRepo });
  execSync('git config user.email "e2e@pushr.io"', { cwd: tmpRepo });
  execSync('git config user.name "Pushr E2E"', { cwd: tmpRepo });

  fs.writeFileSync(path.join(tmpRepo, 'package.json'), JSON.stringify({
    name: appSlug,
    version: '1.0.0',
    scripts: { start: 'node server.js' }
  }, null, 2));

  fs.writeFileSync(path.join(tmpRepo, 'server.js'), `
const http = require('http');
const port = process.env.PORT || 3000;
const greeting = process.env.APP_GREETING || 'Hello from Pushr Dashboard E2E!';
http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', greeting }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end(greeting);
}).listen(port, () => console.log('Listening on ' + port));
`);

  fs.writeFileSync(path.join(tmpRepo, 'Dockerfile'), `FROM node:20-alpine
WORKDIR /app
COPY package.json server.js ./
EXPOSE 3000
CMD ["node", "server.js"]
`);

  execSync('git add .', { cwd: tmpRepo });
  execSync('git commit -m "feat: initial commit from dashboard e2e"', { cwd: tmpRepo });

  const pushUrl = `http://git:${pushToken}@git.pushr.localhost/${appSlug}.git`;
  console.log(`[Playwright E2E] Pushing to ${pushUrl}...`);
  execSync(`git -c credential.helper= push ${pushUrl} main`, { cwd: tmpRepo });
  console.log('[Playwright E2E] Git push completed successfully.');

  // Click Open Application View
  await page.click('button:has-text("Open Application View")');
  await page.waitForSelector(`h1:has-text("${appSlug}")`, { timeout: 8000 });

  // Wait for build & deploy to finish
  console.log('[Playwright E2E] Waiting for deployment to report deployed...');
  let deployed = false;
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(3000);
    const rRes = await fetch(`http://127.0.0.1:3000/api/apps/${appSlug}/releases`, {
      headers: {
        'X-Pushr-Internal-Secret': 'pushr_internal_shared_secret_2026',
      },
    });
    const releases = await rRes.json();
    if (releases.length > 0 && releases[0].deployStatus === 'deployed') {
      console.log(`[Playwright E2E] App is live! Status: ${releases[0].deployStatus}`);
      deployed = true;
      break;
    }
  }

  if (!deployed) {
    throw new Error('Initial release did not reach deployed status in time.');
  }

  // Re-open Live Logs tab now that pods are running to capture active pod output
  await page.click('[role="tab"]:has-text("Live Logs")');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(screenshotsDir, '04-live-logs.png') });
  console.log('[Playwright E2E] Saved 04-live-logs.png');

  // Step 4: Environment Config update (staged row + unsaved-changes bar)
  console.log('[Playwright E2E] Step 4: Updating environment config...');
  await page.click('[role="tab"]:has-text("Environment Config")');
  await page.waitForSelector('input[placeholder*="KEY"]', { timeout: 5000 });
  await page.fill('input[placeholder*="KEY"]', 'APP_GREETING');
  await page.fill('input[placeholder*="VALUE"]', 'HelloFromPushrDashboard');
  await page.click('button:has-text("Add Row")');
  await page.waitForSelector('[data-testid="unsaved-env-bar"]', { timeout: 5000 });
  await page.click('button:has-text("Save Changes")');

  // Wait for saved key to appear in Configured Keys list
  await page.waitForSelector('text=APP_GREETING', { timeout: 30000 });
  await page.waitForSelector('[data-testid="unsaved-env-bar"]', { state: 'detached', timeout: 30000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(screenshotsDir, '05-config-release.png') });
  console.log('[Playwright E2E] Saved 05-config-release.png');

  // Step 5: Releases tab & Rollback modal
  console.log('[Playwright E2E] Step 5: Viewing Releases tab and triggering rollback...');
  await page.click('[role="tab"]:has-text("Releases")');
  await page.waitForTimeout(2000);

  // Find older release rollback button
  const rollbackButtons = page.locator('button:has-text("Rollback")');
  await rollbackButtons.first().waitFor({ state: 'visible', timeout: 10000 });
  await rollbackButtons.first().click();

  await page.waitForSelector('text=Confirm Rollback', { timeout: 5000 });
  await page.screenshot({ path: path.join(screenshotsDir, '06-rollback-modal.png') });
  console.log('[Playwright E2E] Saved 06-rollback-modal.png');

  await page.click('button:has-text("Confirm & Rollback")');
  await page.waitForSelector('text=Confirm Rollback', { state: 'detached', timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(screenshotsDir, '07-rollback-success.png') });
  console.log('[Playwright E2E] Saved 07-rollback-success.png');

  // Cleanup temp repo
  try {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  } catch (_) {}

  await browser.close();
  console.log('[Playwright E2E SUCCESS] All 7 dashboard screenshots captured and verified!');
}

run().catch((err) => {
  console.error('[Playwright E2E ERROR]', err);
  process.exit(1);
});
