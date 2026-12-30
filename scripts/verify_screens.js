import puppeteer from 'puppeteer-core';
import http from 'http';
import fs from 'fs';
import path from 'path';

// Simple static server for dist
const distDir = '/home/antigravity/paw-mecha-league/dist';
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/') reqPath = '/index.html';
  const filePath = path.join(distDir, reqPath);
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(4173, async () => {
  console.log('Server listening on 4173');
  try {
    const browser = await puppeteer.launch({
      executablePath: '/usr/bin/google-chrome',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
      headless: true,
    });

    const page = await browser.newPage();

    // 1. iPhone Landscape (844 x 390)
    await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 600));

    // Verify title text and settings button
    const howtoText = await page.$eval('#btn-title-howto span', el => el.textContent.trim());
    const settingsBox = await page.$eval('#btn-title-settings', el => {
      const r = el.getBoundingClientRect();
      return { top: r.top, right: window.innerWidth - r.right, width: r.width, height: r.height };
    });
    console.log(`[Landscape 844x390] Howto button text: "${howtoText}"`);
    console.log(`[Landscape 844x390] Settings gear position: top=${settingsBox.top}px, right=${settingsBox.right}px`);

    fs.mkdirSync('/tmp/screenshots', { recursive: true });
    await page.screenshot({ path: '/tmp/screenshots/01-landscape-title.png' });

    // Open settings modal to inspect attribution and gear click
    await page.click('#btn-title-settings');
    await new Promise(r => setTimeout(r, 400));
    await page.screenshot({ path: '/tmp/screenshots/02-landscape-settings.png' });
    await page.keyboard.press('Escape');
    await new Promise(r => setTimeout(r, 300));

    // 2. iPhone Portrait (390 x 844)
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 600));

    const pHowtoText = await page.$eval('#btn-title-howto span', el => el.textContent.trim());
    const pSettingsBox = await page.$eval('#btn-title-settings', el => {
      const r = el.getBoundingClientRect();
      return { top: r.top, right: window.innerWidth - r.right, width: r.width, height: r.height };
    });
    console.log(`[Portrait 390x844] Howto button text: "${pHowtoText}"`);
    console.log(`[Portrait 390x844] Settings gear position: top=${pSettingsBox.top}px, right=${pSettingsBox.right}px`);

    await page.screenshot({ path: '/tmp/screenshots/03-portrait-title.png' });

    // Open settings modal in portrait
    await page.click('#btn-title-settings');
    await new Promise(r => setTimeout(r, 400));
    await page.screenshot({ path: '/tmp/screenshots/04-portrait-settings.png' });

    console.log('All screenshots captured successfully!');
    await browser.close();
  } catch (err) {
    console.error('Error during verification:', err);
  } finally {
    server.close();
    process.exit(0);
  }
});
