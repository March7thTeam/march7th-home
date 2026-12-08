// 自动验收：多种屏宽下的横向溢出、控制台报错、图片加载、站内锚点、标题结构、入场动画、搜索与筛选、原创与托管的标注。
// 需要先启动 tools/serve.mjs（默认 127.0.0.1:4317）。用法：node tools/verify.mjs [BASE]
import { launch } from './cdp.mjs';
import { PRODUCTS } from '../src/data.mjs';

const HOSTED = PRODUCTS.filter((p) => p.origin === 'hosted').length;
const OWN = PRODUCTS.length - HOSTED;

const BASE = process.argv[2] || process.env.BASE || 'http://127.0.0.1:4317/';
const WIDTHS = [
  { width: 320, height: 640, mobile: true }, { width: 375, height: 812, mobile: true }, { width: 390, height: 844, mobile: true },
  { width: 768, height: 1024, mobile: true }, { width: 1024, height: 768 }, { width: 1280, height: 800 },
  { width: 1440, height: 900 }, { width: 1920, height: 1080 },
];
let failures = 0;
const fail = (msg) => { failures += 1; console.log('  ✗', msg); };
const ok = (msg) => console.log('  ✓', msg);

// 找出超出视口右缘、且不在横向滚动/裁切容器里的元素
const OVERFLOW = `(() => {
  const W = document.documentElement.clientWidth;
  const clipped = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o !== 'visible') return true; } return false; };
  const bad = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || r.right <= W + 1 || clipped(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed' || cs.visibility === 'hidden' || el.closest('dialog:not([open])')) continue;
    bad.push((el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).join('.') : el.tagName.toLowerCase()) + ' → ' + Math.round(r.right));
    if (bad.length > 6) break;
  }
  return { scrollW: document.documentElement.scrollWidth, W, bad };
})()`;

const browser = await launch();
try {
  for (const vp of WIDTHS) {
    const v = { deviceScaleFactor: vp.mobile ? 2 : 1, touch: !!vp.mobile, mobile: !!vp.mobile, ...vp };
    console.log(`\n${v.width}×${v.height}${v.mobile ? '（触屏）' : ''}`);
    const page = await browser.newPage(v);
    await page.goto(BASE);
    await page.sleep(600);
    // 滚到底再回来：触发所有入场与懒加载
    // 每一步都重新量页高：图片加载会让页面变长
    for (let y = 0; ; y += Math.round(v.height * 0.8)) {
      await page.eval(`window.scrollTo({ top: ${y}, behavior: "instant" }), new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => r(true), 30))))`);
      await page.sleep(120);
      if (y >= await page.eval('document.documentElement.scrollHeight - innerHeight')) break;
    }
    await page.sleep(700);
    const o = await page.eval(OVERFLOW);
    if (o.scrollW > o.W || o.bad.length) fail(`横向溢出 scrollWidth=${o.scrollW} 视口=${o.W} ${o.bad.join('；')}`); else ok('无横向溢出');
    const hidden = await page.eval(`[...document.querySelectorAll('[data-reveal]')].filter((e) => !e.classList.contains('is-in')).map((e) => { const r = e.getBoundingClientRect(); return (e.className || e.tagName) + ' @' + Math.round(r.top + scrollY) + '+' + Math.round(r.height) + ' (scrollY ' + Math.round(scrollY) + ', 页高 ' + document.documentElement.scrollHeight + ')'; })`);
    if (hidden.length) fail(`未入场：${hidden.join('；')}`); else ok('入场动画全部触发');
    const imgs = await page.eval(`Promise.all([...document.images].map((i) => (!i.getAttribute('src') ? Promise.resolve('empty-src') : i.decode().then(() => null, () => i.currentSrc || i.src)))).then((r) => r.filter(Boolean))`);
    if (imgs.length) fail(`图片加载失败：${imgs.join(', ')}`); else ok('图片全部加载');
    const errs = page.errors();
    if (errs.length) fail(`控制台错误：${errs.map((e) => e.text).join(' | ')}`); else ok('控制台无错误');
    if (v.width === 390) {
      const mob = await page.eval(`(async () => {
        const btn = document.querySelector('[data-menu-toggle]');
        const nav = document.querySelector('#mobile-nav');
        if (!btn || !nav) return { ok: false, reason: 'missing' };
        btn.click();
        await new Promise((r) => setTimeout(r, 120));
        const open = !nav.hidden && btn.getAttribute('aria-expanded') === 'true';
        const links = nav.querySelectorAll('a[href^="#"]').length;
        btn.click();
        await new Promise((r) => setTimeout(r, 120));
        const closed = nav.hidden && btn.getAttribute('aria-expanded') === 'false';
        return { ok: open && links >= 4 && closed, open, links, closed };
      })()`);
      if (!mob.ok) fail(`移动端导航：${JSON.stringify(mob)}`); else ok(`移动端导航：开关正常，含 ${mob.links} 个区块入口`);
    }
    if (v.width === 1440) {
      const spy = await page.eval(`(async () => {
        const wait = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))));
        const active = () => [...document.querySelectorAll('.nav a[aria-current]')].map((a) => a.getAttribute('href'));
        window.scrollTo({ top: 0, behavior: 'instant' }); await wait();
        const atHero = active();
        const checks = {};
        for (const id of ['works', 'directory', 'people', 'method']) {
          const el = document.getElementById(id);
          const top = el.getBoundingClientRect().top + scrollY - 120;
          window.scrollTo({ top, behavior: 'instant' }); await wait();
          checks[id] = active();
        }
        window.scrollTo({ top: 0, behavior: 'instant' }); await wait();
        return { atHero, checks };
      })()`);
      const spyOk = spy.atHero.length === 0 && ['works', 'directory', 'people', 'method'].every((id) => spy.checks[id].length === 1 && spy.checks[id][0] === `#${id}`);
      if (!spyOk) fail(`Scrollspy：${JSON.stringify(spy)}`); else ok('Scrollspy：首屏无高亮，各区块单激活准确');
      const anchors = await page.eval(`[...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')).filter((h) => h.length > 1 && !document.querySelector(h))`);
      if (anchors.length) fail(`锚点不存在：${anchors.join(', ')}`); else ok('站内锚点都有目标');
      const struct = await page.eval(`({ h1: document.querySelectorAll('h1').length, lang: document.documentElement.lang, title: document.title.length, desc: (document.querySelector('meta[name=description]')?.content || '').length, ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => { try { JSON.parse(s.textContent); return true; } catch { return false; } }) })`);
      if (struct.h1 !== 1 || !struct.lang || !struct.ld.every(Boolean)) fail(`结构：${JSON.stringify(struct)}`); else ok(`结构：1 个 h1，lang=${struct.lang}，标题 ${struct.title} 字，描述 ${struct.desc} 字，JSON-LD 可解析`);
      // 目录筛选
      const f = await page.eval(`(async () => {
        const input = document.querySelector('[data-dir-filter]');
        const run = async (q) => { input.value = q; input.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 50)); return [...document.querySelectorAll('.dir-item')].filter((li) => !li.hidden).length; };
        const r = { 抽卡: await run('抽卡'), 原神: await run('原神'), 不存在的词: await run('zzzzqqq'), 空: await run('') };
        r.emptyShown = (await run('zzzzqqq'), !document.querySelector('[data-dir-empty]').hidden);
        await run('');
        document.querySelector('[data-chip="gi"]').click();
        r.chipGi = [...document.querySelectorAll('.dir-item')].filter((li) => !li.hidden).length;
        document.querySelector('[data-chip="all"]').click();
        return r;
      })()`);
      if (!(f.抽卡 >= 1 && f.原神 >= 6 && f.不存在的词 === 0 && f.空 === 23 && f.emptyShown && f.chipGi === 6)) fail(`目录筛选：${JSON.stringify(f)}`); else ok(`目录筛选：抽卡→${f.抽卡}，原神→${f.原神}，分类「原神」→${f.chipGi}，无结果时显示空状态`);
      // 原创与托管：托管项都要有「托管」标记、署名和出处链接，首屏只统计原创
      const o = await page.eval(`(async () => {
        const input = document.querySelector('[data-dir-filter]');
        const run = async (q) => { input.value = q; input.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 50)); return [...document.querySelectorAll('.dir-item')].filter((li) => !li.hidden).length; };
        const r = { 托管: await run('托管'), 原创: await run('原创') };
        await run('');
        const hosted = [...document.querySelectorAll('.dir-item')].filter((li) => [...li.querySelectorAll('.dir-item__tag')].some((t) => t.textContent === '托管'));
        r.tagged = hosted.length;
        r.signed = hosted.filter((li) => li.querySelector('.dir-item__by')).length;
        r.bylines = document.querySelectorAll('.dir-item__by').length;
        r.credits = [...document.querySelectorAll('.credits__src')].filter((a) => a.href.startsWith('https://github.com/')).length;
        r.heroOwn = Number(document.querySelector('[data-hero-own]')?.dataset.heroOwn);
        return r;
      })()`);
      if (!(o.托管 === HOSTED && o.原创 === OWN && o.tagged === HOSTED && o.signed === HOSTED && o.bylines === HOSTED && o.credits === HOSTED && o.heroOwn === OWN)) fail(`原创与托管标注：${JSON.stringify(o)}（应为托管 ${HOSTED}、原创 ${OWN}）`);
      else ok(`原创与托管：托管 ${o.tagged} 项都有标记、署名和出处链接，筛「原创」→${o.原创}，首屏原创作品 ${o.heroOwn}`);
      // ⌘K 搜索面板
      await page.eval('window.scrollTo(0, 0), true');
      await page.key('k', 'KeyK', { modifiers: 4 });
      await page.sleep(250);
      const pal = await page.eval(`(async () => {
        const d = document.querySelector('[data-palette]'); const open = d.open;
        const input = document.querySelector('[data-palette-input]');
        input.value = 'paste'; input.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((r) => setTimeout(r, 50));
        const first = document.querySelector('#palette-list [role=option]')?.textContent.trim().slice(0, 30);
        return { open, focus: document.activeElement === input, first };
      })()`);
      await page.key('Escape', 'Escape');
      await page.sleep(200);
      const closed = await page.eval(`!document.querySelector('[data-palette]').open`);
      if (!pal.open || !pal.focus || !/Paste/i.test(pal.first || '') || !closed) fail(`搜索面板：${JSON.stringify({ ...pal, closed })}`); else ok(`搜索面板：⌘K 打开并聚焦，搜「paste」首条为「${pal.first}」，Esc 关闭`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(failures ? `\n共 ${failures} 项未通过` : '\n全部通过');
process.exit(failures ? 1 : 0);
