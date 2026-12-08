// 给精选作品拍实景截图：每站一张 1440×900 首屏 + 一张最高 2400px 的长图（用于悬停平移预览）
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';

const OUT = new URL('../shots-raw/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SITES = (process.argv[2] ? process.argv.slice(2) : [
  'api=https://api.march7th.cn/',
  'fog=https://fog-harbor-archive.luomo.moe/',
  'atlas=https://design-atlas.march7th.cn/',
  'paste=https://paste.march7th.cn/',
  'cards=https://100bcards.march7th.cn/',
  'misskey=https://misskey.march7th.cn/',
  'profile=https://profile.march7th.cn/',
  'pompom=https://pompom.march7th.cn/',
]).map((s) => s.split('='));

const browser = await launch();
try {
  for (const [name, url] of SITES) {
    const page = await browser.newPage('desktop');
    try {
      await page.reducedMotion(false);
      await page.goto(url, { timeout: 30000 });
      await page.sleep(3500);
      await page.screenshot(`${OUT}${name}.png`);
      const h = await page.eval('Math.min(2400, Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0))');
      if (h > 1000) {
        await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: h, deviceScaleFactor: 1, mobile: false });
        await page.sleep(1500);
        await page.screenshot(`${OUT}${name}-tall.png`);
      }
      console.log(name, 'ok', h, page.errors().length ? `errors:${page.errors().length}` : '');
    } catch (e) {
      console.log(name, 'FAIL', e.message);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
