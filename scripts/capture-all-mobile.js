import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const PORT = 4173;

async function startVitePreview() {
  const proc = spawn('npx', ['vite', 'preview', '--port', String(PORT)], {
    stdio: 'pipe',
  });

  await new Promise((resolve, reject) => {
    proc.stdout.on('data', (d) => {
      const str = d.toString();
      if (str.includes('http://localhost:4173/')) {
        console.log('Vite preview ready on http://localhost:4173/');
        resolve();
      }
    });
    proc.stderr.on('data', (d) => console.error('vite preview stderr:', d.toString()));
    proc.on('error', reject);
    setTimeout(() => resolve(), 3000);
  });

  return proc;
}

async function captureSet(browser, width, height, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  console.log(`\n=== Capturing set for ${width}x${height} into ${outDir} ===`);

  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 2 });

  // 1. Title Screen
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#game-canvas');
  await page.waitForSelector('#title-screen');
  await new Promise((r) => setTimeout(r, 1200));
  await page.screenshot({ path: path.join(outDir, '01-title-screen.png') });
  console.log('✓ 01-title-screen.png captured');

  // 2. Pilots Tab
  await page.click('#btn-title-nurture');
  await page.waitForSelector('#nurture-screen:not(.hidden)');
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(outDir, '02-pilots-tab.png') });
  console.log('✓ 02-pilots-tab.png captured');

  // 3. Parts Tab
  await page.click('button[data-tab="parts"]');
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(outDir, '03-parts-tab.png') });
  console.log('✓ 03-parts-tab.png captured');

  // 4. Battle HUD (Redesigned with vertical partitioning & full atmospheric scene)
  await page.click('button[data-action="battle"]');
  await page.waitForSelector('#battle-hud:not(.hidden)');
  await new Promise((r) => setTimeout(r, 1400));
  await page.screenshot({ path: path.join(outDir, '04-battle-hud.png') });
  console.log('✓ 04-battle-hud.png captured (NEW Vertical Partitioning)');

  // 5. Build Dock (Tapping stump 1)
  await page.evaluate(() => {
    if (window.__gameEngine) {
      window.__gameEngine.selectStumpById(1);
    }
  });
  await page.waitForSelector('#build-dock:not(.hidden)');
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(outDir, '05-build-dock.png') });
  console.log('✓ 05-build-dock.png captured');

  // 6. Tower Panel (Built Hamster tower on stump 1 and selected)
  await page.evaluate(() => {
    if (window.__gameEngine) {
      window.__gameEngine.buildTower('hamster');
      window.__gameEngine.selectStumpById(1);
    }
  });
  await page.waitForSelector('#tower-panel:not(.hidden)');
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(outDir, '06-tower-panel.png') });
  console.log('✓ 06-tower-panel.png captured');

  await page.close();
}

async function run() {
  const proc = await startVitePreview();
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
    headless: true,
  });

  try {
    // 390x844 (iPhone standard)
    await captureSet(browser, 390, 844, path.resolve(process.cwd(), 'docs/screenshots/mobile-390x844'));

    // 360x800 (Android standard)
    await captureSet(browser, 360, 800, path.resolve(process.cwd(), 'docs/screenshots/mobile-360x800'));

    console.log('\nAll 12 screenshots captured successfully!');
  } finally {
    await browser.close();
    proc.kill();
  }
}

run().catch((err) => {
  console.error('Error during capture:', err);
  process.exit(1);
});
