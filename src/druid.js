// The druid: whoever plays the sandbox is seen as her, from behind, when the view is from behind (V).
//
// A tall elf of the woods with blue-violet skin, long blue hair tied over one shoulder, long ears, eyes that shine,
// a mantle of leaves at her shoulders, a short wine-red robe over a long lilac one, a silver belt with a green stone,
// and a staff that is a living branch, still in leaf, with a green crystal grown into its head.
//
// Like everything else in the meadow she is made in code, of plain shapes, and lit as the meadow is lit. She is
// moved the way the wizard is (wizard.js): told each frame how she is going and what the spell in hand is doing,
// and she makes of it a walk, a run, a leap, a staff raised to gather, thrust to throw, or held out to pour.
import * as THREE from 'three';
import { AIR, GROUND } from './air.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

/**
 * The meadow's paint on a figure whose colours are its material's colour (and an instance's colour, if it has them):
 * lit by the sun and the sky as the wizard is, with a light along its edges, by the lamps of what is alight, and seen
 * through the air.
 */
export function figureMaterial(air, colour, { side = THREE.FrontSide, rim = 0.4 } = {}) {
  const m = new THREE.MeshLambertMaterial({ color: colour, side });
  m.onBeforeCompile = (s) => {
    air.share(s);
    s.vertexShader = 'varying vec3 vWorld; varying vec3 vNw;\n' + s.vertexShader
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n  vNw = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);')
      .replace('#include <project_vertex>', `#include <project_vertex>
  vec4 fWp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    fWp = instanceMatrix * fWp;
  #endif
  vWorld = (modelMatrix * fWp).xyz;`);
    s.fragmentShader = AIR + GROUND + `varying vec3 vWorld; varying vec3 vNw; uniform float uRim;\n` + s.fragmentShader
      // (the colour is kept, and the light is worked out on white: what comes of it is only how much sun reaches here)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  vec3 fA = diffuseColor.rgb; diffuseColor.rgb = vec3(1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = directionalLights[0].direction;')
      .replace('#include <opaque_fragment>', /* glsl */ `
  vec3 fN = normalize(vNw) * (gl_FrontFacing ? 1.0 : -1.0), fV = normalize(cameraPosition - vWorld);
  float fL = smoothstep(-0.1, 0.55, dot(fN, uSun)) * outgoingLight.g;
  vec3 fC = lit(fA, fL, 0.35 + 0.65 * (fN.y * 0.5 + 0.5));
  fC += fA * uSunCol * pow(1.0 - abs(dot(fN, fV)), 3.0) * uRim * outgoingLight.g;
  fC += fA * lamps(vWorld) * (0.4 + 0.6 * max(dot(fN, normalize(uLamp[0].xyz - vWorld)), 0.0));
  gl_FragColor = vec4(air(fC, vWorld), 1.0);`);
    s.uniforms.uRim = { value: rim };
  };
  m.customProgramCacheKey = () => `figure-paint-${side}`;
  return m;
}

/** What glows of itself (her eyes, the stones): its colour, seen through the air. */
function glowMaterial(colour) {
  return new THREE.MeshBasicMaterial({ color: colour, toneMapped: false });
}

// her colours
const C = {
  skin: '#b4b2ec', skinDark: '#9c98dc', hair: '#2443d8', hairDark: '#1a2fa0', robe: '#c42a4e', robeTrim: '#eee6f4',
  under: '#8e86c8', underDark: '#7a70b4', bodice: '#a8a2d4', silver: '#d7d9e6', leaf: ['#6c9c38', '#5d8c2f', '#7fae45', '#4f7f2a'],
  bark: '#7a5534', barkDark: '#5a3c24', wrap: '#4c4250', boot: '#4a3e66', lips: '#6d5a9a',
};

/** Stands her in the world. Gives back what main.js asks of a figure: `body`, `held.heart(out)`, `drive(to)`, `update(dt, eye)`, `place`. */
export function createDruid({ air, world, scene }) {
  const mats = new Map();
  const paint = (hex, side = THREE.FrontSide) => { const k = hex + side; if (!mats.has(k)) mats.set(k, figureMaterial(air, hex, { side })); return mats.get(k); };
  const body = new THREE.Group(), root = new THREE.Group();
  body.add(root);
  scene.add(body);
  const add = (parent, geo, hex, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], side, glow = false } = {}) => {
    const m = new THREE.Mesh(geo, glow ? glowMaterial(hex) : paint(hex, side));
    m.position.set(...at); m.rotation.order = 'YXZ'; m.rotation.set(...rot); m.scale.set(...scale);
    m.castShadow = !glow; m.receiveShadow = !glow;
    parent.add(m);
    return m;
  };
  const joint = (parent, at = [0, 0, 0]) => { const g = new THREE.Group(); g.position.set(...at); parent.add(g); return g; };
  // a limb's piece: a rounded rod hanging down from its joint, `len` long
  const rod = (r0, r1, len, n = 10) => new THREE.CylinderGeometry(r0, r1, len, n).translate(0, -len / 2, 0);
  const ball = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
  const leafGeo = ball(1, 8, 6);

  // ------------------------------------------------------------------------------------------------- hips and legs
  const hips = joint(root, [0, 1.0, 0]);
  const legs = [-1, 1].map((side) => {
    const hip = joint(hips, [side * 0.085, -0.02, 0]);
    add(hip, rod(0.07, 0.055, 0.46), C.under);
    const knee = joint(hip, [0, -0.46, 0]);
    add(knee, rod(0.055, 0.04, 0.46), C.under);
    const ankle = joint(knee, [0, -0.46, 0]);
    add(ankle, new THREE.BoxGeometry(0.085, 0.07, 0.22).translate(0, -0.035, 0.05), C.boot);
    return { hip, knee, ankle, side };
  });
  // the long robe, lilac, to the ankle; over it the wine-red one, open at the front, its hem in leaves
  const skirtProfile = (top, hem, len, n = 9) => Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return new THREE.Vector2(top + (hem - top) * Math.pow(u, 0.8), -len * u); });
  const skirt = joint(hips, [0, 0.04, 0]);
  add(skirt, new THREE.LatheGeometry(skirtProfile(0.15, 0.3, 0.94), 22), C.underDark, { side: THREE.DoubleSide });
  // (open at the front: the lathe goes round from one side of the opening to the other)
  const gap = 0.5;
  add(skirt, new THREE.LatheGeometry(skirtProfile(0.165, 0.36, 0.72), 22, gap / 2, TAU - gap), C.robe, { side: THREE.DoubleSide });
  // its trim, and leaves along its hem and up its opening
  const hemLeaves = [];
  for (let i = 0; i < 26; i++) {
    const a = gap / 2 + (i / 25) * (TAU - gap), r = 0.375;
    const l = add(skirt, leafGeo, C.leaf[i % 4], { at: [Math.sin(a) * r, -0.74, Math.cos(a) * r], scale: [0.035, 0.075, 0.012] });
    l.rotation.set(0.25, a, (i % 2 ? 0.25 : -0.25));
    hemLeaves.push(l);
  }
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
    const u = i / 5, y = -0.06 - 0.66 * u, r = 0.17 + 0.19 * u + 0.01, a = side * (gap / 2 + 0.06);
    add(skirt, leafGeo, C.leaf[(i + 1) % 4], { at: [Math.sin(a) * r, y, Math.cos(a) * r], rot: [0.2, a, side * 0.4], scale: [0.028, 0.06, 0.01] });
  }
  // the belt: silver, with a green stone at its front, and a fall of leaves under it
  add(hips, new THREE.TorusGeometry(0.165, 0.022, 6, 24).rotateX(Math.PI / 2), C.silver, { at: [0, 0.05, 0], scale: [1, 1, 0.82] });
  add(hips, new THREE.OctahedronGeometry(0.035), C.silver, { at: [0, 0.05, 0.142], scale: [1, 1.25, 0.5] });
  add(hips, new THREE.OctahedronGeometry(0.02), '#4dff7a', { at: [0, 0.05, 0.158], glow: true, scale: [1, 1.2, 0.6] });
  for (let i = 0; i < 5; i++) add(hips, leafGeo, C.leaf[i % 4], { at: [(i - 2) * 0.035, -0.04 - (i % 2) * 0.03, 0.15], rot: [0.15, 0, (i - 2) * 0.2], scale: [0.025, 0.07, 0.01] });

  // ------------------------------------------------------------------------------------------------- body
  const waist = joint(hips, [0, 0.06, 0]);
  add(waist, rod(0.15, 0.13, 0.2).translate(0, 0.2, 0), C.bodice, { scale: [1, 1, 0.78] });
  const chest = joint(waist, [0, 0.2, 0]);
  add(chest, ball(0.17, 16, 12), C.bodice, { at: [0, 0.1, 0], scale: [1.08, 1.05, 0.72] });
  // (the skin over her breastbone and throat, where the robe is open)
  add(chest, ball(0.12, 14, 10), C.skin, { at: [0, 0.18, 0.025], scale: [0.95, 1, 0.7] });
  // the wine-red robe over her back and sides, open at the front
  add(chest, new THREE.CylinderGeometry(0.19, 0.17, 0.36, 18, 1, true, Math.PI * 0.27, Math.PI * 1.46), C.robe, { at: [0, 0.06, -0.005], side: THREE.DoubleSide, scale: [1.02, 1, 0.8] });
  for (const side of [-1, 1]) add(chest, new THREE.BoxGeometry(0.02, 0.36, 0.012), C.robeTrim, { at: [side * 0.12, 0.06, 0.13], rot: [0.05, 0, side * 0.18] });
  const neck = joint(chest, [0, 0.25, 0]);
  add(neck, rod(0.045, 0.05, 0.1).translate(0, 0.1, 0), C.skin);
  // a silver chain, and a green drop on it
  add(chest, new THREE.TorusGeometry(0.07, 0.006, 5, 20).rotateX(Math.PI / 2 - 0.5), C.silver, { at: [0, 0.22, 0.03] });
  add(chest, new THREE.OctahedronGeometry(0.016), '#4dff7a', { at: [0, 0.16, 0.085], glow: true, scale: [1, 1.5, 0.7] });
  // the mantle of leaves, in rows over her shoulders and round her collar, each leaf pointing down and out
  for (let row = 0; row < 3; row++) {
    const n = 16 + row * 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, x = Math.sin(a), z = Math.cos(a);
      // (more of it over the shoulders than at the throat and the back)
      const shoulder = Math.abs(x), r = 0.15 + 0.07 * shoulder + 0.03 * row, y = 0.22 - row * 0.045 - 0.04 * shoulder;
      if (z > 0.55 && row < 2) continue;
      const l = add(chest, leafGeo, C.leaf[(i + row) % 4], { at: [x * r, y, z * r * 0.82], scale: [0.042, 0.085, 0.013] });
      l.rotation.set(-(0.75 + 0.3 * shoulder + 0.15 * row), a, 0);
    }
  }

  // ------------------------------------------------------------------------------------------------- head
  const head = joint(neck, [0, 0.1, 0]);
  add(head, ball(0.105, 18, 14), C.skin, { at: [0, 0.11, 0.005], scale: [0.9, 1.12, 1.0] });
  // her face: a narrow chin, a nose, mouth; the eyes are lights, bright and without pupils
  add(head, ball(0.05, 10, 8), C.skin, { at: [0, 0.04, 0.045], scale: [1, 0.9, 1.0] });
  add(head, new THREE.ConeGeometry(0.012, 0.04, 6).rotateX(Math.PI / 2 + 0.3), C.skinDark, { at: [0, 0.1, 0.105] });
  add(head, ball(0.02, 8, 6), C.lips, { at: [0, 0.062, 0.088], scale: [1.1, 0.35, 0.5] });
  const eyes = [-1, 1].map((side) => add(head, ball(0.014, 8, 6), '#dcffff', { at: [side * 0.037, 0.125, 0.088], scale: [1.4, 0.75, 0.6], rot: [0, 0, side * -0.25], glow: true }));
  // long ears, swept back and up
  for (const side of [-1, 1]) {
    const ear = joint(head, [side * 0.09, 0.115, -0.01]);
    add(ear, new THREE.ConeGeometry(0.03, 0.26, 8).translate(0, 0.13, 0), C.skin, { rot: [0, 0, -side * 1.12], scale: [1, 1, 0.45] });
    ear.rotation.set(-0.42, side * 0.15, 0);
  }
  // her hair: a cap over the crown, parted in the middle, falling long behind; two locks along her face; and the
  // rest gathered over her left shoulder in a tail, with a silver band round it
  add(head, new THREE.SphereGeometry(0.118, 18, 12, 0, TAU, 0, 1.45), C.hair, { at: [0, 0.125, -0.008], scale: [0.95, 1.12, 1.06], rot: [-0.32, 0, 0] });
  add(head, new THREE.BoxGeometry(0.004, 0.03, 0.12), C.hairDark, { at: [0, 0.246, 0.02], rot: [-0.4, 0, 0] });
  const fall = joint(head, [0, 0.13, -0.03]);
  add(fall, new THREE.CylinderGeometry(0.11, 0.17, 0.5, 16, 1, true, Math.PI * 0.6, Math.PI * 0.8).translate(0, -0.25, 0), C.hair, { side: THREE.DoubleSide, scale: [1, 1, 0.75] });
  for (const side of [-1, 1]) {
    const lock = joint(head, [side * 0.085, 0.17, 0.05]);
    add(lock, rod(0.022, 0.012, 0.26, 6), C.hair, { rot: [0.1, 0, side * 0.08] });
  }
  // the tail over her left shoulder: a chain of pieces, each hanging from the last, so that it swings
  const tail = [];
  {
    let at = joint(head, [0.09, 0.06, -0.05]);
    at.rotation.set(0.3, 0, -0.55);
    for (let i = 0; i < 5; i++) {
      const r = 0.045 - i * 0.006;
      add(at, rod(r, r * 0.85, 0.13, 8), C.hair);
      if (i === 1) add(at, rod(r + 0.008, r + 0.006, 0.05, 10).translate(0, -0.03, 0), C.silver);
      tail.push(at);
      const next = joint(at, [0, -0.12, 0]);
      next.rotation.set(-0.12, 0, 0.12);
      at = next;
    }
  }

  // ------------------------------------------------------------------------------------------------- arms
  const arm = (side) => {
    const shoulder = joint(chest, [side * 0.2, 0.17, -0.01]);
    add(shoulder, ball(0.06, 10, 8), C.bodice);
    add(shoulder, rod(0.05, 0.045, 0.28), C.bodice);
    const elbow = joint(shoulder, [0, -0.28, 0]);
    // a long sleeve that widens to a bell at the wrist, with a band of silver and a cuff of the red
    add(elbow, rod(0.045, 0.1, 0.27, 12), C.under, { side: THREE.DoubleSide });
    add(elbow, rod(0.103, 0.104, 0.045, 14).translate(0, -0.225, 0), C.silver, { side: THREE.DoubleSide });
    const wrist = joint(elbow, [0, -0.26, 0]);
    add(wrist, ball(0.042, 10, 8), C.skin, { at: [0, -0.04, 0.01], scale: [0.85, 1.2, 0.7] });
    return { shoulder, elbow, wrist, side };
  };
  const right = arm(-1), left = arm(1);

  // ------------------------------------------------------------------------------------------------- the staff
  // A branch: gnarled, thicker at its foot, bent a little this way and that, with a twig going off near its head,
  // leaves at the twig's end, a binding of leather where it is held, and a crystal set where it forks.
  const staff = new THREE.Group();
  right.wrist.add(staff);
  staff.position.set(0, -0.05, 0.012);
  const LENGTH = 1.75, GRIP_AT = 0.62;
  const bend = [[0, 0, 0], [0.02, 0.35, 0.01], [-0.015, 0.75, -0.01], [0.025, 1.15, 0.015], [-0.01, 1.5, 0], [0.03, LENGTH, 0.02]].map(([x, y, z]) => V(x, y - GRIP_AT, z));
  for (let i = 0; i + 1 < bend.length; i++) {
    const a = bend[i], b = bend[i + 1], d = b.clone().sub(a), l = d.length(), r0 = 0.03 - i * 0.003, r1 = 0.03 - (i + 1) * 0.003;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, l, 7).translate(0, l / 2, 0), paint(i % 2 ? C.bark : C.barkDark));
    seg.position.copy(a); seg.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); seg.castShadow = true;
    staff.add(seg);
    add(staff, ball(r0 * 1.15, 7, 5), C.barkDark, { at: [a.x, a.y, a.z] });
  }
  // the twig, and the leaves on it and at the head
  const twigFrom = bend[4].clone(), twigTo = V(0.22, LENGTH - GRIP_AT + 0.05, 0.03);
  {
    const d = twigTo.clone().sub(twigFrom), l = d.length(), seg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.016, l, 6).translate(0, l / 2, 0), paint(C.bark));
    seg.position.copy(twigFrom); seg.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); seg.castShadow = true; staff.add(seg);
  }
  const staffLeaves = [];
  for (const [p, n] of [[twigTo, 4], [bend[5], 3], [bend[3], 2]]) for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + p.y;
    staffLeaves.push(add(staff, leafGeo, C.leaf[i % 4], { at: [p.x + Math.cos(a) * 0.05, p.y + 0.03, p.z + Math.sin(a) * 0.05], rot: [Math.cos(a) * 0.9, a, Math.sin(a) * 0.9], scale: [0.03, 0.075, 0.01] }));
  }
  for (const y of [-0.08, 0.0, 0.08]) add(staff, new THREE.TorusGeometry(0.033, 0.008, 5, 12).rotateX(Math.PI / 2), C.wrap, { at: [0.002, y, 0] });
  const gem = add(staff, new THREE.OctahedronGeometry(0.05), '#5cff8a', { at: [0.02, LENGTH - GRIP_AT - 0.12, 0.015], scale: [0.8, 1.4, 0.8], glow: true });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshBasicMaterial({ color: '#5cff8a', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.copy(gem.position);
  staff.add(halo);

  body.traverse((o) => { o.frustumCulled = false; });

  // ------------------------------------------------------------------------------------------------- moving her
  const is = { vx: 0, vz: 0, grounded: true, circle: 0, kick: 0, pour: false, colour: new THREE.Color('#5cff8a'), power: 1 };
  const got = { f: 0, l: 0, phase: 0, air: 0, kick: 0, kicked: 0, gather: 0, pour: 0, t: 0, lean: 0 };
  const glowCol = new THREE.Color(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), want = new THREE.Quaternion(), e = new THREE.Euler();
  const lerp = THREE.MathUtils.lerp;
  /** The staff stands in her hand as the world has it: upright, leaning `lean` forward, or tipped forward by `tip` toward level. */
  const holdStaff = (lean, tip) => {
    e.set(lean + tip, body.rotation.y, 0, 'YXZ');
    want.setFromEuler(e);
    right.wrist.updateWorldMatrix(true, false);
    right.wrist.getWorldQuaternion(q);
    staff.quaternion.copy(q.invert().multiply(want));
  };

  function pose(dt) {
    const k = dt > 0 ? 1 - Math.exp(-dt * 10) : 1;
    const sy = Math.sin(body.rotation.y), cy = Math.cos(body.rotation.y);
    got.f += (is.vx * sy + is.vz * cy - got.f) * k; got.l += (is.vx * cy - is.vz * sy - got.l) * k;
    const speed = Math.hypot(got.f, got.l), run = THREE.MathUtils.smoothstep(speed, 4.5, 6.5), going = THREE.MathUtils.smoothstep(speed, 0.15, 1.2);
    got.phase += dt * speed * (2.3 - 0.4 * run);
    got.air = is.grounded ? Math.max(0, got.air - dt * 6) : Math.min(1, got.air + dt * 5);
    got.t += dt;
    // what the spell asks of her arms: gathering raises the staff; throwing thrusts it; pouring holds it out
    if (is.kick > got.kicked + 0.25 && !is.pour) got.kick = 1;
    got.kicked = is.kick;
    got.kick = Math.max(0, got.kick - dt * 3.2);
    got.gather += ((is.circle > 0.04 && !is.pour ? Math.min(1, 0.4 + is.circle) : 0) - got.gather) * k;
    got.pour += ((is.pour ? 1 : 0) - got.pour) * k;
    const sw = Math.sin(got.phase), cw = Math.cos(got.phase), bob = Math.abs(cw) * 0.035 * going;
    // (which way she goes, as she faces: back and to the side, her steps are short and her legs swing less)
    const back = got.f < -0.3 ? -1 : 1, side = THREE.MathUtils.clamp(got.l / Math.max(speed, 0.01), -1, 1) * going;
    const swing = (0.5 + 0.25 * run) * going * back;
    root.position.y = bob - 0.02 * going - 0.05 * got.air;
    hips.rotation.set(0, sw * 0.12 * going, side * -0.05);
    // legs: swung from the hip, the knee bent as the foot comes through, the foot kept level; tucked in a leap
    for (const L of legs) {
      const s = L.side < 0 ? sw : -sw, c = L.side < 0 ? cw : -cw;
      const tuck = got.air * (L.side < 0 ? 0.9 : 0.4);
      L.hip.rotation.set(-s * swing - tuck, 0, L.side * 0.04 + side * 0.18 * c);
      L.knee.rotation.set(Math.max(0, c) * (0.6 + 0.5 * run) * going + tuck * 1.6, 0, 0);
      L.ankle.rotation.set(-L.hip.rotation.x - L.knee.rotation.x, 0, 0);
    }
    // (the robe sways with her steps and flies up a little as she leaps)
    skirt.rotation.set(-0.08 * going * back - 0.12 * got.air, sw * 0.06, Math.sin(got.t * 1.7) * 0.015);
    skirt.scale.set(1 + 0.08 * got.air, 1 - 0.05 * got.air, 1 + 0.08 * got.air);
    hemLeaves.forEach((l, i) => { l.rotation.x = 0.25 + 0.18 * Math.sin(got.t * 3 + i * 1.3) * (0.3 + going) + 0.4 * got.air; });
    // her body leans into the way she goes, and turns against her hips
    got.lean += ((0.06 + 0.12 * run) * going * back - got.lean) * k;
    waist.rotation.set(got.lean + 0.05 * got.gather, -sw * 0.1 * going, side * 0.04);
    chest.rotation.set(Math.sin(got.t * 1.6) * 0.012 - 0.06 * got.gather, 0, 0);
    head.rotation.set(-got.lean * 0.7 + 0.04 * got.pour + 0.06 * got.gather, 0, 0);
    // her eyes shine more brightly with a spell in hand
    for (const m of eyes) m.material.color.setRGB(0.86 + 0.3 * got.gather, 1 + 0.2 * got.gather, 1 + 0.2 * got.gather);
    // the tail of her hair swings with her
    tail.forEach((t, i) => { if (i) { t.rotation.x = -0.12 + Math.sin(got.t * 2.3 - i * 0.7) * 0.06 + cw * 0.08 * going + got.lean * 0.6; t.rotation.z = 0.12 + Math.sin(got.t * 1.7 - i) * 0.04 + sw * 0.05 * going; } });
    // the left arm swings as she walks, and is lifted, open-handed, as she gathers or pours
    const open = Math.max(got.gather, got.pour);
    left.shoulder.rotation.set(sw * 0.45 * going * (1 - open) - 0.9 * open, 0, 0.16 + 0.12 * got.air + 0.35 * open);
    left.elbow.rotation.set(-0.25 - 0.25 * going - 0.5 * open, 0, 0);
    // the right arm carries the staff: bent at the elbow, the staff upright beside her; raised for a spell gathered,
    // thrust out for one thrown, held out before her for one poured
    const thrust = Math.sin(Math.min(1, got.kick) * Math.PI) * (got.kick > 0 ? 1 : 0);
    const raise = got.gather, pour = got.pour;
    right.shoulder.rotation.set(lerp(-0.25 - cw * 0.12 * going, -1.25, Math.max(raise * 0.85, pour)) - 0.9 * thrust, 0, -0.14 - 0.2 * raise + 0.05 * pour);
    right.elbow.rotation.set(lerp(-0.95, -0.3, Math.max(raise, pour)) + 0.7 * thrust, 0, 0);
    right.wrist.rotation.set(0, 0, 0);
    body.updateMatrixWorld(true);
    holdStaff(0.12 + 0.25 * raise - 0.1 * going, pour * 0.75 + thrust * 0.55);
    // the crystal takes the spell's colour, brighter for a stronger one; the leaves on it stir
    glowCol.copy(is.colour).multiplyScalar(0.8 + 0.5 * Math.min(2.5, is.power) * 0.6);
    gem.material.color.lerp(glowCol, Math.min(1, dt * 9 + (dt === 0 ? 1 : 0)));
    halo.material.color.copy(gem.material.color);
    halo.material.opacity = 0.16 + 0.12 * Math.min(1, is.power - 0.8) + 0.08 * Math.sin(got.t * 3);
    halo.scale.setScalar(1 + 0.4 * Math.min(1.5, Math.max(0, is.power - 1)));
    gem.rotation.y = got.t * 0.9;
    staffLeaves.forEach((l, i) => { l.rotation.z = Math.sin(got.t * 2.1 + i) * 0.2; });
    body.updateMatrixWorld(true);
  }

  const api = {
    body, staff, name: 'Ilyra',
    /** Where the crystal on her staff is, in the world (into `out`): where her spells leave from. */
    held: { heart: (out) => out.copy(gem.position).applyMatrix4(staff.matrixWorld) },
    place(x, z, yaw) { body.position.set(x, world.ground(x, z), z); body.rotation.y = yaw; },
    drive(to) {
      if (to.x !== undefined) body.position.set(to.x, to.y ?? world.ground(to.x, to.z), to.z);
      if (to.yaw !== undefined) body.rotation.y = to.yaw;
      for (const k of ['vx', 'vz', 'grounded', 'circle', 'kick', 'pour', 'power']) if (to[k] !== undefined) is[k] = to[k];
      if (to.colour) is.colour.set(to.colour);
    },
    update(dt) { pose(dt); },
  };
  pose(0);
  return api;
}
