// 零依赖的 Chrome DevTools Protocol 客户端（Node ≥ 22，自带 WebSocket）。
// 用系统里的 Microsoft Edge / Chrome 无头运行，开启 Metal GPU 与 WebGPU，供截图、交互与测量使用。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const CANDIDATES = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

export const VIEWPORTS = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false, touch: false },
  tablet: { width: 768, height: 1024, deviceScaleFactor: 2, mobile: true, touch: true },
  phone: { width: 390, height: 844, deviceScaleFactor: 3, mobile: true, touch: true },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ headed = false, extraArgs = [] } = {}) {
  const binary = CANDIDATES.find((p) => existsSync(p));
  if (!binary) throw new Error('未找到 Chromium 内核浏览器，可用 BROWSER_PATH 指定。');
  const profile = join(tmpdir(), `six-causes-cdp-${process.pid}-${Date.now()}`);
  mkdirSync(profile, { recursive: true });
  const args = [
    headed ? '' : '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--enable-gpu',
    process.platform === 'darwin' ? '--use-angle=metal' : '',
    '--enable-unsafe-webgpu',
    '--ignore-gpu-blocklist',
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--disable-features=msImplicitSignin,msEdgeSyncConsent,msSyncConfirmation',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--autoplay-policy=no-user-gesture-required',
    ...extraArgs,
    'about:blank',
  ].filter(Boolean);
  // BROWSER_LOG=文件路径 时记录浏览器 stderr（排查 GPU 崩溃用）
  let stdio = 'ignore';
  if (process.env.BROWSER_LOG) {
    const { openSync } = await import('node:fs');
    stdio = ['ignore', 'ignore', openSync(process.env.BROWSER_LOG, 'w')];
    args.splice(args.length - 1, 0, '--enable-logging=stderr', '--v=0');
  }
  const proc = spawn(binary, args, { stdio });
  const portFile = join(profile, 'DevToolsActivePort');
  // 文件可能刚创建、还没写完：要读到端口和路径两行才算就绪
  let port = '', path = '';
  for (let i = 0; i < 400 && !(port && path); i++) {
    await sleep(50);
    if (existsSync(portFile)) [port = '', path = ''] = readFileSync(portFile, 'utf8').trim().split('\n');
  }
  if (!(port && path)) { proc.kill(); throw new Error('浏览器没有给出调试端口'); }
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject, method } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${method}: ${msg.error.message}`));
      else resolve(msg.result);
      return;
    }
    for (const fn of listeners) fn(msg);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject, method });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

  // Edge 无头模式启动约 20 秒后会自行开标签页并抢走前台（页面变 hidden、rAF 停止），这里自动关掉
  const mine = new Set();
  listeners.add((msg) => {
    if (msg.method !== 'Target.targetCreated' && msg.method !== 'Target.targetInfoChanged') return;
    const t = msg.params.targetInfo;
    if (t.type === 'page' && !mine.has(t.targetId) && /^(edge|chrome):\/\//.test(t.url)) {
      send('Target.closeTarget', { targetId: t.targetId }).catch(() => {});
    }
  });
  await send('Target.setDiscoverTargets', { discover: true });

  async function newPage(viewport = 'desktop') {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    mine.add(targetId);
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => {
      const job = send(m, p, sessionId);
      if (!m.startsWith('Input.')) return job;
      let timer;
      const guard = new Promise((r) => { timer = setTimeout(() => { logs.push({ level: 'warning', text: `input timeout: ${m} ${p?.type}` }); r(null); }, 4000); });
      return Promise.race([job, guard]).finally(() => clearTimeout(timer));
    };
    const logs = [];
    listeners.add((msg) => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.consoleAPICalled') {
        const text = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
        logs.push({ level: msg.params.type, text });
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        logs.push({ level: 'exception', text: d.exception?.description || d.text });
      } else if (msg.method === 'Log.entryAdded') {
        const e = msg.params.entry;
        logs.push({ level: e.level, text: `${e.text} ${e.url || ''}`.trim() });
      }
    });
    await s('Page.enable');
    await s('Runtime.enable');
    await s('Log.enable');
    await s('Page.bringToFront');

    const subscribe = (method, fn) => {
      const h = (msg) => { if (msg.sessionId === sessionId && msg.method === method) fn(msg.params); };
      listeners.add(h);
      return () => listeners.delete(h);
    };

    const page = {
      logs,
      send: s,
      on: subscribe,
      async initScript(source) { await s('Page.addScriptToEvaluateOnNewDocument', { source }); },
      async viewport(name) {
        const v = typeof name === 'string' ? VIEWPORTS[name] : name;
        await s('Emulation.setDeviceMetricsOverride', {
          width: v.width, height: v.height, deviceScaleFactor: v.deviceScaleFactor, mobile: v.mobile,
        });
        await s('Emulation.setTouchEmulationEnabled', { enabled: !!v.touch, maxTouchPoints: v.touch ? 5 : 1 });
        page.size = v;
      },
      async reducedMotion(on) {
        await s('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-reduced-motion', value: on ? 'reduce' : 'no-preference' }],
        });
      },
      async goto(url, { wait = 'document.readyState === "complete"', timeout = 20000 } = {}) {
        await s('Page.navigate', { url });
        await sleep(100);
        await page.waitFor(wait, timeout);
      },
      async eval(expression) {
        const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) {
          throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        }
        return r.result.value;
      },
      async waitFor(expression, timeout = 20000) {
        const start = Date.now();
        for (;;) {
          try {
            if (await page.eval(`!!(${expression})`)) return true;
          } catch { /* 页面切换中 */ }
          if (Date.now() - start > timeout) throw new Error(`waitFor 超时: ${expression}`);
          await sleep(100);
        }
      },
      sleep,
      async front() { await s('Page.bringToFront'); },
      async screenshot(file, opts = {}) {
        const { data } = await s('Page.captureScreenshot', { format: 'png', fromSurface: true, ...opts });
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, Buffer.from(data, 'base64'));
        return file;
      },
      async mouse(type, x, y, extra = {}) {
        await s('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra });
      },
      async move(x, y) {
        await s('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
      },
      async click(x, y) {
        await page.mouse('mousePressed', x, y);
        await sleep(30);
        await page.mouse('mouseReleased', x, y);
      },
      // 沿折线拖动；points: [[x,y],...]，总时长 duration 毫秒
      async drag(points, duration = 600, { button = 'left' } = {}) {
        const steps = Math.max(2, Math.round(duration / 16));
        const at = (t) => {
          const seg = Math.min(points.length - 2, Math.floor(t * (points.length - 1)));
          const local = t * (points.length - 1) - seg;
          const [ax, ay] = points[seg];
          const [bx, by] = points[seg + 1];
          return [ax + (bx - ax) * local, ay + (by - ay) * local];
        };
        await page.mouse('mousePressed', ...points[0], { button });
        for (let i = 1; i <= steps; i++) {
          const [x, y] = at(i / steps);
          await s('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button, buttons: button === 'right' ? 2 : 1 });
          await sleep(16);
        }
        await page.mouse('mouseReleased', ...points[points.length - 1], { button });
      },
      async wheel(x, y, deltaY) {
        await s('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
      },
      async touchDrag(points, duration = 600) {
        const steps = Math.max(2, Math.round(duration / 16));
        await s('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: points[0][0], y: points[0][1] }] });
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const seg = Math.min(points.length - 2, Math.floor(t * (points.length - 1)));
          const local = t * (points.length - 1) - seg;
          const x = points[seg][0] + (points[seg + 1][0] - points[seg][0]) * local;
          const y = points[seg][1] + (points[seg + 1][1] - points[seg][1]) * local;
          await s('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
          await sleep(16);
        }
        await s('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      },
      async tap(x, y) {
        await s('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await sleep(40);
        await s('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      },
      async key(key, code = key, extra = {}) {
        const vk = { ' ': 32, Enter: 13, Escape: 27, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[key] || key.toUpperCase().charCodeAt(0);
        await s('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, text: key.length === 1 ? key : undefined, ...extra });
        await sleep(30);
        await s('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, ...extra });
      },
      errors() {
        return logs.filter((l) => l.level === 'error' || l.level === 'exception');
      },
      async close() {
        await send('Target.closeTarget', { targetId });
      },
    };
    await page.viewport(viewport);
    return page;
  }

  return {
    newPage,
    profile,
    async close() {
      try { await send('Browser.close'); } catch { /* 已退出 */ }
      ws.close();
      proc.kill();
      await sleep(200);
      try { rmSync(profile, { recursive: true, force: true }); } catch { /* 忽略 */ }
    },
  };
}
