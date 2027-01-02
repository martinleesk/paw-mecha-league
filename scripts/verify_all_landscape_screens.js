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

const SCREENSHOT_DIR = '/tmp/landscape_proofs';
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

server.listen(4176, async () => {
  console.log('Verification server listening on http://127.0.0.1:4176');
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
    headless: true,
  });

  try {
    const page = await browser.newPage();
    const viewportHeight = 390;
    const viewportWidth = 844;
    await page.setViewport({ width: viewportWidth, height: viewportHeight, isMobile: true, hasTouch: true });
    await page.goto('http://127.0.0.1:4176/', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 600));

    async function checkInViewport(selector, name) {
      const box = await page.$eval(selector, el => {
        const rect = el.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, height: rect.height, width: rect.width };
      });
      console.log(`[Box Check] ${name} (${selector}): top=${box.top.toFixed(1)}, bottom=${box.bottom.toFixed(1)}, height=${box.height.toFixed(1)}`);
      if (box.bottom > viewportHeight + 1) {
        throw new Error(`FAIL: ${name} bottom (${box.bottom.toFixed(1)}) exceeds viewport height (${viewportHeight})!`);
      }
      if (box.top < -1) {
        throw new Error(`FAIL: ${name} top (${box.top.toFixed(1)}) is above viewport (< 0)!`);
      }
      return box;
    }

    // 1. Title Screen
    console.log('\n--- 1. Title Screen ---');
    await checkInViewport('#btn-start-game', 'Title Start Game Button');
    await checkInViewport('#btn-title-signin', 'Title Sign-in Button');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-title-screen.png') });
    console.log('✓ 01-title-screen.png saved');

    // 2. Settings Modal from Title
    console.log('\n--- 2. Settings Modal ---');
    await page.click('#btn-title-settings');
    await new Promise(r => setTimeout(r, 400));
    await checkInViewport('#dialog-settings .modal-footer button', 'Settings Modal Close Button');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-settings-modal.png') });
    console.log('✓ 02-settings-modal.png saved');
    await page.click('#dialog-settings .modal-footer button');
    await new Promise(r => setTimeout(r, 400));

    // 3. Lobby Screen
    console.log('\n--- 3. Lobby Screen ---');
    await page.click('#btn-start-game');
    await new Promise(r => setTimeout(r, 500));
    await checkInViewport('#btn-lobby-adventure', 'Lobby Adventure Button');
    await checkInViewport('#btn-lobby-nurture', 'Lobby Nurture Button');
    await checkInViewport('#btn-lobby-handbook', 'Lobby Handbook Button');
    await checkInViewport('#btn-lobby-shop', 'Lobby Shop Button');
    await checkInViewport('#btn-lobby-checkin', 'Lobby Checkin Button');
    await checkInViewport('#btn-lobby-missions', 'Lobby Missions Button');
    await checkInViewport('#btn-switch-pilot', 'Lobby Switch Pilot Button');
    await checkInViewport('#btn-lobby-back-title', 'Lobby Back to Title Button');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-lobby-screen.png') });
    console.log('✓ 03-lobby-screen.png saved');

    // 4. Chapter Select
    console.log('\n--- 4. Chapter Select Screen ---');
    await page.click('#btn-lobby-adventure');
    await new Promise(r => setTimeout(r, 500));
    await checkInViewport('#btn-chapter-back-lobby', 'Chapter Back Button');
    await checkInViewport('#card-chapter-1', 'Chapter 1 Card');
    await checkInViewport('#btn-mode-endless', 'Chapter Endless Mode Button');
    await checkInViewport('#btn-mode-weekly', 'Chapter Weekly Mode Button');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-chapter-screen.png') });
    console.log('✓ 04-chapter-screen.png saved');

    // 5. Stage Select (Chapter 1)
    console.log('\n--- 5. Stage Select Screen ---');
    await page.click('#card-chapter-1');
    await new Promise(r => setTimeout(r, 500));
    await checkInViewport('#btn-stage-back-chapter', 'Stage Back Button');
    await checkInViewport('#btn-stage-start-battle', 'Stage Start Battle Button');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-stage-screen.png') });
    console.log('✓ 05-stage-screen.png saved');

    // Back to Chapter -> Lobby
    await page.click('#btn-stage-back-chapter');
    await new Promise(r => setTimeout(r, 400));
    await page.click('#btn-chapter-back-lobby');
    await new Promise(r => setTimeout(r, 400));

    // 6. Nurture Hub (Workshop)
    console.log('\n--- 6. Nurture Hub (Pilots & Parts) ---');
    await page.click('#btn-lobby-nurture');
    await new Promise(r => setTimeout(r, 500));
    await checkInViewport('button[data-action="back"]', 'Nurture Back Button');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-nurture-pilots.png') });
    console.log('✓ 06-nurture-pilots.png saved');

    // Switch to Parts Tab
    await page.click('button[data-tab="parts"]');
    await new Promise(r => setTimeout(r, 400));
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-nurture-parts.png') });
    console.log('✓ 07-nurture-parts.png saved');
    await page.click('button[data-action="back"]');
    await new Promise(r => setTimeout(r, 500));

    // 7. Supply Shop & Gacha Modal
    console.log('\n--- 7. Supply Shop & Gacha Modal ---');
    await page.click('#btn-lobby-shop');
    await new Promise(r => setTimeout(r, 400));
    await checkInViewport('#dialog-shop .modal-footer button', 'Shop Modal Close Button');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-shop-modal.png') });
    console.log('✓ 08-shop-modal.png saved');
    await page.click('#dialog-shop .modal-footer button');
    await new Promise(r => setTimeout(r, 400));

    // 8. Machine Handbook & Pilot Roster Modal
    console.log('\n--- 8. Machine Handbook & Pilot Roster Modal ---');
    await page.click('#btn-lobby-handbook');
    await new Promise(r => setTimeout(r, 400));
    await checkInViewport('#dialog-handbook .modal-footer button', 'Handbook Modal Close Button');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-handbook-modal.png') });
    console.log('✓ 09-handbook-modal.png saved');
    await page.click('#dialog-handbook .modal-footer button');
    await new Promise(r => setTimeout(r, 400));

    // 9. Adventure Handbook (Profile) Modal
    console.log('\n--- 9. Adventure Handbook (Profile) Modal ---');
    await page.click('#lobby-profile-card');
    await new Promise(r => setTimeout(r, 400));
    await checkInViewport('#dialog-profile .modal-footer button', 'Profile Modal Close Button');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '10-profile-modal.png') });
    console.log('✓ 10-profile-modal.png saved');
    await page.click('#dialog-profile .modal-footer button');
    await new Promise(r => setTimeout(r, 400));

    // 10. Check-in Mailbox Modal
    console.log('\n--- 10. Check-in Mailbox Modal ---');
    await page.click('#btn-lobby-checkin');
    await new Promise(r => setTimeout(r, 400));
    await checkInViewport('#dialog-checkin .modal-footer button', 'Checkin Modal Close Button');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11-checkin-modal.png') });
    console.log('✓ 11-checkin-modal.png saved');
    await page.click('#dialog-checkin .modal-footer button');
    await new Promise(r => setTimeout(r, 400));

    // 11. Missions Modal
    console.log('\n--- 11. Missions Board Modal ---');
    await page.click('#btn-lobby-missions');
    await new Promise(r => setTimeout(r, 400));
    await checkInViewport('#dialog-missions .modal-footer button', 'Missions Modal Close Button');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '12-missions-modal.png') });
    console.log('✓ 12-missions-modal.png saved');
    await page.click('#dialog-missions .modal-footer button');
    await new Promise(r => setTimeout(r, 400));

    // 12. Battle HUD & Tactical Command Deck
    console.log('\n--- 12. Battle HUD & Tactical Command Deck ---');
    await page.click('#btn-lobby-adventure');
    await new Promise(r => setTimeout(r, 400));
    await page.click('#card-chapter-1');
    await new Promise(r => setTimeout(r, 400));
    await page.click('#btn-stage-start-battle');
    await new Promise(r => setTimeout(r, 600));

    await checkInViewport('#battle-hud', 'Battle HUD');
    await checkInViewport('.tactical-deck', 'Tactical Deck');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '13-battle-screen.png') });
    console.log('✓ 13-battle-screen.png saved');

    console.log('\n🎉 ALL 12 SCREENS TESTED AND 100% IN VIEWPORT ON LANDSCAPE (844x390)!');
  } catch (err) {
    console.error('FAILED during verification:', err);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
    process.exit(process.exitCode || 0);
  }
});
