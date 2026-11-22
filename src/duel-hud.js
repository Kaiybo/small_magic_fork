// What a duel shows you over the world: the two lives, what is ready, what was said, and what tells you a spell has
// landed. It is drawn in the game's own hand: the title's serif, parchment and gold on deep indigo, thin gold rims.
//
// Three things say a spell has landed, each where it will be seen whatever else is on the screen:
//   the mark    strokes that flash round the middle of the view, wherever the other wizard is and wherever you look:
//               wider and longer for a heavier hit, gold for the one that wins the round, and held, pale and small,
//               for as long as your frost is on them;
//   the number  what it took, written over everything at the place it landed: it lands with a pop, stays long enough
//               to be read, and drifts up and away. Hits that come close together are added into one number, so frost
//               is one number counting up and not a spray of ones. What is taken from you is written by your own life;
//   the life    the part just lost stays pale a moment before it drains away, so the size of a hit is read from the bar.
// Nothing here runs on its own clock: it is moved on by the duel's (`update(dt, ...)`), so it can be stepped by hand.
import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
// (eased: fast then settling; and one that goes past and comes back, for a thing landing)
const out3 = (t) => 1 - (1 - t) ** 3;
const back = (t) => { const c = 2.2; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };

// how each kind of harm is written: top, middle and foot of its colour, and the glow round it
const INK = {
  fire: ['#fffef2', '#ffeaa6', '#ffb53c', 'rgba(255,170,60,.6)'],
  blast: ['#fffaf0', '#ffd492', '#ff7d3d', 'rgba(255,110,40,.65)'],
  frost: ['#ffffff', '#c6edff', '#6fc8ff', 'rgba(120,200,255,.55)'],
  spark: ['#ffffff', '#dfe6ff', '#9aa8ff', 'rgba(150,160,255,.6)'],
  slain: ['#ffffff', '#ffe9a6', '#ffb62e', 'rgba(255,200,90,.75)'],
  taken: ['#ffe1d8', '#ff7a66', '#d92b2b', 'rgba(255,60,50,.5)'],
  word: ['#ffffff', '#d7ecff', '#9fc9ee', 'rgba(140,190,255,.45)'],
};

const CSS = `
  #duel { position: fixed; inset: 0; z-index: 4; pointer-events: none; overflow: hidden; color: #f6ead0; font: 600 15px/1.2 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif; text-shadow: 0 1px 4px rgba(6,4,16,.8); --u: clamp(0.8px, 0.115vh, 1.6px); }
  #duel .life { position: absolute; top: calc(var(--u) * 8); width: min(42vw, calc(var(--u) * 640)); aspect-ratio: 606 / 100; font-size: calc(min(42vw, var(--u) * 640) / 34); }
  #duel .life.you { left: calc(var(--u) * 14); --hi: #fff3c2; --core: #ffc33d; --mid: #f58a14; --deep: #c24a08; --dark: #6f2203; --hot: #ffd76a; --side: #ffb53c; }
  #duel .life.foe { right: calc(var(--u) * 14); --hi: #ffe4f6; --core: #ff8ad8; --mid: #ea44b4; --deep: #a71d86; --dark: #570c50; --hot: #ffb0ea; --side: #ff7fd2; }
  #duel .life .body { position: absolute; inset: 0; filter: drop-shadow(0 calc(var(--u) * 3) calc(var(--u) * 6) rgba(6,4,16,.7)); }
  #duel .life.foe .body { transform: scaleX(-1); }
  #duel .life svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  /* the life itself: under the frame, cut to the frame's shape */
  #duel .life .bar { position: absolute; left: 15.18%; top: 34%; width: 80.53%; height: 32%; clip-path: polygon(0 0, 95.08% 0, 100% 50%, 95.08% 100%, 0 100%); }
  #duel .life .bar > * { position: absolute; top: 0; bottom: 0; left: 0; }
  #duel .life .bed { right: 0; background: repeating-linear-gradient(115deg, rgba(255,255,255,.04) 0 1.5px, rgba(255,255,255,0) 1.5px 8px), linear-gradient(#05030c, #1b1235 62%, #140d29); box-shadow: inset 0 calc(var(--u) * 4) calc(var(--u) * 6) rgba(0,0,0,.85), inset 0 calc(var(--u) * -2) calc(var(--u) * 3) rgba(120,90,200,.18); }
  /* (what was just lost: struck white, it burns down through red as it goes) */
  #duel .life .lost { background: linear-gradient(#ffb9a3, #f1382c 45%, #9c1016 85%, #5a070d); }
  #duel .life .left { background: linear-gradient(var(--hi) 0%, var(--core) 20%, var(--mid) 50%, var(--deep) 80%, var(--dark) 100%); overflow: hidden; }
  #duel .life .left > * { position: absolute; }
  /* (energy going through it toward its end, slowly and faintly: it is felt more than seen; a hard light along its top; a darker foot) */
  #duel .life .flow { top: 0; bottom: 0; left: 0; width: calc(var(--u) * 2000); background-image: var(--flow); background-size: calc(var(--u) * 512) 100%; background-repeat: repeat-x; mix-blend-mode: overlay; opacity: .34; animation: duel-flow 22s linear infinite; }
  #duel .life .flow.b { background-image: var(--streak); mix-blend-mode: normal; opacity: .22; animation-duration: 13s; }
  @keyframes duel-flow { from { background-position-x: 0; } to { background-position-x: calc(var(--u) * 512); } }
  #duel .life .gloss { top: 10%; height: 24%; left: 0; right: 0; background: linear-gradient(rgba(255,255,255,.7), rgba(255,255,255,.08)); }
  #duel .life .foot { bottom: 0; height: 30%; left: 0; right: 0; background: linear-gradient(rgba(0,0,0,0), rgba(20,4,0,.45)); }
  #duel .life .edge { width: calc(var(--u) * 2.4); margin-left: calc(var(--u) * -2.4); background: #fff; box-shadow: 0 0 calc(var(--u) * 9) calc(var(--u) * 4) var(--hot), 0 0 calc(var(--u) * 3) calc(var(--u) * 1) #fff; }
  #duel .life .shine { background: #fff; opacity: 0; }
  /* the frame */
  #duel .life .dark { fill: none; stroke: #0b0716; stroke-linejoin: round; }
  #duel .life .gold { fill: none; stroke-linejoin: miter; }
  #duel .life .key { fill: none; stroke: #170e28; stroke-width: 1.3; }
  #duel .life .lit { fill: none; stroke: #fffbe6; stroke-width: 1.1; stroke-linecap: round; opacity: .95; }
  #duel .life .shade { fill: none; stroke: #6a4612; stroke-width: 1.3; stroke-linecap: round; opacity: .95; }
  #duel .life .leaf { stroke: #0b0716; stroke-width: .9; stroke-linejoin: round; }
  #duel .life .bezel { stroke: #0b0716; stroke-width: 1; stroke-linejoin: round; }
  #duel .life .jewel { fill: #45d6ff; filter: drop-shadow(0 0 2.5px #58d8ff); }
  #duel .life .facet { fill: #fff; opacity: .5; }
  #duel .life .gem { fill: #241a40; transition: fill .3s; }
  #duel .life .gem.won { fill: var(--side); filter: drop-shadow(0 0 3px var(--side)) drop-shadow(0 0 7px var(--side)); }
  #duel .life .gem + .facet { opacity: .16; } #duel .life .gem.won + .facet { opacity: .6; }
  #duel .life .sidering { fill: none; stroke: var(--side); stroke-width: 2.2; }
  #duel .life .name, #duel .life .hp { position: absolute; line-height: 1; text-transform: uppercase; color: #fff3cf; text-shadow: 0 calc(var(--u) * 1.5) 0 rgba(11,7,22,.9), 0 0 calc(var(--u) * 6) rgba(11,7,22,.9); }
  #duel .life .name { left: 17.2%; top: 4%; font-size: 1em; letter-spacing: .16em; }
  #duel .life .hp { right: 8.6%; top: -3%; font-size: 1.32em; font-weight: 700; letter-spacing: .03em; font-variant-numeric: lining-nums tabular-nums; }
  #duel .life.foe .name { left: auto; right: 17.2%; } #duel .life.foe .hp { right: auto; left: 8.6%; }
  /* (little left: the frame burns red, in and out, and what is left beats with it) */
  @keyframes duel-low { 0%, 100% { filter: drop-shadow(0 0 calc(var(--u) * 3) rgba(255,50,40,.6)) drop-shadow(0 calc(var(--u) * 3) calc(var(--u) * 6) rgba(6,4,16,.7)); } 50% { filter: drop-shadow(0 0 calc(var(--u) * 13) rgba(255,60,40,1)) drop-shadow(0 calc(var(--u) * 3) calc(var(--u) * 6) rgba(6,4,16,.7)); } }
  @keyframes duel-beat { 0%, 100% { filter: brightness(1); } 50% { filter: brightness(1.45) saturate(1.2); } }
  #duel .life.low .body { animation: duel-low .85s ease-in-out infinite; }
  #duel .life.low .left { animation: duel-beat .85s ease-in-out infinite; }
  #duel .life.low .hp { color: #ff9585; }
  #duel .round { position: absolute; top: calc(var(--u) * 8); left: 50%; width: calc(var(--u) * 74); margin-left: calc(var(--u) * -37); text-align: center; color: #f1d9a4; }
  #duel .round svg { display: block; width: 100%; height: auto; filter: drop-shadow(0 calc(var(--u) * 2) calc(var(--u) * 5) rgba(6,4,16,.65)); }
  #duel .round b { position: absolute; left: 0; right: 0; top: calc(var(--u) * 24); font-size: calc(var(--u) * 26); line-height: 1; font-weight: 700; letter-spacing: .04em; }
  #duel .round small { display: block; margin-top: calc(var(--u) * 3); font-size: calc(var(--u) * 10.5); letter-spacing: .26em; text-transform: uppercase; opacity: .85; }
  #duel .round em { display: block; margin-top: calc(var(--u) * 5); margin-left: -100%; margin-right: -100%; font-style: normal; font-size: calc(var(--u) * 12.5); letter-spacing: .2em; text-transform: uppercase; color: #fff3cf; white-space: nowrap; }
  #duel .said { position: absolute; top: 27%; left: 0; right: 0; text-align: center; font-size: clamp(28px, 5.4vh, 64px); letter-spacing: .2em; text-transform: uppercase; color: #f1d9a4; opacity: 0; transition: opacity .25s; text-shadow: 0 2px 14px rgba(6,4,16,.85); }
  #duel .said.on { opacity: 1; }
  #duel .aim { position: absolute; left: 50%; top: 50%; width: 0; height: 0; }
  #duel .aim .dot { position: absolute; left: -3px; top: -3px; width: 6px; height: 6px; border-radius: 50%; background: #fff6dc; box-shadow: 0 0 0 1.5px rgba(17,12,34,.6); }
  #duel .aim svg { position: absolute; left: -48px; top: -48px; width: 96px; height: 96px; overflow: visible; opacity: 0; filter: drop-shadow(0 0 3px rgba(17,12,34,.9)); }
  #duel .aim path { fill: var(--c, #fff6dc); stroke: rgba(17,12,34,.85); stroke-width: .7; }
  #duel .aim circle { fill: none; stroke: var(--c, #fff6dc); stroke-width: 1.4; opacity: 0; }
  #duel .ready { position: absolute; bottom: calc(var(--u) * 22); left: 50%; transform: translateX(-50%); display: flex; gap: calc(var(--u) * 10); }
  #duel .ready div { position: relative; min-width: calc(var(--u) * 84); padding: calc(var(--u) * 8) calc(var(--u) * 11); border-radius: calc(var(--u) * 9); background: rgba(17,12,34,.74); text-align: center; overflow: hidden; box-shadow: inset 0 0 0 1px rgba(241,217,164,.5); font-size: calc(var(--u) * 15); letter-spacing: .06em; }
  #duel .ready div.wait { opacity: .5; }
  #duel .ready i { position: absolute; left: 0; bottom: 0; height: calc(var(--u) * 3); background: #f1d9a4; width: 100%; }
  #duel .ready small { display: block; font-weight: 400; opacity: .72; font-size: calc(var(--u) * 11); margin-top: calc(var(--u) * 2); letter-spacing: .03em; }
  #duel .struck { position: absolute; inset: 0; box-shadow: inset 0 0 140px 30px rgba(255,40,30,.75); opacity: 0; }
  #duel .chill { position: absolute; inset: 0; box-shadow: inset 0 0 160px 40px rgba(150,215,255,.8); opacity: 0; transition: opacity .2s; }
  #duel .num { position: absolute; left: 0; top: 0; white-space: nowrap; font: 700 32px/1 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif; font-variant-numeric: lining-nums; letter-spacing: .01em; text-shadow: none; will-change: transform, opacity; opacity: 0;
    filter: drop-shadow(0 .07em 0 rgba(17,12,34,.85)) drop-shadow(0 0 .3em var(--g)); }
  #duel .num .edge { position: absolute; left: 0; top: 0; color: #130d26; -webkit-text-stroke: .2em #130d26; }
  #duel .num .face { position: relative; background: linear-gradient(var(--a) 12%, var(--b) 55%, var(--c) 92%); -webkit-background-clip: text; background-clip: text; color: transparent; }
  #duel .ring { position: absolute; left: 0; top: 0; width: 0; height: 0; opacity: 0; }
  #duel .ring::before { content: ''; position: absolute; left: -40px; top: -40px; width: 80px; height: 80px; border-radius: 50%; box-shadow: inset 0 0 0 2px var(--c), 0 0 12px var(--g); }
  body.shot #duel { display: none; }`;

export function createDuelHud({ rules, camera }) {
  const hud = document.createElement('div');
  hud.id = 'duel';
  const chip = (k, name, key) => `<div data-k="${k}">${name}<small>${key}</small><i></i></div>`;
  // A life: a bar in a frame of bevelled gold that comes to a point with a jewel set at it, leaves of gold where it
  // leaves the medallion and where it narrows, a medallion with the wizard's portrait at its outer end, three jewels
  // under it for rounds won, the name over it and what is left beside. (Drawn for the left of the screen; the other's
  // is turned over.) The life itself is not drawn here but under this, in the page, cut to the same shape: 488 long from 92.
  const BAR = 'M92 34 H556 L580 50 L556 66 H92 Z';
  const lifeOf = (who, name) => {
    const g = `duel-gold-${who}`;
    const jewel = (cx, cy, r, cls) => `<path class="bezel" fill="url(#${g})" d="M${cx - r} ${cy} L${cx} ${cy - r} L${cx + r} ${cy} L${cx} ${cy + r} Z"/><path class="${cls}" d="M${cx - r * 0.6} ${cy} L${cx} ${cy - r * 0.6} L${cx + r * 0.6} ${cy} L${cx} ${cy + r * 0.6} Z"/><path class="facet" d="M${cx - r * 0.6} ${cy} L${cx} ${cy - r * 0.6} L${cx + r * 0.6} ${cy} Z"/>`;
    return `<div class="life ${who}"><div class="body">
    <div class="bar"><i class="bed"></i><i class="lost"></i><i class="left"><i class="flow"></i><i class="flow b"></i><i class="gloss"></i><i class="foot"></i></i><i class="edge"></i><i class="shine"></i></div>
    <svg viewBox="0 0 606 100">
      <defs>
        <linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff8dc"/><stop offset=".3" stop-color="#f3d58c"/><stop offset=".62" stop-color="#c99a45"/><stop offset="1" stop-color="#7d5a22"/></linearGradient>
        <radialGradient id="duel-dim-${who}"><stop offset=".6" stop-color="#0a0614" stop-opacity="0"/><stop offset="1" stop-color="#0a0614" stop-opacity=".62"/></radialGradient>
        <clipPath id="duel-face-${who}"><circle cx="50" cy="50" r="37"/></clipPath>
      </defs>
      <path class="dark" stroke-width="10" d="${BAR}"/>
      <path class="gold" stroke="url(#${g})" stroke-width="5.6" d="${BAR}"/>
      <path class="key" d="M92 37.6 H554.4 L573.2 50 L554.4 62.4 H92"/>
      <path class="lit" d="M96 31.7 H557 L584 49.4"/><path class="shade" d="M96 68.3 H557 L584 50.6"/>
      <path class="leaf" fill="url(#${g})" d="M98 69 c6 15 28 19 46 8 c-16 3 -27 -1 -33 -8 Z"/><path class="leaf" fill="url(#${g})" d="M122 69 c8 9 22 10 34 4 c-11 1 -19 -1 -24 -4 Z"/>
      <path class="leaf" fill="url(#${g})" d="M98 31 c3 -6 12 -8 20 -4 c-7 0 -11 1 -14 4 Z"/><path class="leaf" fill="url(#${g})" d="M552 31 c-3 -6 -12 -8 -20 -4 c7 0 11 1 14 4 Z"/>
      ${jewel(592, 50, 12, 'jewel')}
      ${[0, 1, 2].map((k) => jewel(538 - k * 27, 84, 10, 'gem')).join('')}
      <circle cx="50" cy="50" r="48" fill="#0b0716"/>
      <image href="people/portrait.webp" x="13" y="13" width="74" height="74" clip-path="url(#duel-face-${who})" preserveAspectRatio="xMidYMid slice"/>
      <circle cx="50" cy="50" r="37" fill="url(#duel-dim-${who})"/>
      <circle class="sidering" cx="50" cy="50" r="38.3"/><circle class="key" cx="50" cy="50" r="40.4"/>
      <circle class="gold" stroke="url(#${g})" stroke-width="6" cx="50" cy="50" r="44"/>
      <path class="lit" d="M11.6 30 A 43.2 43.2 0 0 1 70 11.7"/><path class="shade" d="M88.4 70 A 43.2 43.2 0 0 1 30 88.3"/>
      ${[0, 90, 180, 270].map((d) => `<g transform="rotate(${d} 50 50)">${jewel(50, 5.5, 7, 'jewel')}</g>`).join('')}
    </svg></div><div class="name">${name}</div><div class="hp"></div></div>`;
  };
  const tick = (a) => `<path transform="rotate(${a} 48 48)" d="M48 36 L50 28 L48 21 L46 28 Z"/>`;
  hud.innerHTML = `<style>${CSS}</style>
  <div class="chill"></div><div class="struck"></div>
  ${lifeOf('you', 'You')}${lifeOf('foe', 'Rival')}
  <div class="round"><svg viewBox="0 0 80 80"><defs><linearGradient id="duel-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff8dc"/><stop offset=".3" stop-color="#f3d58c"/><stop offset=".62" stop-color="#c99a45"/><stop offset="1" stop-color="#7d5a22"/></linearGradient></defs><circle cx="40" cy="40" r="35" fill="rgba(17,12,34,.86)"/><circle cx="40" cy="40" r="35" fill="none" stroke="url(#duel-gold)" stroke-width="2.6"/><circle cx="40" cy="40" r="30" fill="none" stroke="#fff3cf" stroke-width=".9" opacity=".75"/>${[0, 90, 180, 270].map((a) => `<path transform="rotate(${a} 40 40)" d="M40 1 l4 4 l-4 4 l-4 -4 Z" fill="url(#duel-gold)" stroke="#130d26" stroke-width=".7"/>`).join('')}</svg><b></b><small>Round</small><em></em></div>
  <div class="said"></div>
  <div class="aim"><svg viewBox="0 0 96 96">${[45, 135, 225, 315].map(tick).join('')}<circle cx="48" cy="48" r="20"/></svg><div class="dot"></div></div>
  <div class="ready">${chip('bolt', 'Fire', 'Left button')}${chip('ward', 'Ward', 'Right button')}${chip('wall', 'Wall', 'F')}${chip('blast', 'Blast', 'Q or wheel')}${chip('frost', 'Frost', 'Hold E')}${chip('dash', 'Dash', 'Shift')}</div>`;
  document.body.appendChild(hud);
  const q = (s) => hud.querySelector(s);
  const el = { name: q('.foe .name'), round: q('.round b'), rules: q('.round em'), boltKey: q('.ready [data-k="bolt"] small'), said: q('.said'), struck: q('.struck'), chill: q('.chill'), mark: q('.aim svg'), markRing: q('.aim circle'), ready: Object.fromEntries([...hud.querySelectorAll('.ready div')].map((d) => [d.dataset.k, d])) };
  const every = { bolt: rules.fire.every, dash: rules.dash.every, ward: rules.ward.every, wall: rules.wall.every, blast: rules.blast.every, frost: rules.frost.every };

  // --- the lives: what is left, and over it for a moment what was just lost ---
  // (energy for the lives to have going through them: streaks of light and dark, drawn once, that join end to end)
  {
    const c = document.createElement('canvas'), W = 512, H = 48; c.width = W; c.height = H;
    const x2 = c.getContext('2d'), im = x2.createImageData(W, H);
    let sd = 11; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const grid = (nx, ny) => { const g = Array.from({ length: nx * ny }, rnd); return (u, v) => { const x = u * nx, y = v * ny, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), at = (a, b) => g[(((b % ny) + ny) % ny) * nx + (((a % nx) + nx) % nx)]; return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy; }; };
    // (few across and many up and down: long streaks, as of something that flows)
    const a = grid(4, 6), b = grid(9, 13), d = grid(21, 22);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / H, n = a(u + b(u, v) * 0.06, v) * 0.5 + b(u, v + a(u, v) * 0.2) * 0.32 + d(u, v) * 0.18, k = (y * W + x) * 4, t = clamp((n - 0.5) * 4.4 + 0.5, 0, 1);
      im.data[k] = im.data[k + 1] = im.data[k + 2] = 255 * t; im.data[k + 3] = 255;
    }
    x2.putImageData(im, 0, 0);
    hud.style.setProperty('--flow', `url(${c.toDataURL()})`);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / H, n = b(u * 1.0 + a(u, v) * 0.1, v * 0.7 + 0.3) * 0.6 + d(u, v * 0.5) * 0.4, k = (y * W + x) * 4;
      im.data[k] = 255; im.data[k + 1] = 250; im.data[k + 2] = 225; im.data[k + 3] = 255 * clamp((n - 0.56) * 4.2, 0, 1) * (0.35 + 0.65 * Math.sin(Math.PI * v));
    }
    x2.putImageData(im, 0, 0);
    hud.style.setProperty('--streak', `url(${c.toDataURL()})`);
  }
  const lives = Object.fromEntries(['you', 'foe'].map((who) => [who, { root: q(`.life.${who}`), left: q(`.${who} .left`), lost: q(`.${who} .lost`), shine: q(`.${who} .shine`), edge: q(`.${who} .edge`), hp: q(`.${who} .hp`), gems: [...hud.querySelectorAll(`.${who} .gem`)], anchor: q(`.${who} svg`), was: rules.health, shown: rules.health, hold: 0, flash: 0, said: -1, won: -1 }]));
  function life(who, hp, won, dt) {
    const L = lives[who];
    if (hp < L.was - 1e-3) { L.hold = 0.42; L.flash = 1; } else if (hp > L.was) { L.shown = hp; L.hold = 0; }
    L.was = hp;
    L.hold -= dt;
    // (what was lost waits, then burns down quickly at first and gently at the end)
    if (L.hold <= 0) L.shown = Math.max(hp, L.shown - Math.max(18, (L.shown - hp) * 5) * dt);
    L.flash = Math.max(0, L.flash - dt * 5);
    const long = (v) => `${(100 * clamp(v / rules.health, 0, 1)).toFixed(2)}%`;
    L.left.style.width = long(hp); L.lost.style.width = long(L.shown); L.shine.style.width = long(L.shown);
    L.shine.style.opacity = (0.95 * L.flash).toFixed(3);
    // (a bright line with a glow at the end of what is left)
    L.edge.style.left = long(hp); L.edge.style.opacity = hp > 0.5 && hp < rules.health - 0.5 ? 1 : 0;
    const n = Math.max(0, Math.ceil(hp - 1e-6));
    if (n !== L.said) { L.said = n; L.hp.textContent = n; L.root.classList.toggle('low', n > 0 && n <= rules.health * 0.25); }
    if (won !== L.won) { L.won = won; L.gems.forEach((g, k) => g.classList.toggle('won', k < won)); }
  }

  // --- the mark round the middle of the view ---
  const mark = { t: 9, lasts: 0.25, power: 0, kind: 'fire', held: 0, now: 0 };
  function drawMark(dt, biting) {
    mark.t += dt; mark.now += dt;
    mark.held += ((biting ? 1 : 0) - mark.held) * Math.min(1, dt * 12);
    const p = mark.t / mark.lasts, on = p < 1 ? 1 - p ** 2.2 : 0, slain = mark.kind === 'slain';
    // (it lands wide and closes to its place; a heavier hit lands wider and bigger)
    const size = p < 1 ? (0.86 + 0.5 * mark.power) * (1 + (0.55 + 0.4 * mark.power) * (1 - out3(Math.min(1, p * 3.2)))) : 0.7;
    const still = mark.held * (0.42 + 0.1 * Math.sin(mark.now * 11));
    const show = Math.max(on, still), ink = INK[on > still ? mark.kind : 'frost'];
    el.mark.style.opacity = show.toFixed(3);
    el.mark.style.transform = `scale(${(on > still ? size : 0.72).toFixed(3)}) rotate(${on > still && slain ? 45 * out3(Math.min(1, p * 2)) : 0}deg)`;
    el.mark.style.setProperty('--c', mark.power > 0.6 || slain ? ink[1] : ink[0]);
    // (the winning hit, and a heavy one, throw a ring out as well)
    const ringOn = p < 1 && (slain || mark.power > 0.6);
    el.markRing.style.opacity = ringOn ? (0.9 * (1 - p)).toFixed(3) : 0;
    el.markRing.setAttribute('r', (16 + (slain ? 26 : 14) * out3(Math.min(1, p))).toFixed(1));
  }

  // --- the numbers ---
  const pool = Array.from({ length: 14 }, () => { const e = document.createElement('span'); e.className = 'num'; e.innerHTML = '<span class="edge"></span><span class="face"></span>'; hud.appendChild(e); return { e, edge: e.firstChild, face: e.lastChild, on: false }; });
  const rings = Array.from({ length: 4 }, () => { const e = document.createElement('div'); e.className = 'ring'; hud.appendChild(e); return { e, t: 9 }; });
  const at2 = new THREE.Vector3();
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 * 2 - 1; };
  /** Where a place in the world is on the screen (px), kept inside it; what is behind you is put at the nearer edge. */
  function onScreen(p, out) {
    at2.copy(p).project(camera);
    let x = at2.x, y = at2.y;
    if (at2.z > 1) { x = -x; y = -1; x = x >= 0 ? 1 : -1; }
    out.x = clamp((x * 0.5 + 0.5) * innerWidth, 46, innerWidth - 46); out.y = clamp((-y * 0.5 + 0.5) * innerHeight, 70, innerHeight - 130);
    return out;
  }
  function write(n, text, ink, px) {
    n.edge.textContent = text; n.face.textContent = text;
    n.e.style.setProperty('--a', ink[0]); n.e.style.setProperty('--b', ink[1]); n.e.style.setProperty('--c', ink[2]); n.e.style.setProperty('--g', ink[3]);
    n.e.style.fontSize = `${px.toFixed(1)}px`;
  }
  const sizeOf = (amount, big) => clamp(21 + amount * 0.62, 22, 52) * (big ? 1.22 : 1) * clamp(innerHeight / 900, 0.72, 1.5);
  function number({ who, amount, kind, at, slain }) {
    const taken = who === 'you', ink = INK[slain ? 'slain' : taken ? 'taken' : kind];
    // (added to one already there for the same wizard, if that one is young enough: it is struck again, and stays)
    let n = pool.find((m) => m.on && m.who === who && m.word === undefined && m.age < (m.kind === 'frost' && kind === 'frost' ? 9 : 0.55) && m.kind === kind && m.gone === 0);
    if (n) {
      const was = Math.round(n.value); n.value += amount;
      if (Math.round(n.value) !== was || slain) { n.bump = kind === 'frost' ? 0.45 : 1; n.struck = 0; }
      n.hold = kind === 'frost' ? 0.5 : 0.34; n.slain ||= slain;
      if (!taken) n.at.copy(at);
    } else {
      n = pool.find((m) => !m.on) ?? pool.reduce((a, b) => (a.age > b.age ? a : b));
      Object.assign(n, { on: true, who, kind, value: amount, age: 0, struck: 0, bump: 1, hold: kind === 'frost' ? 0.5 : 0.34, gone: 0, slain, word: undefined, at: (n.at ?? new THREE.Vector3()).copy(at), dx: rnd() * 26, lean: rnd() * 5, sx: 0, sy: 0 });
      n.at.x += rnd() * 0.2; n.at.y += 0.55 + rnd() * 0.12; n.at.z += rnd() * 0.2;
    }
    write(n, `${taken ? '−' : ''}${Math.max(1, Math.round(n.value))}`, INK[n.slain ? 'slain' : taken ? 'taken' : kind], sizeOf(n.value, n.slain));
    if ((n.slain || amount >= 30) && !taken) { const r = rings.reduce((a, b) => (a.t > b.t ? a : b)); r.t = 0; r.n = n; r.e.style.setProperty('--c', ink[1]); r.e.style.setProperty('--g', ink[3]); }
  }
  function word(text, at) {
    const n = pool.find((m) => !m.on) ?? pool.reduce((a, b) => (a.age > b.age ? a : b));
    Object.assign(n, { on: true, who: 'foe', kind: 'word', word: text, value: 0, age: 0, struck: 0, bump: 0.7, hold: 0.3, gone: 0, slain: false, at: (n.at ?? new THREE.Vector3()).copy(at), dx: rnd() * 14, lean: 0, sx: 0, sy: 0 });
    n.at.y += 0.6;
    write(n, text, INK.word, 20 * clamp(innerHeight / 900, 0.72, 1.5));
  }
  const spot = { x: 0, y: 0 };
  function drawNumbers(dt) {
    for (const n of pool) {
      if (!n.on) continue;
      n.age += dt; n.struck += dt; n.hold -= dt;
      if (n.hold <= 0) n.gone += dt;
      const lasts = 0.62;
      if (n.gone >= lasts) { n.on = false; n.e.style.opacity = 0; continue; }
      // (where it is: over the place it landed, or by your own life for what you took)
      if (n.who === 'you' && n.word === undefined) { const r = lives.you.anchor.getBoundingClientRect(); spot.x = r.left + r.width * (92 + 488 * clamp(lives.you.was / rules.health, 0.1, 1)) / 606 + 8; spot.y = r.top + r.height * 1.3; } else onScreen(n.at, spot);
      // (it lands with a pop that goes past its size and comes back; struck again, a smaller one)
      const pop = n.struck < 0.2 ? 1 + n.bump * 0.34 * (1 - n.struck / 0.2) * (n.age < 0.2 ? 1 : 0.8) : 1, arrive = n.age < 0.14 ? back(n.age / 0.14) : 1;
      const g = n.gone / lasts, rise = 62 * out3(g) * clamp(innerHeight / 900, 0.72, 1.5);
      n.e.style.opacity = (n.age < 0.05 ? n.age / 0.05 : 1 - Math.max(0, (g - 0.35) / 0.65) ** 1.4).toFixed(3);
      n.e.style.transform = `translate(${(spot.x + n.dx * (0.35 + 0.65 * out3(g))).toFixed(1)}px, ${(spot.y - 8 - rise).toFixed(1)}px) translate(-50%, -50%) rotate(${(n.lean * (1 - g * 0.5)).toFixed(2)}deg) scale(${(Math.max(0.01, arrive) * pop * (1 - 0.12 * g)).toFixed(3)})`;
      n.sx = spot.x; n.sy = spot.y - 8;
    }
    for (const r of rings) {
      if (r.t > 0.4) { r.e.style.opacity = 0; continue; }
      r.t += dt;
      const p = Math.min(1, r.t / 0.4);
      r.e.style.opacity = (0.95 * (1 - p) ** 1.5).toFixed(3);
      r.e.style.transform = `translate(${r.n.sx.toFixed(1)}px, ${r.n.sy.toFixed(1)}px) scale(${(0.35 + 1.5 * out3(p)).toFixed(3)})`;
    }
  }

  return {
    el: hud, pool, mark, lives,
    /** A spell has taken so much from a wizard. kind: fire, blast or frost; at: where on them; mine: it was yours;
     *  quiet: it wears them down without a blow (frost); slain: it ended them. */
    harm({ who, amount, kind, at, mine, quiet, slain }) {
      number({ who, amount, kind, at, slain });
      if (!mine || who === 'you') return;
      if (slain) Object.assign(mark, { t: 0, lasts: 0.5, power: 1, kind: 'slain' });
      else if (!quiet) Object.assign(mark, { t: 0, lasts: 0.2 + 0.2 * clamp(amount / 40, 0, 1), power: clamp(amount / 40, 0, 1), kind });
    },
    /** A word over a place: what happened there that took nothing (a ward stopping it). */
    word,
    update(dt, { you, foe, game, mind, biting }) {
      life('you', you.hp, game.won.you, dt); life('foe', foe.hp, game.won.foe, dt);
      el.name.textContent = game.rival ?? (mind.asleep ? 'Rival · still (T)' : mind.calm ? 'Rival · calm (T)' : 'Rival');
      el.round.textContent = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][game.round - 1] ?? game.round;
      // (which rules are being tried, and what the left button does by them)
      if (el.rules.textContent !== game.rules) { el.rules.textContent = game.rules; el.boltKey.textContent = rules.spark.on ? 'Tap: lightning' : 'Left button'; }
      const said = game.phase === 'ready' ? `Round ${game.round}` : game.phase === 'over' ? (foe.dead ? 'Round won' : 'Round lost') : game.phase === 'done' ? (game.won.you > game.won.foe ? 'You win' : 'You lose') : '';
      if (said) el.said.textContent = said;
      el.said.classList.toggle('on', Boolean(said));
      el.struck.style.opacity = game.hurt * 0.8; el.chill.style.opacity = you.chilled > 0 ? 0.7 : 0;
      for (const [k, d] of Object.entries(el.ready)) {
        // (dashes: how many are left, and the next one coming back)
        if (k === 'dash') { d.classList.toggle('wait', you.dashes === 0); d.querySelector('small').textContent = rules.dash.charges > 1 ? `Shift · ${you.dashes}` : 'Shift'; d.lastElementChild.style.width = you.dashes >= rules.dash.charges ? '100%' : `${100 * (1 - Math.min(1, you.wait.dash / rules.dash.every))}%`; continue; }
        const left = you.wait[k]; d.classList.toggle('wait', left > 0); d.lastElementChild.style.width = `${100 * (1 - Math.min(1, left / (k === 'bolt' && rules.spark.on ? rules.spark.every : every[k])))}%`;
      }
      drawMark(dt, biting);
      drawNumbers(dt);
    },
  };
}
