/* GLSL for the intro. Six small programs, run in this order:
     scene   paints the portrait and the hero behind it, at 2x3 samples per character
     glyphs  picks the character whose shape best matches each 2x3 block
     mosaic  draws the characters, big ones splitting into four as the light reaches them
     page    paints the hero alone, at any size, for the view through the glasses
     dive    flies the camera through the glasses, characters on both sides
     reveal  turns the hero from characters into the real page, nearest things first
   Everything is measured in CSS pixels, y down, unless a name says otherwise. */
self.INTRO_SHADERS = (() => {

const head = `#version 300 es
precision highp float;`;

const hash = `
float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + 1.), f.x), f.y);
}`;

/* The glasses were photographed on the portrait, so they share its pixels (900x985).
   Their texture holds four grey panels, top to bottom:
     surface   the frame's own light and shade; inside the lenses, their reflections
     coverage  where the frame is
     line      the bright line along the top
     glow      a soft halo around the whole frame
   The lens openings are traced outlines, so they stay sharp however close the camera gets. */
const glasses = `
const vec2 PORTRAIT = vec2(900., 985.);
const vec2 GLASSES_AT = vec2(240., 320.), GLASSES_SIZE = vec2(384., 136.);
const vec2 LEFT_LENS[16] = vec2[](vec2(381.0, 360.0), vec2(377.5, 399.5), vec2(372.5, 410.0), vec2(369.0, 413.5), vec2(354.5, 417.0), vec2(330.0, 419.5), vec2(294.5, 419.0), vec2(289.0, 417.0), vec2(287.0, 415.0), vec2(281.0, 399.0), vec2(277.5, 384.0), vec2(277.0, 365.5), vec2(279.5, 361.5), vec2(288.0, 359.0), vec2(320.0, 355.0), vec2(331.0, 355.0));
const vec2 RIGHT_LENS[19] = vec2[](vec2(540.5, 348.0), vec2(543.0, 355.0), vec2(543.5, 369.0), vec2(541.5, 387.5), vec2(538.5, 400.0), vec2(537.0, 403.0), vec2(534.0, 405.0), vec2(515.5, 409.0), vec2(492.0, 411.0), vec2(465.5, 411.0), vec2(452.0, 408.5), vec2(444.0, 398.0), vec2(433.0, 371.0), vec2(431.0, 363.0), vec2(431.0, 358.0), vec2(432.5, 355.0), vec2(496.5, 345.5), vec2(534.0, 344.5), vec2(538.0, 345.5));
float leftLens(vec2 p) {
  float near = 1e9;
  bool inside = false;
  for (int i = 0, j = 15; i < 16; j = i++) {
    vec2 a = LEFT_LENS[i], b = LEFT_LENS[j], ab = b - a, ap = p - a, off = ap - ab * clamp(dot(ap, ab) / dot(ab, ab), 0., 1.);
    near = min(near, dot(off, off));
    if ((a.y > p.y) != (b.y > p.y) && p.x < ab.x * ap.y / ab.y + a.x) inside = !inside;
  }
  return inside ? -sqrt(near) : sqrt(near);
}
float rightLens(vec2 p) {
  float near = 1e9;
  bool inside = false;
  for (int i = 0, j = 18; i < 19; j = i++) {
    vec2 a = RIGHT_LENS[i], b = RIGHT_LENS[j], ab = b - a, ap = p - a, off = ap - ab * clamp(dot(ap, ab) / dot(ab, ab), 0., 1.);
    near = min(near, dot(off, off));
    if ((a.y > p.y) != (b.y > p.y) && p.x < ab.x * ap.y / ab.y + a.x) inside = !inside;
  }
  return inside ? -sqrt(near) : sqrt(near);
}
float lensDistance(vec2 p) { return min(leftLens(p), rightLens(p)) - 5.; }     // below zero inside either lens
vec4 readGlasses(sampler2D sheet, vec2 p) {     // surface, coverage, line, glow
  vec2 uv = (p - GLASSES_AT) / GLASSES_SIZE;
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return vec4(0.);
  uv.y = clamp(uv.y, .006, .994) / 4.;
  return vec4(texture(sheet, uv).r, texture(sheet, uv + vec2(0., .25)).r, texture(sheet, uv + vec2(0., .5)).r, texture(sheet, uv + vec2(0., .75)).r);
}
const vec3 LENS_TINT = vec3(.42, 1., .80), PLASMA = vec3(.16, 1., .72), ARC = vec3(.55, .42, 1.);

/* The frame is energy, not plastic: currents run outwards from the bridge, its edge never sits
   still, and it lights what is around it. power goes from 0 (off) to 1, igniting from the bridge. */
struct Energy { float body, light, glow, spark; vec3 colour; };
Energy energise(sampler2D sheet, vec2 p, float time, float power) {
  vec2 waver = vec2(noise(p * .10 + vec2(time * 3.1, 0.)), noise(p * .10 + vec2(7., -time * 2.7))) - .5;
  vec4 g = readGlasses(sheet, p + waver * 3.);
  float away = abs(p.x - 411.), lit = smoothstep(0., .10, power * 1.25 - away / 185.);
  float current = pow(1. - abs(2. * noise(vec2(away * .05 - time * 5., p.y * .10 + time)) - 1.), 5.);
  float fine = pow(1. - abs(2. * noise(vec2(away * .13 - time * 9., p.y * .22 - time * 2.)) - 1.), 4.);
  float front = exp(-pow((power * 1.25 - away / 185. - .08) / .07, 2.)) * step(power, .999);      // the hot tip while it ignites
  Energy e;
  e.body = smoothstep(.10, .55, max(g.y, g.z) - .16 * fine) * lit;
  e.light = e.body * min(.34 + .40 * current + .34 * fine + .26 * g.z + front, 1.);
  e.glow = g.w * lit * (.72 + .28 * noise(vec2(away * .03 - time * 3., time * 2.))) + front * g.w * .6;
  e.spark = step(.80, noise(p * .42 + vec2(sign(p.x - 411.) * -time * 7., time * 9.))) * smoothstep(.12, .45, g.w) * (1. - e.body) * lit;
  e.colour = mix(mix(ARC, PLASMA, smoothstep(.30, .62, e.light + .3 * g.z)), vec3(.93, 1., .98), smoothstep(.72, 1., e.light));
  return e;
}`;

/* The page's own hero: colour, brightness, how near each part is and which way it faces. */
const backdrop = `
uniform sampler2D hero, heroDepth;
uniform vec2 view, look;                        // look: head turn, -1 to 1
struct Backdrop { vec3 colour; float value, near; vec3 normal; };
float brightest(vec2 uv) { vec3 c = texture(hero, uv).rgb; return max(c.r, max(c.g, c.b)); }

/* Each layer shifts by how near it is. */
Backdrop readHero(vec2 p) {
  vec2 shift = look * vec2(34., 17.);
  float near = texture(heroDepth, p / view).r;
  for (int i = 0; i < 2; i++) near = texture(heroDepth, (p - shift * (near - .3)) / view).r;
  vec2 uv = (p - shift * (near - .3)) / view, e = 2. / view;
  vec3 c = texture(hero, uv).rgb;
  float m = max(c.r, max(c.g, c.b)), mint = smoothstep(.06, .3, c.g - c.r);
  Backdrop b;
  b.near = near;
  b.normal = normalize(vec3((m - brightest(uv + vec2(e.x, 0.))) * 2.4, (m - brightest(uv + vec2(0., e.y))) * 2.4, .8));
  b.value = mix(pow(m, 1.05) * 1.02, pow(m, .78) * 1.2, smoothstep(.12, .42, near)) + mint * .10 * (.5 + .5 * sin(time * 2.6 - p.y * .02));
  b.colour = mix(c / max(m, .02), vec3(.86, .74, 1.), .18 * (1. - mint) * smoothstep(.1, .3, near));
  return b;
}`;

const fullscreen = `${head}
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.);
}`;

const scene = `${head}
layout(location = 0) out vec4 outColour;        // rgb, brightness
layout(location = 1) out vec4 outInfo;          // suit, scramble, detail
uniform sampler2D portrait, glassesSheet;
uniform vec2 cell;
uniform vec4 fit;                               // portrait height, width, centre x, top
uniform float time, build, building, power, zoom, blink, still, scramble;
${hash}
${glasses}
${backdrop}
const vec3 SHADE = vec3(.36, .24, 1.), LIGHT = vec3(.86, .96, 1.), VIOLET = vec3(.55, .3, 1.), MINT = vec3(.25, 1., .74);

float bell(float x, float width) { return exp(-(x * x) / (width * width)); }

/* The portrait texture holds five grey panels side by side. */
float panel(float index, vec2 uv) { return texture(portrait, vec2((clamp(uv.x, .003, .997) + index) / 5., clamp(uv.y, .003, .997))).r; }
float tone(vec2 uv) { return panel(0., uv); }
float cutout(vec2 uv) { return panel(1., uv); }
float depth(vec2 uv) { return panel(2., uv); }
float hair(vec2 uv) { return panel(3., uv); }
float suit(vec2 uv) { return panel(4., uv); }

/* Screen point to portrait point: breathing, head turn with parallax, moving hair, blinking eyes. */
void pose(vec2 p, out vec2 posed, out vec2 uv, out vec2 lean, out float eyelid) {
  vec2 u = vec2((p.x - fit.z) / fit.y + .47, (p.y - fit.w) / fit.x);
  u = (u - vec2(.47, .42)) / zoom + vec2(.47, .42);
  float breath = sin(time * 1.5) * .0028 * (1. - still);
  u.y += breath * smoothstep(.45, .9, u.y);
  u.x += (u.x - .47) * breath * smoothstep(.55, 1., u.y);

  float head = smoothstep(.72, .5, u.y);        // the head moves, the shoulders stay
  float angle = (look.x * .035 + sin(time * .37) * .010 * (1. - still)) * head;
  vec2 neck = vec2(.47, .66), q = (u - neck) * fit.yx;
  u = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * q / fit.yx + neck;
  lean = look * vec2(.075, .05) * mix(.16, 1., head);
  posed = u;

  uv = u;
  for (int i = 0; i < 5; i++) uv = u - lean * (depth(uv) - .52);
  uv += vec2(noise(vec2(uv.y * 30., time * 1.3)) - .5, noise(vec2(uv.x * 26., time * 1.1 + 4.)) - .5) * .013 * hair(uv) * smoothstep(.3, .08, uv.y);

  vec2 at = uv * PORTRAIT, moved = at;
  eyelid = 0.;
  for (int i = 0; i < 2; i++) {
    vec2 eye = i == 0 ? vec2(343., 381.) : vec2(488., 370.), d = at - eye;
    d.y += d.x * .07;
    float inEye = smoothstep(46., 34., abs(d.x)), lid = -15. + blink * 27. + abs(d.x) * .12;
    if (abs(d.y) >= 19. || inEye <= 0.) continue;
    if (blink > .02 && d.y < lid) {
      moved.y = mix(moved.y, eye.y - 19. - d.x * .07, inEye);
      eyelid = max(eyelid, inEye * bell(d.y - lid, 3.5));
    } else moved.x -= look.x * 7. * inEye * exp(-dot(d / vec2(26., 12.), d / vec2(26., 12.)));
  }
  uv = moved / PORTRAIT;
}

/* The lenses: a light tint, reflections and a scan line, with his eyes clear behind them. */
void tintLenses(vec2 p, inout vec3 colour, inout float value) {
  float inside = smoothstep(1., -2., lensDistance(p)) * smoothstep(.6, 1., power), reflection = smoothstep(.30, .85, readGlasses(glassesSheet, p).x);
  float scan = bell(p.y - 345. - mod(time * 34., 100.), 5.);
  value = mix(value, value * 1.12 + .09 + scan * .12 + reflection * .42, inside);
  colour = mix(colour, mix(LENS_TINT, vec3(1.), reflection * .5), inside * .55);
}

void main() {
  vec2 p = gl_FragCoord.xy * cell / vec2(2., 3.), character = floor(p / cell);
  float random = hash2(character), noisy = clamp(smoothstep(random * .75, random * .75 + .25, scramble) * .9, 0., 1.);
  Backdrop back = readHero(p + building * look * vec2(26., 12.));

  vec2 posed, uv, lean;
  float eyelid;
  pose(p, posed, uv, lean, eyelid);
  float inFront = smoothstep(.89, .93, back.near);                  // only the antenna passes in front of him; the drone flies behind
  float body = cutout(uv) * step(-.02, posed.y) * (1. - inFront);
  body *= smoothstep(0., .10, 1. - uv.x - .08 * noise(p * .05 + time * .4)) * smoothstep(0., .05, uv.x - .03 * noise(p * .05));

  /* light the portrait */
  float d = depth(uv), light = tone(uv) * (1. - eyelid * .7), cloth = suit(uv);
  vec2 e = vec2(.008, 0.), slope = vec2(depth(uv + e.xy) - depth(uv - e.xy), depth(uv + e.yx) - depth(uv - e.yx)) * 7.;
  vec2 at = uv * PORTRAIT;
  float eyes = 0.;
  for (int i = 0; i < 2; i++) { vec2 k = (at - (i == 0 ? vec2(343., 382.) : vec2(488., 371.))) / vec2(52., 24.); eyes += exp(-dot(k, k)); }
  light = mix(light, pow(light, .62) * 1.12 - .06, eyes);
  float value = max(pow(light, 1.36) * (.92 + .42 * clamp(dot(slope, vec2(-sin(time * .45), .35)), -1., 1.)), .07);
  vec3 colour = mix(mix(SHADE, LIGHT, smoothstep(.06, .55, value)), SHADE * 1.1 + .12, cloth * .65);
  float edgeL = 1. - cutout(uv - vec2(.014, 0.)), edgeR = 1. - cutout(uv + vec2(.014, 0.)), edgeT = 1. - cutout(uv - vec2(0., .02));
  value += (edgeL * .5 + edgeT * .2) * (.8 + .2 * sin(time * 2.2)) + edgeR * .55;
  colour = mix(mix(colour, VIOLET, min(edgeL * 1.1, 1.)), MINT, min(edgeR * 1.2 + edgeT * .5, 1.));
  vec2 worn = (posed - lean * .41) * PORTRAIT;                      // the glasses sit a little nearer than the face
  tintLenses(worn, colour, value);

  /* Build: he starts as a few giant characters and gains resolution step by step, down to the finest,
     while a glowing light starts at the tip of the nose and moves back through the scene. Near things
     lead, but his hair and face sharpen together, so he is recognisable at every size. */
  float detail = body, halo = 0.;
  if (building > .5) {
    float reach = build * 2.05 - .06, settled = smoothstep(.62, .98, build), swing = sin(build * 5.2 - .9);
    float behind = 1. - smoothstep(.36, 1., d), head = 1. - smoothstep(560., 700., at.y);
    float wakesAt = mix(.62, .30, head) * behind;
    wakesAt = mix(wakesAt, min(wakesAt, .14), hair(uv) * head);
    float backWakesAt = mix(.80, .22, back.near) + .20 * (1. - smoothstep(.05, .6, back.value));
    float awake = clamp((reach - wakesAt) / .55, 0., 1.), backAwake = clamp((reach - backWakesAt) / .5, 0., 1.);
    float glowAt = .10 + 1.15 * behind, shell = bell(reach - glowAt, .10), backShell = bell(reach - backWakesAt, .10);

    vec3 normal = normalize(vec3(-slope * 1.7, 1.));
    vec3 lamp = normalize(vec3(.47 + .30 * swing, .30 - .16 * cos(build * 4.), 1.55 - .5 * build) - vec3(uv, d * .6));
    float facing = max(0., dot(normal, lamp)), shine = pow(max(0., dot(normal, normalize(lamp + vec3(0., 0., 1.)))), 26.);
    float lit = value * (.45 + .80 * facing * facing) + shine * .34;
    value = mix(mix(value * .34 + .03, lit, smoothstep(0., .5, awake)), value, settled * awake) + shell * (.12 + .75 * value) * (.5 + .5 * facing);
    colour = mix(colour, mix(MINT, vec3(1.), .55 * facing * smoothstep(.2, .7, value)), clamp(shell * .9 + shine * (1. - settled) * .6, 0., 1.));

    float backLit = .35 + 1.1 * max(0., dot(back.normal, normalize(vec3(-.8 * swing, -.2, .7))));
    back.value *= mix(1., mix(backLit, 1., settled), back.near);
    back.value = back.value * mix(.16, 1., backAwake) + backShell * .22 * (.3 + back.value);
    back.colour = mix(back.colour, MINT, backShell * .5);

    /* resolution: 0 is one giant character, 1 is the finest */
    float sharpen = clamp((build - .06 - .16 * wakesAt) / .56, 0., 1.), backSharpen = clamp((build - .10 - .16 * backWakesAt) / .66, 0., 1.);
    detail = mix(backSharpen, sharpen, body);
    halo = bell(build - .47, .11);
  }

  /* the glasses themselves, over everything */
  Energy glasses = energise(glassesSheet, worn, time, power);
  value = mix(value * (1. - .50 * glasses.glow) + .20 * glasses.glow, glasses.light, glasses.body);
  colour = mix(mix(colour, PLASMA, glasses.glow * .72), glasses.colour, glasses.body);
  value = max(value, glasses.spark * .85);
  colour = mix(colour, vec3(.8, 1., .95), glasses.spark);

  /* keep the backdrop quiet around the head, except when the light passes behind it */
  float around = 0.;
  for (int i = 0; i < 6; i++) { float a = float(i) * 1.047; around += cutout(uv + vec2(cos(a), sin(a)) * .035); }
  back.value *= 1. - mix(.72, .42, back.near) * min(around / 3., 1.) * (1. - halo) * (1. - inFront);
  if (halo > .01) {
    vec2 r = posed - vec2(.47, .40);
    float away = length(r * vec2(.914, 1.)), rays = .6 + .4 * noise(vec2(atan(r.x, -r.y) * 9., time * .7));
    float glow = halo * (min(around / 6., 1.) * .55 + .55 * exp(-away * away * 9.07) * rays);
    back.value += glow * .8;
    back.colour = mix(back.colour, mix(VIOLET, MINT, .5 + .5 * sin(away * 9.)), min(glow * 1.3, 1.));
    detail = max(detail, min(.62, glow) * (1. - body));
  }

  vec3 c = mix(back.colour, colour, body);
  float v = mix(back.value, value, body);
  if (building > .5) for (int i = 0; i < 16; i++) {                 // dust in the light, drifting towards the camera
    float n = float(i), z = fract(hash1(n + 3.) - build * .85), a = hash1(n + 11.) * 6.283, size = 1.1 / (z + .13);
    vec2 centre = vec2(fit.z, fit.w + fit.x * .42) + vec2(cos(a), sin(a)) * (.10 + .32 * hash1(n + 23.)) * view.y * .55 / (z + .14) - look * vec2(30., 14.) / (z + .25);
    float speck = (1. - smoothstep(size * .5, size, length(p - centre))) * smoothstep(0., .12, z) * smoothstep(1., .7, z) * smoothstep(1., .75, build);
    if (z > .42 && body > .5) speck = 0.;
    v = max(v, speck * .95);
    c = mix(c, mix(MINT, vec3(1.), .5), speck);
  }
  outColour = vec4(mix(c, vec3(.4, 1., .8), noisy * .7), clamp(mix(v, random * .9, noisy * .75), 0., 1.));
  outInfo = vec4(body * cloth * (1. - noisy), noisy, detail, 1.);
}`;

const page = `${head}
layout(location = 0) out vec4 outColour;        // rgb, brightness
layout(location = 1) out vec4 outInfo;          // suit, scramble, nearness
uniform vec2 cell, pageAt;                      // where the page's top left corner is on screen
uniform float time, pageScale;
${backdrop}
void main() {
  Backdrop b = readHero((gl_FragCoord.xy * cell / vec2(2., 3.) - pageAt) / pageScale);
  outColour = vec4(b.colour, clamp(b.value, 0., 1.));
  outInfo = vec4(0., 0., b.near, 1.);
}`;

const glyphs = `${head}
layout(location = 0) out vec4 outGlyph;         // colour, character
layout(location = 1) out vec4 outDetail;        // detail
uniform sampler2D colours, info, shapes, words;
uniform float time, wordCount;
${hash}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec2 cf = vec2(c);
  float v[6], total = 0., mean = 0., high = 0., low = 1.;
  vec3 colour = vec3(0.);
  vec3 extra = vec3(0.);                        // suit, scramble, detail
  for (int i = 0; i < 6; i++) {
    ivec2 q = c * ivec2(2, 3) + ivec2(i % 2, i / 2);
    vec4 s = texelFetch(colours, q, 0);
    v[i] = s.a;
    colour += s.rgb * (s.a + .02);
    total += s.a + .02;
    mean += s.a / 6.;
    high = max(high, s.a);
    low = min(low, s.a);
    extra += texelFetch(info, q, 0).rgb / 6.;
  }
  /* exaggerate the edge inside the block, so strokes follow contours, and let the choice shimmer a little */
  float shimmer = (hash2(cf + floor(time * 5. + hash2(cf) * 5.)) - .5) * .05;
  vec3 top = clamp(mean + (vec3(v[0], v[1], v[2]) - mean) * 1.9 + shimmer, 0., 1.);
  vec3 bottom = clamp(mean + (vec3(v[3], v[4], v[5]) - mean) * 1.9 + shimmer, 0., 1.);
  float best = 1e9;
  int glyph = 0;
  for (int k = 0; k < 95; k++) {
    vec3 a = texelFetch(shapes, ivec2(k, 0), 0).rgb - top, b = texelFetch(shapes, ivec2(k, 1), 0).rgb - bottom;
    float miss = dot(a, a) + dot(b, b);
    if (miss < best) { best = miss; glyph = k; }
  }
  float brightness = clamp(.30 + mean * .95 + (high - low) * .25, 0., 1.);
  bool woven = extra.r > .55;
  if (woven) {                                  // the suit is woven from project names
    int at = int(mod(cf.x + cf.y * 41. + floor(time * 1.2 + cf.y * .37), wordCount));
    glyph = int(texelFetch(words, ivec2(at, 0), 0).r * 255. + .5);
    brightness = .10 + mean * 1.5;
  }
  if (extra.g > .35) glyph = 1 + int(hash2(cf + floor(time * 18.)) * 93.);
  if (mean < .045 && !woven) glyph = 0;
  outGlyph = vec4(colour / total * brightness, float(glyph) / 255.);
  outDetail = vec4(extra.b);
}`;

/* The six character sizes are nested: one character covers exactly 2x2 of the size below. */
const sizes = [0, 1, 2, 3, 4, 5];
const characters = `
uniform sampler2D ${sizes.map(i => `cells${i}`).join(', ')}, ${sizes.map(i => `font${i}`).join(', ')}, detail;
uniform vec2 cellPx;                            // finest character, in device pixels
uniform float dpr, viewHeightPx;
const vec3 INK = vec3(.024, .02, .10);
vec4 cellAt(int size, ivec2 c) {
${sizes.map(i => `  if (size == ${i}) return texelFetch(cells${i}, c, 0);`).join('\n')}
  return vec4(0.);
}
float fontAt(int size, ivec2 q) {
${sizes.map(i => `  if (size == ${i}) return texelFetch(font${i}, q, 0).r;`).join('\n')}
  return 0.;
}
float glyphInk(int size, float glyph, vec2 within) {
  vec2 box = cellPx * exp2(float(size));
  int id = int(glyph * 255. + .5);
  return fontAt(size, ivec2(min(within * box, box - 1.)) + ivec2(id % 16, id / 16) * ivec2(box));
}
vec3 print(vec3 colour, float ink) {
  float m = max(colour.r, max(colour.g, colour.b));
  return INK + colour * ((.10 + .10 * m) * m * 1.6 + ink * 1.15);
}`;

const mosaic = `${head}
out vec4 outColour;
uniform float build, building;
uniform sampler2D consoleCells;                 // the console, on the grid of one character size
uniform float consoleSize;
${characters}
void main() {
  vec2 p = vec2(gl_FragCoord.x, viewHeightPx - gl_FragCoord.y);
  int size = 0;
  float sinceSplit = 9.;
  if (building > .5) for (size = 5; size > 0; size--) {             // split until this spot is as fine as the light allows
    vec2 box = cellPx * exp2(float(size)), centre = (floor(p / box) + .5) * box;
    float seen = texelFetch(detail, min(ivec2(centre / (cellPx * 4.)), textureSize(detail, 0) - 1), 0).r;
    float past = seen * 5.02 - float(6 - size);
    if (past < 0.) break;
    sinceSplit = min(sinceSplit, past);
  }
  vec2 at = p / (cellPx * exp2(float(size)));
  vec4 c = cellAt(size, ivec2(at));
  float fresh = building * exp(-max(sinceSplit, 0.) * 3.5) * .22 * (1. - smoothstep(.7, 1., build));
  c.rgb = mix(c.rgb, vec3(.3, 1., .77), fresh * .55) * (1. + fresh * .5);
  outColour = vec4(print(c.rgb, glyphInk(size, c.a, fract(at))) + vec3(.05, .22, .17) * fresh, 1.);

  vec2 slot = p / (cellPx * exp2(consoleSize));
  vec4 letter = texelFetch(consoleCells, ivec2(slot), 0);           // character + 1, light, mint, shade
  outColour.rgb = mix(outColour.rgb, INK + outColour.rgb * .06, letter.a);
  if (letter.r > 0.) outColour.rgb += mix(vec3(.93, .92, 1.), vec3(.24, 1., .78), letter.b) * letter.g * glyphInk(int(consoleSize), letter.r - 1. / 255., fract(slot)) * 1.15;
}`;

const dive = `${head}
out vec4 outColour;
uniform sampler2D glassesSheet, pageCells;      // pageCells: the hero in characters, as seen through the lenses
uniform vec2 lensFrom, lensNow, lensAt;         // the right lens on screen before the move, and now; and on the portrait
uniform float time, magnify, level, clearing, unit;   // level: head tilt taken out; unit: CSS pixels per portrait pixel
${characters}
${hash}
${glasses}
void main() {
  vec2 px = vec2(gl_FragCoord.x, viewHeightPx - gl_FragCoord.y), p = px / dpr;
  mat2 turn = mat2(cos(level), -sin(level), sin(level), cos(level));
  vec2 offset = turn * (p - lensNow);

  /* The portrait comes at the camera; whatever stands behind it grows far more slowly. */
  ivec2 last = textureSize(cells0, 0) - 1;
  float grow = magnify;
  vec2 at = (lensFrom + offset / grow) * dpr / cellPx;
  ivec2 c = clamp(ivec2(floor(at)), ivec2(0), last);
  if (texelFetch(detail, c, 0).r < .5) {
    grow = 1. + (magnify - 1.) * .16;
    at = (lensFrom + (p - lensNow) / grow) * dpr / cellPx;
    c = clamp(ivec2(floor(at)), ivec2(0), last);
  }
  vec4 cell = texelFetch(cells0, c, 0);
  int size = clamp(int(floor(log2(max(grow, 1.)) + .6)), 0, 5);     // the sharpest font for this size on screen
  vec3 world = print(cell.rgb, glyphInk(size, cell.a, fract(at)));

  /* Up close the frame keeps its fine characters instead of turning into blocks. */
  float scale = unit * magnify;
  if (magnify > 1.02) {
    vec2 centre = (floor(px / cellPx) + .5) * cellPx / dpr;
    Energy e = energise(glassesSheet, lensAt + turn * (centre - lensNow) / scale, time, 1.);
    float light = max(e.light, e.spark * .9);
    float glyph = light > .85 ? 34. : light > .7 ? 51. : light > .55 ? 56. : light > .4 ? 73. : light > .2 ? 27. : 14.;
    vec3 band = mix(e.colour, vec3(.8, 1., .95), e.spark) * (.25 + .85 * light);
    vec3 inked = INK + band * ((.10 + .12 * light) * light * 1.8 + glyphInk(0, glyph / 255., fract(px / cellPx)) * 1.15);
    float blend = smoothstep(1.02, 1.12, magnify);
    world = mix(world, world * (1. - .95 * smoothstep(.15, .6, e.glow)) + PLASMA * e.glow * .22, blend);
    world = mix(world, inked, clamp(smoothstep(.2, .6, e.body) + e.spark, 0., 1.) * blend);
  }

  /* The glass: a light mint tint, its own reflections and a shaded rim, all fading as we pass through. */
  vec2 on = lensAt + offset / scale;
  float edge = lensDistance(on), soft = 1.2 / scale, open = smoothstep(soft, -soft, edge) * clearing;
  float fade = 1. - smoothstep(4., 20., magnify), shade = exp(edge / 4.) * .45 * fade;
  float streak = smoothstep(.30, .85, readGlasses(glassesSheet, on).x) * .34 * fade, tint = .10 * fade;
  vec4 glass = vec4(vec3(.24, 1., .82) * tint + vec3(.85, 1., .95) * streak, clamp(tint + streak + shade, 0., 1.));
  vec4 beyond = texelFetch(pageCells, ivec2(px / cellPx), 0);
  vec3 through = print(beyond.rgb, glyphInk(0, beyond.a, fract(px / cellPx)));
  outColour = vec4(mix(world, through * (1. - glass.a) + glass.rgb, open), 1.);
}`;

const reveal = `${head}
out vec4 outColour;                             // see-through where the real page has taken over
uniform vec2 view, origin, opening;             // the headline: its middle and half its size
uniform float progress;
${characters}
${hash}
void main() {
  vec2 px = vec2(gl_FragCoord.x, viewHeightPx - gl_FragCoord.y);
  ivec2 c = ivec2(px / cellPx);
  vec4 cell = texelFetch(cells0, c, 0);
  float near = texelFetch(detail, c, 0).r, far = length(max(abs(px / dpr - origin) - opening, 0.)) / length(view);
  float aside = smoothstep(0., .16, far), middle = length((px / dpr - origin) / max(opening, vec2(1.)));
  float turnsAt = mix(.10 * min(middle, 1.4), .14 + .36 * (1. - near) + .34 * far, aside) + .12 * hash2(floor(vec2(c) / 2.)), reach = progress * 1.12;
  float shell = exp(-pow((reach - turnsAt - .02) / .045, 2.)), real = smoothstep(turnsAt, turnsAt + .12, reach);
  vec3 colour = mix(cell.rgb, vec3(.45, 1., .85) * max(cell.r, max(cell.g, cell.b)), shell * .6) * (1. + shell * .9);
  outColour = vec4(print(colour, glyphInk(0, cell.a, fract(px / cellPx))), 1.) * (1. - real);
}`;

return { fullscreen, scene, glyphs, mosaic, page, dive, reveal };
})();
