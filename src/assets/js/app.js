// March7thTeam 首页交互（v3 冲印小样）：主题、顶栏与单激活 Scrollspy、移动端菜单、暗房显影、目录筛选、⌘K 搜索、今日日期戳与冰块懒加载。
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

/* ---------- 顶栏状态 & 单激活 Scrollspy（首屏无误高亮） ---------- */
const topbar = $('[data-topbar]');
const joinSec = $('.join');
const navLinks = $$('.nav a, .drawer__nav a');
const spyIds = [...new Set($$('.nav a').map((a) => a.getAttribute('href').slice(1)))];
const spySections = spyIds.map((id) => document.getElementById(id)).filter(Boolean);
let activeId = '';

const setActiveNav = (id) => {
  if (id === activeId) return;
  activeId = id;
  for (const a of navLinks) {
    if (id && a.getAttribute('href') === `#${id}`) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  }
};

let scrollQueued = false;
const syncScroll = () => {
  scrollQueued = false;
  const y = window.scrollY;
  const topbarH = topbar?.offsetHeight || 64;
  topbar?.toggleAttribute('data-scrolled', y > 8);
  // 进入 05 暗房区时顶栏无缝切入暗房墨底，避免浅色底在暗房上方发灰
  if (joinSec && topbar) {
    const jr = joinSec.getBoundingClientRect();
    topbar.toggleAttribute('data-topbar-dark', jr.top <= topbarH * 0.5 && jr.bottom > topbarH * 0.5);
  }
  if (!spySections.length) return;
  const firstTop = spySections[0].getBoundingClientRect().top + y;
  // 停留在首屏 Hero 时不激活任何导航项
  if (y < firstTop - topbarH - 140) {
    setActiveNav('');
    return;
  }
  // 滚至页底时稳定指向最后一个区块
  const docH = document.documentElement.scrollHeight;
  if (y + window.innerHeight >= docH - 40) {
    setActiveNav(spySections[spySections.length - 1].id);
    return;
  }
  const line = topbarH + Math.min(260, window.innerHeight * 0.34);
  let chosen = '';
  for (const sec of spySections) {
    if (sec.getBoundingClientRect().top <= line) chosen = sec.id;
  }
  setActiveNav(chosen);
};
const queueScroll = () => { if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(syncScroll); } };
addEventListener('scroll', queueScroll, { passive: true });
addEventListener('resize', queueScroll, { passive: true });
syncScroll();

/* ---------- 移动端抽屉导航（≤900px） ---------- */
const menuBtn = $('[data-menu-toggle]');
const drawer = $('#mobile-nav');
if (menuBtn && drawer) {
  const closeDrawer = ({ restoreFocus = false } = {}) => {
    if (drawer.hidden) return;
    drawer.hidden = true;
    menuBtn.setAttribute('aria-expanded', 'false');
    topbar?.removeAttribute('data-menu-open');
    if (restoreFocus) menuBtn.focus({ preventScroll: true });
  };
  const openDrawer = () => {
    drawer.hidden = false;
    menuBtn.setAttribute('aria-expanded', 'true');
    topbar?.setAttribute('data-menu-open', '');
  };
  menuBtn.addEventListener('click', () => { if (drawer.hidden) openDrawer(); else closeDrawer(); });
  $$('a', drawer).forEach((a) => a.addEventListener('click', () => closeDrawer()));
  $('[data-drawer-search]', drawer)?.addEventListener('click', () => {
    closeDrawer();
    $('[data-open-palette]')?.click();
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !drawer.hidden) closeDrawer({ restoreFocus: true }); });
  document.addEventListener('click', (e) => {
    if (drawer.hidden) return;
    if (!topbar?.contains(e.target) && !drawer.contains(e.target)) closeDrawer();
  });
  matchMedia('(min-width: 901px)').addEventListener?.('change', (e) => { if (e.matches) closeDrawer(); });
}

/* ---------- 暗房显影进场（单元素 500–600ms，错峰 ≤ 60ms，整组 ≤ 240ms） ---------- */
const revealTargets = $$('[data-reveal]');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    let i = 0;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target;
      el.style.setProperty('--rd', `${Math.min(i, 4) * 55}ms`);
      el.classList.add('is-in');
      io.unobserve(el);
      i += 1;
    }
  }, { rootMargin: '0px 0px -4% 0px', threshold: 0.04 });
  revealTargets.forEach((el) => io.observe(el));
} else {
  revealTargets.forEach((el) => el.classList.add('is-in'));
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

/* ---------- 目录筛选 + 移动端芯片右缘渐隐提示 ---------- */
const dir = $('[data-dir]');
if (dir) {
  const chipsWrap = $('.chips');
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

  const syncChipsFade = () => {
    if (!chipsWrap) return;
    const maxScroll = chipsWrap.scrollWidth - chipsWrap.clientWidth;
    chipsWrap.toggleAttribute('data-scroll-l', chipsWrap.scrollLeft > 4);
    chipsWrap.toggleAttribute('data-scroll-r', maxScroll > 4 && chipsWrap.scrollLeft < maxScroll - 4);
  };
  chipsWrap?.addEventListener('scroll', syncChipsFade, { passive: true });
  addEventListener('resize', syncChipsFade, { passive: true });
  syncChipsFade();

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
  const boot = () => import('./ice.js').then((m) => m.mountIce(iceEl)).catch(() => { /* 保留静态海报 */ });
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
  if (document.readyState === 'complete') idle(boot, { timeout: 600 });
  else addEventListener('load', () => idle(boot, { timeout: 600 }), { once: true });
}
