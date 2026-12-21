#!/usr/bin/env node
/**
 * FACET End-to-End Browser Verification & Responsive Visual Audit (Playwright)
 * Runs against the real compiled single-binary Go server + SQLite.
 */
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BINARY = process.env.FACET_BIN || '/tmp/facet';
const PORT = 18091;
const BASE = `http://127.0.0.1:${PORT}`;
const SHOT_DIR = process.env.FACET_SHOT_DIR || '/tmp/facet-screenshots';
fs.mkdirSync(SHOT_DIR, { recursive: true });

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'facet-e2e-'));
const dbPath = path.join(tmpDir, 'facet.db');
const upDir = path.join(tmpDir, 'uploads');
const env = {
  ...process.env,
  FACET_DB_PATH: dbPath,
  FACET_UPLOADS_DIR: upDir,
  FACET_ADDR: `127.0.0.1:${PORT}`,
};

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

const pageErrors = [];

function watchPageErrors(page, label) {
  page.on('pageerror', (e) => pageErrors.push(`[${label}] ${String(e)}`));
}

async function waitForHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Server did not become healthy in time');
}

async function checkNoHorizontalOverflow(page, label) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert(
    scrollWidth <= innerWidth + 2,
    `${label}: horizontal overflow detected (scrollWidth=${scrollWidth} > innerWidth=${innerWidth})`,
  );
}

async function checkVisibleRender(page, label) {
  const { theme, textLength, bodyHeight } = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme || '',
    textLength: (document.body.innerText || '').trim().length,
    bodyHeight: document.body.getBoundingClientRect().height,
  }));
  assert(textLength > 20 && bodyHeight > 100, `${label}: page did not render visible content`);
  return theme;
}

async function loginUI(page, username, password) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('#login-user', username);
  await page.fill('#login-pass', password);
  await page.click('button[type="submit"]');
  await page.waitForSelector('text=Welcome back', { timeout: 10000 });
}

async function main() {
  console.log('1. Seeding fictional demo data into fresh SQLite DB...');
  execFileSync(BINARY, ['seed-demo'], { env, stdio: 'inherit' });

  console.log('2. Starting compiled FACET single binary...');
  const server = spawn(BINARY, ['serve', '--addr', `127.0.0.1:${PORT}`], { env, stdio: 'pipe' });

  let browser;
  try {
    await waitForHealth();
    browser = await chromium.launch({ headless: true });

    const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageA = await ctxA.newPage();
    watchPageErrors(pageA, 'desktop A');

    console.log('3. Logging in two simultaneous member sessions (Aria & Marcus)...');
    await loginUI(pageA, 'aria', 'FacetDemo123!');
    await pageA.waitForTimeout(400);
    await checkNoHorizontalOverflow(pageA, 'Desk 1440px');

    await pageA.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
    await pageA.waitForSelector('text=Welcome back', { timeout: 10000 });
    await checkNoHorizontalOverflow(pageA, 'Dashboard 1440px');
    await pageA.screenshot({ path: path.join(SHOT_DIR, '01-home-desktop-1440.png'), fullPage: false });

    const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageB = await ctxB.newPage();
    watchPageErrors(pageB, 'desktop B');
    await loginUI(pageB, 'marcus', 'FacetDemo123!');

    console.log('4. Testing Quick Add, similar match, unset rating editor, Blind Mode, and Anonymous save...');
    await pageA.goto(BASE, { waitUntil: 'networkidle' });
    await pageA.click('button[aria-label="Quick Add"]');
    await pageA.fill('#quick-add-name', 'Julian');
    await pageA.waitForSelector('text=Similar profiles already exist', { timeout: 5000 });

    await pageA.fill('#quick-add-name', 'Sienna Mercer');
    await pageA.press('#quick-add-name', 'Enter');
    await pageA.waitForURL(/\/profiles\/prf_/, { timeout: 8000 });
    await pageA.waitForSelector('text=Rate Sienna Mercer', { timeout: 8000 });
    const newProfileUrl = pageA.url().split('?')[0];

    for (const k of ['looks', 'competence', 'real', 'humble', 'normality']) {
      const val = await pageA.inputValue(`#score-num-${k}`);
      assert(val === '', `Expected ${k} to start unset, got "${val}"`);
    }

    await pageB.goto(newProfileUrl, { waitUntil: 'networkidle' });
    await pageB.waitForSelector('text=0 active ratings', { timeout: 8000 });

    await pageA.click('button:has-text("Blind Mode")');
    await pageA.waitForSelector('text=Group Results Hidden in Blind Mode', { timeout: 5000 });
    await pageA.fill('#score-num-looks', '0');
    await pageA.fill('#score-num-competence', '100');
    await pageA.fill('#score-num-real', '84');
    await pageA.fill('#score-num-humble', '76');
    await pageA.fill('#score-num-normality', '62');
    await pageA.click('button[role="radio"]:has-text("Anonymous")');
    await pageA.fill('textarea[placeholder*="Add context"]', 'Anonymous E2E test review for Sienna.');
    await pageA.screenshot({ path: path.join(SHOT_DIR, '02-rating-editor-desktop-1440.png'), fullPage: false });
    await pageA.click('button:has-text("Save Rating")');
    await pageA.waitForSelector('text=1 active rating', { timeout: 8000 });

    await pageB.waitForSelector('text=1 active rating', { timeout: 10000 });
    await pageB.waitForSelector('text=Anonymous E2E test review for Sienna.', { timeout: 8000 });
    const pageBText = await pageB.textContent('main');
    assert(!pageBText.includes('Aria Chen') || pageBText.includes('Added by Aria Chen'), 'Check profile creator vs review');
    const reviewCardText = await pageB.locator('article:has-text("Anonymous E2E test review for Sienna.")').textContent();
    assert(reviewCardText.includes('Anonymous') && !reviewCardText.includes('Aria'), `Anonymous review leaked author: ${reviewCardText}`);
    console.log('   Live SSE sync & anonymous privacy verified across 2 simultaneous sessions!');

    await pageA.goto(newProfileUrl, { waitUntil: 'networkidle' });
    await pageA.waitForSelector('text=1 active rating', { timeout: 8000 });
    await pageA.screenshot({ path: path.join(SHOT_DIR, '03-profile-sheet-desktop-1440.png'), fullPage: false });

    console.log('5. Testing offline draft preservation...');
    await pageA.click('button:has-text("Edit Your Rating")');
    await pageA.fill('#score-num-looks', '42');
    await ctxA.setOffline(true);
    await pageA.click('button:has-text("Update Rating")');
    // The global offline banner is also a [role="alert"], so wait for the editor's own
    // failed-save alert (the only alert carrying a Retry action).
    await pageA.waitForSelector('[role="alert"]:has(button:has-text("Retry"))', { timeout: 5000 });
    assert((await pageA.inputValue('#score-num-looks')) === '42', 'Draft lost after offline error!');
    await ctxA.setOffline(false);

    console.log('6. Auditing People, Leaderboard (including gated Overall), Versus, Tiers, Random, Achievements, Admin, Settings...');
    await pageA.goto(`${BASE}/people`, { waitUntil: 'networkidle' });
    await checkNoHorizontalOverflow(pageA, 'People 1440px');
    await pageA.screenshot({ path: path.join(SHOT_DIR, '04-people-desktop-1440.png'), fullPage: false });

    await pageA.goto(`${BASE}/leaderboard`, { waitUntil: 'networkidle' });
    await checkNoHorizontalOverflow(pageA, 'Leaderboard 1440px');
    await pageA.screenshot({ path: path.join(SHOT_DIR, '05-leaderboard-desktop-1440.png'), fullPage: false });
    await pageA.click('button[role="tab"]:has-text("Overall (Gated)")');
    await pageA.waitForSelector('text=Overall Ranking Is Disabled', { timeout: 5000 });

    await pageA.goto(`${BASE}/people`, { waitUntil: 'networkidle' });
    const selectBtns = pageA.locator('button[aria-label^="Select "]');
    assert((await selectBtns.count()) >= 2, 'Expected at least two selectable profiles on People');
    // Selecting flips the button to a "Deselect ..." label, so first() always resolves to
    // the next still-unselected profile.
    await selectBtns.first().click();
    await selectBtns.first().click();
    const selectedCount = await pageA.locator('button[aria-label^="Deselect "]').count();
    assert(selectedCount === 2, `Expected exactly 2 selected profiles, got ${selectedCount}`);
    await pageA.click('button:has-text("Compare in Versus")');
    await pageA.waitForURL(/\/versus\?ids=/, { timeout: 8000 });
    await pageA.waitForSelector('text=Attribute-by-Attribute Comparison', { timeout: 8000 });
    await checkNoHorizontalOverflow(pageA, 'Versus 1440px');
    await pageA.screenshot({ path: path.join(SHOT_DIR, '06-versus-desktop-1440.png'), fullPage: false });

    await pageA.goto(`${BASE}/tiers`, { waitUntil: 'networkidle' });
    await checkNoHorizontalOverflow(pageA, 'Tiers 1440px');
    const placeBtn = pageA.locator('aside[aria-label="Unplaced profiles"] button:has-text("Place")').first();
    assert((await placeBtn.count()) > 0, 'Expected at least one unplaced profile to place in a tier');
    const placedName = (await placeBtn.locator('xpath=..').locator('p').first().textContent())?.trim();
    assert(placedName, 'Could not read the unplaced profile name');

    await placeBtn.click();
    const moveDialog = pageA.locator('[role="dialog"]');
    await moveDialog.waitFor({ state: 'visible', timeout: 5000 });

    const tiersSaved = pageA.waitForResponse(
      (res) => res.url().includes('/api/tiers') && res.request().method() === 'PUT' && res.status() === 200,
      { timeout: 8000 },
    );
    await moveDialog.locator('button:has-text("Tier S")').click();
    await tiersSaved;

    await pageA.goto(`${BASE}/tiers`, { waitUntil: 'networkidle' });
    await pageA.waitForSelector('section[aria-label="Tier board"]', { timeout: 8000 });
    const tierSLabels = await pageA
      .locator('button[aria-label$=", currently in Tier S"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
    assert(
      tierSLabels.includes(`Move ${placedName}, currently in Tier S`),
      `Expected ${placedName} to persist in Tier S after reload, found: ${JSON.stringify(tierSLabels)}`,
    );
    await pageA.screenshot({ path: path.join(SHOT_DIR, '07-tiers-desktop-1440.png'), fullPage: false });

    await pageA.goto(`${BASE}/random`, { waitUntil: 'networkidle' });
    await pageA.click('button:has-text("Draw a Card")');
    await pageA.waitForSelector('a:has-text("Open Profile")', { timeout: 8000 });
    await checkNoHorizontalOverflow(pageA, 'Random 1440px');
    await pageA.screenshot({ path: path.join(SHOT_DIR, '08-random-desktop-1440.png'), fullPage: false });

    for (const route of ['/achievements', '/admin', '/settings']) {
      await pageA.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
      await checkNoHorizontalOverflow(pageA, `${route} 1440px`);
    }

    console.log('7. Running responsive layout checks at 360px, 390px, and 768px...');
    const responsiveRoutes = [
      '/',
      '/dashboard',
      '/people',
      newProfileUrl.replace(BASE, ''),
      '/leaderboard',
      '/tiers',
      '/random',
      '/admin',
    ];
    for (const width of [360, 390, 768]) {
      const mCtx = await browser.newContext({
        viewport: { width, height: 844 },
        reducedMotion: width === 360 ? 'reduce' : 'no-preference',
      });
      const mPage = await mCtx.newPage();
      watchPageErrors(mPage, `mobile ${width}px`);
      await loginUI(mPage, 'aria', 'FacetDemo123!');

      for (const route of responsiveRoutes) {
        await mPage.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
        await mPage.waitForTimeout(250);
        await checkNoHorizontalOverflow(mPage, `${route} ${width}px`);
      }

      if (width === 390) {
        await mPage.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
        await mPage.screenshot({ path: path.join(SHOT_DIR, '09-home-mobile-390.png'), fullPage: false });
        await mPage.goto(`${newProfileUrl}?rate=1`, { waitUntil: 'networkidle' });
        await mPage.waitForTimeout(300);
        await mPage.screenshot({ path: path.join(SHOT_DIR, '10-rating-mobile-390.png'), fullPage: false });
      }
      await mCtx.close();
    }

    console.log('8. Verifying Crisp Daylight theme render and overflow on desktop (1440px) and mobile (390px)...');
    await pageA.goto(`${BASE}/settings`, { waitUntil: 'networkidle' });
    const prefsSaved = pageA.waitForResponse(
      (res) => res.url().includes('/api/me/preferences') && res.request().method() === 'PUT' && res.status() === 200,
      { timeout: 8000 },
    );
    await pageA.click('button:has-text("Crisp Daylight")');
    await prefsSaved;
    await pageA.waitForFunction(() => document.documentElement.dataset.theme === 'daylight', null, { timeout: 5000 });

    const daylightRoutes = ['/dashboard', '/people', '/leaderboard', '/admin', '/settings'];
    for (const route of daylightRoutes) {
      await pageA.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
      await pageA.waitForTimeout(200);
      const theme = await checkVisibleRender(pageA, `Daylight ${route} 1440px`);
      assert(theme === 'daylight', `Expected daylight theme on ${route}, got "${theme}"`);
      await checkNoHorizontalOverflow(pageA, `Daylight ${route} 1440px`);
    }

    const daylightMobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const daylightMobilePage = await daylightMobileCtx.newPage();
    watchPageErrors(daylightMobilePage, 'daylight mobile 390px');
    await loginUI(daylightMobilePage, 'aria', 'FacetDemo123!');
    for (const route of daylightRoutes) {
      await daylightMobilePage.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
      await daylightMobilePage.waitForTimeout(200);
      const theme = await checkVisibleRender(daylightMobilePage, `Daylight ${route} 390px`);
      assert(theme === 'daylight', `Expected daylight theme on mobile ${route}, got "${theme}"`);
      await checkNoHorizontalOverflow(daylightMobilePage, `Daylight ${route} 390px`);
    }
    await daylightMobilePage.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
    await daylightMobilePage.screenshot({ path: path.join(SHOT_DIR, '11-dashboard-daylight-390.png'), fullPage: false });
    await daylightMobileCtx.close();

    await pageA.goto(`${BASE}/settings`, { waitUntil: 'networkidle' });
    await pageA.click('button:has-text("Obsidian Charcoal")');
    await pageA.waitForFunction(() => document.documentElement.dataset.theme === 'charcoal', null, { timeout: 5000 });

    assert(pageErrors.length === 0, `Uncaught browser page errors: ${pageErrors.join('; ')}`);
    await ctxA.close();
    await ctxB.close();
    console.log('ALL E2E BROWSER CHECKS PASSED! Screenshots saved to:', SHOT_DIR);
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
