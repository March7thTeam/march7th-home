// 从本机自托管 OFL 字体（NotoSansSC-VF.ttf / NotoSerifSC-VF.ttf）按站点实际用字生成超轻量 WOFF2 子集：
//   - noto-sans-sc-display.woff2  (wght=600, 展示标题/按钮/卡片名/导航)
//   - noto-sans-sc-body.woff2     (wght=400, 全站正文/目录/出处/搜索提示)
//   - noto-serif-sc-note.woff2    (wght=400, FIG 图注/旁白/成员引言/03.07 故事/快门句)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FONTS_OUT = join(ROOT, 'src/assets/fonts');
const SANS_VF = process.env.NOTO_SANS_SC || 'C:\\Windows\\Fonts\\NotoSansSC-VF.ttf';
const SERIF_VF = process.env.NOTO_SERIF_SC || 'C:\\Windows\\Fonts\\NotoSerifSC-VF.ttf';
if (!existsSync(SANS_VF) || !existsSync(SERIF_VF)) {
  throw new Error(`找不到 Noto VF 字体：${SANS_VF} / ${SERIF_VF}`);
}

const TMP = join(tmpdir(), `m7-fonts-${process.pid}`);
mkdirSync(TMP, { recursive: true });

const uniqueChars = (str) => [...new Set([...str])].filter((ch) => ch.codePointAt(0) >= 0x20).sort().join('');
const stripTags = (s) => s.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ');

const html = readFileSync(join(ROOT, 'src/index.html'), 'utf8');
const data = readFileSync(join(ROOT, 'src/data.mjs'), 'utf8');
const app = readFileSync(join(ROOT, 'src/assets/js/app.js'), 'utf8');
const build = readFileSync(join(ROOT, 'tools/build.mjs'), 'utf8');

// 提取 .note-serif 旁白句子用字
const serifMatches = [...html.matchAll(/class="[^"]*note-serif[^"]*"[^>]*>([\s\S]*?)<\//g)].map((m) => stripTags(m[1]));
const serifChars = uniqueChars(serifMatches.join('') + '「」。，、·—0123456789');

// 展示字重（600）覆盖标题、按钮、导航、卡片标题、目录名、原则标题与所有常见 UI 字
const displayExtra = '把一瞬间做成能用很久的东西翻看作品记忆碎片站点索引两个人，和几位朋友从取景到定影有想法就来合个影。精选作品目录成员做法搜索全部入口开源托管原作平台服务网页游戏设计工具基础设施协作崩坏星穹铁道原神绝区零实用工具出处取景对焦曝光定影能打开运行默认收紧按需放开结论以证据为准改动可回退旧数据不丢洛墨阳发起人维护者治理在参与来三月第七站聊聊';
const headingMatches = [...html.matchAll(/<(h[1-3]|button|a|nav)[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => stripTags(m[2]));
const dataStrings = [...data.matchAll(/'([^'\n]+)'/g)].map((m) => m[1]);
const displayChars = uniqueChars(headingMatches.join('') + dataStrings.join('') + displayExtra + '「」『』·—…：；，。？！、（）()0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz');

// 正文字重（400）覆盖整站全部可见中文与标点
const bodyChars = uniqueChars(stripTags(html) + dataStrings.join('') + app + build + displayChars + serifChars);

function buildSubset(vfPath, weight, chars, outName) {
  const txtFile = join(TMP, `${outName}.txt`);
  const subVfFile = join(TMP, `${outName}-sub.ttf`);
  const instFile = join(TMP, `${outName}-inst.ttf`);
  const outFile = join(FONTS_OUT, `${outName}.woff2`);
  writeFileSync(txtFile, chars, 'utf8');
  // 先按实字子集化（几百字只需 1 秒），再固化单一字重并压缩为 WOFF2
  execFileSync('uvx', [
    '--with', 'brotli', '--from', 'fonttools', 'pyftsubset', vfPath,
    `--text-file=${txtFile}`,
    '--layout-features=kern,liga,calt,halt,palt,vhal,vpal',
    '--no-hinting',
    '--desubroutinize',
    `--output-file=${subVfFile}`,
  ], { stdio: 'inherit' });
  execFileSync('uvx', ['--with', 'brotli', '--from', 'fonttools', 'fonttools', 'varLib.instancer', subVfFile, `wght=${weight}`, '-o', instFile], { stdio: 'inherit' });
  execFileSync('uvx', ['--with', 'brotli', '--from', 'fonttools', 'fonttools', 'ttLib.woff2', 'compress', instFile, '-o', outFile], { stdio: 'inherit' });
  const kb = (statSync(outFile).size / 1024).toFixed(1);
  console.log(`  ✓ ${outName}.woff2 (${chars.length} chars, wght=${weight}) → ${kb} KB`);
}

try {
  buildSubset(SANS_VF, 600, displayChars, 'noto-sans-sc-display');
  buildSubset(SANS_VF, 400, bodyChars, 'noto-sans-sc-body');
  buildSubset(SERIF_VF, 400, serifChars, 'noto-serif-sc-note');
} finally {
  rmSync(TMP, { recursive: true, force: true });
}
