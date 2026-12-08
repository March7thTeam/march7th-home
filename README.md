# March7thTeam · 团队首页

march7th.cn 的源码。纯静态，零运行时依赖：原生 ES 模块 + 一个 WebGL1 片元着色器，构建只需要 Node ≥ 22。

## 目录

```
src/
  data.mjs              唯一数据源：作品、分类、成员链接、备案号。改内容只改这里。托管别人的项目要写 origin: 'hosted' 和 upstream（原作者、原仓库）
  index.html            页面模板（@@占位符@@ 由构建填入）
  assets/css/site.css   全部样式（亮/暗两套变量，跟随系统，可手动切换）
  assets/js/app.js      主题、入场、目录筛选、⌘K 搜索、懒加载冰块
  assets/js/ice.js      首屏冰块：光线求交 + 折射 + 内部雾化，透过冰看到逐字定位后画进贴图的标题；按 GPU 实测耗时自动降画质；触屏可开启倾斜跟随
  assets/js/segments.js 七段数码「日期戳」：浏览器和构建脚本共用
  assets/img/           作品截图、成员头像、冰块海报（AVIF + WebP/JPEG）
docs/
  SOURCES.md            每个目录入口的来源与授权核对记录（原创 / 托管、上游许可）
tools/
  build.mjs    src → dist：生成目录、搜索索引、JSON-LD、llms.txt、sitemap、vercel.json（含 CSP），静态资源加内容哈希
  serve.mjs    本地预览 dist/（HEADERS=1 时按 vercel.json 发出 CSP 等安全头）
  verify.mjs   自动验收：8 种屏宽的横向溢出、报错、图片、入场、锚点、结构化数据、筛选与搜索、原创与托管的标注
  capture.mjs  生成冰块海报 / og.jpg / 图标，以及验收截图（shots-raw/review/）
  cdp.mjs      零依赖 CDP 客户端（驱动本机 Edge/Chrome 无头模式）
  indexnow.mjs 按 dist/sitemap.xml 向 IndexNow 提交，格式与博客仓库一致
```

## 常用命令

```bash
node tools/build.mjs                 # 构建到 dist/
node tools/serve.mjs 4317            # 本地预览 http://127.0.0.1:4317
node tools/verify.mjs                # 自动验收（需先启动 serve）
node tools/capture.mjs poster og     # 改了冰块着色器后重新生成海报和分享图，然后再 build
node tools/indexnow.mjs --submit     # 上线后通知 Bing 等搜索引擎重新抓取（不加 --submit 只预览）
```

## 部署

Vercel 项目 `march7th-home`（团队 luomo66ccffs-projects），直接上传 `dist/`，不走 Git 构建：

```bash
node tools/build.mjs && node tools/verify.mjs
VERCEL_ORG_ID=team_J0Hz8mAPYqEvxhE3amHjXwFn VERCEL_PROJECT_ID=prj_eccUkyb7QrDzJUrv3uCluMWHYReB vercel deploy dist --prod
```

用环境变量指定项目，不要 `vercel link`（会在目录里写 `.env.local`）。

march7th.cn 原本挂在博客项目 `hexo-nqq9` 上，2026-12-07 移到了本项目（中间件把 `/` 改写到 `/march7th/index.html`）。新项目沿用了它的规则：除本站文件外，其余路径一律 301 到 `https://blog.luomo.moe/:path`，IndexNow 密钥文件原样保留。域名在两个项目之间移动：

```bash
# 切到新首页
vercel api "/v1/projects/hexo-nqq9/domains/march7th.cn/move?teamId=team_J0Hz8mAPYqEvxhE3amHjXwFn" -X POST -f projectId=prj_eccUkyb7QrDzJUrv3uCluMWHYReB
# 回滚到旧落地页
vercel api "/v1/projects/march7th-home/domains/march7th.cn/move?teamId=team_J0Hz8mAPYqEvxhE3amHjXwFn" -X POST -f projectId=prj_LLzAmRgikgbMQ0YlEtGfm6MQOjCd   # hexo-nqq9
```

## 约定

- 视觉规则见 `DESIGN_SYSTEM.md`（锁定项、可替换项和验收标准）。
- 字体：自托管 Archivo 可变字体（拉丁展示体，宽度 62–125%）和 IBM Plex Mono（等宽标签），均为 OFL，见 `assets/fonts/`；中文用系统字体。不引用任何外部 CDN，保证国内直连可用。
- 动画一律按真实时间推进（适配 60/120/165 Hz），并尊重「减少动态效果」。
- vercel.json 不要开 `cleanUrls` / `trailingSlash`：博客文章是 `/posts/xxx.html`，开了会先把 `.html` 去掉再跳博客，旧链接全部 404。
- 收录标准：团队原创或团队部署维护的作品；第三方镜像、使用官方美术资源的页面、noindex 的页面不收。玩家工具注明非官方。
