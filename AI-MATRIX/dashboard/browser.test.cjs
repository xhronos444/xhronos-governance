'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const assets = {
  '/': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript']
};
const credential = 'local-browser-test-only';
const date = '2026-12-13T16:20:00.000Z';

// Browser-only contract fixture. This does not test the operational API or Neon.
async function withDashboard(fn) {
  let payload = { database: 'connected', execution: 'locked', machines: [], observedAt: date };
  const requests = [];
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'");
    if (assets[req.url]) {
      const [asset, mime] = assets[req.url];
      res.setHeader('Content-Type', mime + '; charset=utf-8');
      return res.end(readFileSync(join(__dirname, asset)));
    }
    if (req.url !== '/api/operations') {
      res.statusCode = 404;
      return res.end();
    }
    let body = '';
    for await (const chunk of req) body += chunk;
    requests.push({ method: req.method, auth: req.headers.authorization, body });
    res.setHeader('Content-Type', 'application/json');
    if (req.headers.authorization !== 'Bearer ' + credential) {
      res.statusCode = 401;
      return res.end('{}');
    }
    if (!payload) {
      res.statusCode = 503;
      return res.end('{}');
    }
    res.end(JSON.stringify(payload));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    const executablePath = process.env.MATRIX_CHROMIUM_PATH || undefined;
    browser = await chromium.launch({ executablePath });
    const url = 'http://127.0.0.1:' + server.address().port;
    await fn({ browser, url, requests, setPayload: next => { payload = next; } });
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

async function unlock(page, secret) {
  await page.getByLabel('Operator token').fill(secret);
  await page.locator('#connect').click();
}
const waitNotice = (page, message) => page.getByText(message, { exact: true }).waitFor();

test('fixture browser flow: protected snapshot, refresh, desktop/mobile layout, lock and reload', async () => {
  await withDashboard(async ({ browser, url, requests, setPayload }) => {
    for (const width of [390, 1280]) {
      const empty = { database: 'connected', execution: 'locked', machines: [], observedAt: date };
      setPayload(empty);
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      try {
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));
        await page.goto(url);
        assert.equal(await page.locator('#dashboard').isVisible(), false);
        assert.equal(await page.locator('#logout').isVisible(), false);
        await unlock(page, 'incorrect-token');
        await waitNotice(page, 'Operator access was not accepted.');
        assert.equal(await page.locator('#dashboard').isVisible(), false);
        assert.equal(await page.locator('#credential').inputValue(), '');

        await unlock(page, credential);
        await waitNotice(page, 'Snapshot loaded.');
        assert.deepEqual(requests.at(-1), {
          method: 'POST', auth: 'Bearer ' + credential, body: '{"action":"snapshot"}'
        });
        assert.equal(await page.locator('#database').textContent(), 'Connected');
        assert.equal(await page.locator('#execution').textContent(), 'Locked');
        assert.equal(await page.locator('#empty').isVisible(), true);
        assert.equal(await page.locator('#observed').textContent(), 'Observed at ' + date + ' (UTC)');
        assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]), [0, 0, '']);

        setPayload({ ...empty, machines: [{ machineId: 'xhronos-observed', status: 'UNVERIFIED' }] });
        await page.locator('#refresh').click();
        await page.getByRole('cell', { name: 'xhronos-observed' }).waitFor();
        assert.equal(await page.getByRole('cell', { name: 'Unverified' }).count(), 1);
        assert.equal(await page.locator('#empty').isVisible(), false);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

        await page.locator('#logout').click();
        await waitNotice(page, 'Console locked.');
        assert.equal(await page.locator('#rows tr').count(), 0);
        const beforeReload = requests.length;
        await page.reload();
        assert.equal(await page.locator('#dashboard').isVisible(), false);
        assert.equal(requests.length, beforeReload);
        assert.deepEqual(errors, []);
      } finally {
        await page.close();
      }
    }
  });
});

test('fixture browser flow: API failure drops stale data and returns to locked console', async () => {
  await withDashboard(async ({ browser, url, setPayload }) => {
    setPayload({ database: 'connected', execution: 'locked', machines: [{ machineId: 'demo-registered', status: 'CURRENT' }] });
    const page = await browser.newPage();
    try {
      await page.goto(url);
      await unlock(page, credential);
      await page.getByRole('cell', { name: 'demo-registered' }).waitFor();
      setPayload(null);
      await page.locator('#refresh').click();
      await waitNotice(page, 'Snapshot unavailable. Try again when the service is reachable.');
      assert.equal(await page.locator('#dashboard').isVisible(), false);
      assert.equal(await page.locator('#rows tr').count(), 0);
      assert.equal(await page.locator('#credential').inputValue(), '');
    } finally {
      await page.close();
    }
  });
});
