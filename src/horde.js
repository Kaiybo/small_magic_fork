// The horde: skeletons that climb out of the meadow and come for whoever is playing, wave after wave, for as long as
// it is called (K). Every spell does to them what it would: fire bursts them and the burning grass burns them,
// frost freezes them into statues that shatter at a touch, wind blows them apart, roots hold them, the explosion,
// the singularity and the tornado take whole crowds, the Cleave cuts through them, stopped time stops them, and what
// is built and broken falls on them. What is built and still standing stops them: they beat at it until it gives.
//
// They are drawn the meadow's way (druid.js, figureMaterial), each of a handful of shapes for all of them at once
// (instanced): a bone, a skull, a ribcage, a pelvis, a blade. When one is struck down it comes apart: every piece of
// it is thrown, rolls, lies a while and sinks into the grass.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { figureMaterial } from './druid.js';

const MOST = 64, PIECES = 1400;
const BONE = new THREE.Color('#e4d9be'), BLADE = new THREE.Color('#8b9098'), BURNT = new THREE.Color('#2a2420'), ICE = new THREE.Color('#bfe8ff'), FLASH = new THREE.Color('#fff2e6');
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------------------------------------------ their shapes
function shapes() {
  const rodDown = (len, r0, r1, knob0, knob1) => mergeGeometries([
    new THREE.CylinderGeometry(r0, r1, len, 6).translate(0, -len / 2, 0).toNonIndexed(),
    new THREE.SphereGeometry(knob0, 7, 5).toNonIndexed(),
    new THREE.SphereGeometry(knob1, 7, 5).translate(0, -len, 0).toNonIndexed(),
  ]);
  const skull = mergeGeometries([
    new THREE.SphereGeometry(0.105, 12, 9).scale(0.9, 1, 1.08).toNonIndexed(),
    new THREE.BoxGeometry(0.11, 0.05, 0.09).translate(0, -0.075, 0.04).toNonIndexed(),
  ]);
  const ribs = mergeGeometries([
    ...[0, 1, 2, 3].map((i) => new THREE.TorusGeometry(0.14 - i * 0.012, 0.014, 5, 14).rotateX(Math.PI / 2).scale(1, 1, 0.78).translate(0, 0.06 - i * 0.075, 0).toNonIndexed()),
    new THREE.BoxGeometry(0.035, 0.26, 0.02).translate(0, -0.05, 0.105).toNonIndexed(),
    new THREE.SphereGeometry(0.055, 7, 5).scale(2.6, 0.7, 1).translate(0, 0.1, -0.02).toNonIndexed(),
  ]);
  const pelvis = mergeGeometries([
    new THREE.TorusGeometry(0.1, 0.035, 6, 12).rotateX(Math.PI / 2).scale(1.15, 0.8, 0.8).toNonIndexed(),
    new THREE.SphereGeometry(0.05, 7, 5).scale(1, 0.7, 0.8).translate(0, 0.02, -0.07).toNonIndexed(),
  ]);
  const blade = mergeGeometries([
    new THREE.BoxGeometry(0.05, 0.72, 0.012).translate(0, 0.44, 0).toNonIndexed(),
    new THREE.BoxGeometry(0.17, 0.028, 0.035).translate(0, 0.07, 0).toNonIndexed(),
    new THREE.CylinderGeometry(0.018, 0.018, 0.13, 6).toNonIndexed(),
  ]);
  return { long: rodDown(0.45, 0.026, 0.021, 0.04, 0.036), arm: rodDown(0.29, 0.022, 0.018, 0.032, 0.03), skull, ribs, pelvis, blade, eye: new THREE.SphereGeometry(0.02, 6, 5) };
}

export function createHorde({ air, world, scene, fx, fire, ruin, blast, hole, twister, walker, sound, camera }) {
  const geo = shapes(), mat = figureMaterial(air, '#ffffff', { rim: 0.55 });
  const meshes = {};
  for (const [k, g] of Object.entries(geo)) {
    const eye = k === 'eye';
    const m = new THREE.InstancedMesh(g, eye ? new THREE.MeshBasicMaterial({ color: '#ff6a2a', toneMapped: false }) : mat, eye ? MOST * 2 : k === 'long' || k === 'arm' ? MOST * 5 + PIECES : MOST + PIECES / 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (!eye) { m.setColorAt(0, BONE); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    m.count = 0; m.frustumCulled = false; m.castShadow = !eye; m.receiveShadow = !eye;
    scene.add(m);
    meshes[k] = m;
  }

  // ---------------------------------------------------------------------------------------------------- the rig
  // One frame of bones, posed for each of them in turn: where each of its shapes is then is written to that shape's mesh.
  const node = (parent, at) => { const g = new THREE.Object3D(); g.position.set(...at); parent?.add(g); return g; };
  const rig = node(null, [0, 0, 0]);
  const R = { pelvis: node(rig, [0, 0.95, 0]) };
  R.chest = node(R.pelvis, [0, 0.45, 0]);
  R.head = node(R.chest, [0, 0.17, 0.02]);
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'r' : 'l';
    R[`${n}Shoulder`] = node(R.chest, [s * 0.19, -0.02, 0]);
    R[`${n}Elbow`] = node(R[`${n}Shoulder`], [0, -0.29, 0]);
    R[`${n}Hand`] = node(R[`${n}Elbow`], [0, -0.28, 0]);
    R[`${n}Hip`] = node(R.pelvis, [s * 0.095, -0.03, 0]);
    R[`${n}Knee`] = node(R[`${n}Hip`], [0, -0.45, 0]);
  }
  const part = (n, kind, at = [0, 0, 0], rot = [0, 0, 0]) => ({ n: R[n], kind, local: new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(1, 1, 1)) });
  const PARTS = [
    part('pelvis', 'pelvis'), part('chest', 'long'), part('chest', 'ribs', [0, -0.08, 0]), part('head', 'skull', [0, 0.09, 0.01]),
    part('rShoulder', 'arm'), part('rElbow', 'arm'), part('lShoulder', 'arm'), part('lElbow', 'arm'),
    part('rHip', 'long'), part('rKnee', 'long'), part('lHip', 'long'), part('lKnee', 'long'),
    part('rHand', 'blade', [0, 0, 0], [Math.PI / 2, 0, 0]),
  ];
  const EYES = [part('head', 'eye', [-0.038, 0.095, 0.095]), part('head', 'eye', [0.038, 0.095, 0.095])];

  // ---------------------------------------------------------------------------------------------------- state
  const bones = [], pieces = [];
  const state = { on: false, wave: 0, toSpawn: 0, spawnT: 0, nextWave: 0, slain: 0, health: 100, hurtT: 9, down: 0, said: '', sayT: 0, best: 0 };
  let heardT = 0, blastWas = 'idle';
  const m4 = new THREE.Matrix4(), p3 = V(), q4 = new THREE.Quaternion(), s3 = V(), col = new THREE.Color(), tmp = V();
  const rnd = (v) => (Math.random() - 0.5) * 2 * v;

  // ---------------------------------------------------------------------------------------------------- what is shown
  const hud = document.createElement('div');
  hud.id = 'horde'; hud.hidden = true;
  hud.innerHTML = '<div class="tally"><b class="wave"></b><span class="left"></span><span class="slain"></span></div><div class="life"><i></i></div><div class="said"></div><div class="hurt"></div>';
  document.body.appendChild(hud);
  const style = document.createElement('style');
  style.textContent = `
    #horde { position: fixed; inset: 0; pointer-events: none; font: 600 15px/1.2 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif; color: #f6ead0; letter-spacing: 0.08em; }
    body.shot #horde, body.menued #horde, body.titled #horde, #title:not(.gone):not([hidden]) ~ #horde { visibility: hidden; }
    #horde .tally { position: absolute; right: 3vh; top: 2.8vh; display: flex; flex-direction: column; align-items: flex-end; gap: 0.5vh; text-shadow: 0 0.2vh 0.6vh rgba(6, 4, 16, 0.8); }
    #horde .wave { font-size: 2.6vh; letter-spacing: 0.3em; text-transform: uppercase; color: #ffd9a8; }
    #horde .left, #horde .slain { font-size: 1.7vh; opacity: 0.85; }
    #horde .life { position: absolute; left: 50%; bottom: 4.5vh; width: min(36vh, 60vw); height: 1.1vh; margin-left: calc(min(36vh, 60vw) / -2); border-radius: 1vh; background: rgba(17, 12, 34, 0.6); box-shadow: 0 0 0 1px rgba(241, 217, 164, 0.55); overflow: hidden; }
    #horde .life i { display: block; height: 100%; width: 100%; background: linear-gradient(90deg, #4fd06a, #9ff08a); transform-origin: left; transition: transform 0.2s; }
    #horde .life.low i { background: linear-gradient(90deg, #d0453a, #ff8a5a); }
    #horde .said { position: absolute; left: 0; right: 0; top: 30vh; text-align: center; font-size: 4.2vh; letter-spacing: 0.35em; text-transform: uppercase; color: #ffe3b8; text-shadow: 0 0 2vh rgba(255, 120, 40, 0.55), 0 0.3vh 0.8vh rgba(6, 4, 16, 0.9); opacity: 0; transition: opacity 0.5s; }
    #horde .said.on { opacity: 1; }
    #horde .hurt { position: absolute; inset: 0; box-shadow: inset 0 0 18vh rgba(190, 20, 10, 0.85); opacity: 0; transition: opacity 0.15s; }
  `;
  document.head.appendChild(style);
  const $ = (s) => hud.querySelector(s);
  const say = (text, long = 2.6) => { state.said = text; state.sayT = long; $('.said').textContent = text; $('.said').classList.add('on'); };

  // ---------------------------------------------------------------------------------------------------- coming and going
  function spawn() {
    const f = walker.feet;
    for (let tries = 0; tries < 12; tries++) {
      const a = Math.random() * Math.PI * 2, d = 20 + Math.random() * 14;
      let x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d;
      const hx = x - world.home[0], hz = z - world.home[1], hd = Math.hypot(hx, hz), edge = world.edge - 2;
      if (hd > edge) { x = world.home[0] + (hx / hd) * edge; z = world.home[1] + (hz / hd) * edge; }
      if (Math.hypot(x - f.x, z - f.z) < 12 && tries < 11) continue;
      if (world.ground(x, z) < world.water - 0.1 && tries < 11) continue;
      const brute = state.wave >= 2 && Math.random() < Math.min(0.3, 0.06 * state.wave);
      bones.push({ x, z, y: world.ground(x, z), yaw: Math.atan2(f.x - x, f.z - z), vx: 0, vz: 0, phase: Math.random() * 6, t: 0, rise: 0, hp: brute ? 3 : 1, brute, size: brute ? 1.28 : 0.92 + Math.random() * 0.14,
        speed: (brute ? 2.2 : 2.6 + Math.random() * 1.3) * (1 + Math.min(0.5, state.wave * 0.04)), swing: -1, wait: Math.random(), frost: 0, frozen: 0, burn: 0, root: 0, flash: 0, wallT: 0, twitch: Math.random() * 10, pushX: 0, pushZ: 0, lift: 0 });
      // (the ground opens where it climbs out)
      for (let i = 0; i < 12; i++) fx.spawn({ kind: 4, x: x + rnd(0.4), y: bones[bones.length - 1].y + 0.1, z: z + rnd(0.4), vx: rnd(1.6), vy: 1.5 + 2.5 * Math.random(), vz: rnd(1.6), life: 0.8 + 0.6 * Math.random(), size: [0.05, 0.08], colour: [0.32, 0.22, 0.13], grav: -7, drag: 0.8, spin: rnd(8) });
      for (let i = 0; i < 4; i++) fx.spawn({ kind: 2, x: x + rnd(0.5), y: bones[bones.length - 1].y + 0.3, z: z + rnd(0.5), vx: rnd(0.4), vy: 0.6 + Math.random() * 0.6, vz: rnd(0.4), life: 1.6 + Math.random(), size: [0.5, 1.4], colour: [0.45, 0.36, 0.26], alpha: 0.35, drag: 0.8 });
      return true;
    }
    return false;
  }

  /** Where each of its shapes is, as it is posed now (into `out`: [kind, matrix] pairs). */
  function poseOf(b, out = null) {
    const t = b.t, walk = b.frozen > 0 ? 0 : 1, sw = Math.sin(b.phase), cw = Math.cos(b.phase);
    const up = b.rise < 1 ? (1 - b.rise) : 0;
    rig.position.set(b.x, b.y - up * 1.75 * b.size + Math.abs(cw) * 0.04 * walk + b.lift, b.z);
    rig.rotation.set(0, b.yaw, 0);
    rig.scale.setScalar(b.size);
    const twitch = Math.sin(b.twitch * 7.3) * Math.sin(b.twitch * 3.1) * 0.12;
    const go = b.frozen > 0 ? 0 : Math.min(1, Math.hypot(b.vx, b.vz) / 2);
    R.pelvis.rotation.set(0, sw * 0.15 * go, 0);
    R.chest.rotation.set(0.22 + 0.1 * go, -sw * 0.12 * go, twitch * 0.4);
    R.head.rotation.set(-0.15 + twitch * 0.5, twitch, 0);
    R.rHip.rotation.set(-sw * 0.6 * go, 0, -0.05); R.lHip.rotation.set(sw * 0.6 * go, 0, 0.05);
    R.rKnee.rotation.set(Math.max(0, cw) * 0.8 * go + 0.1, 0, 0); R.lKnee.rotation.set(Math.max(0, -cw) * 0.8 * go + 0.1, 0, 0);
    // arms: reaching up out of the ground as it rises; the blade arm swung up and brought down as it strikes; else swinging as it walks
    let rs = -0.35 + sw * 0.3 * go, re = -0.5;
    if (b.swing >= 0) { const u = b.swing; rs = u < 0.55 ? THREE.MathUtils.lerp(-0.5, -2.7, u / 0.55) : u < 0.7 ? THREE.MathUtils.lerp(-2.7, -0.4, (u - 0.55) / 0.15) : -0.4; re = u < 0.55 ? -0.9 : -0.2; }
    R.rShoulder.rotation.set(up > 0 ? -2.8 : rs, 0, -0.15); R.rElbow.rotation.set(re, 0, 0);
    R.lShoulder.rotation.set(up > 0 ? -2.6 + sw * 0.3 : -0.6 - sw * 0.3 * go - 0.5 * (b.swing >= 0 ? 1 : 0), 0, 0.2); R.lElbow.rotation.set(-0.7, 0, 0);
    rig.updateMatrixWorld(true);
    if (!out) return null;
    out.length = 0;
    for (const P of PARTS) out.push([P.kind, new THREE.Matrix4().multiplyMatrices(P.n.matrixWorld, P.local)]);
    return out;
  }

  const kindColour = (b, kind, out) => {
    out.copy(kind === 'blade' ? BLADE : BONE);
    if (b.burn > 0) out.lerp(BURNT, Math.min(0.85, b.burn * 0.6));
    if (b.frost > 0) out.lerp(ICE, Math.min(1, b.frost) * 0.85);
    if (b.flash > 0) out.lerp(FLASH, Math.min(1, b.flash * 4));
    return out;
  };

  /** It comes apart: each of its pieces thrown, as `push` (m/s, x y z) says, and scattered by `scatter`. How: 'burst', 'shatter', 'cut', 'crumble'. */
  function die(b, { push = [0, 0, 0], scatter = 2.5, how = 'burst', spin = 10 } = {}) {
    if (b.dead) return;
    b.dead = true;
    state.slain++;
    const list = poseOf(b, []), frozen = b.frost >= 1 || how === 'shatter';
    for (const [kind, m] of list) {
      if (pieces.length >= PIECES) pieces.shift();
      const p = V(), q = new THREE.Quaternion(), s = V();
      m.decompose(p, q, s);
      // (a cut: what is above it is thrown along; what is below it falls where it stood)
      const low = how === 'cut' && p.y < b.y + 0.95 * b.size, k = how === 'crumble' || low ? 0.15 : 1;
      pieces.push({ kind, p, q, s, v: V(push[0] * k + rnd(scatter * k), push[1] * k + Math.random() * scatter * k + (how === 'crumble' ? 0 : 1.5), push[2] * k + rnd(scatter * k)), w: V(rnd(spin * k), rnd(spin * k), rnd(spin * k)), life: 0, rest: 0,
        colour: kindColour(b, kind, new THREE.Color()), frozen });
    }
    // dust and splinters of bone; or ice
    for (let i = 0; i < (frozen ? 26 : 14); i++) fx.spawn({ kind: 4, x: b.x + rnd(0.3), y: b.y + 0.6 + Math.random() * 1.1, z: b.z + rnd(0.3), vx: push[0] * 0.4 + rnd(3), vy: 1 + 3 * Math.random(), vz: push[2] * 0.4 + rnd(3), life: 0.7 + 0.7 * Math.random(), size: [0.03, 0.06], colour: frozen ? [0.8, 0.94, 1] : [0.9, 0.86, 0.74], grav: -8, drag: 0.6, spin: rnd(10) });
    fx.spawn({ kind: 2, x: b.x, y: b.y + 0.9, z: b.z, vx: 0, vy: 0.5, vz: 0, life: 1.4, size: [0.8, 1.8], colour: frozen ? [0.85, 0.95, 1] : [0.75, 0.7, 0.6], alpha: 0.3, drag: 0.8 });
    if (heardT <= 0) { sound?.cue('hit', { hard: frozen ? 0.6 : 0.3 }); heardT = 0.08; }
  }

  /** It takes so much harm; and is pushed. A frozen one shatters at anything. */
  function hurt(b, amount, push, how = 'burst') {
    if (b.dead) return;
    if (b.frozen > 0 && amount > 0) { die(b, { push, how: 'shatter', scatter: 4 }); return; }
    b.hp -= amount; b.flash = 0.25;
    if (b.hp <= 0) die(b, { push, how, scatter: how === 'crumble' ? 0.5 : 3 });
    else { b.pushX += push[0] * 0.5; b.pushZ += push[2] * 0.5; }
  }

  // ---------------------------------------------------------------------------------------------------- what spells do to them
  const api = {
    get on() { return state.on; },
    get alive() { return bones.length; },
    get slain() { return state.slain; },
    get wave() { return state.wave; },
    get health() { return state.health; },
    bones, pieces, state,
    /** The horde is called, or sent back. */
    toggle(v = !state.on) {
      state.on = v;
      hud.hidden = !v;
      if (v) { state.wave = 0; state.toSpawn = 0; state.nextWave = 1.2; state.health = 100; state.slain = 0; say('The dead are rising', 2.4); }
      else { for (const b of bones) die(b, { how: 'crumble' }); state.slain = 0; }
    },
    /**
     * Something happens to whatever stands about (x, y, z): kind 'fire' (a burst: r, power), 'wind' (a gust going
     * dx, dz, w wide), 'raise' (the ground thrown up under a building's footing: hx, hz half its size).
     */
    harm(e) {
      for (const b of bones) {
        if (b.dead || b.rise < 0.3) continue;
        const dx = b.x - e.x, dz = b.z - e.z;
        if (e.kind === 'fire') {
          const d = Math.hypot(dx, dz, (b.y + 0.9 - e.y) * 0.6);
          if (d > e.r) continue;
          const f = 1 - d / e.r, l = Math.hypot(dx, dz) || 1;
          b.burn = Math.max(b.burn, 1);
          hurt(b, (1.2 + 2 * f) * e.power, [(dx / l) * (4 + 10 * f) * e.power, 3 + 6 * f, (dz / l) * (4 + 10 * f) * e.power]);
        } else if (e.kind === 'wind') {
          const along = dx * e.dx + dz * e.dz, across = Math.abs(dx * e.dz - dz * e.dx);
          if (along < -1.5 || along > 2.5 || across > e.w) continue;
          hurt(b, b.brute ? 0.7 : 1, [e.dx * 11, 4, e.dz * 11]);
          b.pushX += e.dx * 9; b.pushZ += e.dz * 9;
        } else if (e.kind === 'raise') {
          if (Math.abs(dx) > e.hx + 0.6 || Math.abs(dz) > e.hz + 0.6) continue;
          hurt(b, 9, [rnd(3), 11 + Math.random() * 5, rnd(3)]);
        }
      }
    },
    /** Whether a ball of radius r at p touches any of them (a bolt of fire bursts on them). */
    hits(p, r) {
      for (const b of bones) if (!b.dead && b.rise > 0.5 && Math.hypot(b.x - p.x, b.z - p.z) < r + 0.35 * b.size && p.y > b.y - 0.2 && p.y < b.y + 1.85 * b.size) return true;
      return false;
    },
    /** The Cleave: whatever its sheet passes through comes apart along it. */
    cut({ eye, n, e1, e2, theta, reach }) {
      for (const b of bones) {
        if (b.dead) continue;
        const lo = tmp.set(b.x - eye.x, b.y + 0.15 - eye.y, b.z - eye.z), d0 = lo.dot(n), d1 = d0 + n.y * 1.6 * b.size;
        if (Math.sign(d0) === Math.sign(d1) && Math.min(Math.abs(d0), Math.abs(d1)) > 0.3) continue;
        // (where along it the sheet crosses it, and whether that is within the stroke)
        const u = Math.abs(d1 - d0) > 1e-4 ? THREE.MathUtils.clamp(d0 / (d0 - d1), 0, 1) : 0.5, at = V(b.x, b.y + 0.15 + 1.6 * b.size * u, b.z).sub(eye);
        if (at.length() > reach) continue;
        const a = Math.atan2(at.dot(e2), at.dot(e1));
        if (theta >= 0 ? a < -0.08 || a > theta + 0.08 : a > 0.08 || a < theta - 0.08) continue;
        die(b, { push: [n.x * 3, 2, n.z * 3], how: 'cut', scatter: 1.2 });
      }
    },
    /** The meadow put back: the horde goes, and comes again if it is called. */
    reset() { for (const b of bones) die(b, { how: 'crumble' }); bones.length = 0; pieces.length = 0; if (state.on) { state.wave = 0; state.toSpawn = 0; state.nextWave = 2; state.health = 100; } },

    update(dt, realDt = dt, cast = null) {
      heardT -= realDt;
      if (state.sayT > 0 && (state.sayT -= realDt) <= 0) $('.said').classList.remove('on');
      if (state.on && dt > 0) waves(dt);
      if (dt > 0) { think(dt, cast); scatter(dt); }
      draw();
      if (state.on) {
        state.hurtT += realDt;
        $('.hurt').style.opacity = String(Math.max(0, 0.9 - state.hurtT * 2.2) + (state.health < 30 ? 0.25 + 0.1 * Math.sin(performance.now() / 200) : 0));
        $('.wave').textContent = `Wave ${Math.max(1, state.wave)}`;
        const left = bones.filter((b) => !b.dead).length + state.toSpawn;
        $('.left').textContent = `${left} risen`;
        $('.slain').textContent = `${state.slain} laid to rest`;
        $('.life i').style.transform = `scaleX(${Math.max(0, state.health) / 100})`;
        $('.life').classList.toggle('low', state.health < 30);
      }
    },
  };

  function waves(dt) {
    if (state.down > 0) {
      if ((state.down -= dt) <= 0) { state.health = 100; state.wave = Math.max(0, state.wave - 1); state.nextWave = 0.5; }
      return;
    }
    if (state.toSpawn > 0 && (state.spawnT -= dt) <= 0) {
      if (bones.length < MOST && spawn()) state.toSpawn--;
      state.spawnT = 0.18 + Math.random() * 0.2;
    }
    if (state.toSpawn === 0 && bones.length === 0) {
      if (state.nextWave <= 0) state.nextWave = 4;
      if ((state.nextWave -= dt) <= 0) {
        state.wave++; state.toSpawn = Math.min(80, 4 + state.wave * 4); state.nextWave = 0;
        state.best = Math.max(state.best, state.wave);
        say(`Wave ${state.wave}`, 2);
      }
    }
    // (out of breath: they have you; they fall back into the earth, and the wave is fought again)
    if (state.health <= 0) {
      for (const b of bones) die(b, { how: 'crumble' });
      state.toSpawn = 0; state.down = 4; say('Overwhelmed', 3.2);
      sound?.cue('fallen', {});
    }
    // (a little of it comes back while nothing strikes)
    if (state.hurtT > 3) state.health = Math.min(100, state.health + dt * 3);
  }

  // what moves them: toward whoever plays, apart from one another, round trunks and stones, stopped by what stands
  const f0 = { x: 0, y: 0, z: 0 };
  function think(dt, cast) {
    const f = walker.feet;
    // the great spells, each over a place
    const boom = blast.phase === 'boom' && blastWas !== 'boom';
    blastWas = blast.phase;
    const holeOn = hole.phase === 'open' || hole.phase === 'shut', twisting = twister.phase === 'live' || twister.phase === 'slam';
    for (const b of bones) {
      if (b.dead) continue;
      b.t += dt; b.twitch += dt;
      b.flash = Math.max(0, b.flash - dt);
      if (b.rise < 1) { b.rise = Math.min(1, b.rise + dt / 1.3); if (Math.random() < dt * 12) fx.spawn({ kind: 4, x: b.x + rnd(0.4), y: b.y + 0.05, z: b.z + rnd(0.4), vx: rnd(1), vy: 1 + Math.random() * 2, vz: rnd(1), life: 0.7, size: [0.04, 0.07], colour: [0.32, 0.22, 0.13], grav: -7, drag: 0.8 }); continue; }
      if (boom) {
        const c = blast.centre, dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz), R0 = 19;
        if (d < R0) { const k = 1 - d / R0, l = d || 1; die(b, { push: [(dx / l) * (8 + 22 * k), 6 + 14 * k, (dz / l) * (8 + 22 * k)], scatter: 5, spin: 18 }); continue; }
      }
      if (holeOn) {
        const c = hole.centre, dx = c.x - b.x, dz = c.z - b.z, d = Math.hypot(dx, dz), reach = Math.max(8, hole.reach * 1.6);
        if (d < reach) {
          const pull = (1 - d / reach) * 9 + 1.5;
          b.pushX += (dx / (d || 1)) * pull * dt * 4; b.pushZ += (dz / (d || 1)) * pull * dt * 4; b.lift += dt * (1 - d / reach) * 2.2;
          if (d < 2.2 || b.lift > 1.6) { die(b, { push: [-dz * 1.5 + dx * 0.6, 3 + b.lift * 3, dx * 1.5 + dz * 0.6], scatter: 2, spin: 20 }); continue; }
        }
      }
      if (twisting) {
        const c = twister.base, dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz);
        if (d < 6.5) { const l = d || 1; die(b, { push: [(-dz / l) * 14 + (dx / l) * 4, 12 + Math.random() * 10, (dx / l) * 14 + (dz / l) * 4], scatter: 3, spin: 22 }); continue; }
      }
      // frost poured on them: they whiten, and stop
      if (cast?.pour === 'frost' && cast.target && Math.hypot(b.x - cast.target.x, b.z - cast.target.z) < cast.spread + 0.5) {
        b.frost = Math.min(1, b.frost + dt * 1.6);
        if (b.frost >= 1 && b.frozen <= 0) { b.frozen = 7; b.burn = 0; for (let i = 0; i < 8; i++) fx.spawn({ kind: 7, x: b.x + rnd(0.3), y: b.y + Math.random() * 1.7, z: b.z + rnd(0.3), vx: rnd(0.4), vy: 0.3, vz: rnd(0.4), life: 0.8, size: [0.12, 0.2], colour: [0.75, 0.95, 1] }); }
      } else if (b.frozen <= 0) b.frost = Math.max(0, b.frost - dt * 0.4);
      // roots poured on them: held where they stand, and crushed slowly
      if (cast?.pour === 'growth' && cast.target && Math.hypot(b.x - cast.target.x, b.z - cast.target.z) < cast.spread + 0.4) {
        b.root = 1.2;
        if (Math.random() < dt * 8) fx.spawn({ kind: 4, x: b.x + rnd(0.3), y: b.y + Math.random() * 0.8, z: b.z + rnd(0.3), vx: rnd(0.3), vy: 0.8, vz: rnd(0.3), life: 0.8, size: [0.05, 0.1], colour: [0.4, 0.75, 0.22], grav: -1, drag: 1 });
        b.hp -= dt * 0.35;
        if (b.hp <= 0) { die(b, { how: 'crumble' }); continue; }
      }
      b.root = Math.max(0, b.root - dt);
      if (b.frozen > 0) {
        b.frozen -= dt;
        if (b.frozen <= 0) b.frost = 0.6;
        continue;
      }
      // the grass alight under them
      if (fire.near(b.x, b.z, 0.7) > 0) { b.burn = Math.min(2, b.burn + dt); b.hp -= dt * 0.9; if (Math.random() < dt * 10) fx.spawn({ kind: 0, x: b.x + rnd(0.2), y: b.y + 0.4 + Math.random(), z: b.z + rnd(0.2), vx: 0, vy: 1.5, vz: 0, life: 0.5, size: [0.25, 0.5], colour: [1, 1, 1], drag: 2 }); if (b.hp <= 0) { die(b, { how: 'crumble' }); continue; } }
      else if (b.burn > 0 && b.burn < 1) b.burn = Math.max(0, b.burn - dt * 0.2);
      // to the one who plays
      const dx = f.x - b.x, dz = f.z - b.z, d = Math.hypot(dx, dz) || 1;
      let wx = (dx / d) * b.speed, wz = (dz / d) * b.speed;
      if (d < 1.05 * b.size || b.swing >= 0 || b.root > 0) { wx = 0; wz = 0; }
      // (apart from the others)
      for (const o of bones) {
        if (o === b || o.dead) continue;
        const ex = b.x - o.x, ez = b.z - o.z, e = ex * ex + ez * ez, min = 0.55 * (b.size + o.size);
        if (e < min * min && e > 1e-6) { const l = Math.sqrt(e), k = (min - l) / l; wx += ex * k * 6; wz += ez * k * 6; }
      }
      const k = 1 - Math.exp(-dt * 6);
      b.vx += (wx - b.vx) * k; b.vz += (wz - b.vz) * k;
      const x0 = b.x, z0 = b.z;
      b.x += (b.vx + b.pushX) * dt; b.z += (b.vz + b.pushZ) * dt;
      b.pushX *= Math.exp(-dt * 4); b.pushZ *= Math.exp(-dt * 4);
      b.lift = Math.max(0, b.lift - dt * 0.8);
      // (round trunks and stones)
      for (const c of world.colliders) {
        if (c.tree?.down) continue;
        const ex = b.x - c.x, ez = b.z - c.z, e = Math.hypot(ex, ez), min = c.r + 0.3;
        if (e < min && e > 1e-4) { b.x = c.x + (ex / e) * min; b.z = c.z + (ez / e) * min; }
      }
      // (stopped by what stands; and if it is held there long, it beats at it)
      f0.x = b.x; f0.y = b.y; f0.z = b.z;
      ruin?.block(f0);
      const sx = f0.x - b.x, sz = f0.z - b.z, shoved = Math.hypot(sx, sz);
      b.x = f0.x; b.z = f0.z;
      if (shoved > 0.004 && b.swing < 0) {
        b.wallT += dt;
        // (it strikes at what stopped it: the other way from where it was pushed)
        if (b.wallT > 0.7) { b.swing = 0; b.wallT = 0; b.atWall = [b.x - (sx / shoved) * 0.75, b.y + 1.0, b.z - (sz / shoved) * 0.75]; b.yaw = Math.atan2(-sx, -sz); }
      } else b.wallT = Math.max(0, b.wallT - dt);
      { const hx = b.x - world.home[0], hz = b.z - world.home[1], hd = Math.hypot(hx, hz); if (hd > world.edge) { b.x = world.home[0] + (hx / hd) * world.edge; b.z = world.home[1] + (hz / hd) * world.edge; } }
      b.y = world.ground(b.x, b.z);
      const sp = Math.hypot(b.x - x0, b.z - z0) / dt;
      b.phase += dt * sp * 2.6 / b.size;
      if (sp > 0.2 && b.swing < 0) { const want = Math.atan2(b.vx, b.vz); let dy = want - b.yaw; dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2; b.yaw += dy * Math.min(1, dt * 8); }
      else if (b.swing < 0) { let dy = Math.atan2(dx, dz) - b.yaw; dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2; b.yaw += dy * Math.min(1, dt * 6); }
      // its blade: raised when it is near, brought down a little after
      b.wait = Math.max(0, b.wait - dt);
      if (b.swing < 0 && b.wait <= 0 && d < 1.4 * b.size && state.down <= 0) { b.swing = 0; b.atWall = null; }
      if (b.swing >= 0) {
        const was = b.swing;
        b.swing += dt / (b.brute ? 1.1 : 0.85);
        if (was < 0.6 && b.swing >= 0.6) {
          if (b.atWall) {
            // (a blow on stone: a little of it gives)
            const [ax, ay, az] = b.atWall;
            ruin?.blast(V(ax, ay, az), 0.8, b.brute ? 0.5 : 0.28);
            for (let i = 0; i < 5; i++) fx.spawn({ kind: 4, x: ax, y: ay, z: az, vx: rnd(2), vy: 1 + 2 * Math.random(), vz: rnd(2), life: 0.6, size: [0.03, 0.05], colour: [0.75, 0.72, 0.65], grav: -8, drag: 0.6 });
            if (heardT <= 0 && Math.hypot(ax - f.x, az - f.z) < 25) { sound?.cue('wall', { what: 'hit', hard: 0.3, p: V(ax, ay, az) }); heardT = 0.15; }
          } else if (d < 1.9 * b.size && state.down <= 0) {
            const harm = b.brute ? 13 : 7;
            state.health -= harm; state.hurtT = 0;
            walker.shove((dx / d) * 0.35, (dz / d) * 0.35);
            sound?.cue('struck', { hard: b.brute ? 0.7 : 0.35 });
          }
        }
        if (b.swing >= 1) { b.swing = -1; b.wait = 0.4 + Math.random() * 0.5; b.atWall = null; }
      }
    }
    // what is built and broken, falling on them
    if (ruin?.memory) crush(dt);
    for (let i = bones.length - 1; i >= 0; i--) if (bones[i].dead) bones.splice(i, 1);
  }

  // (each piece of the ruin, as it was a frame ago: those that moved fast since land hard on whatever they hit)
  let was = null;
  function crush(dt) {
    const P = ruin.memory.pos, n = ruin.memory.count;
    if (!was || was.length !== P.length) { was = Float32Array.from(P); return; }
    if (!bones.length) { was.set(P); return; }
    const fast = 3.5 * dt;
    for (let k = 0; k < n; k++) {
      const dx = P[k * 3] - was[k * 3], dy = P[k * 3 + 1] - was[k * 3 + 1], dz = P[k * 3 + 2] - was[k * 3 + 2];
      if (dx * dx + dy * dy + dz * dz < fast * fast) continue;
      const x = P[k * 3], z = -P[k * 3 + 1], y = P[k * 3 + 2], vx = dx / dt, vz = -dy / dt, vy = dz / dt;
      for (const b of bones) {
        if (b.dead || b.rise < 0.5) continue;
        if (Math.hypot(b.x - x, b.z - z) < 0.75 * b.size && y > b.y - 0.3 && y < b.y + 1.9 * b.size) hurt(b, 5, [vx * 0.7, vy * 0.4 + 2, vz * 0.7], 'burst');
      }
    }
    was.set(P);
  }

  // the pieces of those struck down: thrown, rolling, lying a while, and sinking
  function scatter(dt) {
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      p.life += dt;
      if (p.rest > 0) {
        if (p.life > 8) { p.p.y -= dt * 0.25; if (p.life > 10) { pieces.splice(i, 1); continue; } }
        continue;
      }
      p.v.y -= 13 * dt;
      p.p.addScaledVector(p.v, dt);
      const w = p.w.length();
      if (w > 1e-4) p.q.premultiply(q4.setFromAxisAngle(tmp.copy(p.w).multiplyScalar(1 / w), w * dt));
      const g = world.ground(p.p.x, p.p.z) + 0.04;
      if (p.p.y < g) {
        p.p.y = g; p.v.y = -p.v.y * 0.3; p.v.x *= 0.55; p.v.z *= 0.55; p.w.multiplyScalar(0.55);
        if (p.v.lengthSq() < 0.5) { p.rest = 1; p.life = Math.min(p.life, 8); }
      }
      if (p.life > 8) p.rest = 1;
    }
  }

  function draw() {
    for (const m of Object.values(meshes)) m.count = 0;
    const put = (kind, m, c) => { const M = meshes[kind]; if (M.count >= M.instanceMatrix.count) return; const i = M.count++; M.setMatrixAt(i, m); if (c && M.instanceColor) M.setColorAt(i, c); };
    for (const b of bones) {
      if (b.dead) continue;
      poseOf(b);
      for (const P of PARTS) put(P.kind, m4.multiplyMatrices(P.n.matrixWorld, P.local), kindColour(b, P.kind, col));
      if (b.frozen <= 0 && b.burn < 1.5) for (const E of EYES) put('eye', m4.multiplyMatrices(E.n.matrixWorld, E.local));
    }
    for (const p of pieces) put(p.kind, m4.compose(p.p, p.q, p.s), p.colour);
    for (const m of Object.values(meshes)) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }

  void camera; void p3; void s3;
  return api;
}
