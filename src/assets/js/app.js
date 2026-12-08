// March7thTeam 首页交互：主题、顶栏、进场、长截图平移、目录筛选、⌘K 搜索、今日日期戳，以及按需加载冰块。
import { stampSVG, cameraDate } from './segments.js';

const root = document.documentElement;
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

root.classList.add('app-ready');
if (window.__m7Failsafe) clearTimeout(window.__m7Failsafe);

/* ---------- 主题 ---------- */
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const effectiveTheme = () => root.dataset.theme || (darkQuery.matches ? 'dark' : 'light');
const announceTheme = () => window.dispatchEvent(new CustomEvent('m7:theme', { detail: effectiveTheme() }));
$('[data-theme-toggle]')?.addEventListener('click', () => {
  const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  try { localStorage.setItem('m7-theme', next); } catch { /* 隐私模式 */ }
  announceTheme();
});
darkQuery.addEventListener?.('change', () => { if (!root.dataset.theme) announceTheme(); });

/* ---------- 快捷键提示：非苹果设备显示 Ctrl K ---------- */
const isApple = /Mac|iPhone|iPad|iPod/i.test(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent);
if (!isApple) $$('[data-kbd-mod]').forEach((k) => { k.textContent = 'Ctrl K'; });

/* ---------- 顶栏：滚动后加底色 ---------- */
const topbar = $('[data-topbar]');
let ticking = false;
const syncTopbar = () => {
  ticking = false;
  topbar?.toggleAttribute('data-scrolled', window.scrollY > 8);
};
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(syncTopbar); } }, { passive: true });
syncTopbar();

/* ---------- 进场：同一批进入视口的元素依次出现 ---------- */
const revealTargets = $$('[data-reveal]');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    let i = 0;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target;
      el.style.setProperty('--rd', `${Math.min(i, 5) * 80}ms`);
      el.classList.add('is-in');
      io.unobserve(el);
      i += 1;
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  revealTargets.forEach((el) => io.observe(el));
} else {
  revealTargets.forEach((el) => el.classList.add('is-in'));
}

/* ---------- 导航高亮当前区块 ---------- */
const navLinks = $$('.nav a');
if (navLinks.length && 'IntersectionObserver' in window) {
  const byId = new Map(navLinks.map((a) => [a.getAttribute('href').slice(1), a]));
  const spy = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      navLinks.forEach((a) => a.removeAttribute('aria-current'));
      byId.get(entry.target.id)?.setAttribute('aria-current', 'true');
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  byId.forEach((_, id) => { const s = document.getElementById(id); if (s) spy.observe(s); });
}

/* ---------- 长截图：画框随页面滚动时，截图在框里慢慢往下翻 ---------- */
const pans = $$('img[data-pan]');
if (pans.length && 'IntersectionObserver' in window && !reduceMotion.matches) {
  const items = pans.map((img) => ({ img, frame: img.closest('.show__frame, .slice__frame') || img.parentElement, on: false, range: 0 }));
  const measurePan = () => { for (const it of items) it.range = Math.max(0, it.img.offsetHeight - it.frame.clientHeight); };
  let queued = false;
  const runPan = () => {
    queued = false;
    const vh = window.innerHeight;
    for (const it of items) {
      if (!it.on) continue;
      const r = it.frame.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
      const k = Math.min(1, Math.max(0, (p - 0.12) / 0.76));
      it.img.style.setProperty('--y', `${(-it.range * k).toFixed(1)}px`);
    }
  };
  const queuePan = () => { if (!queued) { queued = true; requestAnimationFrame(runPan); } };
  const panIO = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const it = items.find((x) => x.frame === entry.target);
      if (it) it.on = entry.isIntersecting;
    }
    queuePan();
  }, { rootMargin: '120px 0px' });
  items.forEach((it) => panIO.observe(it.frame));
  addEventListener('scroll', queuePan, { passive: true });
  addEventListener('resize', () => { measurePan(); queuePan(); });
  pans.forEach((img) => { if (!img.complete) img.addEventListener('load', () => { measurePan(); queuePan(); }, { once: true }); });
  measurePan();
}

/* ---------- 今天的日期戳（页脚「咔嚓」） ---------- */
{
  const now = new Date();
  const iso = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  $$('[data-today]').forEach((el) => {
    el.innerHTML = stampSVG(cameraDate(iso));
    el.setAttribute('aria-label', `今天，${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日`);
  });
}

/* ---------- 搜索工具 ---------- */
const norm = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/\s+/g, ' ').trim();
const escapeHTML = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function highlight(text, terms) {
  if (!terms.length) return escapeHTML(text);
  const lower = text.toLowerCase();
  const ranges = [];
  for (const t of terms) {
    if (!t) continue;
    let from = 0;
    for (;;) {
      const at = lower.indexOf(t, from);
      if (at < 0) break;
      ranges.push([at, at + t.length]);
      from = at + t.length;
    }
  }
  if (!ranges.length) return escapeHTML(text);
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [ranges[0]];
  for (const r of ranges.slice(1)) {
    const last = merged[merged.length - 1];
    if (r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push(r);
  }
  let out = '';
  let pos = 0;
  for (const [a, b] of merged) {
    out += escapeHTML(text.slice(pos, a)) + '<mark>' + escapeHTML(text.slice(a, b)) + '</mark>';
    pos = b;
  }
  return out + escapeHTML(text.slice(pos));
}
function score(item, terms) {
  let total = 0;
  for (const t of terms) {
    const name = item._name;
    let s = 0;
    if (name.startsWith(t)) s = 100;
    else if (name.includes(t)) s = 80;
    else if (item._kw.includes(t)) s = 55;
    else if (item._domain.includes(t)) s = 45;
    else if (item._desc.includes(t)) s = 30;
    else if (item._cat.includes(t)) s = 25;
    if (!s) return 0;
    total += s;
  }
  return total;
}

let INDEX = [];
try {
  INDEX = JSON.parse($('#search-index')?.textContent || '[]').map((item) => ({
    ...item,
    _name: norm(item.name),
    _kw: norm(item.kw),
    _domain: norm(item.domain),
    _desc: norm(item.desc),
    _cat: norm(item.catName),
  }));
} catch { INDEX = []; }

/* ---------- 目录筛选 ---------- */
const dir = $('[data-dir]');
if (dir) {
  const chips = $$('[data-chip]');
  const input = $('[data-dir-filter]');
  const empty = $('[data-dir-empty]');
  const status = $('[data-dir-status]');
  const groups = $$('[data-cat]', dir);
  const items = $$('.dir-item', dir).map((li) => ({
    li,
    cat: li.closest('[data-cat]').dataset.cat,
    hay: norm(li.dataset.search),
    nameEl: $('.dir-item__name', li),
    descEl: $('.dir-item__desc', li),
    name: $('.dir-item__name', li).textContent,
    desc: $('.dir-item__desc', li).textContent,
  }));
  let activeCat = 'all';

  const apply = () => {
    const terms = norm(input?.value).split(' ').filter(Boolean);
    let shown = 0;
    for (const it of items) {
      const okCat = activeCat === 'all' || it.cat === activeCat;
      const okText = terms.every((t) => it.hay.includes(t));
      const visible = okCat && okText;
      it.li.hidden = !visible;
      if (visible) {
        shown += 1;
        it.nameEl.innerHTML = highlight(it.name, terms);
        it.descEl.innerHTML = highlight(it.desc, terms);
      }
    }
    for (const g of groups) {
      const n = $$('.dir-item', g).filter((li) => !li.hidden).length;
      g.hidden = n === 0;
    }
    if (empty) empty.hidden = shown > 0;
    if (status) status.textContent = shown ? `显示 ${shown} 个入口` : '没有找到相关入口';
  };

  chips.forEach((chip) => chip.addEventListener('click', () => {
    activeCat = chip.dataset.chip;
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
    apply();
    const bar = $('[data-dir-bar]');
    if (bar && bar.getBoundingClientRect().top > window.innerHeight * 0.4) {
      dir.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
    }
  }));
  input?.addEventListener('input', apply);
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && input.value) { input.value = ''; apply(); }
  });
  addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if ($('[data-palette]')?.open) return;
    e.preventDefault();
    input?.focus({ preventScroll: true });
    $('#directory')?.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
  });
}

/* ---------- ⌘K 搜索面板 ---------- */
const palette = $('[data-palette]');
if (palette && typeof palette.showModal === 'function') {
  const pInput = $('[data-palette-input]', palette);
  const list = $('[data-palette-list]', palette);
  let results = [];
  let selected = 0;
  let lastFocus = null;

  const render = () => {
    const terms = norm(pInput.value).split(' ').filter(Boolean);
    if (terms.length) {
      results = INDEX.map((it) => ({ it, s: score(it, terms) }))
        .filter((r) => r.s > 0)
        .sort((a, b) => b.s - a.s)
        .map((r) => r.it);
    } else {
      results = INDEX.slice();
    }
    selected = Math.min(selected, Math.max(0, results.length - 1));
    if (!results.length) {
      list.innerHTML = `<li class="pal-empty" role="presentation">没有找到「${escapeHTML(pInput.value.trim())}」。试试「原神」「抽卡」「API」？</li>`;
      pInput.removeAttribute('aria-activedescendant');
      return;
    }
    let html = '';
    let group = '';
    results.forEach((it, i) => {
      const g = terms.length ? '' : it.catName;
      if (g && g !== group) { html += `<li class="pal-group" role="presentation">${escapeHTML(g)}</li>`; group = g; }
      html += `<li class="pal-item" role="option" id="pal-${i}" data-i="${i}" aria-selected="${i === selected}">` +
        `<span class="pal-item__name">${highlight(it.name, terms)}${it.by ? `<span class="pal-item__by">${escapeHTML(it.by)}</span>` : ''}</span>` +
        `<span class="pal-item__desc">${highlight(it.desc, terms)}</span>` +
        `<span class="pal-item__domain">${escapeHTML(it.domain)}</span></li>`;
    });
    list.innerHTML = html;
    pInput.setAttribute('aria-activedescendant', `pal-${selected}`);
  };

  const select = (i, scroll = true) => {
    if (!results.length) return;
    selected = (i + results.length) % results.length;
    $$('.pal-item', list).forEach((el) => el.setAttribute('aria-selected', String(Number(el.dataset.i) === selected)));
    pInput.setAttribute('aria-activedescendant', `pal-${selected}`);
    if (scroll) $(`#pal-${selected}`, list)?.scrollIntoView({ block: 'nearest' });
  };

  const go = (i) => {
    const it = results[i];
    if (!it) return;
    palette.close();
    window.open(it.url, '_blank', 'noopener');
  };

  const open = () => {
    if (palette.open) return;
    lastFocus = document.activeElement;
    pInput.value = '';
    selected = 0;
    render();
    palette.showModal();
    pInput.focus();
    list.scrollTop = 0;
  };

  $$('[data-open-palette]').forEach((b) => b.addEventListener('click', open));
  $('[data-palette-close]', palette)?.addEventListener('click', () => palette.close());
  palette.addEventListener('close', () => { if (lastFocus instanceof HTMLElement) lastFocus.focus({ preventScroll: true }); });
  palette.addEventListener('click', (e) => { if (e.target === palette) palette.close(); });
  pInput.addEventListener('input', () => { selected = 0; render(); list.scrollTop = 0; });
  pInput.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); select(selected + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); select(selected - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); go(selected); }
  });
  list.addEventListener('pointermove', (e) => {
    const item = e.target.closest?.('.pal-item');
    if (item && Number(item.dataset.i) !== selected) select(Number(item.dataset.i), false);
  });
  list.addEventListener('click', (e) => {
    const item = e.target.closest?.('.pal-item');
    if (item) go(Number(item.dataset.i));
  });
  addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (palette.open) palette.close(); else open();
    }
  });
}

/* ---------- 冰块：首屏渲染完再加载 ---------- */
const iceEl = $('[data-ice]');
if (iceEl) {
  const boot = () => import('./ice.js').then((m) => m.mountIce(iceEl, { backdrop: $('#hero-title') })).catch(() => { /* 保留静态海报 */ });
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
  if (document.readyState === 'complete') idle(boot, { timeout: 800 });
  else addEventListener('load', () => idle(boot, { timeout: 800 }), { once: true });
}
