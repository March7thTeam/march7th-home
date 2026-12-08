// 用本机无头浏览器生成静态资源，并拍验收截图。需要先启动 tools/serve.mjs（默认 127.0.0.1:4317）。
//   node tools/capture.mjs poster   冰块海报：亮/暗两版，AVIF + WebP（首屏 WebGL 就绪前和不支持 WebGL 时显示）
//   node tools/capture.mjs og       社交分享图 og.jpg（1200×630）
//   node tools/capture.mjs icon     apple-touch-icon.png（180×180）
//   node tools/capture.mjs review   验收截图：桌面首屏 2x、整页（亮/暗），手机整页（亮/暗）→ shots-raw/review/
//   node tools/capture.mjs all
import { launch } from './cdp.mjs';
import { stampSVG } from '../src/assets/js/segments.js';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('../', import.meta.url).pathname;
const BASE = process.env.BASE || 'http://127.0.0.1:4317/';
const IMG = join(ROOT, 'src/assets/img');
const REVIEW = join(ROOT, 'shots-raw/review');
const TMP = join(tmpdir(), `m7-capture-${process.pid}`);
mkdirSync(TMP, { recursive: true });
mkdirSync(REVIEW, { recursive: true });

const jobs = process.argv.slice(2);
const want = (j) => jobs.includes(j) || jobs.includes('all');
if (!jobs.length) { console.log('用法：node tools/capture.mjs poster|og|icon|review|all'); process.exit(1); }

const dataURL = (s) => Buffer.from(s.split(',')[1], 'base64');
const scheme = (page, dark) => page.send('Emulation.setEmulatedMedia', {
  features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'no-preference' }],
});
const kb = (f) => `${(readFileSync(f).length / 1024).toFixed(1)} KB`;

const browser = await launch();
try {
  // ---------- 冰块海报 ----------
  if (want('poster')) {
    const page = await browser.newPage({ width: 900, height: 900, deviceScaleFactor: 1, mobile: false });
    await page.viewport({ width: 900, height: 900, deviceScaleFactor: 1, mobile: false });
    await page.goto(BASE);
    await page.waitFor('window.__ice && document.querySelector("[data-ice]").classList.contains("is-live")', 30000);
    for (const dark of [0, 1]) {
      const name = `ice-poster-${dark ? 'dark' : 'light'}`;
      const png = await page.eval(`__ice.snapshot(720, { time: 0, dark: ${dark} })`);
      writeFileSync(join(TMP, `${name}.png`), dataURL(png));
      // WebP 由浏览器编码（保留透明），AVIF 交给 sips
      const webp = await page.eval(`(async () => {
        const img = new Image(); img.src = ${JSON.stringify(png)}; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        return c.toDataURL('image/webp', 0.86);
      })()`);
      if (!webp.startsWith('data:image/webp')) throw new Error('浏览器不支持 WebP 编码');
      writeFileSync(join(IMG, `${name}.webp`), dataURL(webp));
      execFileSync('sips', ['-s', 'format', 'avif', '-s', 'formatOptions', '70', join(TMP, `${name}.png`), '--out', join(IMG, `${name}.avif`)], { stdio: 'ignore' });
      console.log(name, 'webp', kb(join(IMG, `${name}.webp`)), 'avif', kb(join(IMG, `${name}.avif`)));
    }
    await page.close();
  }

  // ---------- 社交分享图 ----------
  // ---------- 社交分享图：直接拍新版首屏（冰里是实时折射的标题），只留标题、冰块和署名 ----------
  if (want('og')) {
    const vp = { width: 1200, height: 630, deviceScaleFactor: 2, mobile: false };
    const page = await browser.newPage(vp);
    await page.viewport(vp);
    await scheme(page, false);
    await page.goto(BASE);
    const css = `
      html, body { overflow: hidden !important; }
      main > :not(.hero), .footer, .skip, .nav, .topbar__tools, .hero__meta, .hero__foot, .hero__base, .ice__tag { display: none !important; }
      .topbar { position: absolute !important; background: none !important; box-shadow: none !important; border: 0 !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
      .topbar__in { padding-top: 22px; }
      .hero { --fs: 104px; padding-top: 0 !important; }
      .hero__in { min-height: 630px !important; padding-block: 0 !important; }
      .hero__stage { margin-block: auto !important; padding-block: 0 26px !important; }
      .og-foot { position: absolute; z-index: 3; left: var(--gutter); right: var(--gutter); bottom: 46px; display: flex; align-items: flex-end; justify-content: space-between;
        font: 500 15px/1 var(--font-mono); letter-spacing: 0.22em; color: var(--ink); }
      .og-foot span + span { color: var(--muted); letter-spacing: 0.08em; font-family: var(--font-sans); font-weight: 400; }
      .og-stamp { position: absolute; z-index: 3; right: var(--gutter); top: 40px; color: var(--stamp); filter: drop-shadow(0 0 5px var(--stamp-glow)); }
      .og-stamp svg { display: block; height: 24px; width: auto; }`;
    await page.eval(`(() => {
      const st = document.createElement('style'); st.textContent = ${JSON.stringify(css)}; document.head.append(st);
      const hero = document.querySelector('.hero__in');
      const foot = document.createElement('div'); foot.className = 'og-foot';
      foot.innerHTML = '<span>MARCH7TH.CN</span><span>独立开发小队 · 开源项目与玩家工具</span>';
      const stamp = document.createElement('div'); stamp.className = 'og-stamp'; stamp.innerHTML = ${JSON.stringify(stampSVG("'22 05 17"))};
      hero.append(foot, stamp);
      window.scrollTo(0, 0);
      window.dispatchEvent(new Event('resize'));
      return true;
    })()`);
    // 改了字号后冰块要按新位置重画标题贴图，等它就绪并淡入
    await page.waitFor('window.__ice && document.querySelector("[data-ice]").classList.contains("is-live") && __ice.backdrop().on === 1', 30000);
    await page.eval(`window.dispatchEvent(new CustomEvent('m7:theme')), document.fonts.ready.then(() => true)`);
    await page.sleep(2600);
    await page.screenshot(join(TMP, 'og.png'));
    execFileSync('sips', ['-z', '630', '1200', '-s', 'format', 'jpeg', '-s', 'formatOptions', '88', join(TMP, 'og.png'), '--out', join(ROOT, 'src/og.jpg')], { stdio: 'ignore' });
    console.log('og.jpg', kb(join(ROOT, 'src/og.jpg')));
    await page.close();
  }

  // ---------- apple-touch-icon ----------
  if (want('icon')) {
    // iOS 会自己裁圆角：这里铺满整格，不留透明角
    const svg = readFileSync(join(ROOT, 'src/favicon.svg'), 'utf8').replace('rx="18"', 'rx="0"').replace('<svg ', '<svg width="180" height="180" ');
    const file = join(TMP, 'icon.html');
    writeFileSync(file, `<!doctype html><style>*{margin:0}html,body{width:180px;height:180px;overflow:hidden;background:#fff}svg{display:block}</style>${svg}`);
    const page = await browser.newPage({ width: 180, height: 180, deviceScaleFactor: 1, mobile: false });
    await page.viewport({ width: 180, height: 180, deviceScaleFactor: 1, mobile: false });
    await page.goto(`file://${file}`);
    await page.screenshot(join(ROOT, 'src/apple-touch-icon.png'));
    console.log('apple-touch-icon.png', kb(join(ROOT, 'src/apple-touch-icon.png')));
    // favicon.ico：给只认 /favicon.ico 的爬虫和老浏览器（保留透明圆角）
    const ico = await page.eval(`(async () => {
      const img = new Image(); img.src = 'data:image/svg+xml;base64,' + ${JSON.stringify(Buffer.from(readFileSync(join(ROOT, 'src/favicon.svg'))).toString('base64'))};
      await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = 32;
      c.getContext('2d').drawImage(img, 0, 0, 32, 32);
      return c.toDataURL('image/png');
    })()`);
    writeFileSync(join(TMP, 'favicon-32.png'), dataURL(ico));
    execFileSync('sips', ['-s', 'format', 'ico', join(TMP, 'favicon-32.png'), '--out', join(ROOT, 'src/favicon.ico')], { stdio: 'ignore' });
    console.log('favicon.ico', kb(join(ROOT, 'src/favicon.ico')));
    await page.close();
  }

  // ---------- 验收截图 ----------
  if (want('review')) {
    const shots = [
      ['desktop', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }, false],
      ['phone', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, touch: true }, true],
    ];
    for (const [name, vp, full] of shots) {
      for (const dark of [true, false]) {
        const page = await browser.newPage(vp);
        await page.viewport(vp);
        await scheme(page, dark);
        await page.goto(BASE);
        await page.waitFor('window.__ice && document.querySelector("[data-ice]").classList.contains("is-live")', 30000).catch(() => {});
        await page.sleep(1800);
        const tag = `${name}-${dark ? 'dark' : 'light'}`;
        await page.screenshot(join(REVIEW, `${tag}-hero.png`));
        // 整页：像真人一样分段往下滚，每段等入场动画走完再拍（同时验证滚动触发的入场）
        const tall = 1600;
        await page.viewport({ ...vp, height: tall, deviceScaleFactor: 1 });
        await page.sleep(400);
        const h = await page.eval('document.documentElement.scrollHeight');
        let n = 0;
        for (let y = 0; y < h; y += tall - 100, n++) {
          await page.eval(`window.scrollTo({ top: ${y}, behavior: "instant" }), new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => r(true), 30))))`);
          // 最长的入场（四箭连线、页脚字标显影）约 2.4 秒，等它们走完再拍
          await page.sleep(2800);
          await page.screenshot(join(REVIEW, `${tag}-part${n}.png`));
        }
        const hidden = await page.eval(`[...document.querySelectorAll('[data-reveal]')].filter((e) => !e.classList.contains('is-in')).map((e) => e.className || e.tagName)`);
        const errs = page.logs.filter((l) => /error|exception/i.test(l.level));
        console.log(tag, 'height', h, 'parts', n, hidden.length ? `未入场: ${hidden.join(', ')}` : '全部入场', errs.length ? `errors: ${errs.map((e) => e.text).join(' | ')}` : 'no errors');
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
  rmSync(TMP, { recursive: true, force: true });
}
