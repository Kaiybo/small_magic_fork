// A wizard made in code, for a copy of the game that has not got the recorded one (public/people/wizard.glb, which
// may not be passed on as a file: MISSING_ASSETS.md). He is built as the recorded one is: a skin over a skeleton
// whose joints are named as Mixamo names them, and the same 16 moves under the same names. So `loadWizard` makes of
// him exactly what it makes of the recorded figure, and the duel plays.
//
// He is drawn as the meadow is: shapes, painted with a handful of colours. His moves are keyed by hand, here, as the
// angles of his joints over time.
//
// Rest pose: standing, arms straight out to his sides, facing +z, y up, metres; every joint's rest turn is none, so a
// pose is the turn of each joint from there. Angles are degrees, applied about x, then y, then z of the joint's parent
// (three's 'XYZ' order). Signs, as they come out for this skeleton:
//   Spine*, Neck, Head  x+ leans forward; y+ turns his right shoulder forward
//   RightArm            z+ lowers it, z- raises it; y+ swings it forward; x- swings it forward once lowered
//   LeftArm             the same, mirrored: z- lowers it; y- swings it forward; x- swings it forward once lowered
//   Right/LeftForeArm   y+ / y- bends the elbow forward
//   Up legs             x- lifts the leg forward; z+ takes it out to his left
//   Legs (knees)        x+ bends the knee
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const RAD = Math.PI / 180;
const FPS = 30;

// His colours, one texel each: the figure's material samples them by uv, as a painted figure's picture would be.
const PAINT = {
  skin: '#e3a985', skinDark: '#b97a5c', robe: '#3d2a6b', robeDark: '#2a1c4d', trim: '#c9a24a', sash: '#1b1420',
  boot: '#3a2618', wrap: '#2a201c', beard: '#efece6', eye: '#1b1420', cloth: '#5a3f8c',
};
const NAMES = Object.keys(PAINT);

// The skeleton: each joint's place from its parent's, at rest.
const HIPS_Y = 0.95;
const JOINTS = [
  ['Hips', null, [0, HIPS_Y, 0]],
  ['Spine', 'Hips', [0, 0.1, 0]],
  ['Spine1', 'Spine', [0, 0.12, 0]],
  ['Spine2', 'Spine1', [0, 0.13, 0]],
  ['Neck', 'Spine2', [0, 0.16, 0]],
  ['Head', 'Neck', [0, 0.08, 0.01]],
  ['HeadTop_End', 'Head', [0, 0.22, 0]],
];
for (const [side, s] of [['Left', 1], ['Right', -1]]) {
  JOINTS.push(
    [`${side}Shoulder`, 'Spine2', [s * 0.05, 0.11, -0.01]],
    [`${side}Arm`, `${side}Shoulder`, [s * 0.12, 0, 0]],
    [`${side}ForeArm`, `${side}Arm`, [s * 0.27, 0, 0]],
    [`${side}Hand`, `${side}ForeArm`, [s * 0.25, 0, 0]],
    [`${side}UpLeg`, 'Hips', [s * 0.095, -0.06, 0]],
    [`${side}Leg`, `${side}UpLeg`, [0, -0.42, 0]],
    [`${side}Foot`, `${side}Leg`, [0, -0.41, 0]],
    [`${side}ToeBase`, `${side}Foot`, [0, -0.05, 0.11]],
  );
  // fingers: four joints each, running out from the palm along x; the thumb toward his front
  const fingers = [['Index', 0.028, 0.095], ['Middle', 0.009, 0.1], ['Ring', -0.01, 0.095], ['Pinky', -0.027, 0.085]];
  for (const [f, z, from] of fingers) {
    JOINTS.push([`${side}Hand${f}1`, `${side}Hand`, [s * from, 0, z]]);
    for (let i = 2; i <= 4; i++) JOINTS.push([`${side}Hand${f}${i}`, `${side}Hand${f}${i - 1}`, [s * (f === 'Pinky' ? 0.022 : 0.03), 0, 0]]);
  }
  JOINTS.push([`${side}HandThumb1`, `${side}Hand`, [s * 0.025, -0.012, 0.03]]);
  for (let i = 2; i <= 4; i++) JOINTS.push([`${side}HandThumb${i}`, `${side}HandThumb${i - 1}`, [s * 0.022, -0.004, 0.022]]);
}

/** The skeleton at rest: bones by name, and where each joint is in the world. */
function skeleton() {
  const bones = {}, at = {};
  for (const [name, parent, p] of JOINTS) {
    const b = new THREE.Bone();
    b.name = name;
    b.position.fromArray(p);
    bones[name] = b;
    if (parent) bones[parent].add(b);
    at[name] = (parent ? at[parent].clone() : V()).add(V(...p));
  }
  return { bones, at };
}

/** One shape of him, tied to a joint (or shared between two along its length), painted one colour. */
function piece(geometry, paint, tie) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const n = g.attributes.position.count, uv = new Float32Array(n * 2), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const u = (NAMES.indexOf(paint) + 0.5) / NAMES.length;
  const p = V();
  for (let i = 0; i < n; i++) {
    uv[i * 2] = u; uv[i * 2 + 1] = 0.5;
    p.fromBufferAttribute(g.attributes.position, i);
    const [a, wa, b] = tie(p);
    si[i * 4] = a; sw[i * 4] = wa;
    si[i * 4 + 1] = b ?? 0; sw[i * 4 + 1] = b === undefined ? 0 : 1 - wa;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return g;
}

/** A rounded length from a to b, r0 thick at a and r1 at b. */
function limb(a, b, r0, r1, sides = 10, rows = 4) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r1, r0, len, sides, rows, false);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
  g.translate(a.x, a.y, a.z);
  return g;
}
const ball = (c, r, sx = 1, sy = 1, sz = 1, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz).translate(c.x, c.y, c.z);
const box = (c, x, y, z) => new THREE.BoxGeometry(x, y, z).translate(c.x, c.y, c.z);

/** His skin: every shape of him, merged into one, each vertex tied to the joints that move it. */
function body(at, index) {
  const parts = [];
  const one = (name) => () => [index[name], 1];
  // (along a length from joint a to joint b: a's near a, b's toward b, eased between, so a bent joint bends the shape)
  const along = (pa, pb, a, b, from = 0.0, to = 0.3) => {
    const ab = at[b].clone().sub(at[a]), l2 = ab.lengthSq();
    return (p) => {
      const t = p.clone().sub(at[a]).dot(ab) / l2;
      return [index[pb], THREE.MathUtils.smoothstep(t, from, to), index[pa]];
    };
  };
  const add = (g, paint, tie) => parts.push(piece(g, paint, tie));

  // trunk: hips, a belly and chest under a robe, a sash, a collar
  add(ball(at.Hips.clone().add(V(0, -0.02, 0)), 0.17, 1, 0.85, 0.8), 'robeDark', one('Hips'));
  add(limb(at.Hips.clone().add(V(0, 0.02, 0)), at.Spine1, 0.165, 0.155, 14), 'robe', along('Hips', 'Spine', 'Hips', 'Spine', 0.2, 0.6));
  add(limb(at.Spine1, at.Spine2.clone().add(V(0, 0.05, 0)), 0.16, 0.185, 14), 'robe', along('Spine', 'Spine1', 'Spine1', 'Spine2', -0.4, 0.2));
  add(ball(at.Spine2.clone().add(V(0, 0.07, 0)), 0.19, 1.05, 0.6, 0.78, 14), 'robe', one('Spine2'));
  add(limb(at.Spine.clone().add(V(0, -0.04, 0)), at.Spine.clone().add(V(0, 0.05, 0)), 0.172, 0.168, 16, 1), 'sash', one('Spine'));
  add(box(at.Spine.clone().add(V(0.07, -0.07, 0.15)), 0.06, 0.16, 0.02), 'sash', one('Hips'));
  // (a trim of gold down the front of the robe, and at its collar)
  add(box(at.Spine1.clone().add(V(0, 0.02, 0.158)), 0.035, 0.28, 0.015), 'trim', one('Spine1'));
  add(limb(at.Neck.clone().add(V(0, -0.04, 0)), at.Neck.clone().add(V(0, 0.02, 0)), 0.085, 0.07, 14, 1), 'trim', one('Neck'));
  // (a short skirt of the robe over the tops of his legs, in front and behind: it moves with his hips)
  for (const z of [1, -1]) add(box(at.Hips.clone().add(V(0, -0.15, z * 0.11)), 0.3, 0.26, 0.05), z > 0 ? 'robe' : 'robeDark', one('Hips'));

  // neck and head: bald, a topknot, a long white beard, brows, ears and a nose
  add(limb(at.Neck, at.Head, 0.055, 0.05, 10), 'skin', one('Neck'));
  const head = at.Head.clone().add(V(0, 0.1, 0));
  add(ball(head, 0.105, 0.95, 1.12, 1.02, 16, 12), 'skin', one('Head'));
  add(ball(head.clone().add(V(0, 0.115, -0.03)), 0.035, 1, 0.9, 1), 'beard', one('Head'));
  add(ball(head.clone().add(V(0, 0.155, -0.04)), 0.022, 1, 1.4, 1), 'beard', one('Head'));
  add(ball(head.clone().add(V(0, -0.06, 0.06)), 0.075, 1.05, 0.9, 0.75), 'beard', one('Head'));
  {
    const g = new THREE.ConeGeometry(0.07, 0.24, 10).rotateX(Math.PI).translate(head.x, head.y - 0.19, head.z + 0.075);
    add(g, 'beard', one('Head'));
  }
  add(box(head.clone().add(V(0, -0.025, 0.1)), 0.07, 0.022, 0.02), 'beard', one('Head'));
  for (const s of [1, -1]) {
    add(ball(head.clone().add(V(s * 0.04, 0.025, 0.093)), 0.013), 'eye', one('Head'));
    add(box(head.clone().add(V(s * 0.042, 0.05, 0.095)), 0.045, 0.014, 0.02), 'beard', one('Head'));
    add(ball(head.clone().add(V(s * 0.1, 0.0, -0.005)), 0.025, 0.6, 1.1, 1), 'skinDark', one('Head'));
    add(ball(head.clone().add(V(s * 0.065, -0.005, 0.07)), 0.035), 'beard', one('Head'));
  }
  {
    const g = new THREE.ConeGeometry(0.017, 0.05, 8).rotateX(Math.PI / 2).translate(head.x, head.y + 0.005, head.z + 0.115);
    add(g, 'skinDark', one('Head'));
  }

  for (const side of ['Left', 'Right']) {
    const j = (n) => `${side}${n}`, s = side === 'Left' ? 1 : -1;
    // shoulders, sleeves, wrapped forearms, hands
    add(ball(at[j('Arm')], 0.072, 1, 0.95, 1), 'robe', one(j('Arm')));
    add(limb(at[j('Arm')], at[j('ForeArm')], 0.064, 0.052), 'robe', along(j('Shoulder'), j('Arm'), j('Arm'), j('ForeArm'), -0.3, 0.15));
    add(ball(at[j('ForeArm')], 0.052), 'robe', along(j('Arm'), j('ForeArm'), j('Arm'), j('ForeArm'), 0.96, 1.04));
    add(limb(at[j('ForeArm')], at[j('Hand')], 0.05, 0.038), 'cloth', along(j('Arm'), j('ForeArm'), j('ForeArm'), j('Hand'), -0.05, 0.12));
    add(limb(at[j('ForeArm')].clone().lerp(at[j('Hand')], 0.45), at[j('Hand')].clone().add(V(-s * 0.01, 0, 0)), 0.046, 0.04, 10, 1), 'wrap', one(j('ForeArm')));
    add(box(at[j('Hand')].clone().add(V(s * 0.05, -0.004, 0)), 0.1, 0.03, 0.08), 'skin', one(j('Hand')));
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) {
      for (let i = 1; i <= 3; i++) {
        const a = at[j(`Hand${f}${i}`)], b = at[j(`Hand${f}${i + 1}`)];
        add(limb(a, b, 0.0105, 0.0095, 6, 1), 'skin', one(j(`Hand${f}${i}`)));
      }
    }
    for (let i = 1; i <= 3; i++) add(limb(at[j(`HandThumb${i}`)], at[j(`HandThumb${i + 1}`)], 0.012, 0.011, 6, 1), 'skin', one(j(`HandThumb${i}`)));
    // legs in loose trousers, wrapped shins, boots
    add(limb(at[j('UpLeg')].clone().add(V(0, 0.05, 0)), at[j('Leg')], 0.098, 0.075, 12), 'robeDark', along('Hips', j('UpLeg'), j('UpLeg'), j('Leg'), -0.1, 0.2));
    add(ball(at[j('Leg')], 0.074), 'robeDark', along(j('UpLeg'), j('Leg'), j('UpLeg'), j('Leg'), 0.96, 1.04));
    add(limb(at[j('Leg')], at[j('Foot')], 0.072, 0.06, 12), 'robeDark', along(j('UpLeg'), j('Leg'), j('Leg'), j('Foot'), -0.05, 0.12));
    add(limb(at[j('Leg')].clone().lerp(at[j('Foot')], 0.5), at[j('Foot')].clone().add(V(0, 0.02, 0)), 0.064, 0.058, 12, 1), 'wrap', one(j('Leg')));
    add(box(at[j('Foot')].clone().add(V(0, -0.035, 0.035)), 0.09, 0.07, 0.17), 'boot', one(j('Foot')));
    add(box(at[j('ToeBase')].clone().add(V(0, 0.0, 0.025)), 0.085, 0.045, 0.09), 'boot', one(j('ToeBase')));
  }
  for (const g of parts) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
  return mergeGeometries(parts);
}

// --- his moves ---

const lerp = THREE.MathUtils.lerp;
const ease = (x) => THREE.MathUtils.smootherstep(x, 0, 1);
/** Between poses: a list of [seconds, pose] and the time; each pose is { joint: [x, y, z] degrees, at: [x, y, z] }. */
function keyed(list, t) {
  let i = 0;
  while (i < list.length - 2 && t > list[i + 1][0]) i++;
  const [ta, a] = list[i], [tb, b] = list[i + 1];
  const k = ease(THREE.MathUtils.clamp((t - ta) / Math.max(tb - ta, 1e-6), 0, 1));
  const out = {};
  for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const pa = a[name] ?? [0, 0, 0], pb = b[name] ?? [0, 0, 0];
    out[name] = [lerp(pa[0], pb[0], k), lerp(pa[1], pb[1], k), lerp(pa[2], pb[2], k)];
  }
  return out;
}

// how he stands when nothing is asked of him: arms down and a little bent, the staff hand a little forward
const STAND = {
  RightArm: [0, 8, 74], RightForeArm: [0, 22, 0], LeftArm: [0, -4, -76], LeftForeArm: [0, -14, 0],
  RightHand: [0, 0, 0], LeftHand: [0, 0, 0],
  RightUpLeg: [0, 0, -2], LeftUpLeg: [0, 0, 2], Spine: [2, 0, 0], Neck: [-2, 0, 0],
};
const plus = (...poses) => {
  const out = {};
  for (const p of poses) for (const [k, v] of Object.entries(p)) {
    if (k === 'at') { out.at = (out.at ?? [0, 0, 0]).map((x, i) => x + v[i]); continue; }
    const o = out[k] ?? [0, 0, 0];
    out[k] = [o[0] + v[0], o[1] + v[1], o[2] + v[2]];
  }
  return out;
};

/** One stepping move: round and round, `seconds` a round, covering `stride` m a round toward `way` (as he faces). */
function stepping({ seconds, stride, way, size, lean, arms, bob, knee }) {
  // (to the side, his legs go out and in; forward or back, they swing)
  const side = way === 'left' || way === 'right', back = way === 'back', dir = { forward: [0, 1], back: [0, -1], left: [1, 0], right: [-1, 0] }[way];
  return {
    seconds,
    pose(t) {
      const p = t / seconds, a = p * Math.PI * 2 * (back ? -1 : 1);
      const legs = {};
      for (const [side2, ph] of [['Left', 0], ['Right', Math.PI]]) {
        const ang = a + ph, swing = Math.sin(ang), lift = Math.max(0, Math.cos(ang * (back ? -1 : 1)));
        const k = 6 + knee * Math.pow(lift, 1.3);
        const thigh = side ? -k * 0.45 : -size * swing - k * 0.25;
        const out = side ? (way === 'left' ? 1 : -1) * size * 0.55 * swing : 0;
        legs[`${side2}UpLeg`] = [thigh, 0, out + (side2 === 'Left' ? 2 : -2)];
        legs[`${side2}Leg`] = [k, 0, 0];
        legs[`${side2}Foot`] = [-(thigh + k) * 0.75, 0, -out];
      }
      const s = Math.sin(a), twist = side ? 0 : 6 * s;
      return plus(STAND, legs, {
        Hips: [lean * 0.4, twist, side ? 3 * s : 0], Spine: [lean * 0.6, -twist * 0.6, 0], Spine1: [0, -twist * 0.5, 0], Neck: [-lean * 0.7, 0, 0],
        RightArm: [arms.swing * s, 0, -arms.out], RightForeArm: [0, arms.bend, 0],
        LeftArm: [-arms.swing * s, 0, arms.out], LeftForeArm: [0, -arms.bend, 0],
        at: [dir[0] * stride * p, -bob * (0.5 - 0.5 * Math.cos(a * 2)), dir[1] * stride * p],
      });
    },
  };
}

const MOVES = {};
for (const way of ['forward', 'back', 'left', 'right']) {
  MOVES[`standing walk ${way}`] = stepping({ seconds: 1.1, stride: 1.5, way, size: way === 'forward' || way === 'back' ? 24 : 16, lean: 2, arms: { swing: 14, out: 2, bend: 6 }, bob: 0.025, knee: 38 });
  MOVES[`standing run ${way}`] = stepping({ seconds: 0.72, stride: 2.9, way, size: way === 'forward' || way === 'back' ? 38 : 22, lean: way === 'forward' ? 10 : way === 'back' ? -4 : 4, arms: { swing: 30, out: 8, bend: 55 }, bob: 0.05, knee: 70 });
}
MOVES['standing sprint forward'] = stepping({ seconds: 0.6, stride: 3.9, way: 'forward', size: 48, lean: 18, arms: { swing: 42, out: 10, bend: 75 }, bob: 0.06, knee: 95 });

MOVES['standing idle'] = {
  seconds: 3,
  pose(t) {
    const b = Math.sin(t / 3 * Math.PI * 2);
    return plus(STAND, {
      Spine: [b * 1.2, 0, 0], Spine1: [b * 1.2, 0, 0], Neck: [-b, b * 2, 0], RightArm: [0, 0, -b * 1.5], LeftArm: [0, 0, b * 1.5],
      at: [0, -0.006 * (0.5 + 0.5 * b), 0],
    });
  },
};

MOVES['standing jump running'] = {
  seconds: 1.3,
  pose(t) {
    const list = [
      [0, { LeftUpLeg: [-20, 0, 0], LeftLeg: [40, 0, 0], RightUpLeg: [10, 0, 0], RightLeg: [20, 0, 0], Spine: [10, 0, 0], at: [0, -0.06, 0] }],
      [0.2, { LeftUpLeg: [-30, 0, 0], LeftLeg: [20, 0, 0], RightUpLeg: [20, 0, 0], RightLeg: [10, 0, 0], RightFoot: [30, 0, 0], Spine: [4, 0, 0], RightArm: [-30, 0, -20], LeftArm: [30, 0, 20], at: [0, 0.02, 0.4] }],
      [0.6, { LeftUpLeg: [-55, 0, 4], LeftLeg: [75, 0, 0], RightUpLeg: [-30, 0, -4], RightLeg: [85, 0, 0], RightFoot: [-10, 0, 0], Spine: [8, 0, 0], RightArm: [-10, 0, -35], LeftArm: [10, 0, 35], RightForeArm: [0, 30, 0], LeftForeArm: [0, -30, 0], at: [0, 0.05, 1.3] }],
      [1.0, { LeftUpLeg: [-30, 0, 2], LeftLeg: [40, 0, 0], RightUpLeg: [-12, 0, -2], RightLeg: [30, 0, 0], Spine: [6, 0, 0], RightArm: [0, 0, -20], LeftArm: [0, 0, 20], at: [0, 0.0, 2.0] }],
      [1.3, { LeftUpLeg: [-20, 0, 0], LeftLeg: [30, 0, 0], RightUpLeg: [-10, 0, 0], RightLeg: [25, 0, 0], Spine: [8, 0, 0], at: [0, -0.05, 2.4] }],
    ];
    return plus(STAND, keyed(list, t));
  },
};

// a spell thrown at once: the staff hand drawn back, and thrust out at 0.62 to 0.9 (QUICK in wizard.js)
MOVES['standing 1h magic attack 01'] = {
  seconds: 1.8,
  pose(t) {
    const rest = { RightArm: [0, 0, 0], RightForeArm: [0, 0, 0], Spine1: [0, 0, 0], Spine2: [0, 0, 0] };
    const back = { RightArm: [0, -42, -60], RightForeArm: [0, 70, 0], LeftArm: [0, 30, 10], Spine1: [-4, -16, 0], Spine2: [0, -10, 0], Neck: [0, 18, 0], LeftUpLeg: [-12, 0, 0], RightUpLeg: [10, 0, 0], LeftLeg: [14, 0, 0], RightLeg: [8, 0, 0] };
    const out = { RightArm: [0, 74, -74], RightForeArm: [0, -14, 0], LeftArm: [-10, -20, 6], Spine1: [6, 14, 0], Spine2: [4, 10, 0], Neck: [-6, -18, 0], LeftUpLeg: [-16, 0, 0], RightUpLeg: [12, 0, 0], LeftLeg: [18, 0, 0], RightLeg: [6, 0, 0] };
    const list = [[0, rest], [0.5, back], [0.62, back], [0.84, out], [1.2, out], [1.8, rest]];
    return plus(STAND, keyed(list, t));
  },
};

// a spell gathered (arms up and wide from 0.25 to 1.05) and let go (thrown forward after 1.05): BIG in wizard.js
MOVES['standing 2h magic attack 01'] = {
  seconds: 2.6,
  pose(t) {
    const rest = {};
    const legs = { LeftUpLeg: [-14, 0, 8], RightUpLeg: [8, 0, -8], LeftLeg: [16, 0, 0], RightLeg: [10, 0, 0], LeftFoot: [-2, 0, -8], RightFoot: [-10, 0, 8] };
    const up = { ...legs, RightArm: [0, 30, -104], RightForeArm: [0, 30, 0], LeftArm: [0, -30, 104], LeftForeArm: [0, -30, 0], Spine: [-4, 0, 0], Spine1: [-6, 0, 0], Spine2: [-4, 0, 0], Neck: [-12, 0, 0], at: [0, 0.02, 0] };
    const out = { ...legs, RightArm: [0, 82, -66], RightForeArm: [0, -6, 0], LeftArm: [0, -82, 66], LeftForeArm: [0, 6, 0], Spine: [6, 0, 0], Spine1: [10, 0, 0], Spine2: [4, 0, 0], Neck: [-10, 0, 0], at: [0, -0.04, 0.04] };
    const list = [[0, rest], [0.25, { ...legs, RightArm: [0, 30, -30], LeftArm: [0, -30, 30] }], [1.05, up], [1.32, out], [1.7, out], [2.25, rest], [2.6, rest]];
    return plus(STAND, keyed(list, t));
  },
};

// a ward held up before him (played at 0.2 to 1 s)
MOVES['standing block idle'] = {
  seconds: 2,
  pose(t) {
    const b = Math.sin(t * Math.PI);
    return plus(STAND, {
      RightArm: [0, 58, -58 - b * 2], RightForeArm: [0, 60, 0], LeftArm: [0, -68, 66 + b * 2], LeftForeArm: [0, -38, 0], LeftHand: [0, 0, 30],
      LeftUpLeg: [-16, 0, 6], RightUpLeg: [-6, 0, -6], LeftLeg: [24, 0, 0], RightLeg: [22, 0, 0], LeftFoot: [-8, 0, -6], RightFoot: [-16, 0, 6],
      Spine: [6, 0, 0], Spine1: [4 + b, 0, 0], Neck: [-10, 0, 0], at: [0, -0.05, 0],
    });
  },
};

// a blow taken from the front (played to about 0.6 s)
MOVES['standing react small from front'] = {
  seconds: 1.0,
  pose(t) {
    const hit = { Spine: [-10, 0, 0], Spine1: [-12, 6, 0], Spine2: [-8, 0, 0], Neck: [-14, -6, 0], RightArm: [-20, -10, -24], LeftArm: [-20, 10, 20], RightForeArm: [0, 40, 0], LeftForeArm: [0, -40, 0], LeftUpLeg: [6, 0, 0], RightUpLeg: [-10, 0, 0], LeftLeg: [12, 0, 0], RightLeg: [16, 0, 0], at: [0, -0.03, -0.12] };
    return plus(STAND, keyed([[0, {}], [0.14, hit], [0.4, hit], [1.0, {}]], t));
  },
};

// the last of him: he staggers and falls on his back, and lies there
MOVES['standing react death backward'] = {
  seconds: 2.2,
  pose(t) {
    const reel = { Spine: [-14, 0, 0], Spine1: [-10, 0, 0], Neck: [-20, 0, 0], RightArm: [-30, 0, -20], LeftArm: [-30, 0, 20], RightForeArm: [0, 30, 0], LeftForeArm: [0, -30, 0], LeftUpLeg: [-14, 0, 0], LeftLeg: [30, 0, 0], RightUpLeg: [4, 0, 0], RightLeg: [36, 0, 0], at: [0, -0.1, -0.3] };
    const down = { Hips: [-82, 0, 0], Spine: [-4, 0, 0], Spine1: [-2, 0, 0], Neck: [6, 10, 0], RightArm: [-10, -10, -10], LeftArm: [-6, 12, 14], RightForeArm: [0, 20, 0], LeftForeArm: [0, -14, 0], LeftUpLeg: [-14, 0, 8], LeftLeg: [24, 0, 0], RightUpLeg: [-4, 0, -6], RightLeg: [10, 0, 0], LeftFoot: [-20, 0, 0], RightFoot: [-10, 0, 0], at: [0, -HIPS_Y + 0.13, -0.75] };
    const list = [[0, {}], [0.45, reel], [1.15, { ...down, at: [0, -HIPS_Y + 0.2, -0.7] }], [1.35, { ...down, Hips: [-86, 0, 0] }], [2.2, down]];
    const p = keyed(list, t);
    // (his arms are left to fall as they will: from how he stands, not added to it, once he is down)
    const k = THREE.MathUtils.smoothstep(t, 0.6, 1.2);
    const p2 = plus(STAND, p);
    for (const j of ['RightArm', 'LeftArm']) p2[j] = p2[j].map((v, i) => lerp(v, (j === 'RightArm' ? [0, -10, 80] : [0, 10, -84])[i] + p[j][i] * 0.3, k));
    return p2;
  },
};

/** Every move as a clip: each joint's turn, and where his hips are, sampled at 30 a second. */
function clips(bones) {
  const out = [], e = new THREE.Euler(), q = new THREE.Quaternion();
  const names = JOINTS.map(([n]) => n).filter((n) => !/End$/.test(n) && !/Hand(Thumb|Index|Middle|Ring|Pinky)/.test(n));
  for (const [name, move] of Object.entries(MOVES)) {
    const frames = Math.round(move.seconds * FPS) + 1, times = new Float32Array(frames);
    const turns = Object.fromEntries(names.map((n) => [n, new Float32Array(frames * 4)])), hips = new Float32Array(frames * 3);
    for (let f = 0; f < frames; f++) {
      const t = Math.min(f / FPS, move.seconds);
      times[f] = t;
      const pose = move.pose(t);
      for (const n of names) {
        const a = pose[n] ?? [0, 0, 0];
        q.setFromEuler(e.set(a[0] * RAD, a[1] * RAD, a[2] * RAD, 'XYZ'));
        // (each frame's turn kept on the same side as the last, so that it is eased the short way round)
        if (f > 0) { const p = turns[n]; if (p[(f - 1) * 4] * q.x + p[(f - 1) * 4 + 1] * q.y + p[(f - 1) * 4 + 2] * q.z + p[(f - 1) * 4 + 3] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); }
        q.toArray(turns[n], f * 4);
      }
      const at = pose.at ?? [0, 0, 0], rest = bones.Hips.position;
      hips[f * 3] = rest.x + at[0]; hips[f * 3 + 1] = rest.y + at[1]; hips[f * 3 + 2] = rest.z + at[2];
    }
    const tracks = names.map((n) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, times, turns[n]));
    tracks.push(new THREE.VectorKeyframeTrack('Hips.position', times, hips));
    out.push(new THREE.AnimationClip(name, move.seconds, tracks));
  }
  return out;
}

/** The wizard as GLTFLoader would give him: { scene, animations }. */
export function makeFigure() {
  const { bones, at } = skeleton();
  const list = JOINTS.map(([n]) => bones[n]), index = Object.fromEntries(JOINTS.map(([n], i) => [n, i]));
  const rig = new THREE.Group();
  rig.name = 'Armature';
  rig.add(bones.Hips);
  // (his paint: one texel a colour, as the recorded figure's picture is sampled)
  // (the colours above are written as sRGB; THREE.Color holds them linear, so they are put back to sRGB for the texture)
  const data = new Uint8Array(NAMES.length * 4);
  NAMES.forEach((n, i) => { const s = new THREE.Color(PAINT[n]).getRGB(new THREE.Color(), THREE.SRGBColorSpace); data.set([Math.round(s.r * 255), Math.round(s.g * 255), Math.round(s.b * 255), 255], i * 4); });
  const map = new THREE.DataTexture(data, NAMES.length, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = map.minFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  const geometry = body(at, index);
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial({ map }));
  mesh.name = 'Wizard';
  rig.add(mesh);
  const scene = new THREE.Group();
  scene.add(rig);
  scene.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(list));
  return { scene, animations: clips(bones) };
}

/** His portrait for the duel's lives, painted on a canvas in his colours (the recorded figure's is taken from the game:
 *  tools/portrait.mjs). A data URL. */
export function portrait(size = 256) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d'), u = size / 100;
  const sky = g.createLinearGradient(0, 0, 0, size);
  sky.addColorStop(0, '#7fa6c9'); sky.addColorStop(0.6, '#a9c7a0'); sky.addColorStop(1, '#5e8a4a');
  g.fillStyle = sky; g.fillRect(0, 0, size, size);
  const shape = (fill, f) => { g.beginPath(); f(); g.fillStyle = fill; g.fill(); };
  const oval = (x, y, rx, ry) => () => g.ellipse(x * u, y * u, rx * u, ry * u, 0, 0, Math.PI * 2);
  // robe and its collar
  shape(PAINT.robe, () => { g.moveTo(8 * u, 100 * u); g.quadraticCurveTo(14 * u, 72 * u, 50 * u, 70 * u); g.quadraticCurveTo(86 * u, 72 * u, 92 * u, 100 * u); g.closePath(); });
  shape(PAINT.trim, oval(50, 74, 17, 6));
  shape(PAINT.trim, () => g.rect(47 * u, 74 * u, 6 * u, 26 * u));
  // neck, ears, head
  shape(PAINT.skin, () => g.rect(42 * u, 58 * u, 16 * u, 16 * u));
  shape(PAINT.skinDark, oval(27.5, 44, 4, 7));
  shape(PAINT.skinDark, oval(72.5, 44, 4, 7));
  const face = g.createRadialGradient(44 * u, 34 * u, 4 * u, 50 * u, 42 * u, 26 * u);
  face.addColorStop(0, '#f2c3a2'); face.addColorStop(1, PAINT.skin);
  shape(face, oval(50, 42, 22, 26));
  // topknot
  shape(PAINT.beard, oval(50, 15, 6, 5));
  shape(PAINT.beard, oval(50, 9, 3.5, 5));
  // beard and moustache, brows, eyes, nose
  shape(PAINT.beard, () => { g.moveTo(30 * u, 50 * u); g.quadraticCurveTo(32 * u, 66 * u, 50 * u, 96 * u); g.quadraticCurveTo(68 * u, 66 * u, 70 * u, 50 * u); g.quadraticCurveTo(50 * u, 60 * u, 30 * u, 50 * u); });
  shape(PAINT.beard, () => { g.moveTo(36 * u, 54 * u); g.quadraticCurveTo(50 * u, 46 * u, 64 * u, 54 * u); g.quadraticCurveTo(50 * u, 51 * u, 36 * u, 54 * u); });
  for (const s of [-1, 1]) {
    shape(PAINT.beard, () => { g.moveTo((50 + s * 4) * u, 34 * u); g.lineTo((50 + s * 16) * u, 32 * u); g.lineTo((50 + s * 15) * u, 35.5 * u); g.lineTo((50 + s * 4) * u, 36.5 * u); });
    shape(PAINT.eye, oval(50 + s * 9, 40, 2.2, 2.6));
  }
  shape(PAINT.skinDark, () => { g.moveTo(50 * u, 39 * u); g.lineTo(46 * u, 50 * u); g.lineTo(54 * u, 50 * u); g.closePath(); });
  return cv.toDataURL('image/png');
}
