// 用本机无头浏览器生成静态资源，并拍验收截图、校验 Hero 叠字对比度。需要先启动 tools/serve.mjs（默认 127.0.0.1:4317）。
//   node tools/capture.mjs poster    冰块海报：亮/暗两版，AVIF + WebP（首屏 WebGL 就绪前和不支持 WebGL 时显示）
//   node tools/capture.mjs og        社交分享图 og.jpg（1200×630）
//   node tools/capture.mjs icon      apple-touch-icon.png（180×180）+ favicon.ico（32×32）
//   node tools/capture.mjs contrast  量化验收 Hero 标题与冰块重叠区域的像素最差对比度（要求 ≥ 4.5:1）
//   node tools/capture.mjs review    验收截图：桌面首屏 2x、整页（亮/暗），手机整页（亮/暗）→ shots-raw/review/
//   node tools/capture.mjs all
import { launch } from './cdp.mjs';
import { stampSVG } from '../src/assets/js/segments.js';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE || 'http://127.0.0.1:4317/';
const IMG = join(ROOT, 'src/assets/img');
const REVIEW = join(ROOT, 'shots-raw/review');
const TMP = join(tmpdir(), `m7-capture-${process.pid}`);
mkdirSync(TMP, { recursive: true });
mkdirSync(REVIEW, { recursive: true });

const jobs = process.argv.slice(2);
const want = (j) => jobs.includes(j) || jobs.includes('all');
if (!jobs.length) { console.log('用法：node tools/capture.mjs poster|og|icon|contrast|review|all'); process.exit(1); }

const dataURL = (s) => Buffer.from(s.split(',')[1], 'base64');
const scheme = (page, dark) => page.send('Emulation.setEmulatedMedia', {
  features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'no-preference' }],
});
const kb = (f) => `${(readFileSync(f).length / 1024).toFixed(1)} KB`;

function encodeAvif(inPng, outAvif) {
  if (process.platform === 'darwin') {
    execFileSync('sips', ['-s', 'format', 'avif', '-s', 'formatOptions', '70', inPng, '--out', outAvif], { stdio: 'ignore' });
  } else {
    // 保留冰块海报透明通道（yuva420p）或普通图像
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', inPng, '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', '28', '-cpu-used', '6', '-pix_fmt', 'yuva420p', outAvif]);
  }
}
function encodeJpg(inPng, outJpg, w, h) {
  if (process.platform === 'darwin') {
    execFileSync('sips', ['-z', String(h), String(w), '-s', 'format', 'jpeg', '-s', 'formatOptions', '88', inPng, '--out', outJpg], { stdio: 'ignore' });
  } else {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', inPng, '-vf', `scale=${w}:${h}:flags=lanczos`, '-q:v', '3', outJpg]);
  }
}
function encodeIco(inPng, outIco) {
  if (process.platform === 'darwin') {
    execFileSync('sips', ['-s', 'format', 'ico', inPng, '--out', outIco], { stdio: 'ignore' });
  } else {
    // 标准 PNG-in-ICO 容器（32×32），所有现代与老浏览器通用
    const png = readFileSync(inPng);
    const header = Buffer.alloc(22);
    header.writeUInt16LE(0, 0);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(1, 4);
    header.writeUInt8(32, 6);
    header.writeUInt8(32, 7);
    header.writeUInt8(0, 8);
    header.writeUInt8(0, 9);
    header.writeUInt16LE(1, 10);
    header.writeUInt16LE(32, 12);
    header.writeUInt32LE(png.length, 14);
    header.writeUInt32LE(22, 18);
    writeFileSync(outIco, Buffer.concat([header, png]));
  }
}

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
      const tmpPng = join(TMP, `${name}.png`);
      writeFileSync(tmpPng, dataURL(png));
      const webp = await page.eval(`(async () => {
        const img = new Image(); img.src = ${JSON.stringify(png)}; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        return c.toDataURL('image/webp', 0.88);
      })()`);
      if (!webp.startsWith('data:image/webp')) throw new Error('浏览器不支持 WebP 编码');
      writeFileSync(join(IMG, `${name}.webp`), dataURL(webp));
      encodeAvif(tmpPng, join(IMG, `${name}.avif`));
      console.log(name, 'webp', kb(join(IMG, `${name}.webp`)), 'avif', kb(join(IMG, `${name}.avif`)));
    }
    await page.close();
  }

  // ---------- 社交分享图 ----------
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
      .topbar__in { padding-top: 18px; }
      .hero { --fs: 90px; padding-top: 0 !important; }
      .hero__in { min-height: 630px !important; padding-block: 0 !important; }
      .hero__stage { margin-block: auto !important; padding-block: 0 24px !important; }
      .og-foot { position: absolute; z-index: 4; left: var(--gutter); right: var(--gutter); bottom: 42px; display: flex; align-items: flex-end; justify-content: space-between;
        font: 500 14px/1 var(--font-mono); letter-spacing: 0.2em; color: var(--ink); }
      .og-foot span + span { color: var(--muted); letter-spacing: 0.06em; font-family: var(--font-sans); font-weight: 400; }
      .og-stamp { position: absolute; z-index: 4; right: var(--gutter); top: 36px; color: var(--stamp); filter: drop-shadow(0 0 5px var(--stamp-glow)); }
      .og-stamp svg { display: block; height: 22px; width: auto; }`;
    await page.eval(`(() => {
      const st = document.createElement('style'); st.textContent = ${JSON.stringify(css)}; document.head.append(st);
      const hero = document.querySelector('.hero__in');
      const foot = document.createElement('div'); foot.className = 'og-foot';
      foot.innerHTML = '<span>MARCH7TH.CN</span><span>两人独立工作室 · 把一瞬间做成能用很久的东西</span>';
      const stamp = document.createElement('div'); stamp.className = 'og-stamp'; stamp.innerHTML = ${JSON.stringify(stampSVG("'22 05 17"))};
      hero.append(foot, stamp);
      window.scrollTo(0, 0);
      window.dispatchEvent(new Event('resize'));
      return true;
    })()`);
    await page.waitFor('window.__ice && document.querySelector("[data-ice]").classList.contains("is-live")', 30000);
    await page.eval(`document.fonts.ready.then(() => true)`);
    await page.sleep(1000);
    const ogPng = join(TMP, 'og.png');
    await page.screenshot(ogPng);
    encodeJpg(ogPng, join(ROOT, 'src/og.jpg'), 1200, 630);
    console.log('og.jpg', kb(join(ROOT, 'src/og.jpg')));
    await page.close();
  }

  // ---------- apple-touch-icon & favicon.ico ----------
  if (want('icon')) {
    const svg = readFileSync(join(ROOT, 'src/favicon.svg'), 'utf8').replace('<svg ', '<svg width="180" height="180" ');
    const file = join(TMP, 'icon.html');
    writeFileSync(file, `<!doctype html><style>*{margin:0}html,body{width:180px;height:180px;overflow:hidden;background:#f3f1ec}svg{display:block}</style>${svg}`);
    const page = await browser.newPage({ width: 180, height: 180, deviceScaleFactor: 1, mobile: false });
    await page.viewport({ width: 180, height: 180, deviceScaleFactor: 1, mobile: false });
    await page.goto(pathToFileURL(file).href);
    await page.screenshot(join(ROOT, 'src/apple-touch-icon.png'));
    console.log('apple-touch-icon.png', kb(join(ROOT, 'src/apple-touch-icon.png')));
    const ico = await page.eval(`(async () => {
      const img = new Image(); img.src = 'data:image/svg+xml;base64,' + ${JSON.stringify(Buffer.from(readFileSync(join(ROOT, 'src/favicon.svg'))).toString('base64'))};
      await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = 32;
      c.getContext('2d').drawImage(img, 0, 0, 32, 32);
      return c.toDataURL('image/png');
    })()`);
    const fav32 = join(TMP, 'favicon-32.png');
    writeFileSync(fav32, dataURL(ico));
    encodeIco(fav32, join(ROOT, 'src/favicon.ico'));
    console.log('favicon.ico', kb(join(ROOT, 'src/favicon.ico')));
    await page.close();
  }

  // ---------- Hero 叠字区量化对比度验收（≥ 4.5:1） ----------
  if (want('contrast')) {
    const vp = { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false };
    let failed = false;
    for (const dark of [false, true]) {
      const page = await browser.newPage(vp);
      await page.viewport(vp);
      await scheme(page, dark);
      await page.goto(BASE);
      await page.waitFor('window.__ice && document.querySelector("[data-ice]").classList.contains("is-live")', 30000);
      await page.eval('document.fonts.ready.then(() => true)');
      await page.sleep(700);
      const geom = await page.eval(`(() => {
        const h1 = document.querySelector('#hero-title');
        const ice = document.querySelector('[data-ice]');
        const hit = document.querySelector('[data-ice-hit]');
        const hr = h1.getBoundingClientRect();
        const ir = ice.getBoundingClientRect();
        const hitR = hit.getBoundingClientRect();
        const overlap = {
          left: Math.max(hr.left, hitR.left),
          top: Math.max(hr.top, hitR.top),
          right: Math.min(hr.right, hitR.right),
          bottom: Math.min(hr.bottom, hitR.bottom),
        };
        const overlapW = Math.max(0, overlap.right - overlap.left);
        const exposedW = Math.max(0, hitR.right - Math.max(hitR.left, hr.right));
        const exposedRatio = hitR.width ? exposedW / hitR.width : 0;
        const ink = getComputedStyle(h1).color;
        return { overlap, overlapW: Math.round(overlapW), exposedRatio, ink, hr: { left: Math.round(hr.left), right: Math.round(hr.right) }, hitR: { left: Math.round(hitR.left), right: Math.round(hitR.right) } };
      })()`);
      // 先存一张带字的首屏重叠区特写供视觉验收，再隐藏 H1 采样背景像素
      await page.screenshot(join(REVIEW, `hero-overlap-${dark ? 'dark' : 'light'}.png`), {
        clip: { x: Math.max(0, geom.hitR.left - 180), y: 120, width: 640, height: 420, scale: 2 },
      });
      await page.eval(`document.querySelector('#hero-title').style.visibility = 'hidden'; true`);
      await page.sleep(80);
      const bgPng = join(TMP, `contrast-${dark ? 'dark' : 'light'}.png`);
      await page.screenshot(bgPng);
      const b64 = readFileSync(bgPng).toString('base64');
      const res = await page.eval(`(async () => {
        const img = new Image(); img.src = 'data:image/png;base64,${b64}'; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
        const ov = ${JSON.stringify(geom.overlap)};
        const m = ${JSON.stringify(geom.ink)}.match(/\\d+/g).map(Number);
        const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        const lInk = lum(m[0], m[1], m[2]);
        const x0 = Math.max(0, Math.floor(ov.left)), y0 = Math.max(0, Math.floor(ov.top));
        const x1 = Math.min(c.width, Math.ceil(ov.right)), y1 = Math.min(c.height, Math.ceil(ov.bottom));
        if (x1 <= x0 || y1 <= y0) return { hasOverlap: false, minRatio: 21, worstRGB: null };
        const data = ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data;
        let minRatio = 21, worstRGB = [0, 0, 0];
        for (let i = 0; i < data.length; i += 4) {
          const lBg = lum(data[i], data[i + 1], data[i + 2]);
          const ratio = (Math.max(lInk, lBg) + 0.05) / (Math.min(lInk, lBg) + 0.05);
          if (ratio < minRatio) { minRatio = ratio; worstRGB = [data[i], data[i + 1], data[i + 2]]; }
        }
        return { hasOverlap: true, box: [x0, y0, x1 - x0, y1 - y0], minRatio: Math.round(minRatio * 100) / 100, worstRGB };
      })()`);
      const mode = dark ? 'dark' : 'light';
      console.log(`contrast [${mode}]: min=${res.minRatio}:1 (worst bg rgb=${JSON.stringify(res.worstRGB)}, overlapW=${geom.overlapW}px, h1=${geom.hr.left}..${geom.hr.right}, ice=${geom.hitR.left}..${geom.hitR.right}, exposedIce=${Math.round(geom.exposedRatio * 100)}%)`);
      if (res.minRatio < 4.5) failed = true;
      await page.close();
    }
    if (failed) { console.error('✗ Hero 叠字区最差对比度低于 4.5:1'); process.exitCode = 1; }
    else console.log('✓ Hero 叠字区亮/暗模式最差对比度均 ≥ 4.5:1');
  }

  // ---------- 验收截图 ----------
  if (want('review')) {
    const shots = [
      ['desktop', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }],
      ['phone', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, touch: true }],
    ];
    for (const [name, vp] of shots) {
      for (const dark of [false, true]) {
        const page = await browser.newPage(vp);
        await page.viewport(vp);
        await scheme(page, dark);
        await page.goto(BASE);
        await page.waitFor('window.__ice && document.querySelector("[data-ice]").classList.contains("is-live")', 30000).catch(() => {});
        await page.eval('document.fonts.ready.then(() => true)');
        await page.sleep(900);
        const tag = `${name}-${dark ? 'dark' : 'light'}`;
        await page.screenshot(join(REVIEW, `${tag}-hero.png`));
        const tall = 1400;
        await page.viewport({ ...vp, height: tall, deviceScaleFactor: 1 });
        await page.sleep(300);
        const h = await page.eval('document.documentElement.scrollHeight');
        let n = 0;
        for (let y = 0; y < h; y += tall - 100, n++) {
          await page.eval(`window.scrollTo({ top: ${y}, behavior: "instant" }), new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => r(true), 30))))`);
          await page.sleep(950);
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
