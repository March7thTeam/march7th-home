// 七段数码管字形：仿胶片相机印在照片角落的橙色日期。
// 浏览器（日期戳、冰块贴图）和构建脚本共用这一份字形数据。

// 单个数字的格子：宽 10、高 18，笔画是圆头线段。
const SEG = {
  a: [2.3, 1.2, 7.7, 1.2],
  b: [8.8, 2.3, 8.8, 7.9],
  c: [8.8, 10.1, 8.8, 15.7],
  d: [2.3, 16.8, 7.7, 16.8],
  e: [1.2, 10.1, 1.2, 15.7],
  f: [1.2, 2.3, 1.2, 7.9],
  g: [2.3, 9, 7.7, 9],
};

const DIGITS = {
  0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc',
  5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g',
};

const ADVANCE = 13.4; // 数字之间的步进

/** 把文字排成线段和圆点（坐标在 0..18 高的格子里） */
export function layout(text) {
  const lines = [];
  const dots = [];
  let x = 0;
  for (const ch of String(text)) {
    if (DIGITS[ch]) {
      for (const s of DIGITS[ch]) {
        const [x1, y1, x2, y2] = SEG[s];
        lines.push([x + x1, y1, x + x2, y2]);
      }
      x += ADVANCE;
    } else if (ch === '.') {
      dots.push([x + 1.2, 16.8]);
      x += 5;
    } else if (ch === '·') {
      dots.push([x + 1.6, 9]);
      x += 5.6;
    } else if (ch === "'") {
      lines.push([x + 1.9, 1.2, x + 1.4, 4.8]);
      x += 4.6;
    } else if (ch === ' ') {
      x += 5.4;
    }
  }
  return { lines, dots, width: Math.max(0, x - (ADVANCE - 10)) };
}

const TAN = Math.tan((7 * Math.PI) / 180); // 斜体角度

/** 生成内联 SVG 字符串，颜色取 currentColor */
export function stampSVG(text) {
  const { lines, dots, width } = layout(text);
  const pad = 1.4;
  const shift = 18 * TAN; // 斜切后底部向左偏，整体右移补回
  const w = width + pad * 2 + shift;
  const h = 18 + pad * 2;
  const f = (n) => Math.round(n * 100) / 100;
  const d = lines.map(([x1, y1, x2, y2]) => `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`).join('');
  const c = dots.map(([cx, cy]) => `<circle cx="${f(cx)}" cy="${f(cy)}" r="1.25"/>`).join('');
  return (
    `<svg class="seg" viewBox="0 0 ${f(w)} ${f(h)}" width="${f(w)}" height="${f(h)}" aria-hidden="true" focusable="false">` +
    `<g transform="translate(${f(pad + shift)} ${pad}) skewX(-7)">` +
    `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>` +
    (c ? `<g fill="currentColor">${c}</g>` : '') +
    `</g></svg>`
  );
}

/** 'YYYY-MM-DD' → "'YY MM DD"（相机日期格式） */
export function cameraDate(iso) {
  const [y, m, d] = iso.split('-');
  return `'${y.slice(2)} ${m} ${d}`;
}

/** 在 2D canvas 上画发光的日期字（冰块里的 03.07 用） */
export function drawStamp(ctx, text, { x, y, scale, color = '#ff6a1f', glow = 'rgba(255,96,20,0.95)', blur = 26 }) {
  const { lines, dots } = layout(text);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.transform(1, 0, -TAN, 1, 18 * TAN, 0);
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  // 两遍：先画模糊的光晕，再画清晰的笔画
  for (const pass of [0, 1]) {
    ctx.shadowColor = pass ? 'rgba(255,190,120,0.9)' : glow;
    ctx.shadowBlur = pass ? blur * 0.25 : blur;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of lines) {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
    for (const [cx, cy] of dots) {
      ctx.beginPath();
      ctx.arc(cx, cy, 1.25, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
