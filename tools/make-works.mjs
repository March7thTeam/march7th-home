// 为「冲印小样」作品区生成统一 3:2 的高分辨率微距作品图（AVIF + JPG）。
// 硬约束：禁止整页缩小截图；确保 01–03 大画幅与 04–07 2×2 卡片内关键文字实际显示 ≥ 12px，
// 且每张图右下角约 16% 区域保持安静深色，避免与橙色日期章压字。
import { launch } from './cdp.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORKS_DIR = join(ROOT, 'src/assets/img/works');
const FONTS_DIR = join(ROOT, 'src/assets/fonts');
const TMP = join(tmpdir(), `m7-works-${process.pid}`);
mkdirSync(TMP, { recursive: true });
mkdirSync(WORKS_DIR, { recursive: true });

const kb = (f) => `${(statSync(f).size / 1024).toFixed(1)} KB`;

function encodeOutputs(pngPath, baseName, { crop32 = false, width = 1200, height = 800 } = {}) {
  const vf = crop32
    ? `crop='min(iw,ih*3/2)':'min(ih,iw*2/3)',scale=${width}:${height}:flags=lanczos`
    : `scale=${width}:${height}:flags=lanczos`;
  const jpgOut = join(WORKS_DIR, `${baseName}.jpg`);
  const avifOut = join(WORKS_DIR, `${baseName}.avif`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', pngPath, '-vf', vf, '-q:v', '3', jpgOut]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', pngPath, '-vf', vf, '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', '28', '-cpu-used', '6', '-pix_fmt', 'yuv420p', avifOut]);
  console.log(`  ✓ ${baseName}: avif ${kb(avifOut)}, jpg ${kb(jpgOut)}`);
}

const plex400 = pathToFileURL(join(FONTS_DIR, 'plex-mono-400.woff2')).href;
const plex500 = pathToFileURL(join(FONTS_DIR, 'plex-mono-500.woff2')).href;

const terminalTemplate = (title, tag, bodyHTML) => `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><style>
@font-face { font-family: "Plex Mono"; src: url("${plex400}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Plex Mono"; src: url("${plex500}") format("woff2"); font-weight: 500; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  width: 600px; height: 400px; overflow: hidden;
  background: radial-gradient(125% 100% at 15% 0%, #191c22 0%, #0d0f13 62%, #090a0d 100%);
  color: #e4e2dc;
  font: 400 14px/1.68 "Plex Mono", "Noto Sans SC", "HarmonyOS Sans SC", sans-serif;
  -webkit-font-smoothing: antialiased;
}
.plate {
  position: relative;
  width: 100%; height: 100%;
  padding: 28px 30px 44px;
  display: flex; flex-direction: column;
  background-image: linear-gradient(rgb(255 255 255 / 0.024) 1px, transparent 1px);
  background-size: 100% 28px;
}
.bar {
  display: flex; align-items: center; justify-content: space-between;
  padding-bottom: 14px; margin-bottom: 18px;
  border-bottom: 1px solid rgb(236 234 229 / 0.14);
  font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase;
  color: #8f95a1;
}
.bar strong { color: #eceae5; font-weight: 500; }
.bar .chip {
  padding: 3px 8px;
  border: 1px solid rgb(143 200 242 / 0.35);
  color: #8fc8f2;
  font-size: 11px;
  letter-spacing: 0.1em;
}
.content { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 10px; }
.safe-mask {
  position: absolute; right: 0; bottom: 0; width: 220px; height: 96px;
  background: radial-gradient(100% 100% at 100% 100%, rgb(9 10 13 / 0.92), transparent 72%);
  pointer-events: none;
}
/* Boardroom ledger */
.ledger-row {
  display: grid; grid-template-columns: 78px 1fr 54px; gap: 14px; align-items: baseline;
  padding: 5px 0 5px 18px; position: relative; font-size: 14px;
}
.ledger-row::before {
  content: ""; position: absolute; left: 0; top: 12px; width: 7px; height: 7px; border-radius: 50%;
  border: 1px solid #8fc8f2; background: #0d0f13;
}
.ledger-row.done::before { background: #7fdca5; border-color: #7fdca5; box-shadow: 0 0 10px rgb(127 220 165 / 0.55); }
.ledger-wrap { position: relative; display: flex; flex-direction: column; gap: 4px; }
.ledger-wrap::before {
  content: ""; position: absolute; left: 3px; top: 15px; bottom: 16px; width: 1px;
  background: rgb(143 200 242 / 0.28);
}
.who { color: #87909f; font-size: 13px; }
.act { color: #eceae5; }
.act.ok { color: #9de8bc; }
.tm { color: #676f7d; font-size: 12.5px; text-align: right; }
.proof { margin-top: 12px; padding-top: 12px; border-top: 1px solid rgb(236 234 229 / 0.1); font-size: 12px; color: #7a8290; letter-spacing: 0.04em; }
/* mc-bot terminal */
.loaders { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.loaders span {
  padding: 3px 8px; border: 1px solid rgb(236 234 229 / 0.16);
  font-size: 11.5px; color: #b7beca;
}
.loaders span.ok { border-color: rgb(127 220 165 / 0.45); color: #9de8bc; }
.term { display: flex; flex-direction: column; gap: 7px; font-size: 14px; line-height: 1.55; }
.term .u { color: #8fc8f2; }
.term .b { color: #f2d98a; }
.term .dim { color: #798190; }
/* proxy access log */
.logs { display: flex; flex-direction: column; gap: 14px; }
.log-row { display: grid; grid-template-columns: 40px 1fr 48px; gap: 12px; align-items: center; }
.log-m { color: #7b8391; font-size: 12.5px; }
.log-u { color: #e8e6e0; font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.log-s { text-align: center; padding: 2px 6px; font-size: 12px; font-weight: 500; border: 1px solid transparent; }
.log-s.ok { color: #9de8bc; border-color: rgb(127 220 165 / 0.35); background: rgb(127 220 165 / 0.1); }
.log-s.no { color: #ffa3a3; border-color: rgb(255 107 107 / 0.35); background: rgb(255 107 107 / 0.1); }
.log-note { grid-column: 2 / -1; margin-top: -10px; font-size: 12px; color: #7c8492; }
</style></head><body>
<div class="plate">
  <div class="bar"><strong>${title}</strong><span class="chip">${tag}</span></div>
  <div class="content">${bodyHTML}</div>
  <div class="safe-mask"></div>
</div></body></html>`;

const browser = await launch();
try {
  // 1. 雾港档案：保留原暗雨夜实景画幅，无损裁切 3:2
  console.log('1/7 fog (3:2 crop from fog.jpg)');
  encodeOutputs(join(WORKS_DIR, 'fog.jpg'), 'work-fog', { crop32: true, width: 1200, height: 800 });

  // 2. 线上实拍 3:2 首屏标题区 / 局部微距
  const liveTargets = [
    {
      name: 'work-api',
      url: 'https://api.march7th.cn/',
      vp: { width: 1280, height: 853, deviceScaleFactor: 2, mobile: false },
      dark: true,
      waitMs: 2500,
    },
    {
      name: 'work-atlas',
      url: 'https://design-atlas.march7th.cn/',
      vp: { width: 1260, height: 840, deviceScaleFactor: 2, mobile: false },
      dark: true,
      waitExpr: `!document.body.innerText.includes('正在打开你的设计工作台')`,
      waitMs: 2200,
      scrollY: 0,
    },
    {
      name: 'work-paste',
      url: 'https://paste.march7th.cn/',
      vp: { width: 960, height: 640, deviceScaleFactor: 2, mobile: false },
      dark: true,
      waitMs: 2200,
    },
  ];

  for (const t of liveTargets) {
    console.log(`capturing ${t.name} ← ${t.url}`);
    const page = await browser.newPage(t.vp);
    await page.viewport(t.vp);
    await page.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-color-scheme', value: t.dark ? 'dark' : 'light' },
        { name: 'prefers-reduced-motion', value: 'reduce' },
      ],
    });
    await page.goto(t.url, { timeout: 30000 });
    if (t.waitExpr) await page.waitFor(t.waitExpr, 20000).catch(() => {});
    await page.sleep(t.waitMs);
    if (t.prepJs) await page.eval(t.prepJs).catch(() => {});
    await page.eval(`window.scrollTo(0, ${t.scrollY || 0}), true`);
    await page.sleep(400);
    const raw = join(TMP, `${t.name}.png`);
    await page.screenshot(raw);
    encodeOutputs(raw, t.name, { width: 1200, height: 800 });
    await page.close();
  }

  // 3. 终端/账本微距实拍渲染（严格使用原项目真实命令与日志内容，不编造演示文案）
  const plates = [
    {
      name: 'work-boardroom',
      html: terminalTemplate('BOARDROOM · CARD #0142', '修复登录跳转', `
        <div class="ledger-wrap">
          <div class="ledger-row"><span class="who">agent·a</span><span class="act">询价</span><span class="tm">10:02</span></div>
          <div class="ledger-row"><span class="who">agent·a</span><span class="act">提案 v2</span><span class="tm">10:09</span></div>
          <div class="ledger-row"><span class="who">人类</span><span class="act ok">承诺</span><span class="tm">10:12</span></div>
          <div class="ledger-row"><span class="who">CI #318</span><span class="act ok">交付证据</span><span class="tm">10:31</span></div>
          <div class="ledger-row done"><span class="who">人类</span><span class="act ok">验收</span><span class="tm">10:40</span></div>
        </div>
        <div class="proof">sha256  9f3c…e1a4 → 52b0…77cd</div>
      `),
    },
    {
      name: 'work-mcbot',
      html: terminalTemplate('MC-BOT · SURVIVAL', '12/12', `
        <div class="loaders">
          <span>✓ 原版</span><span>✓ Paper</span><span>✓ Fabric</span><span>✓ Forge</span><span>✓ NeoForge</span>
        </div>
        <div class="term">
          <p><span class="u">&lt;你&gt;</span> bot mine stone 4</p>
          <p><span class="b">[bot]</span> 收到，去挖 4 块石头。</p>
          <p><span class="u">&lt;你&gt;</span> bot craft stone_pickaxe 1</p>
          <p><span class="b">[bot]</span> 石镐做好了。</p>
          <p><span class="u">&lt;你&gt;</span> bot goal 收集一些木头</p>
          <p><span class="b">[bot]</span> 规划了 3 步，开始执行。</p>
        </div>
      `),
    },
    {
      name: 'work-proxy',
      html: terminalTemplate('DOWNLOAD-PROXY · ACCESS LOG', 'ALLOWLIST', `
        <div class="logs">
          <div class="log-row"><span class="log-m">GET</span><span class="log-u">/https/github.com/…/v1.0/app.zip</span><span class="log-s ok">200</span></div>
          <div class="log-row"><span class="log-m">GET</span><span class="log-u">/https/github.com/…/v1.0/app.zip</span><span class="log-s ok">206</span><span class="log-note">Range 续传</span></div>
          <div class="log-row"><span class="log-m">GET</span><span class="log-u">/https/10.0.0.1/admin</span><span class="log-s no">403</span><span class="log-note">内网目标</span></div>
          <div class="log-row"><span class="log-m">GET</span><span class="log-u">/https/unknown.example/a.bin</span><span class="log-s no">403</span><span class="log-note">不在白名单</span></div>
        </div>
      `),
    },
  ];

  for (const pl of plates) {
    console.log(`rendering ${pl.name}`);
    const file = join(TMP, `${pl.name}.html`);
    writeFileSync(file, pl.html, 'utf8');
    const page = await browser.newPage({ width: 600, height: 400, deviceScaleFactor: 2, mobile: false });
    await page.viewport({ width: 600, height: 400, deviceScaleFactor: 2, mobile: false });
    await page.goto(pathToFileURL(file).href);
    await page.eval('document.fonts.ready.then(() => true)');
    await page.sleep(200);
    const raw = join(TMP, `${pl.name}.png`);
    await page.screenshot(raw);
    encodeOutputs(raw, pl.name, { width: 1200, height: 800 });
    await page.close();
  }
} finally {
  await browser.close();
  rmSync(TMP, { recursive: true, force: true });
}
console.log('done.');
