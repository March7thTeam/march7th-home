// 构建：src/ → dist/
// 1. 从 src/data.mjs 生成目录、筛选按钮、搜索索引、JSON-LD、llms.txt、sitemap
// 2. 把 <!--@STAMP ...--> 换成七段数字日期戳 SVG
// 3. CSS / JS 按内容哈希改名，写入 vercel.json（含内联主题脚本的 CSP 哈希）
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');

const { SITE, CATEGORIES, PRODUCTS, MEMBER_LINKS, ICP } = await import(pathToFileURL(join(SRC, 'data.mjs')).href + `?t=${Date.now()}`);
const { stampSVG, cameraDate } = await import(pathToFileURL(join(SRC, 'assets/js/segments.js')).href);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hash = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);
const hostOf = (url) => new URL(url).host + new URL(url).pathname.replace(/\/$/, '').replace(/#.*$/, '');
const pad2 = (n) => String(n).padStart(2, '0');

const now = new Date();
const today = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
const catName = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.name]));

// 数据自检
for (const p of PRODUCTS) {
  if (!catName[p.cat]) throw new Error(`未知分类：${p.id} → ${p.cat}`);
  new URL(p.url);
  if (p.origin && p.origin !== 'hosted') throw new Error(`未知来源：${p.id} → ${p.origin}`);
  if (p.origin === 'hosted') {
    if (!p.upstream?.by || !p.upstream?.url) throw new Error(`托管项缺少原作者或原仓库：${p.id}`);
    if (p.repo) throw new Error(`托管项不写 repo（repo 只用于我们自己的开源仓库）：${p.id}`);
    new URL(p.upstream.url);
  }
}
const ids = new Set();
for (const p of [...PRODUCTS, ...MEMBER_LINKS]) {
  if (ids.has(p.id)) throw new Error(`重复 id：${p.id}`);
  ids.add(p.id);
}

const domainOf = (p) => p.domain || hostOf(p.url);
const productsIn = (cat) => PRODUCTS.filter((p) => p.cat === cat);
const COUNT_PRODUCTS = PRODUCTS.length;
const COUNT_OSS = PRODUCTS.filter((p) => p.repo).length;
// 托管：社区作者的开源项目，我们只负责部署。署名和出处都从 upstream 生成
const isHosted = (p) => p.origin === 'hosted';
const COUNT_HOSTED = PRODUCTS.filter(isHosted).length;
const COUNT_OWN = COUNT_PRODUCTS - COUNT_HOSTED;
const srcPath = (u) => new URL(u).pathname.replace(/^\/+|\/+$/g, ''); // github.com/owner/repo → owner/repo
const byline = (p) => p.upstream.label || `原作 ${p.upstream.by}`;
const originWords = (p) => (isHosted(p) ? `托管 原作 ${p.upstream.by} ${srcPath(p.upstream.url)}` : '原创');

// ---------- 目录 ----------
const chips = [
  `<button type="button" class="chip" data-chip="all" aria-pressed="true">全部<span class="chip__n">${COUNT_PRODUCTS}</span></button>`,
  ...CATEGORIES.map((c) => `<button type="button" class="chip" data-chip="${c.id}" aria-pressed="false"><i style="--c:${c.color}" aria-hidden="true"></i>${esc(c.name)}<span class="chip__n">${productsIn(c.id).length}</span></button>`),
].join('\n        ');

// 书末索引：条目带全局编号（01–23），按分类分组
let runNo = 0;
const noOf = new Map();
const directory = CATEGORIES.map((c) => {
  const items = productsIn(c.id).map((p) => {
    runNo += 1;
    noOf.set(p.id, runNo);
    const hay = [p.name, p.desc, domainOf(p), p.kw || '', c.name, p.repo ? '开源' : '', originWords(p)].join(' ');
    return `<li class="dir-item${isHosted(p) ? ' dir-item--hosted' : ''}" data-search="${esc(hay)}"><a href="${esc(p.url)}" target="_blank" rel="noopener">` +
      `<span class="dir-item__no" aria-hidden="true">${pad2(runNo)}</span>` +
      `<span class="dir-item__head"><span class="dir-item__name">${esc(p.name)}</span>${isHosted(p) ? `<span class="dir-item__by"><span class="dir-item__tag">托管</span>${esc(byline(p))}</span>` : ''}</span>` +
      `<span class="dir-item__desc">${esc(p.desc)}</span>` +
      `<span class="dir-item__meta"><span class="dir-item__domain">${esc(domainOf(p))}</span>${p.repo ? '<span class="dir-item__tag">开源</span>' : ''}</span>` +
      `<span class="dir-item__go" aria-hidden="true">↗</span>` +
      `</a></li>`;
  }).join('\n          ');
  const n = productsIn(c.id).length;
  return `<section class="dir-group" data-cat="${c.id}" aria-labelledby="cat-${c.id}">
        <header class="dir-group__head">
          <h3 class="dir-group__title" id="cat-${c.id}"><i style="--c:${c.color}" aria-hidden="true"></i>${esc(c.name)}</h3>
          <p class="dir-group__note">${esc(c.note)}</p>
          <span class="dir-group__count mono">${pad2(n)} 个入口</span>
        </header>
        <ul class="dir-items">
          ${items}
        </ul>
      </section>`;
}).join('\n      ');

// 出处：托管项按目录编号列出原仓库，像书末的引用说明
const credits = `<aside class="credits" aria-labelledby="credits-title">
      <header class="credits__head">
        <h3 class="credits__title" id="credits-title">出处</h3>
        <p class="credits__note">标<span class="nw">「托管」</span>的 ${COUNT_HOSTED} 个项目来自社区作者的开源仓库。我们只负责部署和维护，代码和著作权归原作者；想用最新版本，请到原仓库。</p>
      </header>
      <ol class="credits__list">
        ${PRODUCTS.filter(isHosted).map((p) => `<li><span class="credits__no" aria-hidden="true">${pad2(noOf.get(p.id))}</span><span class="credits__name">${esc(p.name)}</span>` +
          `<a class="credits__src" href="${esc(p.upstream.url)}" target="_blank" rel="noopener">${esc(srcPath(p.upstream.url))}${p.upstream.note ? `<small>${esc(p.upstream.note)}</small>` : ''}<span aria-hidden="true">\u00a0↗</span></a></li>`).join('\n        ')}
      </ol>
    </aside>`;

// ---------- 搜索索引 ----------
const searchIndex = [
  ...PRODUCTS.map((p) => ({
    name: p.name, desc: p.desc, url: p.url, domain: domainOf(p),
    kw: [p.kw, p.repo ? '开源 github' : '', originWords(p)].filter(Boolean).join(' '),
    catName: catName[p.cat],
    ...(isHosted(p) ? { by: `托管 · ${byline(p)}` } : {}),
  })),
  ...MEMBER_LINKS.map((m) => ({ name: m.name, desc: m.desc, url: m.url, domain: hostOf(m.url), kw: m.kw, catName: '成员站点' })),
];
const jsonScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

// ---------- JSON-LD ----------
const appCategory = { platform: 'WebApplication', oss: 'DeveloperApplication', hsr: 'GameApplication', gi: 'GameApplication', zzz: 'GameApplication', daily: 'UtilitiesApplication' };
const jsonld = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization', '@id': `${SITE.url}#org`, name: 'March7thTeam', alternateName: ['March7th Team'],
      url: SITE.url, logo: `${SITE.url}favicon.svg`, foundingDate: SITE.founded, slogan: SITE.tagline.replace(/。$/, ''),
      sameAs: [SITE.github, SITE.community],
      member: [{ '@id': 'https://luomo.moe/#person' }, { '@id': 'https://yang-qwq.dev/#person' }],
    },
    { '@type': 'WebSite', '@id': `${SITE.url}#website`, url: SITE.url, name: 'March7thTeam', inLanguage: 'zh-CN', publisher: { '@id': `${SITE.url}#org` } },
    { '@type': 'Person', '@id': 'https://luomo.moe/#person', name: '洛墨', alternateName: 'Luomo', url: 'https://luomo.moe/', sameAs: ['https://blog.luomo.moe/', 'https://github.com/luomo66ccff'] },
    { '@type': 'Person', '@id': 'https://yang-qwq.dev/#person', name: '阳', alternateName: 'Yang-qwq', url: 'https://yang-qwq.dev/' },
    {
      '@type': 'ItemList', '@id': `${SITE.url}#directory`, name: 'March7thTeam 站点目录', numberOfItems: COUNT_PRODUCTS,
      itemListElement: PRODUCTS.map((p, i) => ({
        '@type': 'ListItem', position: i + 1,
        item: {
          '@type': 'SoftwareApplication', name: p.name, url: p.url, description: p.desc, applicationCategory: appCategory[p.cat], operatingSystem: 'Web',
          // 托管项的作者是原作者，我们只是提供服务的一方
          ...(isHosted(p)
            ? {
              creator: { '@type': p.upstream.org ? 'Organization' : 'Person', name: p.upstream.by, url: `https://github.com/${srcPath(p.upstream.url).split('/')[0]}` },
              provider: { '@id': `${SITE.url}#org` },
              ...(p.upstream.note ? {} : { isBasedOn: p.upstream.url }),
            }
            : { creator: { '@id': `${SITE.url}#org` }, ...(p.repo ? { codeRepository: p.repo } : {}) }),
        },
      })),
    },
  ],
};

// ---------- 内联主题脚本（CSP 用哈希放行） ----------
const THEME_SCRIPT = "(function(){var d=document.documentElement;try{var t=localStorage.getItem('m7-theme');if(t==='light'||t==='dark')d.dataset.theme=t}catch(e){}if('IntersectionObserver'in window&&'noModule'in document.createElement('script')){d.classList.add('js');window.__m7Failsafe=setTimeout(function(){d.classList.add('reveal-all')},1800)}})();";
const themeHash = createHash('sha256').update(THEME_SCRIPT).digest('base64');

// ---------- 资源：按内容哈希改名 ----------
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
// 复制除模板、数据和 CSS/JS 之外的文件
for (const file of walk(SRC)) {
  const rel = relative(SRC, file).replace(/\\/g, '/');
  if (rel === 'index.html' || rel === 'data.mjs' || /^assets\/(css|js)\//.test(rel) || /(^|\/)\.DS_Store$/.test(rel)) continue;
  const out = join(DIST, rel);
  mkdirSync(dirname(out), { recursive: true });
  cpSync(file, out);
}

const writeHashed = (rel, content) => {
  const h = hash(content);
  const name = rel.replace(/(\.[a-z]+)$/, `.${h}$1`);
  const out = join(DIST, name);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, content);
  return '/' + name;
};
const segUrl = writeHashed('assets/js/segments.js', readFileSync(join(SRC, 'assets/js/segments.js')));
const segName = segUrl.split('/').pop();
const iceSrc = readFileSync(join(SRC, 'assets/js/ice.js'), 'utf8').replace("'./segments.js'", `'./${segName}'`);
const iceUrl = writeHashed('assets/js/ice.js', iceSrc);
const appSrc = readFileSync(join(SRC, 'assets/js/app.js'), 'utf8')
  .replace("'./segments.js'", `'./${segName}'`)
  .replace("'./ice.js'", `'./${iceUrl.split('/').pop()}'`);
const appUrl = writeHashed('assets/js/app.js', appSrc);
const cssUrl = writeHashed('assets/css/site.css', readFileSync(join(SRC, 'assets/css/site.css')));

// ---------- 页面 ----------
let html = readFileSync(join(SRC, 'index.html'), 'utf8');
const replaceOnce = (token, value) => {
  if (!html.includes(token)) throw new Error(`模板缺少 ${token}`);
  html = html.split(token).join(value);
};
replaceOnce('/assets/css/site.css?v=@@V_CSS@@', cssUrl);
replaceOnce('/assets/js/app.js?v=@@V_APP@@', appUrl);
replaceOnce('@@THEME_SCRIPT@@', THEME_SCRIPT);
replaceOnce('@@JSONLD@@', jsonScript(jsonld));
replaceOnce('@@SEARCH_INDEX@@', jsonScript(searchIndex));
replaceOnce('@@CHIPS@@', chips);
replaceOnce('@@DIRECTORY@@', directory);
replaceOnce('@@CREDITS@@', credits);
replaceOnce('@@COUNT_PRODUCTS@@', String(COUNT_PRODUCTS));
replaceOnce('@@COUNT_OWN@@', String(COUNT_OWN));
replaceOnce('@@COUNT_HOSTED@@', String(COUNT_HOSTED));
replaceOnce('@@COUNT_CATS@@', String(CATEGORIES.length));
if (html.includes('@@COUNT_OSS@@')) html = html.split('@@COUNT_OSS@@').join(String(COUNT_OSS));
if (html.includes('@@COUNT_OWN_PAD@@')) html = html.split('@@COUNT_OWN_PAD@@').join(pad2(COUNT_OWN));
if (html.includes('@@COUNT_OSS_PAD@@')) html = html.split('@@COUNT_OSS_PAD@@').join(pad2(COUNT_OSS));
replaceOnce('@@YEAR@@', String(now.getFullYear()));
replaceOnce('@@TODAY_STAMP@@', cameraDate(today));
replaceOnce('@@ICP@@', ICP.map((i) => `<a href="${esc(i.href)}" target="_blank" rel="noopener nofollow">${esc(i.text)}</a>`).join('<i aria-hidden="true"></i>'));
html = html.replace(/<!--@STAMP (.+?)-->/g, (_, text) => stampSVG(text));
const leftover = html.match(/@@[A-Z_]+@@|<!--@/);
if (leftover) throw new Error(`模板里还有未替换的占位：${leftover[0]}`);
writeFileSync(join(DIST, 'index.html'), html);

// 旧路径的图标（以前的页面引用过 /march7th/favicon.svg）
mkdirSync(join(DIST, 'march7th'), { recursive: true });
cpSync(join(SRC, 'favicon.svg'), join(DIST, 'march7th/favicon.svg'));

// ---------- robots / sitemap / llms ----------
writeFileSync(join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nContent-Signal: search=yes, ai-input=yes, ai-train=yes\n\nSitemap: ${SITE.url}sitemap.xml\n`);
writeFileSync(join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${SITE.url}</loc>\n    <lastmod>${today}</lastmod>\n  </url>\n</urlset>\n`);
const llms = [
  '# March7thTeam',
  '',
  `> 一支独立开发小队：${SITE.tagline}做 Web 应用、开发者工具和 Minecraft 自动化，也托管一些社区作者开源的玩家工具和日常工具。`,
  '',
  `主页 ${SITE.url} · GitHub ${SITE.github} · 社区 ${SITE.community}`,
  '成员：洛墨 / Luomo（https://blog.luomo.moe/ ，https://luomo.moe/）、阳 / Yang-qwq（https://yang-qwq.dev/）。',
  `目录共 ${COUNT_PRODUCTS} 个入口：${COUNT_OWN} 个原创；${COUNT_HOSTED} 个标为「托管」，是社区作者的开源项目，我们只负责部署和维护，著作权归原作者。`,
  'March7thTeam 与米哈游（HoYoverse）无隶属关系；玩家工具为非官方作品，游戏名称及相关商标归其权利人所有。',
  '',
  ...CATEGORIES.flatMap((c) => [
    `## ${c.name}`,
    '',
    ...productsIn(c.id).map((p) => `- [${p.name}](${p.url}): ${p.desc}` +
      (isHosted(p)
        ? `（托管；原作：${p.upstream.by}，${p.upstream.note ? `${p.upstream.url}，${p.upstream.note}` : `原仓库：${p.upstream.url}`}）`
        : `（原创${p.repo ? `；源码：${p.repo}` : ''}）`)),
    '',
  ]),
  '## 成员站点',
  '',
  ...MEMBER_LINKS.map((m) => `- [${m.name}](${m.url}): ${m.desc}`),
  '',
].join('\n');
writeFileSync(join(DIST, 'llms.txt'), llms);

// ---------- vercel.json ----------
const keep = ['assets/', 'march7th/', 'favicon\\.svg$', 'favicon\\.ico$', 'apple-touch-icon\\.png$', 'og\\.jpg$', 'robots\\.txt$', 'sitemap\\.xml$', 'llms\\.txt$', '75a69cf4a84876a314f8d3108ab52655\\.txt$'];
const csp = [
  "default-src 'self'",
  `script-src 'self' 'sha256-${themeHash}'`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'self'",
  'upgrade-insecure-requests',
].join('; ');
const vercel = {
  $schema: 'https://openapi.vercel.sh/vercel.json',
  // 不开 cleanUrls / trailingSlash：博客文章是 /posts/xxx.html，旧链接要原样（含 .html 和末尾斜杠）跳到 blog.luomo.moe
  redirects: [
    { source: '/index.html', destination: '/', permanent: true },
    { source: '/march7th', destination: '/', permanent: true },
    { source: '/march7th/index.html', destination: '/', permanent: true },
    // 旧落地页时期的内部改写目标，现在各回各位
    { source: '/march7th/:file(robots\\.txt|sitemap\\.xml|llms\\.txt)', destination: '/:file', permanent: true },
    // 旧博客曾用 march7th.cn，未知路径继续 301 到博客，保住旧链接
    { source: `/:path((?!${keep.join('|')}).+)`, destination: 'https://blog.luomo.moe/:path', statusCode: 301 },
  ],
  headers: [
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
        { key: 'Content-Security-Policy', value: csp },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
      ],
    },
    { source: '/((?!assets/).*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=0, s-maxage=300, must-revalidate' }] },
    { source: '/assets/(js|css)/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/assets/(img|fonts)/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, s-maxage=86400' }] },
  ],
};
writeFileSync(join(DIST, 'vercel.json'), JSON.stringify(vercel, null, 2) + '\n');

// ---------- 汇总 ----------
const size = (p) => (existsSync(p) ? statSync(p).size : 0);
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(`built → dist/  (${COUNT_PRODUCTS} 个入口：原创 ${COUNT_OWN}、托管 ${COUNT_HOSTED}；${CATEGORIES.length} 类，开源仓库 ${COUNT_OSS})`);
console.log(`  index.html ${kb(size(join(DIST, 'index.html')))}`);
for (const u of [cssUrl, appUrl, iceUrl, segUrl]) console.log(`  ${u.slice(1)} ${kb(size(join(DIST, u)))}`);
