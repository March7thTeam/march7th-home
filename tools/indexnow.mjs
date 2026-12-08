// 通知 IndexNow（Bing、Yandex、Seznam、Naver 等共用一个入口）首页有更新。
// 默认只打印请求内容；加 --submit 才发送。URL 取自 dist/sitemap.xml，格式与博客仓库 tools/indexnow-submit.cjs 一致。
// 用法：node tools/indexnow.mjs [--submit]
import { existsSync, readFileSync } from 'node:fs';

const KEY = '75a69cf4a84876a314f8d3108ab52655'; // 与 src/<KEY>.txt 一致，线上公开
const ENDPOINT = 'https://api.indexnow.org/indexnow';

if (!existsSync(new URL(`../src/${KEY}.txt`, import.meta.url))) throw new Error(`src/${KEY}.txt 不存在，密钥对不上`);
const sitemap = readFileSync(new URL('../dist/sitemap.xml', import.meta.url), 'utf8');
const urlList = [...sitemap.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1]);
if (!urlList.length) throw new Error('dist/sitemap.xml 里没有 URL，先运行 node tools/build.mjs');
const host = new URL(urlList[0]).host;
const payload = { host, key: KEY, keyLocation: `https://${host}/${KEY}.txt`, urlList };
console.log(JSON.stringify(payload, null, 2));

if (process.argv.includes('--submit')) {
  // 先确认线上的密钥文件能读到且内容一致，否则 IndexNow 会拒绝（403/422）
  const k = await fetch(payload.keyLocation, { signal: AbortSignal.timeout(15000) });
  const body = (await k.text()).trim();
  if (!k.ok || body !== KEY) throw new Error(`线上密钥文件不对：HTTP ${k.status} ${body.slice(0, 40)}`);
  const r = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });
  // 200 = 已接收；202 = 已接收、密钥待校验；400/403/422/429 = 请求、密钥、主机或频率有问题
  console.log(`IndexNow → HTTP ${r.status} ${r.statusText} ${(await r.text()).slice(0, 200)}`.trim());
  if (!r.ok) process.exitCode = 1;
}
