// Throwaway: plays one match to its end at four times the speed and takes a picture of the result panel.
import { chromium } from '@playwright/test';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf((t) => cb(t * 4)); });
await page.goto(new URL('../trial-dist/Arena-Size-Test.html', import.meta.url).href);
await page.locator('#v3').click();
await page.locator('#app canvas[data-phase="matchEnd"]').waitFor({ state: 'attached', timeout: 55000 });
await page.setViewportSize({ width: 1280, height: 720 });
await page.waitForTimeout(400);
await page.screenshot({ path: `${process.argv[2]}/result.png` });
console.log('match ended in round', await page.locator('#app canvas').getAttribute('data-round'));
await browser.close();
