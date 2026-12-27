// 全局场景的着色器：极光帘幕 + 笔触色带 + 星轨 + 星光；后期：辉光 / 色调映射 / 暗角 / 颗粒。
// 画布只有一块，页面切换只改 uniform，不换着色器、不换画布。

export const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const NOISE = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.3, 9.1);
    a *= 0.5;
  }
  return s;
}
float fbm3(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 3; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.3, 9.1);
    a *= 0.5;
  }
  return s;
}
`;

export const SCENE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform vec2 uRes;      // 场景目标分辨率（像素）
uniform float uTime;
uniform float uAurora;  // 极光强度 0..1
uniform float uSide;    // 0 = 铺满，1 = 收敛到一侧
uniform float uTrails;  // 星轨 0..1
uniform float uStars;   // 星光 0..1
uniform float uWarm;    // 0 = 冷（青/紫），1 = 暖（朱砂/赭）
uniform float uDim;     // 整体压暗 0..1
uniform float uZoom;
uniform vec2 uCam;
uniform vec2 uPole;     // 星轨极点（世界坐标）
uniform float uPx;      // 世界坐标 / 场景像素
uniform float uWide;    // 0 = 竖屏，1 = 宽屏

const float MAX_ARC = 0.11;    // 星轨弧长上限（世界坐标）
const float MIN_LINE = 0.0009;  // 星轨线宽下限（世界坐标）

${NOISE}

float softStairs(float v, float n) {
  float x = v * n;
  return (floor(x) + smoothstep(0.30, 0.70, fract(x))) / n;
}

// 高光压肩：线性段原样保留，超过 knee 后压平并逼近 cap。
// 极光亮核不再冲到近白，亮带上的文字才有底。
vec3 shoulder(vec3 c, float knee, float cap) {
  float peak = max(c.r, max(c.g, c.b));
  if (peak <= knee) return c;
  float span = cap - knee;
  float pressed = knee + span * (1.0 - exp(-(peak - knee) / span));
  return c * (pressed / peak);
}

vec2 worldAt(vec2 uv, float par) {
  vec2 c = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  return c / uZoom + uCam * par;
}

vec3 skyColor(vec2 p) {
  vec3 top = mix(vec3(0.010, 0.016, 0.038), vec3(0.032, 0.016, 0.014), uWarm);
  vec3 mid = mix(vec3(0.016, 0.030, 0.058), vec3(0.050, 0.026, 0.020), uWarm);
  vec3 low = mix(vec3(0.022, 0.058, 0.072), vec3(0.074, 0.036, 0.022), uWarm);
  vec3 c = mix(low, mid, smoothstep(-0.55, -0.05, p.y));
  c = mix(c, top, smoothstep(-0.05, 0.55, p.y));
  float neb = fbm(p * 1.3 + vec2(uTime * 0.008, 3.7));
  c += mix(vec3(0.012, 0.020, 0.036), vec3(0.030, 0.014, 0.010), uWarm) * smoothstep(0.38, 0.85, neb);
  return c;
}

// 星光：像素感知的半径，半分辨率下也不闪。
float starField(vec2 p, float scale, float density, float t) {
  vec2 g = p * scale;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  vec2 o = (hash22(id) - 0.5) * 0.7;
  float h = hash12(id + 7.7);
  float on = step(1.0 - density, h);
  // 少数亮星，多数暗星：亮度分布拉长，避免“撒盐”。
  float mag = mix(0.10, 1.0, pow(hash12(id + 3.3), 6.0));
  float d = length(f - o) / scale;
  // 半径与光晕都收在格子里：光晕被格子边界裁切会露出方块。
  float cell = 1.0 / scale;
  float r = min(max(uPx * (0.55 + 0.6 * mag), 0.0008), cell * 0.08);
  float core = smoothstep(r * 2.0, r * 0.3, d);
  float halo = exp(-(d * d) / (r * r * 4.0)) * 0.20;
  float edgeFade = smoothstep(0.50, 0.34, max(abs(f.x), abs(f.y)));
  float tw = 0.72 + 0.28 * sin(t * (0.6 + h * 2.4) + h * 40.0);
  return on * mag * (core * 1.25 + halo) * tw * edgeFade;
}

// 星轨：绕极点的极坐标格子，弧线头亮尾淡，像一笔。
float trailField(vec2 p, float rings, float cells, float t, float density) {
  vec2 c = p - uPole;
  float r = length(c);
  float a = atan(c.y, c.x);
  float rb = r * rings;
  float ri = floor(rb);
  float rf = fract(rb) - 0.5;
  // 每一圈错开角度，弧线不会排成放射状。
  float ang = (a / 6.2831853 + 0.5) * cells + t * 0.05 + hash12(vec2(ri, 3.7));
  float ai = floor(ang);
  float af = fract(ang);
  vec2 id = vec2(ri, mod(ai, cells));
  float on = step(1.0 - density * mix(1.0, 0.45, uWide), hash12(id));
  float len = mix(0.30, 0.90, hash12(id + 13.1));
  // 弧长封顶：一条弧在世界坐标里不超过 MAX_ARC，远处的弧不会拖成划痕。
  len = min(len, MAX_ARC * cells / (6.2831853 * max(r, 0.12)));
  float pos = af / len;
  float inside = step(0.0, pos) * step(pos, 1.0);
  // 头尾收笔，中段均匀：像长曝光里的一道弧，而不是流星。
  float ends = smoothstep(0.0, 0.12, pos) * smoothstep(1.0, 0.88, pos);
  float amp = mix(0.12, 1.0, pow(hash12(id + 5.5), 2.5));
  // 线宽按像素定下限：低于一个场景像素的线会在半分辨率下断成虚线。
  float thick = clamp(max(MIN_LINE, uPx * 0.7) * rings, 0.02, 0.16);
  float line = exp(-(rf * rf) / (thick * thick));
  return on * inside * ends * line * amp;
}

// 极光帘幕：下缘锐利、上缘拖尾，竖向光柱 + 沿带方向的笔触。
float curtain(vec2 p, float seed, float t, out float h, out float rays) {
  // 帘幕走向：整体斜向 + 蜿蜒，避免水平条纹的呆板。
  float slope = (hash12(vec2(seed, 4.0)) - 0.5) * 0.55;
  vec2 q = p + 0.08 * vec2(
    fbm3(p * 1.1 + vec2(t * 0.02, seed)),
    fbm3(p * 1.1 + vec2(seed * 2.0, -t * 0.015))
  );
  float base = (seed - 0.5) * 0.50
    + slope * q.x
    + 0.08 * sin(q.x * 1.4 + seed * 6.0 + t * 0.03)
    + (fbm3(vec2(q.x * 0.9 + seed * 3.0, t * 0.02)) - 0.5) * 0.24;
  h = q.y - base;
  // 竖向光柱：x 高频、y 低频，是帘幕的骨架。
  rays = fbm(vec2(q.x * 26.0 + seed * 11.0, q.y * 1.2 + t * 0.05));
  rays = smoothstep(0.26, 0.74, rays);
  // 帘幕时隐时现：留出大片暗空。
  float presence = smoothstep(0.28, 0.70, fbm3(vec2(q.x * 0.8 + seed * 5.0, t * 0.015 + seed)));
  float lower = smoothstep(-0.010, 0.004, h);
  float upper = exp(-max(h, 0.0) * mix(11.0, 24.0, rays));
  float stroke = fbm(vec2(q.x * 3.0 - t * 0.03, h * 9.0 + seed * 5.0));
  float bristle = vnoise(vec2(q.x * 70.0 + seed, h * 3.0 + t * 0.05));
  float body = lower * upper * (0.06 + 0.80 * rays) * (0.75 + 0.45 * stroke) * (0.85 + 0.30 * bristle);
  // 下缘一道亮边，是帘幕最实的笔触。
  float rim = exp(-pow(h / 0.012, 2.0)) * (0.50 + 0.70 * rays);
  return (body * 0.50 + rim * 0.85) * (0.25 + 0.75 * presence);
}

vec3 aurora(vec2 p, float t) {
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float seed = 0.17 + fi * 0.31;
    float h;
    float rays;
    vec2 pp = p + uCam * (fi * 0.22);
    float v = curtain(pp, seed, t + fi * 7.0, h, rays);
    vec3 lowC = mix(vec3(0.08, 0.80, 0.58), vec3(0.95, 0.40, 0.20), uWarm);
    vec3 midC = mix(vec3(0.08, 0.48, 0.72), vec3(0.90, 0.56, 0.22), uWarm);
    vec3 hiC = mix(vec3(0.40, 0.26, 0.86), vec3(0.60, 0.20, 0.26), uWarm);
    vec3 c = mix(lowC, midC, smoothstep(0.0, 0.07, h));
    c = mix(c, hiC, smoothstep(0.05, 0.24, h));
    // 软台阶分档：像一层层叠上去的颜料，而不是连续的等离子体。
    float vq = mix(v, softStairs(v, 7.0), 0.45);
    acc += c * vq * (0.60 - fi * 0.12);
  }
  return acc;
}

// 笔触色带：干笔、带飞白，沿曲线走向。
vec3 ribbons(vec2 p, float t) {
  vec3 acc = vec3(0.0);
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    float seed = 0.37 + fk * 1.31;
    float cx = p.x * 0.85 + seed * 2.1;
    float y0 = -0.34 + fk * 0.13 + (hash12(vec2(seed, 6.0)) - 0.5) * 0.22 * p.x
      + 0.09 * sin(cx * 1.25 + seed * 4.0 + t * 0.035)
      + (fbm3(vec2(cx * 0.75, seed * 5.0 + t * 0.02)) - 0.5) * 0.24;
    float d = p.y - y0;
    float w = 0.011 + 0.010 * hash12(vec2(seed, 2.0));
    float br = fbm(vec2(p.x * 2.6 - t * 0.025 + seed * 7.0, d * 70.0 + seed));
    float br2 = fbm(vec2(p.x * 11.0 + seed * 3.0, d * 240.0));
    float off = (br - 0.5) * 0.03;
    float edge = smoothstep(w, w * 0.30, abs(d + off));
    float body = edge * (0.30 + 1.0 * br) * (0.65 + 0.55 * br2);
    body *= smoothstep(0.30, 0.62, br2 + 0.30 * br);
    vec3 c0 = mix(vec3(0.09, 0.55, 0.50), vec3(0.92, 0.36, 0.22), uWarm);
    vec3 c1 = mix(vec3(0.34, 0.36, 0.92), vec3(0.88, 0.60, 0.26), uWarm);
    vec3 c = mix(c0, c1, hash12(vec2(seed, 9.0)));
    acc += c * body * 0.34;
  }
  return acc;
}

void main() {
  vec2 pSky = worldAt(vUv, 0.30);
  vec2 pFar = worldAt(vUv, 0.45);
  vec2 pNear = worldAt(vUv, 1.0);
  float t = uTime;

  vec3 col = skyColor(pSky);

  float s = starField(pFar, 30.0, 0.085, t) + starField(pFar + 3.7, 52.0, 0.05, t) * 0.8;
  vec3 starC = mix(vec3(0.85, 0.90, 1.0), vec3(1.0, 0.86, 0.70), uWarm * 0.6);
  col += starC * s * uStars * 0.62;

  // 星轨只住在上方天空，越靠近地平线越淡，不横穿极光。
  float skyMask = smoothstep(-0.30, 0.30, pFar.y);
  float tr = trailField(pFar, 32.0, 20.0, t, 0.20)
    + trailField(pFar + 1.9, 19.0, 13.0, t * 0.8, 0.12) * 0.75;
  col += starC * tr * uTrails * 0.15 * skyMask * mix(1.0, 0.7, uWide);

  float sideMask = mix(1.0, smoothstep(0.42, -0.30, pNear.x) * 0.85 + 0.15, uSide);
  vec3 au = (aurora(pNear, t) + ribbons(pNear, t)) * uAurora * sideMask;
  au = shoulder(au, 0.26, 0.52);
  col += au;

  col *= mix(1.0, 0.22, uDim);
  // alpha 通道携带“极光贡献”，辉光只取它：星点保持锐利，不被低分辨率辉光放大成方块。
  gl_FragColor = vec4(max(col, 0.0), clamp(dot(au, vec3(0.3333)) * 2.0, 0.0, 1.0));
}
`;

export const THRESHOLD_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
void main() {
  vec3 c = texture2D(uTex, vUv + uTexel * vec2(0.5, 0.5)).rgb
    + texture2D(uTex, vUv + uTexel * vec2(-0.5, 0.5)).rgb
    + texture2D(uTex, vUv + uTexel * vec2(0.5, -0.5)).rgb
    + texture2D(uTex, vUv + uTexel * vec2(-0.5, -0.5)).rgb;
  c *= 0.25;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float a = texture2D(uTex, vUv).a;
  gl_FragColor = vec4(c * smoothstep(uThreshold, uThreshold + uKnee, l) * a, 1.0);
}
`;

export const BLUR_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb * 0.227027;
  c += (texture2D(uTex, vUv + uDir * 1.3846).rgb + texture2D(uTex, vUv - uDir * 1.3846).rgb) * 0.316216;
  c += (texture2D(uTex, vUv + uDir * 3.2308).rgb + texture2D(uTex, vUv - uDir * 3.2308).rgb) * 0.070270;
  gl_FragColor = vec4(c, 1.0);
}
`;

export const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom1;
uniform sampler2D uBloom2;
uniform vec2 uRes;
uniform float uTime;
uniform float uGrain;
uniform float uVignette;
uniform float uReveal;
uniform vec2 uRevealPos;
uniform float uBloom;
uniform float uExposure;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec3 c = texture2D(uScene, vUv).rgb;
  c += (texture2D(uBloom1, vUv).rgb * 0.55 + texture2D(uBloom2, vUv).rgb * 0.95) * uBloom;

  vec2 asp = vec2(uRes.x / uRes.y, 1.0);
  vec2 d = (vUv - uRevealPos) * asp;
  float rl = exp(-dot(d, d) * 7.0) * 0.50 + exp(-dot(d, d) * 48.0) * 0.40;
  c += vec3(1.0, 0.80, 0.52) * rl * uReveal;

  c = aces(c * uExposure);
  c = pow(c, vec3(1.0 / 2.2));

  vec2 q = (vUv - 0.5) * asp;
  float vig = smoothstep(1.05, 0.20, length(q * vec2(0.85, 1.0)));
  c *= mix(1.0, vig, uVignette);

  float g = hash12(vUv * uRes + fract(uTime * 0.37) * 113.0) - 0.5;
  c += g * uGrain;

  gl_FragColor = vec4(c, 1.0);
}
`;
