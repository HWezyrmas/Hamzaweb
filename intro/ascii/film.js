/* Hamza Sein: the home page intro.
   One timeline, four moments:
     build   he forms from giant characters down to the finest as a glowing light moves back through the scene;
             the console types into the same characters and dissolves back into them
     settle  he comes to rest
     dive    the camera goes through his glasses into the hero, still in characters
     reveal  the characters turn into the real page, opening around the headline as it animates in
   The hero behind him is the page itself, read live, so the last frame lines up with it exactly.
   index.html decides when it plays (once per visit, never with reduced motion) and calls HamzaIntro.play. */
self.HamzaIntro = (() => {
'use strict';

/* Under seven seconds in all, with the headline starting at REVEAL_AT. hold is the hero, full screen, still in characters. */
const SECONDS = { build: 3.4, settle: .25, dive: 1.7, hold: .10, reveal: 1.25 };
const DIVE_AT = SECONDS.build + SECONDS.settle, REVEAL_AT = DIVE_AT + SECONDS.dive + SECONDS.hold, END = REVEAL_AT + SECONDS.reveal;
const BUILD_FULL = SECONDS.build / 1.12;        // when the build reads 100%; the rest is afterglow
const FPS = 24;                                 // film cadence; each picture is held until the next one is due
const SIZES = 6, CHARACTERS = 95;
const SUIT = 'HAMZA SEIN * DARK DECO * THE TOMORROW HEADLINE * SPECTRE MESH * SHOULD I WATCH IT? * HOPETAILS * VIBE CHECK * UGAMING * GEFORCE NOW * CIRCASSIA * 0 -> 1 * PUSH ONLY THAT * ';

/* What the console says: when each line starts typing, and when it starts to dissolve. */
const CONSOLE = [
  { text: 'HAMZA SEIN', types: .12, goes: 2.92, mint: true },
  { text: '> ESTABLISHING CONNECTION...', types: .30, goes: 1.55 },
  { text: '> ROUTING THROUGH THE NETWORK...', types: .78, goes: 2.00 },
  { text: '> RETRIEVING PRODUCT HISTORY...', types: 1.26, goes: 2.42 },
  { text: '> ASSEMBLING THE PAGE...', types: 1.74, goes: 2.76 },
  { text: '> CONNECTION ESTABLISHED.', types: 2.24, goes: 3.00, mint: true },
];
const TYPING = .30, DISSOLVE = .24;             // seconds to type a line, and for one letter to dissolve
const CONSOLE_TOP = 1, CONSOLE_ROWS = CONSOLE.length + 1;      // in rows of the grid; one row is empty, under his name

/* The hero's layers, far to near: selector, nearness (0 to 1), strength. */
const LAYERS = [
  ['.h-plate img', 0, 1], ['.hd-tun', .10, .5], ['.hd-pa', .20, .55], ['.hd-pb', .20, .4], ['.hd-pc', .22, .5],
  ['.hd-rib', .26, .8], ['.hd-tow', .42, 1], ['.hd-dish', .54, 1], ['.hd-hill', .62, 1],
  ['.h-near-l img', .86, 1], ['.h-near-r img', .95, 1],
];

/* Portrait measurements, in its own 900x985 pixels. */
const PORTRAIT = { w: 900, h: 985, centre: .47, tilt: .085 };
const LENS = { x: 490, y: 381 };                // the middle of the right lens, where the camera goes through

const $ = id => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;

const root = document.documentElement, film = $('intro'), canvas = $('introCanvas'), hero = $('hero'), headline = $('hTitle');

/* ------------------------------------------------------------------ WebGL helpers */

const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'high-performance' });

function makeProgram(fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, INTRO_SHADERS.fullscreen], [gl.FRAGMENT_SHADER, INTRO_SHADERS[fragment]]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(`${fragment}: ${gl.getShaderInfoLog(shader)}`);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const { name, type } = gl.getActiveUniform(program, i);
    uniforms[name] = { at: gl.getUniformLocation(program, name), type };
  }
  return { program, uniforms };
}

function makeTexture(filter = gl.NEAREST, whenSmaller = filter) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, whenSmaller);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

/* Upload an image, a canvas, or raw bytes ({ w, h, data, channels }). */
function upload(texture, source) {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  if (!source.data) return gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  const [store, format] = source.channels === 1 ? [gl.R8, gl.RED] : [gl.RGBA8, gl.RGBA];
  gl.texImage2D(gl.TEXTURE_2D, 0, store, source.w, source.h, 0, format, gl.UNSIGNED_BYTE, source.data);
}

function makeTarget() {
  return { frame: gl.createFramebuffer(), textures: [makeTexture(), makeTexture()], w: 0, h: 0 };
}

function resizeTarget(target, w, h) {
  Object.assign(target, { w, h });
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
  target.textures.forEach((texture, i) => {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0);
  });
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
}

/* Run one program over a target, or over the screen when target is null. */
function run({ program, uniforms }, target, textures, values) {
  gl.useProgram(program);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.frame : null);
  gl.viewport(0, 0, target ? target.w : canvas.width, target ? target.h : canvas.height);
  Object.entries(textures).forEach(([name, texture], unit) => {
    if (!uniforms[name]) return;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(uniforms[name].at, unit);
  });
  gl.activeTexture(gl.TEXTURE0);
  for (const [name, value] of Object.entries(values)) {
    if (!uniforms[name]) continue;
    const list = [].concat(value);
    gl[`uniform${list.length}f`](uniforms[name].at, ...list);
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/* ------------------------------------------------------------------ characters */

/* Draw the 95 printable characters at one exact pixel size, and measure how much ink
   each has in a 2x3 grid, which is what the glyph program matches against. */
function makeFont(w, h) {
  const sheet = document.createElement('canvas');
  sheet.width = w * 16;
  sheet.height = h * 6;
  const ctx = sheet.getContext('2d', { willReadFrequently: true });
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = `700 ${h * .92}px ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace`;
  const squeeze = Math.min(1.12, w / ctx.measureText('M').width);
  for (let i = 0; i < CHARACTERS; i++) {
    const x = i % 16 * w, y = (i >> 4) * h;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(x + w / 2, y + h * .76);
    ctx.scale(squeeze, 1);
    ctx.fillText(String.fromCharCode(32 + i), 0, 0);
    ctx.restore();
  }
  const rgba = ctx.getImageData(0, 0, sheet.width, sheet.height).data;
  const ink = new Uint8Array(sheet.width * sheet.height);
  for (let i = 0; i < ink.length; i++) ink[i] = rgba[i * 4];

  const step = Math.max(1, w >> 4), coverage = new Float32Array(CHARACTERS * 6);
  for (let i = 0; i < coverage.length; i++) {
    const glyph = i / 6 | 0, part = i % 6;
    const x0 = glyph % 16 * w + (part % 2 * w / 2 | 0), y0 = (glyph >> 4) * h + ((part >> 1) * h / 3 | 0);
    let sum = 0, count = 0;
    for (let y = y0; y < y0 + (h / 3 | 0); y += step) for (let x = x0; x < x0 + Math.ceil(w / 2); x += step) { sum += ink[y * sheet.width + x]; count++; }
    coverage[i] = sum / count;
  }
  const most = coverage.reduce((a, b) => Math.max(a, b)), shapes = new Uint8Array(CHARACTERS * 2 * 4);
  coverage.forEach((v, i) => { const glyph = i / 6 | 0, part = i % 6; shapes[((part / 3 | 0) * CHARACTERS + glyph) * 4 + part % 3] = Math.min(255, v / most * 285); });
  return { ink: { w: sheet.width, h: sheet.height, data: ink, channels: 1 }, shapes: { w: CHARACTERS, h: 2, data: shapes, channels: 4 } };
}

/* ------------------------------------------------------------------ the page behind him */

/* Paint the hero's layers as they stand on the page right now: once in colour, once as nearness. */
function makeHeroReader() {
  const surface = () => document.createElement('canvas').getContext('2d', { alpha: false });
  const colour = surface(), nearness = surface();
  const layers = LAYERS.map(([selector, near, strength]) => ({ el: document.querySelector(`.hero ${selector}`), near, strength })).filter(l => l.el);

  const silhouette = ({ el, near }) => {
    const ctx = document.createElement('canvas').getContext('2d'), c = ctx.canvas;
    c.width = Math.max(1, el.naturalWidth / 3 | 0);
    c.height = Math.max(1, el.naturalHeight / 3 | 0);
    ctx.drawImage(el, 0, 0, c.width, c.height);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = `rgb(${Array(3).fill(Math.round(near * 255))})`;
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  };

  return {
    ready: () => Promise.all(layers.map(({ el }) => el.decode ? el.decode().catch(() => {}) : 0)),
    read(w, h) {
      for (const [ctx, scale, paper] of [[colour, 1, '#06031a'], [nearness, .5, '#000']]) {
        const c = ctx.canvas, cw = Math.round(w * scale), ch = Math.round(h * scale);
        if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.globalAlpha = 1;
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, w, h);
      }
      for (const layer of layers) {
        const { el, near, strength } = layer, box = el.getBoundingClientRect(), isCanvas = el.tagName === 'CANVAS';
        if (!box.width || !(isCanvas || el.naturalWidth)) continue;
        colour.globalAlpha = strength;
        colour.globalCompositeOperation = isCanvas ? 'screen' : 'source-over';
        if (near === 0) {                       // the sky covers its box, like object-fit: cover
          const k = Math.max(box.width / el.naturalWidth, box.height / el.naturalHeight), iw = el.naturalWidth * k, ih = el.naturalHeight * k;
          colour.drawImage(el, box.x + (box.width - iw) / 2, box.y + (box.height - ih) * (w <= 760 ? .7 : .4), iw, ih);
          continue;
        }
        colour.drawImage(el, box.x, box.y, box.width, box.height);
        if (isCanvas) continue;
        layer.silhouette ||= silhouette(layer);
        nearness.globalAlpha = near < .3 ? strength * .7 : 1;
        nearness.drawImage(layer.silhouette, box.x, box.y, box.width, box.height);
      }
      colour.globalCompositeOperation = 'source-over';
      return { colour: colour.canvas, nearness: nearness.canvas };
    },
  };
}

/* ------------------------------------------------------------------ the console */

/* The console as a grid of characters laid over the portrait's own grid. Four bytes a cell:
   character + 1, light, how mint it is, how much it covers the portrait behind it. */
function writeConsole(time, across, down) {
  const data = new Uint8Array(across * down * 4), left = 2;
  const chance = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const garble = seed => 33 + Math.floor(chance(seed + Math.floor(time * FPS) * 3.7) * 93);
  const put = (column, row, code, light, mint, cover) => {
    if (column < across && row < down) data.set([code - 31, light * 255, mint * 255, cover * 255], (row * across + column) * 4);
  };
  CONSOLE.forEach(({ text, types, goes, mint }, n) => {
    const row = CONSOLE_TOP + n + (n ? 1 : 0), typed = (time - types) / TYPING * text.length;
    if (typed <= 0) return;
    if (typed < text.length) put(left + Math.floor(typed), row, 95, 1, 1, 1);              // the cursor
    for (let i = 0; i < Math.min(text.length, typed); i++) {
      const seed = n * 57 + i, gone = clamp((time - goes - chance(seed) * .30) / DISSOLVE), code = text.charCodeAt(i);
      if (gone >= 1) continue;
      const settled = typed - i > 1.5 && gone === 0;
      put(left + i, row, settled || code === 32 ? code : garble(seed), (1 - gone) * .95, mint || (n && !i) ? 1 : Math.max(.15, gone), 1 - gone);
    }
  });
  return { w: across, h: down, data, channels: 4 };
}

/* ------------------------------------------------------------------ the film */

function makeFilm() {
  const programs = Object.fromEntries(['scene', 'glyphs', 'mosaic', 'page', 'dive', 'reveal'].map(name => [name, makeProgram(name)]));
  const sizes = Array.from({ length: SIZES }, () => ({ scene: makeTarget(), glyphs: makeTarget(), font: makeTexture(), shapes: makeTexture() }));
  const portrait = makeTexture(gl.LINEAR), glassesSheet = makeTexture(gl.LINEAR), hero = makeTexture(gl.LINEAR, gl.LINEAR_MIPMAP_LINEAR), heroDepth = makeTexture(gl.LINEAR), words = makeTexture(), consoleCells = makeTexture();
  const beyond = { scene: makeTarget(), glyphs: makeTarget() };     // the hero alone, in the finest characters
  const reader = makeHeroReader();
  let view;

  gl.bindVertexArray(gl.createVertexArray());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  upload(words, { w: SUIT.length, h: 1, data: Uint8Array.from(SUIT, c => c.charCodeAt(0) - 32), channels: 1 });

  async function load() {
    const image = src => { const i = new Image(); i.src = src; return i.decode().then(() => i); };
    const [face, glasses] = await Promise.all([image(INTRO_PORTRAIT), image(INTRO_GLASSES), reader.ready()]);
    upload(portrait, face);
    upload(glassesSheet, glasses);
  }

  function layout() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 3);
    if (view && view.w === w && view.h === h && view.dpr === dpr) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const cw = Math.max(4, Math.round((w < 900 ? 2 : 2.5) * dpr)), ch = Math.round(cw * 1.72);
    const tall = Math.min(h * .84, w * 1.72);
    view = { w, h, dpr, cellPx: [cw, ch], tall, wide: tall * PORTRAIT.w / PORTRAIT.h, consoleSize: cw / dpr < 3 ? 2 : 1, left: w / 2, top: h - tall };
    sizes.forEach((size, i) => {
      const fw = cw << i, fh = ch << i, font = makeFont(fw, fh), across = Math.ceil(canvas.width / fw), down = Math.ceil(canvas.height / fh);
      size.cell = [fw / dpr, fh / dpr];
      upload(size.font, font.ink);
      upload(size.shapes, font.shapes);
      resizeTarget(size.scene, across * 2, down * 3);
      resizeTarget(size.glyphs, across, down);
      if (i === 0) { resizeTarget(beyond.scene, across * 2, down * 3); resizeTarget(beyond.glyphs, across, down); }
    });
    const meter = $('introMeter').style, [cellW, cellH] = sizes[view.consoleSize].cell;      // the bar sits right under the console
    meter.top = `${Math.round((CONSOLE_TOP + CONSOLE_ROWS + .6) * cellH)}px`;
    meter.left = `${2 * cellW}px`;
    meter.width = w < 900 ? '' : `${24 * cellW}px`;      // on wide screens it stays clear of him
    meter.right = w < 900 ? '16px' : 'auto';
  }

  function readPage() {
    const picture = reader.read(view.w, view.h);
    upload(heroDepth, picture.nearness);
    upload(hero, picture.colour);
    gl.generateMipmap(gl.TEXTURE_2D);           // so the hero stays clean when it is small behind the glasses
  }

  /* Portrait and hero as characters. While he builds, all six sizes are needed; after that, only the finest. */
  function characters(time) {
    const build = time / BUILD_FULL, building = time < SECONDS.build, rest = 1 - ease(build / .98);
    readPage();
    const blink = 1 - Math.abs(time - SECONDS.build * .8) / .12;
    const shared = {
      time, build, building: +building,
      view: [view.w, view.h],
      fit: [view.tall, view.wide, view.left, view.top],
      power: building ? clamp((build - .02) / .20) : 1,
      look: building ? [-.45 * rest, -.12 * rest] : [0, 0],      // a slight turn only: he should look like himself throughout
      zoom: building ? 1 + .10 * rest : 1,
      blink: ease(blink),
      still: ease((time - SECONDS.build) / SECONDS.settle),
      scramble: clamp(1 - time * 5),
      wordCount: SUIT.length,
    };
    for (const size of building ? sizes : sizes.slice(0, 1)) {
      run(programs.scene, size.scene, { portrait, hero, heroDepth, glassesSheet }, { ...shared, cell: size.cell });
      run(programs.glyphs, size.glyphs, { colours: size.scene.textures[0], info: size.scene.textures[1], shapes: size.shapes, words }, shared);
    }
    return shared;
  }

  /* The hero alone as characters, with the page at any size and place. */
  function pageCharacters(time, { at, scale }) {
    readPage();
    const values = { time, view: [view.w, view.h], look: [0, 0], cell: sizes[0].cell, pageAt: at, pageScale: scale, wordCount: SUIT.length };
    run(programs.page, beyond.scene, { hero, heroDepth }, values);
    run(programs.glyphs, beyond.glyphs, { colours: beyond.scene.textures[0], info: beyond.scene.textures[1], shapes: sizes[0].shapes, words }, values);
  }

  /* What a printing program reads: characters at every size, their fonts, and one layer of detail. */
  const print = (detail, finest = sizes[0]) => ({
    ...Object.fromEntries(sizes.flatMap((size, i) => [[`cells${i}`, (i ? size : finest).glyphs.textures[0]], [`font${i}`, size.font]])),
    detail: detail.glyphs.textures[1],
  });
  const printing = () => ({ cellPx: view.cellPx, dpr: view.dpr, viewHeightPx: canvas.height });

  function drawPortrait(time) {
    const shared = characters(time), grid = sizes[view.consoleSize];
    upload(consoleCells, writeConsole(time, grid.glyphs.w, grid.glyphs.h));
    run(programs.mosaic, null, { ...print(sizes[2]), consoleCells }, { ...shared, ...printing(), consoleSize: view.consoleSize });
  }

  /* The camera's path. progress runs 0 to 1. */
  function drawDive(time, progress) {
    const { w, h, tall, wide } = view, unit = wide / PORTRAIT.w;
    const from = [view.left + (LENS.x / PORTRAIT.w - PORTRAIT.centre) * wide, view.top + LENS.y / PORTRAIT.h * tall];
    const go = clamp((progress - .05) / .92), centring = ease(go / .80);
    const easeBack = 1 - .028 * Math.sin(Math.PI * Math.min(1, progress / .24));
    const magnify = 34 ** (go ** 2.1) * easeBack;
    const now = [mix(from[0], w / 2, centring), mix(from[1], h / 2, centring)];
    pageCharacters(time, go >= .89 ? { at: [0, 0], scale: 1 } : pagePlace({ from, now, reach: unit * magnify, unit, go, centring }));
    run(programs.dive, null, { ...print(sizes[0]), glassesSheet, pageCells: beyond.glyphs.textures[0] }, {
      ...printing(), time, magnify, unit, lensFrom: from, lensNow: now, lensAt: [LENS.x, LENS.y], level: PORTRAIT.tilt * centring, clearing: ease(progress / .20),
    });
  }

  /* The hero turns real, opening first around its headline, which is animating in at the same time. */
  function drawReveal(time, progress) {
    const box = headline.getBoundingClientRect();
    pageCharacters(time, { at: [0, 0], scale: 1 });
    run(programs.reveal, null, print(beyond, beyond), { ...printing(), progress, view: [view.w, view.h], origin: [box.x + box.width / 2, box.y + box.height / 2], opening: [box.width / 2, box.height / 2] });
  }

  /* Where the hero is, seen through the glasses. It starts small, so a whole scene fits in them, and is
     full size on arrival. It never gets smaller than the glass needs, so its edges cannot show. */
  function pagePlace({ from, now, reach, unit, go, centring }) {
    const { w, h } = view;
    const anchor = [w / 2, h * (w < 760 ? .40 : .46)], bridge = [from[0] - 79 * unit, from[1]];
    const at = [0, 1].map(i => mix(bridge[i] + now[i] - from[i], anchor[i], centring));
    const left = Math.max(0, now[0] - 222 * reach), right = Math.min(w, now[0] + 70 * reach);
    const top = Math.max(0, now[1] - 52 * reach), bottom = Math.min(h, now[1] + 52 * reach);
    const needed = Math.max((at[0] - left) / anchor[0], (right - at[0]) / (w - anchor[0]), (at[1] - top) / anchor[1], (bottom - at[1]) / (h - anchor[1]));
    const scale = Math.max(Math.min(1, needed * 1.01), .18 + .82 * ease(go / .89) ** 1.25);
    return { at: [at[0] - anchor[0] * scale, at[1] - anchor[1] * scale], scale };
  }

  return { load, layout, drawPortrait, drawDive, drawReveal };
}

/* ------------------------------------------------------------------ playing it */

const LOAD_LIMIT = 4500, PLAY_LIMIT = 11000;     // ms: past these the visitor goes straight to the page
let movie = null, time = 0, last = 0, frame = 0, picture = -1, guard = 0, revealed = false, over = false, on = {};

/* The real page starts to show: the hero may begin its headline. */
function reveal() {
  if (revealed) return;
  revealed = true;
  on.reveal?.();
}

/* The film is over, or was skipped, or could not run. Safe to call at any time, more than once. */
function finish() {
  if (over) return;
  over = true;
  cancelAnimationFrame(frame);
  clearTimeout(guard);
  reveal();
  film.classList.add('gone');
  root.classList.remove('intro-playing', 'intro-diving');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();      // hand the graphics memory back to the page
  on.end?.();
}

/* Draw the film at a given second. */
function show(t) {
  const percent = Math.floor(clamp(t / BUILD_FULL) * 100);
  root.classList.toggle('intro-diving', t >= SECONDS.build);
  $('introPercent').textContent = `${percent}%`;
  $('introBar').style.transform = `scaleX(${clamp(t / BUILD_FULL)})`;
  const progress = (t - REVEAL_AT) / SECONDS.reveal;
  if (t < DIVE_AT) movie.drawPortrait(t);
  else if (progress < 0) movie.drawDive(t, Math.min(1, (t - DIVE_AT) / SECONDS.dive));
  else movie.drawReveal(t, progress);
  if (progress >= 0) reveal();                  // the headline starts together with the reveal
}

function step(now) {
  time += clamp((now - last) / 1000, 0, .05);   // a slow frame slows the film instead of skipping part of it
  last = now;
  if (time >= END) return finish();
  const due = Math.floor(time * FPS);
  if (due !== picture) {
    picture = due;
    try { show(due / FPS); } catch (error) { console.error(error); return finish(); }
  }
  frame = requestAnimationFrame(step);
}

async function play(events) {
  on = events;
  if (!gl) return finish();
  guard = setTimeout(finish, LOAD_LIMIT);
  try {
    const m = makeFilm();
    await m.load();
    if (over) return;
    clearTimeout(guard);
    guard = setTimeout(finish, PLAY_LIMIT);
    movie = m;
    hero.classList.add('hd-on');                // every layer in its place, so the film and the page line up
    root.classList.add('intro-playing');
    movie.layout();
    show(0);
    last = performance.now();
    frame = requestAnimationFrame(step);
  } catch (error) {                             // whatever goes wrong, the visitor still gets the page
    console.error(error);
    finish();
  }
}

canvas.addEventListener('webglcontextlost', finish);
addEventListener('resize', () => {
  if (!movie || over) return;
  movie.layout();
  movie.drawPortrait(Math.min(time, DIVE_AT));  // the dive flies through this last portrait
  picture = -1;
});

return { play, skip: finish };
})();
