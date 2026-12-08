// 首屏冰块（v3.1 清透冰体光学契约）：
// - 层级位于 H1 之后，只折射自身纸纹背板（零网格线），彻底消除塑料盒/内框感；
// - 清透冷调冰体（#EAF4FB 轻冷色 + 细锐菲涅耳边缘高光 + 极轻内部气泡），浅色不压暗、深色高光封顶；
// - 接触阴影只落在冰块正下方纸面；03.07 落在右侧露出区，任何限幅姿态不与 H1 笔画交叉；
// - 拖拽限幅 yaw ±35° / pitch ±20°，松手弹簧回正；移动端仅横向拖动旋转，纵向交还页面滚动。
import { drawStamp } from './segments.js';

const VERT = 'attribute vec2 aPos;void main(){gl_Position=vec4(aPos,0.0,1.0);}';

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform mat3 uRot;
uniform mat3 uRotT;
uniform sampler2D uTex;
uniform vec3 uBg;
uniform float uDark;
uniform float uSteps;
uniform float uBob;

#define BOX vec3(0.69)
#define RAD 0.095
#define DZ 0.08
#define IOR 1.31
#define ZB -1.35
#define RO vec3(0.0, 0.0, 6.4)
#define FOCAL 1.92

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

// 晶莹清透冰面环境：高透射浅冷色 + 细锐冷白菲涅耳边光，消除侧面平灰与暗色内框感
vec3 env(vec3 d){
  float y = d.y;
  vec3 hi = mix(vec3(0.975, 0.988, 0.998), vec3(0.16, 0.21, 0.27), uDark);
  vec3 lo = mix(vec3(0.905, 0.935, 0.962), vec3(0.055, 0.072, 0.098), uDark);
  vec3 c = mix(lo, hi, smoothstep(-0.6, 0.65, y));
  float key = dot(d, normalize(vec3(-0.36, 0.85, 0.36)));
  c += vec3(0.97, 0.99, 1.0) * smoothstep(0.90, 0.985, key) * mix(0.75, 0.72, uDark);
  float streak = smoothstep(0.05, 0.0, abs(d.x - 0.56)) * smoothstep(-0.35, 0.45, y) * step(-0.2, d.z);
  c += vec3(0.93, 0.975, 1.0) * streak * mix(0.45, 0.48, uDark);
  c += vec3(0.94, 0.64, 0.77) * pow(max(dot(d, normalize(vec3(-0.88, 0.10, -0.45))), 0.0), 5.0) * mix(0.24, 0.36, uDark);
  c += vec3(0.56, 0.78, 0.95) * pow(max(dot(d, normalize(vec3(0.90, 0.22, -0.40))), 0.0), 5.0) * mix(0.36, 0.48, uDark);
  return c;
}

float tk(){ return mix(1.70, 1.18, uDark); }
vec3 toLin(vec3 c){ return -log(1.0 - clamp(c, 0.0, 0.985)) / tk(); }

// 接触阴影只落在冰块正下方纸面，向左提前淡出绝不渗入 H1 重叠区
vec4 wallFx(vec3 wp, vec3 ce){
  vec2 sc = vec2(ce.x + 0.05, ce.y - 0.62);
  float r = length((wp.xy - sc) * vec2(0.92, 2.0));
  float sh = smoothstep(1.05, 0.14, r);
  float leftGuard = smoothstep(-0.62, -0.18, wp.x);
  vec3 cp = vec3(wp.xy * 2.4, uTime * 0.08);
  float c1 = 1.0 - abs(noise(cp) * 2.0 - 1.0);
  float c2 = 1.0 - abs(noise(cp * 1.9 + 4.0) * 2.0 - 1.0);
  float caus = pow(c1 * c2, 6.0) * smoothstep(0.82, 0.10, length(wp.xy - sc - vec2(0.08, 0.14))) * leftGuard;
  float a = sh * sh * mix(0.11, 0.34, uDark) * leftGuard * (1.0 - 1.1 * uBob);
  vec3 glow = mix(vec3(0.98, 0.56, 0.28), vec3(0.66, 0.86, 0.99), 0.58) * caus * mix(0.26, 0.48, uDark);
  return vec4(glow, a * (1.0 - min(caus * 2.0, 1.0)));
}

// 背板：纯纸面 + 极细微纸张颗粒（完全去掉网格线）
vec3 behind(vec3 pw, vec3 dw, vec3 ce){
  vec3 wall = uBg;
  if (dw.z < -0.05) {
    vec3 hw = pw + dw * max((ZB - pw.z) / dw.z, 0.0);
    float grain = (noise(vec3(hw.xy * 22.0, 1.7)) - 0.5) * mix(0.014, 0.020, uDark);
    wall += vec3(grain);
    vec4 fx = wallFx(hw, ce);
    wall = wall * (1.0 - fx.a) + fx.rgb;
  }
  return toLin(clamp(wall, 0.0, 0.985));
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
    float edge = min(min(fc.x, uRes.x - fc.x), min(fc.y, uRes.y - fc.y)) / uRes.y;
    vec4 outc = wallFx(ro + rd * ((ZB - ro.z) / rd.z), ce) * smoothstep(0.0, 0.12, edge);
    float md = 1e5;
    float tt = 4.0;
    for (int i = 0; i < 24; i++) {
      float h = sdBox(oro + ord * tt);
      md = min(md, h / tt);
      tt += clamp(h, 0.02, 0.6);
      if (tt > 10.0) break;
    }
    float pix = 1.0 / (uRes.y * FOCAL);
    float cov = clamp(1.0 - md / (pix * 1.15), 0.0, 1.0);
    vec3 rim = 1.0 - exp(-env(rd) * tk());
    rim = min(rim, vec3(mix(0.97, 0.78, uDark)));
    outc = outc * (1.0 - cov) + vec4(rim, 1.0) * cov;
    gl_FragColor = outc;
    return;
  }

  vec3 p = oro + ord * t;
  vec3 nGeo = nBox(p);
  float faceW = smoothstep(0.42, 0.78, abs(nGeo.z));
  // 极轻微的冰面起伏，保持外缘与棱角锐利清透
  vec3 q = p * 5.2;
  vec3 bump = vec3(noise(q), noise(q + 7.3), noise(q + 13.1)) - 0.5;
  vec3 n = normalize(nGeo + bump * 0.042);

  float cosi = clamp(dot(-ord, n), 0.0, 1.0);
  float F = mix(0.03, 0.04, uDark) + mix(0.76, 0.72, uDark) * pow(1.0 - cosi, 4.6);
  // 边缘冰棱细高光
  float edgeSpec = pow(1.0 - clamp(dot(-ord, nGeo), 0.0, 1.0), 3.6);
  vec3 refl = env(uRot * reflect(ord, n));

  vec3 d = refract(ord, n, 1.0 / IOR);
  vec3 pos = p;
  vec3 T = vec3(1.0);
  vec3 col = vec3(0.0);
  // 浅色 7% 极清冷冰色（高透射透出纸底）；深色柔和冰蓝冷雾，避免“黑屏+蓝框”电视感
  vec3 glacialTint = mix(vec3(0.925, 0.965, 0.992), vec3(0.13, 0.19, 0.27), uDark);
  float path = 0.0;
  bool done = false;

  for (int b = 0; b < 2; b++) {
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
        // 03.07 偏右 0.21 并略收紧凑，稳居冰块右侧 66% 露出区、永不与左侧叠字交叉
        vec2 tuv = vec2((hp.x - 0.21) * 1.46 + 0.5, hp.y / 0.27 + 0.5);
        if (tuv.x > 0.0 && tuv.x < 1.0 && tuv.y > 0.0 && tuv.y < 1.0) {
          vec4 g = texture2D(uTex, vec2(tuv.x, 1.0 - tuv.y));
          float w = faceW * (b == 0 ? 1.0 : 0.18);
          float ink = clamp(g.a * 1.75, 0.0, 1.0) * w * (1.0 - uDark);
          col += T * g.rgb * mix(0.62, 1.75, uDark) * w;
          T *= mix(vec3(1.0), vec3(1.0, 0.32, 0.05), ink) * (1.0 - g.a * mix(0.32, 0.22, uDark) * w);
        }
      }
      vec3 s = pos + d * (t0 + 0.5 * dt);
      float wisp = fbm(s * 3.6 + vec3(0.0, uTime * 0.008, 0.0));
      float dens = mix(0.010, 0.055, uDark) + mix(0.09, 0.16, uDark) * smoothstep(0.50, 0.86, wisp);
      float bub = smoothstep(0.885, 0.935, noise(s * 18.0)) * 0.28;
      col += T * (glacialTint * dens + vec3(bub * mix(0.95, 0.55, uDark))) * dt * 0.72;
      T *= exp(-(dens * 0.62 + bub * 0.52) * dt * vec3(1.16, 0.96, 0.76));
    }
    vec3 pe = pos + d * len;
    vec3 ne = nBox(pe);
    // 软化背面出射折射（IOR 1.18），让侧面保持 ≥ 0.9 高透射透出纸底，消灭不透明平灰侧面与深色内框
    vec3 dOut = refract(d, -ne, 1.16);
    vec3 bgPass = behind(uRot * pe + ce, uRot * (dot(dOut, dOut) > 1e-6 ? dOut : d), ce);
    vec3 absorb = exp(-path * mix(vec3(0.09, 0.045, 0.015), vec3(0.18, 0.11, 0.06), uDark));
    if (dot(dOut, dOut) < 1e-6) {
      // 侧面全内反射也保持 75% 透射 + 25% 冷白镜面反光，杜绝实心平灰与厚内框
      vec3 tirRefl = env(uRot * reflect(d, -ne));
      col += T * mix(absorb * bgPass, tirRefl, mix(0.24, 0.22, uDark));
    } else {
      col += T * absorb * bgPass;
    }
    T = vec3(0.0);
    done = true;
  }
  col += T * toLin(uBg);
  vec3 c = mix(col, refl, F * mix(0.68, 0.52, uDark));
  // 侧面与棱角细锐冷白菲涅耳高光
  c += mix(vec3(0.52, 0.66, 0.78), vec3(0.24, 0.36, 0.48), uDark) * edgeSpec * mix(0.36, 0.34, uDark);
  c = 1.0 - exp(-c * tk());
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (uDark < 0.5) {
    float minL = 0.78;
    if (lum < minL && lum > 1e-4) c = mix(c, vec3(0.922, 0.958, 0.985), clamp((minL - lum) / minL, 0.0, 0.72));
  } else {
    float maxL = 0.76;
    if (lum > maxL) c *= maxL / lum;
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const QUALITY = [
  { scale: 1, steps: 12 },
  { scale: 0.9, steps: 10 },
  { scale: 0.76, steps: 8 },
  { scale: 0.62, steps: 6 },
];
const BASE_YAW = -0.24;
const BASE_PITCH = 0.17;
const MAX_YAW = (35 * Math.PI) / 180;
const MAX_PITCH = (20 * Math.PI) / 180;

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
  const scale = 12.2;
  const width = 59 * scale;
  drawStamp(ctx, '03.07', { x: (W - width) / 2 - 8, y: (H - 18 * scale) / 2, scale, blur: 32 });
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

function rotation(yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cx = Math.cos(pitch), sx = Math.sin(pitch);
  const cz = Math.cos(roll), sz = Math.sin(roll);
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
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function cssColor(value, fallback) {
  const v = String(value || '').trim();
  let m = v.match(/^#([0-9a-f]{6})$/i);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  m = v.match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i);
  if (m) return [m[1], m[2], m[3]].map((n) => Number(n) / 255);
  return fallback;
}

export function mountIce(el) {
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
    console.warn('[ice] WebGL 不可用，保留静态海报：', err.message);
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
  for (const name of ['uRes', 'uTime', 'uRot', 'uRotT', 'uTex', 'uBg', 'uDark', 'uSteps', 'uBob']) {
    U[name] = gl.getUniformLocation(prog, name);
  }
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, digitsTexture(gl));
  gl.uniform1i(U.uTex, 0);
  gl.clearColor(0, 0, 0, 0);

  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const isDark = () => (root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  let dark = isDark() ? 1 : 0;
  let darkTarget = dark;
  const rootStyle = getComputedStyle(root);
  const bgLight = cssColor(rootStyle.getPropertyValue('--bg-light'), [0.953, 0.945, 0.925]);
  const bgDark = cssColor(rootStyle.getPropertyValue('--bg-dark'), [0.039, 0.043, 0.051]);
  addEventListener('m7:theme', () => { darkTarget = isDark() ? 1 : 0; wake(); });

  let dyaw = 0, dpitch = 0, roll = 0;
  let vyaw = 0, vpitch = 0;
  let hoverX = 0, hoverY = 0, hx = 0, hy = 0;
  let tiltX = 0, tiltY = 0;
  let dragging = false, pointerActive = false, dragLocked = false;
  let startX = 0, startY = 0, lastX = 0, lastY = 0, lastMoveT = 0;

  let level = 0;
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

  let clock = 0;
  const draw = () => {
    const still = reduce.matches;
    const swayYaw = still ? 0 : 0.08 * Math.sin(clock * 0.32);
    const swayPitch = still ? 0 : 0.035 * Math.sin(clock * 0.24 + 1.1);
    const yaw = BASE_YAW + clamp(dyaw + swayYaw + hx * 0.14, -MAX_YAW, MAX_YAW);
    const pitch = BASE_PITCH + clamp(dpitch + swayPitch + hy * 0.08, -MAX_PITCH, MAX_PITCH);
    const R = rotation(yaw, pitch, roll);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform3fv(U.uBg, bgLight.map((c, i) => c + (bgDark[i] - c) * dark));
    gl.uniform1f(U.uTime, clock);
    gl.uniformMatrix3fv(U.uRot, false, colMajor(R));
    gl.uniformMatrix3fv(U.uRotT, false, R);
    gl.uniform1f(U.uDark, dark);
    gl.uniform1f(U.uSteps, QUALITY[level].steps);
    gl.uniform1f(U.uBob, still ? 0 : 0.02 * Math.sin(clock * 0.72));
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const step = (dt) => {
    const still = reduce.matches;
    roll = still ? 0 : 0.02 * Math.sin(clock * 0.19 + 0.4);
    hx += (hoverX + tiltX - hx) * (1 - Math.exp(-dt * 4));
    hy += (hoverY + tiltY - hy) * (1 - Math.exp(-dt * 4));
    if (!dragging) {
      const k = 28, c = 10.6;
      vyaw += (-k * dyaw - c * vyaw) * dt;
      vpitch += (-k * dpitch - c * vpitch) * dt;
      dyaw = clamp(dyaw + vyaw * dt, -MAX_YAW, MAX_YAW);
      dpitch = clamp(dpitch + vpitch * dt, -MAX_PITCH, MAX_PITCH);
      if (Math.abs(dyaw) < 0.0005 && Math.abs(vyaw) < 0.001) { dyaw = 0; vyaw = 0; }
      if (Math.abs(dpitch) < 0.0005 && Math.abs(vpitch) < 0.001) { dpitch = 0; vpitch = 0; }
    }
    dark += (darkTarget - dark) * (1 - Math.exp(-dt * 6));
  };

  const probe = new Uint8Array(4);
  let cost = 0, rendered = 0, slowHits = 0, fastHits = 0, upgrades = 0;
  const measure = () => {
    const t0 = performance.now();
    draw();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe);
    const ms = performance.now() - t0;
    cost = cost ? cost * 0.6 + ms * 0.4 : ms;
    if (cost > 12) { slowHits += 1; fastHits = 0; } else if (cost < 4) { fastHits += 1; slowHits = 0; } else { slowHits = 0; fastHits = 0; }
    if (slowHits >= 2 && level < QUALITY.length - 1) {
      level = Math.min(QUALITY.length - 1, level + (cost > 30 ? 2 : 1));
      slowHits = 0; cost = 0; resize();
    } else if (fastHits >= 8 && level > 0 && upgrades < 1) {
      level -= 1; upgrades += 1; fastHits = 0; cost = 0; resize();
    }
  };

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
    if (reduce.matches && !dragging && Math.abs(dyaw) + Math.abs(dpitch) + Math.abs(vyaw) + Math.abs(vpitch) < 0.002 && Math.abs(dark - darkTarget) < 0.005 && Math.abs(hx - hoverX) < 0.002) {
      return;
    }
    raf = requestAnimationFrame(loop);
  };
  function wake() {
    if (!raf && visible && !document.hidden) { lastT = 0; prevNow = 0; raf = requestAnimationFrame(loop); }
  }

  new ResizeObserver(() => { resize(); if (!raf) draw(); }).observe(el);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); syncTilt(); }, { rootMargin: '80px' }).observe(el);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); syncTilt(); });

  const finePointer = matchMedia('(pointer: fine)');
  const hit = el.querySelector('[data-ice-hit]') || el;
  const zone = el.closest('[data-ice-zone]') || el;

  hit.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerActive = true;
    startX = lastX = e.clientX;
    startY = lastY = e.clientY;
    lastMoveT = performance.now();
    if (e.pointerType !== 'touch') {
      dragging = true;
      dragLocked = true;
      vyaw = 0; vpitch = 0;
      hit.setPointerCapture?.(e.pointerId);
      el.classList.add('is-dragging', 'was-touched');
      wake();
    } else {
      dragLocked = false;
      dragging = false;
    }
  });
  hit.addEventListener('pointermove', (e) => {
    if (!pointerActive) return;
    if (e.pointerType === 'touch' && !dragLocked) {
      const adx = Math.abs(e.clientX - startX);
      const ady = Math.abs(e.clientY - startY);
      if (adx < 6 && ady < 6) return;
      if (ady > adx) { pointerActive = false; return; }
      dragLocked = true;
      dragging = true;
      vyaw = 0; vpitch = 0;
      hit.setPointerCapture?.(e.pointerId);
      el.classList.add('is-dragging', 'was-touched');
    }
    if (!dragging) return;
    const now = performance.now();
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    const unit = 2.6 / Math.max(240, cssW);
    dyaw = clamp(dyaw + dx * unit, -MAX_YAW, MAX_YAW);
    dpitch = clamp(dpitch + dy * unit * 0.65, -MAX_PITCH, MAX_PITCH);
    const mdt = Math.max(0.01, (now - lastMoveT) / 1000);
    vyaw = clamp((dx * unit) / mdt * 0.35, -3.5, 3.5);
    vpitch = clamp((dy * unit * 0.65) / mdt * 0.25, -2.0, 2.0);
    lastX = e.clientX; lastY = e.clientY; lastMoveT = now;
    wake();
  });
  zone.addEventListener('pointermove', (e) => {
    if (dragging || !finePointer.matches) return;
    const r = el.getBoundingClientRect();
    hoverX = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1);
    hoverY = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
    wake();
  });
  const release = (e) => {
    pointerActive = false;
    if (!dragging) return;
    dragging = false;
    dragLocked = false;
    if (performance.now() - lastMoveT > 90) { vyaw = 0; vpitch = 0; }
    hit.releasePointerCapture?.(e.pointerId);
    el.classList.remove('is-dragging');
    wake();
  };
  hit.addEventListener('pointerup', release);
  hit.addEventListener('pointercancel', release);
  zone.addEventListener('pointerleave', () => { if (!dragging) { hoverX = 0; hoverY = 0; wake(); } });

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
        try { answer = await DOE.requestPermission(); } catch { /* 拒绝 */ }
        if (answer !== 'granted') { fail('未获得方向权限，横向拖动也行'); return; }
      }
      tiltSeen = false;
      setOn(true);
      setTimeout(() => { if (tiltOn && tiltListening && !tiltSeen) fail('当前设备读不到方向'); }, 1500);
    });
  }

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    visible = false;
    el.classList.remove('is-live');
  });

  window.__ice = {
    fps: () => Math.round(fps * 10) / 10,
    level: () => level,
    cost: () => Math.round(cost * 10) / 10,
    every: () => every,
    size: () => [canvas.width, canvas.height],
    tilt: () => ({ on: tiltOn, listening: tiltListening, x: Math.round(tiltX * 100) / 100, y: Math.round(tiltY * 100) / 100, calibrated: !!tiltBase }),
    snapshot(px = 720, opts = {}) {
      const prev = [canvas.width, canvas.height, clock, dyaw, dpitch, roll, dark, level, hx, hy];
      level = 0;
      canvas.width = px; canvas.height = px;
      gl.viewport(0, 0, px, px);
      clock = opts.time ?? 0;
      dyaw = 0; dpitch = 0; roll = 0; hx = 0; hy = 0;
      if (opts.dark != null) dark = opts.dark;
      draw();
      const url = canvas.toDataURL('image/png');
      [canvas.width, canvas.height, clock, dyaw, dpitch, roll, dark, level, hx, hy] = prev;
      gl.viewport(0, 0, canvas.width, canvas.height);
      draw();
      return url;
    },
  };

  wake();
  return window.__ice;
}
