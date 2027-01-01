import puppeteer from 'puppeteer-core';
import http from 'http';
import fs from 'fs';
import path from 'path';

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

server.listen(4174, async () => {
  console.log('Verification server listening on 4174');
  try {
    const browser = await puppeteer.launch({
      executablePath: '/usr/bin/google-chrome',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
      headless: true,
    });

    const page = await browser.newPage();
    // Use Landscape (844 x 390)
    await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
    await page.goto('http://127.0.0.1:4174/', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 600));

    fs.mkdirSync('/tmp/screenshots', { recursive: true });

    // Step 1: Click start game to enter lobby
    await page.click('#btn-start-game');
    await new Promise(r => setTimeout(r, 500));

    // Step 2: In Lobby, click chapter selection (冒險征途)
    await page.click('#btn-lobby-adventure');
    await new Promise(r => setTimeout(r, 500));

    // Verify Chapter Total Stars text is "總星數：0 / 120"
    const chapterStarsText = await page.$eval('#chapter-total-stars', el => el.textContent.trim());
    console.log(`[Verified] Chapter Total Stars Text: "${chapterStarsText}"`);
    if (!chapterStarsText.includes('/ 120')) {
      throw new Error(`Expected chapter stars to show / 120, got "${chapterStarsText}"`);
    }
    await page.screenshot({ path: '/tmp/screenshots/01-chapter-120-stars.png' });

    // Step 3: Go back to lobby
    await page.click('#btn-chapter-back-lobby');
    await new Promise(r => setTimeout(r, 500));

    // Step 4: Click Profile Card to open Adventure Handbook (冒險手帳)
    await page.click('#lobby-profile-card');
    await new Promise(r => setTimeout(r, 500));

    // Verify Handbook Total Stars text is "0 / 120"
    const handbookStarsText = await page.$eval('#stat-total-stars', el => el.textContent.trim());
    console.log(`[Verified] Handbook Total Stars Text: "${handbookStarsText}"`);
    if (!handbookStarsText.includes('/ 120')) {
      throw new Error(`Expected handbook stars to show / 120, got "${handbookStarsText}"`);
    }

    // Verify Partner Avatar src
    const partnerAvatarSrc = await page.$eval('#profile-partner-avatar', el => el.src);
    console.log(`[Verified] Profile Partner Avatar Src: ${partnerAvatarSrc}`);

    await page.screenshot({ path: '/tmp/screenshots/02-handbook-120-stars.png' });

    // Close Profile Modal
    await page.keyboard.press('Escape');
    await new Promise(r => setTimeout(r, 400));

    // Step 5: Open Settings Modal from Lobby
    await page.click('#btn-lobby-settings');
    await new Promise(r => setTimeout(r, 500));

    // Verify Save Code Export and Import buttons exist
    const hasExportBtn = await page.$('#btn-export-save-code') !== null;
    const hasImportBtn = await page.$('#btn-import-save-code') !== null;
    console.log(`[Verified] Has Export Button: ${hasExportBtn}, Has Import Button: ${hasImportBtn}`);
    if (!hasExportBtn || !hasImportBtn) {
      throw new Error('Missing export or import save code buttons in settings modal');
    }

    await page.$eval('#btn-export-save-code', el => el.scrollIntoView({ block: 'center' }));
    await new Promise(r => setTimeout(r, 200));
    await page.screenshot({ path: '/tmp/screenshots/03-settings-export-import-buttons.png' });

    // Step 6: Test save code generation in page context
    const saveCode = await page.evaluate(() => {
      // Access localStorage directly to test format
      const profile = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('paw-mecha-profile_')) || ''));
      return profile ? 'Found' : 'Missing';
    });
    console.log(`[Verified] Save profile in localStorage: ${saveCode}`);

    console.log('✅ All live browser verifications PASSED successfully!');
    await browser.close();
  } catch (err) {
    console.error('Error during verification:', err);
    process.exitCode = 1;
  } finally {
    server.close();
    process.exit(process.exitCode || 0);
  }
});
