// 首屏冰块：一块圆角冰浮在标题前面，冰里冻着橙色的 03.07；透过冰看到的是被折射的标题。
// 纯 WebGL1 片元着色器：解析求交 + 折射 + 内部雾化散射 + 背后纸面（标题贴图）上的阴影与焦散。
// 标题贴图逐字测量 DOM 里每个字的位置再画进 2D canvas，所以冰外的字和冰里的字是同一套排版。
// 按真实时间推进；高刷屏隔帧绘制，离屏或切到后台时暂停，GPU 耗时过高时自动降分辨率。
import { drawStamp } from './segments.js';

const VERT = 'attribute vec2 aPos;void main(){gl_Position=vec4(aPos,0.0,1.0);}';

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform mat3 uRot;
uniform mat3 uRotT;
uniform sampler2D uTex;
uniform sampler2D uBack;
uniform vec4 uBackMap;
uniform float uBackOn;
uniform vec3 uBg;
uniform float uDark;
uniform float uSteps;
uniform float uBob;

#define BOX vec3(0.68)
#define RAD 0.14
#define DZ 0.12
#define IOR 1.31
#define ZB -1.3
#define RO vec3(0.0, 0.0, 6.4)
#define FOCAL 1.9

float hash(vec3 p){
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x){
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1.0,0.0,0.0)), f.x),
                 mix(hash(i + vec3(0.0,1.0,0.0)), hash(i + vec3(1.0,1.0,0.0)), f.x), f.y),
             mix(mix(hash(i + vec3(0.0,0.0,1.0)), hash(i + vec3(1.0,0.0,1.0)), f.x),
                 mix(hash(i + vec3(0.0,1.0,1.0)), hash(i + vec3(1.0,1.0,1.0)), f.x), f.y), f.z);
}
float fbm(vec3 p){
  float s = 0.5 * noise(p);
  p = p * 2.07 + vec3(1.7, 9.2, 3.1);
  s += 0.25 * noise(p);
  return s / 0.75;
}

float sdBox(vec3 p){
  vec3 q = abs(p) - BOX;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - RAD;
}

// 圆角立方体的解析求交（Inigo Quilez 的方法）
float iBox(vec3 ro, vec3 rd){
  vec3 m = 1.0 / rd;
  vec3 n = m * ro;
  vec3 k = abs(m) * (BOX + RAD);
  vec3 t1 = -n - k;
  vec3 t2 = -n + k;
  float tN = max(max(t1.x, t1.y), t1.z);
  float tF = min(min(t2.x, t2.y), t2.z);
  if (tN > tF || tF < 0.0) return -1.0;
  float t = tN;
  vec3 pos = ro + t * rd;
  vec3 s = sign(pos);
  vec3 o = ro * s;
  vec3 d = rd * s;
  pos *= s;
  pos -= BOX;
  pos = max(pos.xyz, pos.yzx);
  if (min(min(pos.x, pos.y), pos.z) < 0.0) return t;
  vec3 oc = o - BOX;
  vec3 dd = d * d;
  vec3 oo = oc * oc;
  vec3 od = oc * d;
  float ra2 = RAD * RAD;
  t = 1e20;
  float b = od.x + od.y + od.z;
  float c = oo.x + oo.y + oo.z - ra2;
  float h = b * b - c;
  if (h > 0.0) t = -b - sqrt(h);
  float a;
  a = dd.y + dd.z; b = od.y + od.z; c = oo.y + oo.z - ra2; h = b * b - a * c;
  if (h > 0.0) { h = (-b - sqrt(h)) / a; if (h > 0.0 && h < t && abs(o.x + d.x * h) < BOX.x) t = h; }
  a = dd.z + dd.x; b = od.z + od.x; c = oo.z + oo.x - ra2; h = b * b - a * c;
  if (h > 0.0) { h = (-b - sqrt(h)) / a; if (h > 0.0 && h < t && abs(o.y + d.y * h) < BOX.y) t = h; }
  a = dd.x + dd.y; b = od.x + od.y; c = oo.x + oo.y - ra2; h = b * b - a * c;
  if (h > 0.0) { h = (-b - sqrt(h)) / a; if (h > 0.0 && h < t && abs(o.z + d.z * h) < BOX.z) t = h; }
  if (t > 1e19) t = -1.0;
  return t;
}
vec3 nBox(vec3 p){
  vec3 q = max(abs(p) - BOX, 0.0);
  return sign(p) * normalize(q + 1e-6);
}

// 摄影棚：上亮下暗，两侧黑旗勾出冰的边缘；三月七的粉与蓝做轮廓光
vec3 env(vec3 d){
  float y = d.y;
  vec3 hi = mix(vec3(0.98, 0.985, 1.0), vec3(0.17, 0.2, 0.27), uDark);
  vec3 lo = mix(vec3(0.55, 0.59, 0.66), vec3(0.012, 0.016, 0.026), uDark);
  vec3 c = mix(lo, hi, smoothstep(-0.4, 0.6, y));
  float flag = smoothstep(0.5, 0.82, abs(d.x)) * smoothstep(0.55, -0.15, y);
  c *= 1.0 - 0.6 * flag;
  float k = dot(d, normalize(vec3(-0.45, 0.78, 0.45)));
  c += vec3(1.0, 0.99, 0.97) * smoothstep(0.86, 0.965, k) * mix(1.5, 2.6, uDark);
  float s = smoothstep(0.06, 0.0, abs(d.x - 0.6)) * smoothstep(-0.35, 0.3, y) * step(-0.25, d.z);
  c += vec3(0.9, 0.95, 1.0) * s * mix(0.8, 1.5, uDark);
  c += vec3(1.0, 0.5, 0.72) * pow(max(dot(d, normalize(vec3(-0.9, 0.08, -0.45))), 0.0), 5.0) * mix(0.6, 1.15, uDark);
  c += vec3(0.4, 0.72, 1.0) * pow(max(dot(d, normalize(vec3(0.9, 0.22, -0.42))), 0.0), 5.0) * mix(0.65, 1.25, uDark);
  return c;
}

// 最后一步用 1 - exp(-c * k) 做色调映射；纸面颜色先做反变换，冰清澈的地方就和冰外的页面一模一样
float tk(){ return mix(1.75, 1.05, uDark); }
vec3 toLin(vec3 c){ return -log(1.0 - clamp(c, 0.0, 0.985)) / tk(); }

// 纸面（标题所在的平面 z = ZB）上的阴影与焦散，返回预乘颜色和遮挡
vec4 wallFx(vec3 wp, vec3 ce){
  vec3 L = normalize(vec3(-0.32, 0.46, 0.83));
  vec2 sc = ce.xy - L.xy * ((ce.z - ZB) / L.z);
  float r = length((wp.xy - sc) * vec2(1.0, 1.1));
  float sh = smoothstep(1.15, 0.2, r);
  vec3 cp = vec3(wp.xy * 2.3, uTime * 0.11);
  float c1 = 1.0 - abs(noise(cp) * 2.0 - 1.0);
  float c2 = 1.0 - abs(noise(cp * 1.85 + 4.0) * 2.0 - 1.0);
  float caus = pow(c1 * c2, 7.0) * smoothstep(0.9, 0.1, length(wp.xy - sc - vec2(-0.15, 0.12)));
  float a = sh * sh * mix(0.16, 0.46, uDark) * (1.0 - 1.5 * uBob);
  vec3 glow = mix(vec3(1.0, 0.52, 0.22), vec3(0.8, 0.92, 1.0), 0.4) * caus * mix(0.5, 0.85, uDark);
  return vec4(glow, a * (1.0 - min(caus * 2.5, 1.0)));
}

// 光线穿出冰块后打到纸面：取标题贴图（按屏幕位置），叠上阴影与焦散。
// blur 是 mipmap 层级偏移：光在冰里走得越远、经过的雾越浓，字越朦胧
vec3 behind(vec3 pw, vec3 dw, vec3 ce, float blur){
  vec3 wall = uBg;
  if (dw.z < -0.05) {
    vec3 hw = pw + dw * max((ZB - pw.z) / dw.z, 0.0);
    vec3 v = hw - RO;
    vec2 px = v.xy / (-v.z) * FOCAL * uRes.y + 0.5 * uRes;
    vec2 tuv = px * uBackMap.xy + uBackMap.zw;
    float inb = step(0.0, tuv.x) * step(tuv.x, 1.0) * step(0.0, tuv.y) * step(tuv.y, 1.0);
    vec4 g = texture2D(uBack, tuv, blur) * (uBackOn * inb);
    wall = wall * (1.0 - g.a) + g.rgb;
    vec4 fx = wallFx(hw, ce);
    wall = wall * (1.0 - fx.a) + fx.rgb;
  }
  return toLin(wall);
}

void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 uv = (fc - 0.5 * uRes) / uRes.y;
  vec3 ro = RO;
  vec3 rd = normalize(vec3(uv, -FOCAL));

  vec3 ce = vec3(0.0, uBob, 0.0);
  vec3 oro = uRotT * (ro - ce);
  vec3 ord = uRotT * rd;
  float t = iBox(oro, ord);

  if (t < 0.0) {
    // 没打到冰：只画纸面上的阴影和焦散，四边淡出，免得被画布边缘切出硬边
    float edge = min(min(fc.x, uRes.x - fc.x), min(fc.y, uRes.y - fc.y)) / uRes.y;
    vec4 outc = wallFx(ro + rd * ((ZB - ro.z) / rd.z), ce) * smoothstep(0.0, 0.12, edge);
    // 轮廓抗锯齿：射线与冰块的最近距离（按角度算）
    float md = 1e5;
    float tt = 4.0;
    for (int i = 0; i < 26; i++) {
      float h = sdBox(oro + ord * tt);
      md = min(md, h / tt);
      tt += clamp(h, 0.02, 0.6);
      if (tt > 10.0) break;
    }
    float pix = 1.0 / (uRes.y * FOCAL);
    float cov = clamp(1.0 - md / (pix * 1.4), 0.0, 1.0);
    vec3 rim = 1.0 - exp(-env(rd) * tk());
    outc = outc * (1.0 - cov) + vec4(rim, 1.0) * cov;
    gl_FragColor = outc;
    return;
  }

  vec3 p = oro + ord * t;
  vec3 n = nBox(p);
  // 数字只从正反两面看得清；从侧面斜看进去的那一份淡掉，免得在边上出现残影
  float faceW = smoothstep(0.45, 0.8, abs(n.z));
  vec3 q = p * 4.6;
  vec3 bump = vec3(noise(q), noise(q + 7.3), noise(q + 13.1)) - 0.5;
  n = normalize(n + bump * 0.15);
  float cosi = clamp(dot(-ord, n), 0.0, 1.0);
  float F = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
  vec3 refl = env(uRot * reflect(ord, n));

  vec3 d = refract(ord, n, 1.0 / IOR);
  vec3 pos = p;
  vec3 T = vec3(1.0);
  vec3 col = vec3(0.0);
  vec3 milk = mix(vec3(0.95, 0.975, 1.0), vec3(0.6, 0.72, 0.9), uDark);
  bool done = false;
  float path = 0.0;

  for (int b = 0; b < 3; b++) {
    if (done) break;
    float tb = iBox(pos + d * 4.0, -d);
    float len = max(4.0 - tb, 0.0);
    path += len;
    float tz = abs(d.z) > 1e-4 ? (DZ - pos.z) / d.z : -1.0;
    float dt = len / uSteps;
    for (int i = 0; i < 14; i++) {
      if (float(i) >= uSteps) break;
      float t0 = float(i) * dt;
      if (tz >= t0 && tz < t0 + dt) {
        vec3 hp = pos + d * tz;
        vec2 tuv = vec2(hp.x + 0.5, hp.y / 0.371 + 0.5);
        if (tuv.x > 0.0 && tuv.x < 1.0 && tuv.y > 0.0 && tuv.y < 1.0) {
          vec4 g = texture2D(uTex, vec2(tuv.x, 1.0 - tuv.y));
          float w = faceW * (b == 0 ? 1.0 : 0.25);
          // 浅色：像冻在冰里的一片橙色胶片，滤掉蓝绿光；深色：像通了电的数码管，自己发光
          float ink = clamp(g.a * 1.6, 0.0, 1.0) * w * (1.0 - uDark);
          col += T * g.rgb * mix(0.5, 1.8, uDark) * w;
          T *= mix(vec3(1.0), vec3(1.0, 0.32, 0.05), ink) * (1.0 - g.a * mix(0.28, 0.22, uDark) * w);
        }
      }
      vec3 s = pos + d * (t0 + 0.5 * dt);
      float core = smoothstep(0.8, 0.08, length(s * vec3(1.0, 1.12, 1.0)) + 0.2 * noise(s * 2.6));
      float cloud = fbm(s * 3.3 + vec3(0.0, uTime * 0.012, 0.0));
      float dens = 0.03 + core * (0.3 + 1.3 * smoothstep(0.42, 0.8, cloud));
      float bub = smoothstep(0.85, 0.91, noise(s * 16.0)) * (0.25 + core);
      col += T * (milk * dens + vec3(bub)) * dt * 0.95;
      T *= exp(-(dens + bub) * dt * vec3(1.18, 1.0, 0.84));
    }
    vec3 pe = pos + d * len;
    vec3 ne = nBox(pe);
    vec3 dOut = refract(d, -ne, IOR);
    if (dot(dOut, dOut) < 1e-6) {
      d = reflect(d, -ne);
      pos = pe;
    } else {
      float od = -log(max(T.g, 0.003));
      float blur = clamp((path - 1.45) * 2.0 + od * 1.6 + 1.0, 0.0, 6.0);
      col += T * behind(uRot * pe + ce, uRot * dOut, ce, blur);
      T = vec3(0.0);
      done = true;
    }
  }
  col += T * toLin(uBg) * 0.6;
  vec3 c = mix(col, refl, F);
  c = 1.0 - exp(-c * tk());
  gl_FragColor = vec4(c, 1.0);
}`;

const QUALITY = [
  { scale: 1, steps: 12 },
  { scale: 0.85, steps: 10 },
  { scale: 0.7, steps: 8 },
  { scale: 0.56, steps: 6 },
];
const BASE_YAW = -0.32;
const BASE_PITCH = 0.26;
const TAU = Math.PI * 2;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(log || 'shader compile failed');
  }
  return sh;
}

function digitsTexture(gl) {
  const W = 1024;
  const H = 380;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  const text = '03.07';
  const scale = 12.4;
  // 「03.07」的排版宽度约 59 单位
  const width = 59 * scale;
  drawStamp(ctx, text, { x: (W - width) / 2 - 10, y: (H - 18 * scale) / 2, scale, blur: 34 });
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

// 绕 Y（偏航）、X（俯仰）、Z（侧倾）旋转，返回行主序 3×3
function rotation(yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cx = Math.cos(pitch), sx = Math.sin(pitch);
  const cz = Math.cos(roll), sz = Math.sin(roll);
  // R = Ry * Rx * Rz
  const rx = [1, 0, 0, 0, cx, -sx, 0, sx, cx];
  const ry = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
  const rz = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
  const mul = (a, b) => {
    const o = new Array(9);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    }
    return o;
  };
  return mul(mul(ry, rx), rz);
}
const colMajor = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
const wrapAngle = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);

// 读 CSS 颜色（#rrggbb 或 rgb()）成 0..1 的三元组
function cssColor(value, fallback) {
  const v = String(value || '').trim();
  let m = v.match(/^#([0-9a-f]{6})$/i);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  m = v.match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i);
  if (m) return [m[1], m[2], m[3]].map((n) => Number(n) / 255);
  return fallback;
}

export function mountIce(el, { backdrop: textEl = null } = {}) {
  const canvas = el.querySelector('canvas');
  if (!canvas) return null;
  const gl = canvas.getContext('webgl', {
    alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
    powerPreference: 'high-performance', preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link failed');
  } catch (err) {
    console.warn('[ice] WebGL 不可用，保留静态画面：', err.message);
    return null;
  }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  for (const name of ['uRes', 'uTime', 'uRot', 'uRotT', 'uTex', 'uBack', 'uBackMap', 'uBackOn', 'uBg', 'uDark', 'uSteps', 'uBob']) U[name] = gl.getUniformLocation(prog, name);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, digitsTexture(gl));
  gl.uniform1i(U.uTex, 0);
  // 背后标题的贴图（TEXTURE1），先放一个透明像素，测量完再换成真的
  const backTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, backTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.uniform1i(U.uBack, 1);
  gl.activeTexture(gl.TEXTURE0);
  gl.clearColor(0, 0, 0, 0);

  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const isDark = () => (root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  let dark = isDark() ? 1 : 0;
  let darkTarget = dark;
  // 纸面颜色：亮暗两套令牌在 :root 上都有定义，切换主题时按 dark 插值，和冰的过渡同步
  const rootStyle = getComputedStyle(root);
  const bgLight = cssColor(rootStyle.getPropertyValue('--bg-light'), [0.953, 0.945, 0.925]);
  const bgDark = cssColor(rootStyle.getPropertyValue('--bg-dark'), [0.039, 0.043, 0.051]);
  addEventListener('m7:theme', () => { darkTarget = isDark() ? 1 : 0; requestAnimationFrame(paintBackdrop); wake(); });

  // 姿态
  let yaw = BASE_YAW, pitch = BASE_PITCH, roll = 0;
  let vyaw = 0, vpitch = 0;
  let hoverX = 0, hoverY = 0, hx = 0, hy = 0;
  let tiltX = 0, tiltY = 0;
  let dragging = false, lastX = 0, lastY = 0, lastMoveT = 0;

  // 画质与尺寸
  let level = matchMedia('(pointer: coarse)').matches ? 1 : 0;
  let cssW = 0, cssH = 0;
  const resize = () => {
    const r = el.getBoundingClientRect();
    cssW = r.width; cssH = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const s = QUALITY[level].scale * dpr;
    const w = Math.max(2, Math.round(cssW * s));
    const h = Math.max(2, Math.round(cssH * s));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  };
  resize();

  // ---------- 背后的标题：逐字量出 DOM 里的位置，画进一张比画布大一圈的贴图 ----------
  const back = { on: 0, w: 1, h: 1, offX: 0, offY: 0, cssW: 1, cssH: 1, cv: document.createElement('canvas') };
  let backFade = 0; // 量好之后标题在冰里慢慢浮现，不是一下子跳出来
  function paintBackdrop() {
    if (!textEl) return;
    const cr = canvas.getBoundingClientRect();
    if (!cr.width || !cr.height) return;
    const margin = 0.5;
    const rx = cr.left - cr.width * margin;
    const ry = cr.top - cr.height * margin;
    const rw = cr.width * (1 + 2 * margin);
    const rh = cr.height * (1 + 2 * margin);
    // 贴图边长取 2 的幂（WebGL1 生成 mipmap 的前提），冰里取样时按光程选模糊层级
    const side = Math.max(rw, rh);
    const size = side * Math.min(window.devicePixelRatio || 1, 2) > 1100 ? 2048 : 1024;
    const s = size / side;
    const cv = back.cv;
    cv.width = size;
    cv.height = size;
    const ctx = cv.getContext('2d');
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, side, side);
    ctx.textBaseline = 'alphabetic';
    const range = document.createRange();
    const walker = document.createTreeWalker(textEl, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const ps = getComputedStyle(node.parentElement);
      ctx.font = `${ps.fontStyle} ${ps.fontWeight} ${ps.fontSize} ${ps.fontFamily}`;
      ctx.fillStyle = ps.color;
      const m = ctx.measureText('永');
      const ascent = m.fontBoundingBoxAscent || parseFloat(ps.fontSize) * 0.88;
      const text = node.data;
      for (let i = 0; i < text.length; i++) {
        if (!text[i].trim()) continue;
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getBoundingClientRect();
        const x = r.left - rx;
        const y = r.top - ry;
        if (!r.width || x > side || y > side || x + r.width < 0 || y + r.height < 0) continue;
        ctx.fillText(text[i], x, y + ascent);
      }
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, backTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
    Object.assign(back, { on: 1, w: side, h: side, offX: cr.left - rx, offY: cr.top - ry, cssW: cr.width, cssH: cr.height });
    wake();
  }
  // 标题的进场动画结束、字体就绪之后再量；之后跟着尺寸变化重量
  if (textEl) {
    const settle = () => Promise.all((textEl.getAnimations?.({ subtree: true }) || []).map((a) => a.finished.catch(() => {})));
    Promise.all([settle(), document.fonts?.ready]).then(() => requestAnimationFrame(paintBackdrop));
    new ResizeObserver(() => requestAnimationFrame(paintBackdrop)).observe(textEl);
  }

  // 首屏滚走时冰块跟着慢慢转开
  let scrollYaw = 0, scrollTarget = 0;
  addEventListener('scroll', () => {
    if (reduce.matches) return;
    const r = el.getBoundingClientRect();
    scrollTarget = Math.max(0, Math.min(1, -r.top / Math.max(1, innerHeight))) * 1.1;
    wake();
  }, { passive: true });

  // 渲染一帧
  let clock = 0;
  const draw = () => {
    const R = rotation(yaw, pitch, roll);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    // 画布像素（左下为原点）→ 贴图坐标（左上为原点）
    gl.uniform4f(U.uBackMap, back.cssW / canvas.width / back.w, -(back.cssH / canvas.height) / back.h, back.offX / back.w, (back.cssH + back.offY) / back.h);
    gl.uniform1f(U.uBackOn, backFade);
    gl.uniform3fv(U.uBg, bgLight.map((c, i) => c + (bgDark[i] - c) * dark));
    gl.uniform1f(U.uTime, clock);
    gl.uniformMatrix3fv(U.uRot, false, colMajor(R));
    gl.uniformMatrix3fv(U.uRotT, false, R);
    gl.uniform1f(U.uDark, dark);
    gl.uniform1f(U.uSteps, QUALITY[level].steps);
    gl.uniform1f(U.uBob, reduce.matches ? 0 : 0.035 * Math.sin(clock * 0.8));
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  // 姿态推进（按真实时间）
  const step = (dt) => {
    const still = reduce.matches;
    const swayYaw = still ? 0 : 0.24 * Math.sin(clock * 0.31);
    const swayPitch = still ? 0 : 0.07 * Math.sin(clock * 0.23 + 1.3);
    roll = still ? 0 : 0.035 * Math.sin(clock * 0.19 + 0.4);
    scrollYaw += (scrollTarget - scrollYaw) * (1 - Math.exp(-dt * 5));
    hx += (hoverX + tiltX - hx) * (1 - Math.exp(-dt * 4));
    hy += (hoverY + tiltY - hy) * (1 - Math.exp(-dt * 4));
    if (!dragging) {
      yaw += vyaw * dt;
      pitch += vpitch * dt;
      const damp = Math.exp(-dt * 2.6);
      vyaw *= damp;
      vpitch *= damp;
      if (Math.abs(vyaw) < 0.35 && Math.abs(vpitch) < 0.35) {
        const ty = BASE_YAW + swayYaw + hx * 0.35 + scrollYaw;
        const tp = BASE_PITCH + swayPitch + hy * 0.18 + scrollYaw * 0.18;
        const k = 1 - Math.exp(-dt * 1.4);
        yaw += wrapAngle(ty - yaw) * k;
        pitch += (tp - pitch) * k;
      }
    }
    pitch = Math.max(-1.1, Math.min(1.1, pitch));
    dark += (darkTarget - dark) * (1 - Math.exp(-dt * 6));
    backFade = still ? back.on : backFade + (back.on - backFade) * (1 - Math.exp(-dt * 3));
  };

  // 画质：隔一段时间同步测一次真实绘制耗时（读 1 个像素会等 GPU 画完）。
  // 只看 GPU 成本，不看帧间隔，所以浏览器节流 rAF 时不会被误判成显卡慢。
  const probe = new Uint8Array(4);
  let cost = 0, rendered = 0, slowHits = 0, fastHits = 0, upgrades = 0;
  const measure = () => {
    const t0 = performance.now();
    draw();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe);
    const ms = performance.now() - t0;
    cost = cost ? cost * 0.6 + ms * 0.4 : ms;
    if (cost > 11) { slowHits += 1; fastHits = 0; } else if (cost < 4) { fastHits += 1; slowHits = 0; } else { slowHits = 0; fastHits = 0; }
    if (slowHits >= 2 && level < QUALITY.length - 1) {
      level = Math.min(QUALITY.length - 1, level + (cost > 30 ? 2 : 1));
      slowHits = 0; cost = 0; resize();
    } else if (fastHits >= 8 && level > 0 && upgrades < 1) {
      level -= 1; upgrades += 1; fastHits = 0; cost = 0; resize();
    }
  };

  // 帧节奏：高刷屏隔帧绘制（165 Hz → 约 82 fps），动画仍按真实时间推进
  let every = 1, tick = 0, prevNow = 0;
  const gaps = [];
  const pace = (now) => {
    if (prevNow) {
      gaps.push(now - prevNow);
      if (gaps.length === 30) {
        const hz = 1000 / gaps.sort((a, b) => a - b)[15];
        every = Math.max(1, Math.round(hz / 75));
        gaps.length = 0;
      }
    }
    prevNow = now;
    tick += 1;
    return tick % every === 0;
  };

  // 循环
  let raf = 0, lastT = 0, visible = true, frames = 0, fpsT = 0, fps = 0;
  const loop = (now) => {
    raf = 0;
    if (!visible || document.hidden) return;
    if (!pace(now)) { raf = requestAnimationFrame(loop); return; }
    const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 1 / 60;
    lastT = now;
    clock += dt;
    step(dt);
    rendered += 1;
    if (rendered > 3 && rendered % (rendered < 24 ? 4 : 40) === 0) measure(); else draw();
    frames += 1;
    if (now - fpsT > 1000) { fps = (frames * 1000) / (now - fpsT); frames = 0; fpsT = now; }
    if (!el.classList.contains('is-live')) el.classList.add('is-live');
    if (reduce.matches && !dragging && Math.abs(vyaw) + Math.abs(vpitch) < 0.01 && Math.abs(dark - darkTarget) < 0.01 && Math.abs(hx - hoverX) < 0.001 && Math.abs(scrollYaw - scrollTarget) < 0.001) {
      return; // 减少动态效果：静止时不再重画
    }
    raf = requestAnimationFrame(loop);
  };
  function wake() {
    if (!raf && visible && !document.hidden) { lastT = 0; prevNow = 0; raf = requestAnimationFrame(loop); }
  }

  new ResizeObserver(() => { resize(); requestAnimationFrame(paintBackdrop); if (!raf) { draw(); } }).observe(el);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); syncTilt(); }, { rootMargin: '80px' }).observe(el);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); syncTilt(); });

  // 交互：拖动旋转（触屏上纵向滑动仍然滚动页面），悬停轻微跟随
  const finePointer = matchMedia('(pointer: fine)');
  const hit = el.querySelector('[data-ice-hit]') || el;
  const zone = el.closest('[data-ice-zone]') || el;
  hit.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true;
    lastX = e.clientX; lastY = e.clientY; lastMoveT = performance.now();
    vyaw = 0; vpitch = 0;
    hit.setPointerCapture?.(e.pointerId);
    el.classList.add('is-dragging', 'was-touched');
    wake();
  });
  hit.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const now = performance.now();
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    const unit = 3.2 / Math.max(240, cssW);
    yaw += dx * unit;
    pitch += dy * unit * 0.7;
    const mdt = Math.max(0.008, (now - lastMoveT) / 1000);
    vyaw = (dx * unit) / mdt;
    vpitch = ((dy * unit * 0.7) / mdt) * 0.6;
    lastX = e.clientX; lastY = e.clientY; lastMoveT = now;
    wake();
  });
  zone.addEventListener('pointermove', (e) => {
    if (dragging || !finePointer.matches) return;
    const r = el.getBoundingClientRect();
    hoverX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
    hoverY = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
    wake();
  });
  const release = (e) => {
    if (!dragging) return;
    dragging = false;
    if (performance.now() - lastMoveT > 90) { vyaw = 0; vpitch = 0; }
    vyaw = Math.max(-9, Math.min(9, vyaw));
    vpitch = Math.max(-5, Math.min(5, vpitch));
    hit.releasePointerCapture?.(e.pointerId);
    el.classList.remove('is-dragging');
    wake();
  };
  hit.addEventListener('pointerup', release);
  hit.addEventListener('pointercancel', release);
  zone.addEventListener('pointerleave', () => { if (!dragging) { hoverX = 0; hoverY = 0; wake(); } });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      vyaw += e.key === 'ArrowLeft' ? -3 : 3;
      el.classList.add('was-touched');
      wake();
    }
  });

  // 触屏：倾斜手机时冰块跟着转。点一下才开启（iOS 在这一下申请权限），方向数据只在本机用。
  // 先取几次读数当基准（每个人握持角度不同），再按差值走：1.8° 死区、±20° 封顶，经两级缓动慢慢跟上。
  // 首屏滚出、页面切到后台或开启「减少动态效果」时移除监听。
  const tiltBtn = el.querySelector('[data-ice-tilt]');
  let tiltOn = false, tiltListening = false, tiltBase = null, tiltSamples = [], tiltSeen = false;
  const screenAngle = () => {
    const a = screen.orientation ? screen.orientation.angle : Number(window.orientation) || 0;
    return ((a % 360) + 360) % 360;
  };
  const shapeTilt = (d) => {
    const w = d > 180 ? d - 360 : d < -180 ? d + 360 : d;
    return (Math.sign(w) * Math.min(Math.max(0, Math.abs(w) - 1.8), 20)) / 20;
  };
  function onOrient(e) {
    if (e.beta == null || e.gamma == null) return;
    tiltSeen = true;
    // 统一成「屏幕坐标」：x 为左右倾斜（右边远离自己为正），y 为前后倾斜；横屏时交换并处理正负
    const a = screenAngle();
    const x = a === 90 ? e.beta : a === 270 ? -e.beta : a === 180 ? -e.gamma : e.gamma;
    const y = a === 90 ? -e.gamma : a === 270 ? e.gamma : a === 180 ? -e.beta : e.beta;
    if (!tiltBase) {
      tiltSamples.push([x, y]);
      if (tiltSamples.length < 5) return;
      const n = tiltSamples.length;
      tiltBase = tiltSamples.reduce((s, v) => [s[0] + v[0] / n, s[1] + v[1] / n], [0, 0]);
      tiltSamples = [];
    }
    // 像换了个角度看冰块：右边远离 → 多看到右侧面；顶边远离 → 多看到顶面
    tiltX = shapeTilt(x - tiltBase[0]);
    tiltY = -shapeTilt(y - tiltBase[1]);
    wake();
  }
  function recalibrate() { tiltBase = null; tiltSamples = []; }
  function syncTilt() {
    const want = tiltOn && visible && !document.hidden && !reduce.matches;
    if (want === tiltListening) return;
    tiltListening = want;
    if (want) { recalibrate(); addEventListener('deviceorientation', onOrient); }
    else { removeEventListener('deviceorientation', onOrient); tiltX = 0; tiltY = 0; wake(); }
  }
  screen.orientation?.addEventListener?.('change', recalibrate);
  addEventListener('orientationchange', recalibrate);
  reduce.addEventListener?.('change', syncTilt);
  if (tiltBtn && 'DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches && !reduce.matches) {
    const label = tiltBtn.querySelector('[data-ice-tilt-text]');
    const setOn = (on) => { tiltOn = on; tiltBtn.setAttribute('aria-pressed', String(on)); syncTilt(); };
    const fail = (msg) => { setOn(false); tiltBtn.disabled = true; if (label) label.textContent = msg; };
    tiltBtn.hidden = false;
    el.classList.add('has-tilt');
    tiltBtn.addEventListener('click', async () => {
      if (tiltOn) { setOn(false); return; }
      const DOE = window.DeviceOrientationEvent;
      if (typeof DOE.requestPermission === 'function') {
        let answer = 'denied';
        try { answer = await DOE.requestPermission(); } catch { /* 浏览器拒绝 */ }
        if (answer !== 'granted') { fail('没有获得权限，拖动冰块也行'); return; }
      }
      tiltSeen = false;
      setOn(true);
      setTimeout(() => { if (tiltOn && tiltListening && !tiltSeen) fail('这台设备读不到方向'); }, 1500);
    });
  }

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    visible = false;
    el.classList.remove('is-live');
  });

  // 给验收脚本和海报生成用的只读钩子
  window.__ice = {
    fps: () => Math.round(fps * 10) / 10,
    level: () => level,
    cost: () => Math.round(cost * 10) / 10,
    every: () => every,
    size: () => [canvas.width, canvas.height],
    backdrop: () => ({ on: back.on, w: Math.round(back.w), h: Math.round(back.h), tex: [back.cv.width, back.cv.height] }),
    tilt: () => ({ on: tiltOn, listening: tiltListening, x: Math.round(tiltX * 100) / 100, y: Math.round(tiltY * 100) / 100, calibrated: !!tiltBase }),
    snapshot(px = 720, opts = {}) {
      const prev = [canvas.width, canvas.height, clock, yaw, pitch, roll, dark, level, back.on, backFade];
      level = 0;
      back.on = 0;
      backFade = 0;
      canvas.width = px; canvas.height = px;
      gl.viewport(0, 0, px, px);
      clock = opts.time ?? 2.0;
      yaw = BASE_YAW; pitch = BASE_PITCH; roll = 0;
      if (opts.dark != null) dark = opts.dark;
      draw();
      const url = canvas.toDataURL('image/png');
      [canvas.width, canvas.height, clock, yaw, pitch, roll, dark, level, back.on, backFade] = prev;
      gl.viewport(0, 0, canvas.width, canvas.height);
      draw();
      return url;
    },
  };

  wake();
  return window.__ice;
}
