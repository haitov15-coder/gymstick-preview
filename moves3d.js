// The exercise demonstrations in 3D for the second design: a jointed training figure performs nine movements
// with the Gymstick in a loop, and a drag turns it. The poses follow the photographs in the same section.
// Arms and legs are solved from where the hands and feet must be, so the hands stay on the stick or on the
// bands' loops, and the feet where the movement puts them. A classic script (three.js comes from
// vendor/three.classic.js), so it also runs when the page is opened as a file. Without WebGL nothing here
// runs and the block stays hidden, leaving the photographs on their own.
(function () {
const THREE = window.THREE;
if (!THREE) return;

const root = document.querySelector('[data-moves3d]');
if (!root) return;
const stage = root.querySelector('.moves3d__stage');
const canvas = root.querySelector('.moves3d__canvas');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch (e) {
  return;
}
root.hidden = false;

// the colours of the five levels, as in the product viewer
const LEVELS = {
  light: { rod: 0x3fae40, foam: 0x46b648, band: 0x38a03a },
  medium: { rod: 0x1f4fc0, foam: 0x2a62d6, band: 0x1a4eb2 },
  strong: { rod: 0xc9cdd1, foam: 0x1f1e1d, band: 0x1f1e1d },
  extra: { rod: 0xc9cdd1, foam: 0x9ea2a8, band: 0x9a9ea4 },
  super: { rod: 0xc9cdd1, foam: 0xb99547, band: 0xb08c3e },
};

// the figure's measures, in metres (about 1.75 m tall), and the stick's half length
const M = { upperArm: 0.28, forearm: 0.25, thigh: 0.44, shin: 0.42, hip: 0.095, shoulder: 0.185, spine: 0.475, stick: 0.64 };

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const ramp = (a, b, t) => smooth((t - a) / (b - a));

// Each movement: the time of its four parts (going, holding, returning, resting), where the camera stands,
// and the pose at any point u between its start (0) and its end (1). The figure faces +z and its left is +x.
//
// A pose starts from BASE and changes what it needs:
//   the hips (px, py, pz), the forward lean, the lean to the figure's left (side) and the turn of the chest,
//     how far the hips (pt) and the head (hp) follow the forward lean;
//   each foot: the ball's place (x, y, z), its turn, how far the heel is lifted, its sideways roll; how far
//     the knees open (knee) and where they point: forward (kz 1), or down and back (khl, khr, kz) as they do
//     on all fours;
//   the stick: its place on the chest (sx, sy, sz, syaw, sroll) or in the room (tx, ty, tz, tyaw, troll),
//     and which of the two counts (sw: 0 on the chest, 1 in the room);
//   the hands: where each grips the stick (gl, gr, along its length), where the wrist sits against it
//     (wy, wz), which way the grip is (gs: 1 from above, the thumbs toward the middle; -1 from below, the
//     thumbs outward; 0 as a staff, the thumbs up) and how far the fist rides up toward the wrist (hg, for hands that rest on a stick lying on the
//     floor), or a free place in the room for each (hl*, hr*) when they hold the bands' loops instead
//     (hf: 0 on the stick, 1 free); the direction the elbows point (ex, ey, ez);
//   each band's far end (bl, br): 0 at the foot loop, 1 in the hand.
const BASE = {
  px: 0, py: 0.922, pz: 0, lean: 0, side: 0, twist: 0, pt: 0.45, hp: 0.25,
  lx: 0.17, ly: 0, lz: 0.08, lyaw: 0.14, llift: 0, lroll: 0,
  rx: -0.17, ry: 0, rz: 0.08, ryaw: -0.14, rlift: 0, rroll: 0,
  knee: 0.12, khl: 0, khr: 0, kz: 1,
  sw: 0, sx: 0, sy: 0, sz: 0.2, syaw: 0, sroll: 0, tx: 0, ty: 0.0275, tz: 0, tyaw: 0, troll: 0,
  gl: 0.37, gr: -0.37, wy: -0.05, wz: 0, hg: 0, gs: 1,
  hf: 0, hlx: 0.2, hly: 1.2, hlz: 0.2, hrx: -0.2, hry: 1.2, hrz: 0.2,
  ex: 0.5, ey: -1, ez: 0,
  bl: 0, br: 0,
};
const pose = (changes) => Object.assign({}, BASE, changes);
// where the ankle sits over the ball of the foot (the jointed figure's foot; the trainer brings her own)
const ANKLE = { y: 0.085, z: -0.13 };
// feet that stand on the stick lying on the floor are lifted by the thickness of its foam grip
const ON_STICK = 0.045;
// how high the ball of a foot sits when its heel is lifted, so that the rounded toe of the shoe rests on the floor
const tiptoe = (lift) => Math.max(0, Math.hypot(0.0377 * Math.cos(lift), 0.046 * Math.sin(lift)) - (0.04 * Math.cos(lift) - 0.0225 * Math.sin(lift)));

const MOVES = {
  squat: {
    time: [1.5, 0.25, 1.2, 0.5],
    cam: { yaw: -0.62, y: 0.84, z: -0.04, half: 1.03 },
    // the stick rests in front, across the collarbones, the hands just outside the shoulders and the elbows down
    pose: (u) => pose({
      py: lerp(0.925, 0.5, u), pz: lerp(0, -0.25, u), lean: lerp(0.05, 0.56, u),
      lx: 0.2, lz: 0.09, lyaw: 0.21, rx: -0.2, rz: 0.09, ryaw: -0.21, knee: 0.3,
      sy: 0.035, sz: 0.155, gl: 0.26, gr: -0.26, wy: -0.055, wz: 0, ex: 0.5, ey: -1, ez: 0.35,
    }),
  },
  press: {
    time: [1.1, 0.3, 1.5, 0.45],
    cam: { yaw: -0.36, y: 1.01, z: 0, half: 1.2 },
    pose: (u) => pose({
      lean: lerp(0.02, -0.02, u),
      // the stick clears the face on its way up, then settles over the shoulders
      sy: lerp(0.04, 0.535, u), sz: 0.15 - 0.13 * ramp(0.55, 1, u), gl: 0.41, gr: -0.41, wy: -0.055, wz: 0,
      ex: lerp(0.5, 1, u), ey: -1, ez: lerp(0.4, 0.1, u),
    }),
  },
  lunge: {
    time: [1.5, 0.35, 1.3, 0.45],
    cam: { yaw: -1.0, y: 0.78, z: -0.08, half: 1.0 },
    pose: (u) => {
      // going down, the trunk turns to the front leg and the left hand (on the back leg's side) pushes the
      // stick forward until that arm is straight, while the right hand draws back to the ribs
      const push = smooth(u), lift = lerp(0.6, 1.2, u);
      return pose({
        py: lerp(0.82, 0.525, u), pz: lerp(-0.12, -0.15, u), lean: lerp(0.06, 0.14, u), twist: -0.6 * push,
        // the right foot in front, flat; the left behind, on its toes
        lx: 0.13, ly: tiptoe(lift), lz: -0.57, lyaw: 0, llift: lift, rx: -0.13, rz: 0.42, ryaw: 0, knee: 0,
        sx: 0.24 * push, sy: lerp(-0.07, -0.16, push), sz: lerp(0.3, 0.235, push), syaw: -0.25 * push, sroll: 0.16 * push,
        gl: 0.29, gr: -0.29, wy: -0.02, wz: -0.055, ex: lerp(1, 0.4, push), ey: lerp(-0.7, -0.3, push), ez: -push,
      });
    },
  },
  // standing curl: the elbows stay by the sides and the forearms swing the stick from the thighs to the chest
  curl: {
    time: [1.2, 0.3, 1.5, 0.45],
    cam: { yaw: -0.5, y: 0.9, z: 0, half: 1.06 },
    pose: (u) => {
      const a = lerp(-1.15, 0.6, u), sin = Math.sin(a), cos = Math.cos(a);   // the forearm's angle about the elbow
      return pose({
        lean: 0.02, lx: 0.14, rx: -0.14,
        sy: -0.275 + 0.3 * sin + 0.035 * cos, sz: 0.035 + 0.3 * cos - 0.035 * sin,
        gl: 0.16, gr: -0.16, gs: -1, wy: -(0.035 * cos + 0.05 * sin), wz: 0.035 * sin - 0.05 * cos,
        ex: 0.15, ey: -0.4, ez: -1,
      });
    },
  },
  // on all fours, the hands on the stick that lies on the floor: the back is level, one knee stays down and the
  // other leg lifts, knee bent, until the thigh is above the back and the sole faces up
  kick: {
    time: [1.3, 0.35, 1.4, 0.45],
    cam: { yaw: -1.25, y: 0.56, z: -0.24, half: 0.92 },
    pose: (u) => {
      const e = smooth(u);
      // the left thigh swings back from straight down, the shin from lying back to upright, the foot turns over
      const thigh = lerp(0.05, 2.11, e), shin = lerp(0.345, 1.57, e), pitch = lerp(1.45, 3.0, e);
      const ankleY = 0.5 - 0.44 * Math.cos(thigh) + 0.42 * Math.sin(shin), ankleZ = -0.25 - 0.44 * Math.sin(thigh) - 0.42 * Math.cos(shin);
      return pose({
        py: 0.5, pz: -0.25, lean: 1.44, pt: 0.95, hp: 0.85,
        lx: 0.095, ly: ankleY - (0.085 * Math.cos(pitch) + 0.13 * Math.sin(pitch)), lz: ankleZ - (0.085 * Math.sin(pitch) - 0.13 * Math.cos(pitch)), lyaw: 0, llift: pitch,
        rx: -0.095, ry: tiptoe(1.45), rz: -0.724, ryaw: 0, rlift: 1.45,
        knee: 0, khl: -1, khr: -1, kz: -0.6,
        sw: 1, tx: 0, ty: 0.0275, tz: 0.42,
        gl: 0.2, gr: -0.2, wy: 0.05, wz: 0, hg: 0.45, ex: 0.3, ey: -1, ez: 0,
      });
    },
  },
  // standing on the stick, the two loops held together behind the head: the arms straighten upward
  triceps: {
    time: [1.1, 0.3, 1.5, 0.45],
    cam: { yaw: -0.75, y: 1.02, z: 0, half: 1.22 },
    pose: (u) => pose({
      py: 0.922 + ON_STICK, lean: 0.03, lx: 0.15, ly: ON_STICK, rx: -0.15, ry: ON_STICK,
      sw: 1, tz: 0.01,
      hf: 1, hlx: lerp(0.045, 0.06, u), hly: lerp(1.56, 1.94, u), hlz: lerp(-0.17, -0.03, u) - 0.06 * Math.sin(Math.PI * u),
      hrx: -lerp(0.045, 0.06, u), hry: lerp(1.56, 1.94, u), hrz: lerp(-0.17, -0.03, u) - 0.06 * Math.sin(Math.PI * u),
      ex: 0.35, ey: 1, ez: 0.6, bl: 1, br: 1,
    }),
  },
  // standing on one leg, the stick held as a staff: the other leg lifts out to the side against its band,
  // and the body leans a little over the standing leg to balance it
  sideleg: {
    time: [1.3, 0.35, 1.4, 0.45],
    cam: { yaw: -0.12, y: 0.82, z: 0, half: 1.0 },
    pose: (u) => {
      const e = smooth(u);
      const a = lerp(0.14, 1.4, e), side = lerp(0.04, 0.12, e), px = lerp(0.09, 0.13, e);   // the right leg's angle away from upright
      const ankleX = px - 0.095 * Math.cos(side) - 0.845 * Math.sin(a), ankleY = 0.922 + 0.095 * Math.sin(side) - 0.845 * Math.cos(a);
      // the stick leans from the floor on the left up to the front of the waist: its foot stays where it is
      // planted and its top follows the body. The right hand holds the top, the left hand just under it; the
      // top end's band runs down in front of the standing leg to its foot
      const topX = px + 0.06, topZ = 0.3, footX = 0.88, footZ = 0.36;
      const topY = 0.02 + Math.sqrt(1.28 * 1.28 - (footX - topX) ** 2 - (footZ - topZ) ** 2);
      return pose({
        px, side, lean: 0.03,
        lx: 0.07, lz: 0.01, lyaw: 0.1,
        rx: ankleX - 0.085 * Math.sin(a), ry: ankleY - 0.085 * Math.cos(a), rz: 0.16, ryaw: 0, rroll: -a, knee: 0,
        sw: 1, tx: (topX + footX) / 2, ty: (topY + 0.02) / 2, tz: (topZ + footZ) / 2,
        tyaw: Math.atan2(footZ - topZ, topX - footX), troll: Math.asin((topY - 0.02) / 1.28),
        gl: 0.5, gr: 0.6, gs: 0, wy: 0, wz: 0.05, ex: 0.6, ey: -1, ez: 0.8,
      });
    },
  },
  // standing on the stick with the loops in the hands: down into a squat while the arms reach forward
  reach: {
    time: [1.5, 0.3, 1.3, 0.5],
    cam: { yaw: -0.85, y: 0.86, z: 0.05, half: 1.03 },
    pose: (u) => pose({
      py: lerp(0.922 + ON_STICK, 0.56, u), pz: lerp(0, -0.26, u), lean: lerp(0.05, 0.55, u),
      lx: 0.19, ly: ON_STICK, lz: 0.09, lyaw: 0.2, rx: -0.19, ry: ON_STICK, rz: 0.09, ryaw: -0.2, knee: 0.3,
      sw: 1, tz: 0.02,
      hf: 1, hlx: lerp(0.05, 0.04, u), hly: lerp(1.3, 0.965, u), hlz: lerp(0.2, 0.49, u),
      hrx: -lerp(0.05, 0.04, u), hry: lerp(1.3, 0.965, u), hrz: lerp(0.2, 0.49, u),
      ex: 0.6, ey: -1, ez: 0, bl: 1, br: 1,
    }),
  },
  // in a half squat with a loop in each hand, the stick lying lengthwise under the left foot: the left hand stays
  // in front of the chest with the band from the stick's front end, and the right presses straight up from beside
  // the shoulder, its band stretching up behind the back from the stick's rear end
  onearm: {
    time: [1.1, 0.3, 1.5, 0.45],
    cam: { yaw: -1.25, y: 0.95, z: -0.03, half: 1.16 },
    pose: (u) => {
      const py = 0.83, pz = -0.16, lean = 0.26;
      const cy = py + 0.475 * Math.cos(lean), cz = pz + 0.475 * Math.sin(lean);   // the base of the neck
      return pose({
        py, pz, lean, lx: 0.17, ly: ON_STICK, lz: 0.16, lyaw: 0, rx: -0.17, rz: 0.02, ryaw: -0.2, knee: 0.25,
        sw: 1, tx: 0.17, tz: 0.02, tyaw: -Math.PI / 2,
        hf: 1, hlx: 0.07, hly: cy - 0.155, hlz: cz + 0.17,
        hrx: -lerp(0.32, 0.24, u), hry: cy + lerp(0.1, 0.51, u), hrz: cz + lerp(-0.02, 0.024, u),
        ex: 0.6, ey: -1, ez: 0.2, bl: 1, br: 1,
      });
    },
  },
};

// ---------- the scene ----------
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.1, 40);

// studio light: a soft sky, a key from the camera's side, a fill, a rim from behind
const sky = new THREE.HemisphereLight(0xffffff, 0x9fa3aa, 0.95);
scene.add(sky);
const key = new THREE.DirectionalLight(0xffffff, 2.1);
key.position.set(-2.4, 4.8, 3.4);
scene.add(key);
// The floor shadow is thrown from almost overhead by a light that gives no light of its own, as under a studio's
// big soft box: it stays under the figure, soft at the edges, and the figure throws no hard shadow on itself.
const shade = new THREE.DirectionalLight(0xffffff, 0);
shade.position.set(-0.6, 6, 0.8);
shade.castShadow = true;
shade.shadow.mapSize.set(1024, 1024);
Object.assign(shade.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 12 });
shade.shadow.radius = 7;
shade.shadow.blurSamples = 16;
shade.shadow.bias = -0.0004;
scene.add(shade);
const fill = new THREE.DirectionalLight(0xffffff, 0.5);
fill.position.set(3, 1.6, 2);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 0.7);
rim.position.set(1.6, 3, -4);
scene.add(rim);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.3 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// ---------- materials ----------
const skin = new THREE.MeshStandardMaterial({ color: 0xf0f0ee, roughness: 0.8 });
const joint = new THREE.MeshStandardMaterial({ color: 0xbfc3c9, roughness: 0.6 });
const shoe = new THREE.MeshStandardMaterial({ color: 0x7d838b, roughness: 0.85 });
const dark = new THREE.MeshStandardMaterial({ color: 0x1b1a19, roughness: 0.55 });
const red = new THREE.MeshStandardMaterial({ color: 0xea0029, roughness: 0.5 });
const rodMat = new THREE.MeshStandardMaterial({ color: LEVELS.strong.rod, roughness: 0.3, metalness: 0.1 });
const foamMat = new THREE.MeshStandardMaterial({ color: LEVELS.strong.foam, roughness: 0.95 });
const bandMat = new THREE.MeshStandardMaterial({ color: LEVELS.strong.band, roughness: 0.4 });

// ---------- the figure's parts ----------
const figure = new THREE.Group();
scene.add(figure);
const part = (geo, mat, parent = figure) => {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
};
// a limb hangs from its own origin down the -y axis, so it only has to be put at a joint and pointed at the next
const limb = (rTop, rBottom, length) => part(new THREE.CylinderGeometry(rTop, rBottom, length, 28).translate(0, -length / 2, 0), skin);
const ball = (r, mat = joint) => part(new THREE.SphereGeometry(r, 28, 18), mat);
const solid = (r, sx, sy, sz, mat = skin) => { const m = ball(r, mat); m.scale.set(sx, sy, sz); return m; };

// the chest is turned on a lathe: narrow at the waist, widest under the shoulders, closing toward the neck
const chestProfile = [[0, -0.18], [0.085, -0.176], [0.122, -0.13], [0.146, -0.04], [0.166, 0.06], [0.164, 0.112], [0.132, 0.152], [0.07, 0.172], [0, 0.176]]
  .map(([r, y]) => new THREE.Vector2(r, y));
const chestGeo = new THREE.LatheGeometry(chestProfile, 40);
chestGeo.scale(1.12, 1, 0.68);
chestGeo.computeVertexNormals();

const body = {
  pelvis: solid(0.14, 1.12, 0.74, 0.82),
  waist: solid(0.118, 1.1, 1, 0.8),
  chest: part(chestGeo, skin),
  neck: limb(0.05, 0.046, 0.13),
  head: solid(0.105, 0.92, 1.1, 1),
};

// a darker band across the face, so it is clear which way the figure looks when it is turned
const visor = new THREE.Mesh(new THREE.SphereGeometry(0.1066, 28, 12, Math.PI / 2 - 0.78, 1.56, 1.16, 0.5), joint);
body.head.add(visor);

const SIDES = [1, -1].map((sign) => {
  const foot = new THREE.Group();
  figure.add(foot);
  // the shoe lies along z from the heel (-0.19) to the toe (+0.07), its origin under the ball of the foot
  const sole = part(new THREE.CapsuleGeometry(0.046, 0.165, 8, 20).rotateX(Math.PI / 2), shoe, foot);
  sole.scale.set(1.05, 0.82, 1);
  sole.position.set(0, 0.04, -0.06);
  // the foot loop of the band, with its red label on the outer side
  const strap = new THREE.Group();
  foot.add(strap);
  // a flat webbing loop round the middle of the shoe, with its buckle on the outer side
  const loop = part(new THREE.TorusGeometry(0.05, 0.0035, 10, 48), dark, strap);
  loop.scale.set(1.24, 1.3, 3.4);
  loop.position.set(0, 0.058, -0.06);
  part(new THREE.BoxGeometry(0.006, 0.026, 0.026), red, strap).position.set(sign * 0.062, 0.05, -0.06);
  return {
    sign, foot, strap, sole, armHint: new THREE.Vector3(), legHint: new THREE.Vector3(),
    v: Object.fromEntries(['shoulder', 'elbow', 'wrist', 'grip', 'hand', 'hold', 'end', 'far', 'hip', 'knee', 'ankle', 'ball', 'loop'].map((k) => [k, new THREE.Vector3()])),
    footQ: new THREE.Quaternion(),
    shoulderBall: ball(0.06), upperArm: limb(0.048, 0.04, M.upperArm), elbowBall: ball(0.043), forearm: limb(0.039, 0.03, M.forearm),
    fist: solid(0.047, 0.86, 1, 1),
    hipBall: ball(0.08), thigh: limb(0.076, 0.056, M.thigh), kneeBall: ball(0.058), shin: limb(0.054, 0.04, M.shin), ankleBall: ball(0.043),
    // a band is too thin for its shadow to be more than a stray line on the floor
    band: Object.assign(part(new THREE.CylinderGeometry(1, 1, 1, 14), bandMat), { castShadow: false }),
  };
});

// ---------- the stick: the rod, its foam grip, the end caps with the red labels ----------
const stick = new THREE.Group();
figure.add(stick);
const along = (geo) => geo.rotateZ(Math.PI / 2);
part(along(new THREE.CylinderGeometry(0.0165, 0.0165, 1.3, 28)), rodMat, stick);
part(along(new THREE.CapsuleGeometry(0.0275, 0.66, 8, 28)), foamMat, stick);
for (const s of [1, -1]) {
  part(along(new THREE.CylinderGeometry(0.0205, 0.0205, 0.03, 24)), dark, stick).position.x = s * 0.652;
  part(along(new THREE.CylinderGeometry(0.019, 0.019, 0.012, 24)), red, stick).position.x = s * 0.606;
  part(new THREE.SphereGeometry(0.0145, 16, 12), dark, stick).position.x = s * M.stick;
}

// ---------- solving a pose ----------
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), DOWN = new THREE.Vector3(0, -1, 0);
const J = Object.fromEntries(['pelvis', 'waist', 'chest', 'collar', 'neck', 'head', 'stick'].map((k) => [k, new THREE.Vector3()]));
const Q = Object.fromEntries(['pelvis', 'waist', 'chest', 'head', 'stick'].map((k) => [k, new THREE.Quaternion()]));
const spine = new THREE.Vector3(), axis = new THREE.Vector3(), hint = new THREE.Vector3();
const tA = new THREE.Vector3(), tB = new THREE.Vector3(), tC = new THREE.Vector3(), tQ = new THREE.Quaternion(), qRoom = new THREE.Quaternion();

// a turn about the upright axis, then a tilt about the side axis, then (for the trunk) a turn about its own length
const turn = (out, yaw, pitch, roll = 0) => {
  out.setFromAxisAngle(Y, yaw).multiply(tQ.setFromAxisAngle(X, pitch));
  return roll ? out.multiply(tQ.setFromAxisAngle(Y, roll)) : out;
};

// the middle joint of a two-part limb (elbow, knee): from the root and where the end must be, bent toward `toward`
const bend = (from, to, a, b, toward, out) => {
  tA.subVectors(to, from);
  let d = tA.length() || 1e-6;
  tA.divideScalar(d);
  d = Math.min(a + b - 0.002, Math.max(Math.abs(a - b) + 0.002, d));
  const run = (a * a - b * b + d * d) / (2 * d);
  const rise = Math.sqrt(Math.max(0, a * a - run * run));
  tB.copy(toward).addScaledVector(tA, -toward.dot(tA));
  if (tB.lengthSq() < 1e-8) tB.set(0, 0, 1);
  tB.normalize();
  return out.copy(from).addScaledVector(tA, run).addScaledVector(tB, rise);
};

const solve = (p) => {
  // the trunk: the hips tilt less than the chest, and the turn builds up along the spine; the head stays up
  turn(Q.pelvis, 0, p.lean * p.pt);
  turn(Q.waist, 0, p.lean * (0.62 + 0.4 * p.pt), p.twist * 0.4);
  turn(Q.chest, 0, p.lean, p.twist);
  turn(Q.head, p.twist * 0.45, p.lean * p.hp);
  J.pelvis.set(p.px, p.py, p.pz);
  spine.set(0, Math.cos(p.lean), Math.sin(p.lean));
  if (p.side) {
    // a lean to the figure's left tips the hips and the trunk together; the head rights itself part of the way
    for (const q of [Q.pelvis, Q.waist, Q.chest]) q.premultiply(tQ.setFromAxisAngle(Z, -p.side));
    Q.head.premultiply(tQ.setFromAxisAngle(Z, -p.side * 0.4));
    spine.applyAxisAngle(Z, -p.side);
  }
  J.waist.copy(J.pelvis).addScaledVector(spine, 0.19);
  J.chest.copy(J.pelvis).addScaledVector(spine, 0.36);
  J.collar.copy(J.pelvis).addScaledVector(spine, M.spine);
  J.neck.copy(J.pelvis).addScaledVector(spine, M.spine + 0.03);
  J.head.set(0, 0.195, 0.012).applyQuaternion(Q.head).add(J.neck);

  // the stick rides on the chest (and may turn against it) or lies in the room; a pose can stand between the two
  Q.stick.copy(Q.chest).multiply(tQ.setFromAxisAngle(Y, p.syaw)).multiply(tQ.setFromAxisAngle(Z, p.sroll));
  J.stick.set(p.sx, p.sy, p.sz).applyQuaternion(Q.chest).add(J.collar);
  if (p.sw > 0) {
    qRoom.setFromAxisAngle(Y, p.tyaw).multiply(tQ.setFromAxisAngle(Z, p.troll));
    Q.stick.slerp(qRoom, p.sw);
    J.stick.lerp(tA.set(p.tx, p.ty, p.tz), p.sw);
  }
  axis.copy(X).applyQuaternion(Q.stick);
  for (const s of SIDES) {
    const k = s.sign, v = s.v, left = k > 0;
    // the hand sits on the stick, or holds a band's loop at a place of its own; the elbow follows
    v.shoulder.set(k * M.shoulder, 0, 0).applyQuaternion(Q.chest).add(J.collar);
    v.grip.copy(J.stick).addScaledVector(axis, left ? p.gl : p.gr);
    v.wrist.set(0, p.wy, p.wz).applyQuaternion(Q.stick).add(v.grip);
    v.hand.copy(v.grip).lerp(v.wrist, p.hg);
    v.hold.copy(v.grip);   // what a closing fist holds: the stick's own line, or the loop
    if (p.hf > 0) {
      tA.set(left ? p.hlx : p.hrx, left ? p.hly : p.hry, left ? p.hlz : p.hrz);
      v.wrist.lerp(tA, p.hf);
      v.hand.lerp(tA, p.hf);
      v.hold.lerp(tA, p.hf);
    }
    hint.set(k * p.ex, p.ey, p.ez).applyQuaternion(Q.chest);
    s.armHint.copy(hint);
    bend(v.shoulder, v.wrist, M.upperArm, M.forearm, hint, v.elbow);
    v.end.copy(J.stick).addScaledVector(axis, k * M.stick);

    // the foot stays where the pose puts it, on the floor or in the air; the knee follows the toes
    const yaw = left ? p.lyaw : p.ryaw;
    turn(s.footQ, yaw, left ? p.llift : p.rlift).multiply(tQ.setFromAxisAngle(Z, left ? p.lroll : p.rroll));
    v.ball.set(left ? p.lx : p.rx, left ? p.ly : p.ry, left ? p.lz : p.rz);
    v.ankle.set(0, ANKLE.y, ANKLE.z).applyQuaternion(s.footQ).add(v.ball);
    v.hip.set(k * M.hip, 0, 0).applyQuaternion(Q.pelvis).add(J.pelvis);
    hint.set(k * p.knee, left ? p.khl : p.khr, p.kz).applyAxisAngle(Y, yaw);
    s.legHint.copy(hint);
    bend(v.hip, v.ankle, M.thigh, M.shin, hint, v.knee);
    v.loop.set(k * 0.058, 0.074, -0.07).applyQuaternion(s.footQ).add(v.ball);
    // the loop's ring sits on the outer side of the foot; a band that pulls from the inner side draws it round
    tC.set(0, 0.043, -0.07).applyQuaternion(s.footQ).add(v.ball);
    tB.subVectors(v.end, tC).applyQuaternion(tQ.copy(s.footQ).invert());
    const round = ramp(0.1, -0.5, (k * tB.x) / (tB.length() || 1));
    if (round > 0) {
      const reach = Math.min(0.058 / (Math.abs(tB.x) || 1e-6), 0.037 / (Math.abs(tB.y) || 1e-6));
      v.loop.lerp(tA.set(tB.x * reach, 0.043 + tB.y * reach, -0.07).applyQuaternion(s.footQ).add(v.ball), round);
    }

    // the band runs from the stick's end to the loop: on the foot, or in the hand
    s.inHand = left ? p.bl : p.br;
    s.along = left ? p.gl : p.gr;
    s.style = p.gs;
    v.far.copy(v.loop).lerp(v.hand, s.inHand);
  }
};

// the mean length of the two bands in the pose just solved
const bandLength = () => (SIDES[0].v.end.distanceTo(SIDES[0].v.far) + SIDES[1].v.end.distanceTo(SIDES[1].v.far)) / 2;

const aim = (mesh, from, to) => {
  mesh.position.copy(from);
  mesh.quaternion.setFromUnitVectors(DOWN, tA.subVectors(to, from).normalize());
};

const place = () => {
  body.pelvis.position.set(0, 0.05, 0).applyQuaternion(Q.pelvis).add(J.pelvis);
  body.pelvis.quaternion.copy(Q.pelvis);
  body.waist.position.copy(J.waist);
  body.waist.quaternion.copy(Q.waist);
  body.chest.position.copy(J.chest);
  body.chest.quaternion.copy(Q.chest);
  aim(body.neck, J.neck, J.head);
  body.head.position.copy(J.head);
  body.head.quaternion.copy(Q.head);
  stick.position.copy(J.stick);
  stick.quaternion.copy(Q.stick);
  for (const s of SIDES) {
    const v = s.v;
    s.shoulderBall.position.copy(v.shoulder);
    aim(s.upperArm, v.shoulder, v.elbow);
    s.elbowBall.position.copy(v.elbow);
    aim(s.forearm, v.elbow, v.wrist);
    s.fist.position.copy(v.hand);
    s.fist.quaternion.copy(Q.stick);
    s.hipBall.position.copy(v.hip);
    aim(s.thigh, v.hip, v.knee);
    s.kneeBall.position.copy(v.knee);
    aim(s.shin, v.knee, v.ankle);
    s.ankleBall.position.copy(v.ankle);
    s.foot.position.copy(v.ball);
    s.foot.quaternion.copy(s.footQ);
    // the loop is drawn on the foot only while the foot wears it
    s.strap.visible = s.inHand < 0.98;
    s.strap.scale.setScalar(Math.max(0.001, 1 - s.inHand));
    // a band is a straight line from the stick's end to its loop, and it thins as it is pulled longer
    tA.subVectors(v.far, v.end);
    const length = tA.length();
    const r = 0.0098 * Math.sqrt(1 / length);
    s.band.position.copy(v.end).addScaledVector(tA, 0.5);
    s.band.quaternion.setFromUnitVectors(Y, tA.divideScalar(length));
    s.band.scale.set(r, length, r);
  }
};

// how long the bands are at the two ends of each movement, for the stretch meter
const measureBands = () => {
  for (const move of Object.values(MOVES)) {
    let min = Infinity, max = 0;
    for (let i = 0; i <= 24; i++) {
      solve(fit(move.pose(i / 24)));
      const length = bandLength();
      min = Math.min(min, length);
      max = Math.max(max, length);
    }
    move.band = { min, span: Math.max(0.001, max - min) };
  }
};

// ---------- the trainer: a scanned, rigged figure (avatar/avatar.glb) that takes over from the jointed one ----------
// The movements stay as they are: the jointed figure's solver says how the trunk turns, where the hands must be
// and where the feet stand. The trainer's trunk takes those turns; her arms and legs are aimed again from her
// own shoulders and hips, so her fists close on the stick or the loops and her feet meet the floor. She is a
// little smaller than the jointed figure, so the places in a pose are drawn in by FIT; the stick keeps its size.
const FIT = 0.95;
// how she is lit and how her surfaces take the light
const LOOK = { exposure: 0.85, sky: 0.2, key: 2.6, fill: 0.25, rim: 0.9, env: 0.5, rough: 0.65, normal: 0.6 };
// what her fists close around: the stick's foam grip, or its bare rod further out; a band's loop needs no room
const GRIP = { foam: 0.0275, rod: 0.0165, skin: 0.0015, rodShare: 0.5 };
const SHRUG = 0.5;  // of the way from the collarbone's line to a raised arm's, how far the collarbone goes
const TURN = 9;    // how fast any joint may turn, in radians a second
const SWING = 6;   // how fast an elbow or a knee may swing round its limb, in radians a second
const TWIST_SHARE = 0.5;   // of a turned hand, how much the forearm takes; the wrist takes the rest
const SPATIAL = ['px', 'py', 'pz', 'lx', 'ly', 'lz', 'rx', 'ry', 'rz', 'sx', 'sy', 'sz', 'tx', 'tz', 'hlx', 'hly', 'hlz', 'hrx', 'hry', 'hrz'];
let avatar = null;
const fit = (p) => {
  if (!avatar) return p;
  const out = Object.assign({}, p);
  for (const k of SPATIAL) out[k] *= FIT;
  return out;
};

const BONES = ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head'];
for (const side of ['Left', 'Right']) for (const b of ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase']) BONES.push(side + b);

const mA = new THREE.Matrix4(), mB = new THREE.Matrix4();
const fA = new THREE.Vector3(), fB = new THREE.Vector3(), fC = new THREE.Vector3(), fD = new THREE.Vector3(), fQ = new THREE.Quaternion();
const gA = new THREE.Vector3(), gB = new THREE.Vector3(), gC = new THREE.Vector3(), gW = new THREE.Vector3(), gT = new THREE.Vector3();
const gS = new THREE.Quaternion(), gL = new THREE.Quaternion(), gU = new THREE.Quaternion(), gQ = new THREE.Quaternion();

// an upright frame for a limb part: along the part, across it inside the plane the limb bends in, and that
// plane's own direction. The plane is always known, so the part never spins about its length on its own.
const planeFrame = (along, normal, out) => {
  fC.copy(normal).addScaledVector(along, -normal.dot(along));
  if (fC.lengthSq() < 1e-10) fC.set(along.y, along.z, along.x).cross(along);
  fC.normalize();
  fB.crossVectors(fC, along);
  return out.makeBasis(along, fB, fC);
};
const basis = (x, y, out) => out.makeBasis(x, y, fC.crossVectors(x, y));

// Her hands are closed fists in the scan, and the scan has no finger bones. Each fist is read once: the line
// its fingers close around (through the fist, from the little finger's side to the thumb's), and where that
// line sits from the wrist. A second shape of each fist is kept beside the first: opened just enough to
// close around the stick's foam grip instead of on itself.
const readFists = (skin, bone, rest) => {
  const geo = skin.geometry, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const bones = skin.skeleton.bones;
  skin.updateMatrixWorld(true);
  skin.skeleton.update();
  // from the model's own terms to the room, as she stands in the file (the same for every point)
  const T = new THREE.Matrix4().multiplyMatrices(skin.matrixWorld, skin.bindMatrixInverse)
    .multiply(new THREE.Matrix4().multiplyMatrices(bones[0].matrixWorld, skin.skeleton.boneInverses[0])).multiply(skin.bindMatrix);
  const Ti = T.clone().invert();
  const weight = (i, b) => (si.getX(i) === b ? sw.getX(i) : 0) + (si.getY(i) === b ? sw.getY(i) : 0) + (si.getZ(i) === b ? sw.getZ(i) : 0) + (si.getW(i) === b ? sw.getW(i) : 0);
  const out = {}, morphs = [];
  const p = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3();
  for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
    const hb = bones.indexOf(bone[side + 'Hand']);
    const W = rest[side + 'Hand'].p, arm = W.clone().sub(rest[side + 'ForeArm'].p).normalize();
    const pts = [];
    for (let i = 0; i < pos.count; i++) {
      const w = weight(i, hb);
      if (w < 0.05) continue;
      p.fromBufferAttribute(pos, i).applyMatrix4(T);
      pts.push({ i, w, p: p.clone(), u: d.subVectors(p, W).dot(arm) });
    }
    const hand = pts.filter((x) => x.w > 0.5);
    if (hand.length < 50) return null;
    const reachU = Math.max(...hand.map((x) => x.u));
    const fist = hand.filter((x) => x.u > 0.3 * reachU);
    const c = fist.reduce((a, x) => a.add(x.p), new THREE.Vector3()).multiplyScalar(1 / fist.length);
    // across the arm, the fist is widest along the knuckles: that is the line it closes around
    const cov = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const x of fist) {
      d.subVectors(x.p, c);
      d.addScaledVector(arm, -d.dot(arm));
      const e = [d.x, d.y, d.z];
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) cov[a * 3 + b] += e[a] * e[b];
    }
    const C = new THREE.Matrix3().fromArray(cov);
    const across = new THREE.Vector3(0.61, 0.33, 0.72);
    for (let it = 0; it < 200; it++) across.applyMatrix3(C).normalize();
    across.addScaledVector(arm, -across.dot(arm)).normalize();
    // the thumb's side: in front when the hands hang as if carrying something, else away from the body
    const front = Math.abs(across.z) > 0.5 ? across.z : across.x * sign;
    if (front * FIST_THUMB[side] < 0) across.negate();
    // the fist's other shape: every point moves out from the line, the nearest the most, so the hollow of the
    // fist becomes a tunnel the size of the foam and the fingers keep their order around it
    const delta = new Float32Array(pos.count * 3);
    const R1 = GRIP.foam + GRIP.skin;
    for (const x of pts) {
      d.subVectors(x.p, c);
      d.addScaledVector(across, -d.dot(across));
      const r = d.length();
      if (r < 1e-6) continue;
      const push = (Math.sqrt(r * r + R1 * R1) - r) * ramp(0.1 * reachU, 0.36 * reachU, x.u) * x.w;
      q.copy(x.p).addScaledVector(d, push / r).applyMatrix4(Ti);
      p.fromBufferAttribute(pos, x.i);
      delta[x.i * 3] = q.x - p.x; delta[x.i * 3 + 1] = q.y - p.y; delta[x.i * 3 + 2] = q.z - p.z;
    }
    morphs.push(new THREE.BufferAttribute(delta, 3));
    // in the hand bone's own terms: where the fist holds, the line it holds along, the forearm's way
    const back = rest[side + 'Hand'].q.clone().invert();
    const aL = across.clone().applyQuaternion(back), fL = arm.clone().applyQuaternion(back);
    const fPerp = fL.clone().addScaledVector(aL, -fL.dot(aL)).normalize();
    out[side] = {
      grip: c.clone().sub(W).applyQuaternion(back), across: aL, along: fL,
      stickT: basis(aL, fPerp, new THREE.Matrix4()).transpose(),
      restC: c.clone(), restA: across.clone(),
    };
  }
  geo.morphAttributes.position = morphs;
  geo.morphTargetsRelative = true;
  skin.updateMorphTargets();
  return out;
};
// The scan's rig hangs part of the chest and of the top's fabric on the upper arms, so a raised arm drags
// them up like a cape. Whatever lies on the body's side of a shoulder joint is handed from the upper arm to
// the collarbone, more the further in it lies; the arm keeps the shoulder's cap and everything beyond.
const easeShoulders = (skin, bone, rest) => {
  const geo = skin.geometry, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const bones = skin.skeleton.bones;
  skin.updateMatrixWorld(true);
  skin.skeleton.update();
  const T = new THREE.Matrix4().multiplyMatrices(skin.matrixWorld, skin.bindMatrixInverse)
    .multiply(new THREE.Matrix4().multiplyMatrices(bones[0].matrixWorld, skin.skeleton.boneInverses[0])).multiply(skin.bindMatrix);
  const index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    index.set([si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], i * 4);
    weight.set([sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)], i * 4);
  }
  const p = new THREE.Vector3();
  for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
    const arm = bones.indexOf(bone[side + 'Arm']), collar = bones.indexOf(bone[side + 'Shoulder']);
    const joint = rest[side + 'Arm'].p;
    for (let i = 0; i < pos.count; i++) {
      let a = -1, c = -1, free = -1;
      for (let k = 0; k < 4; k++) {
        const b = index[i * 4 + k], w = weight[i * 4 + k];
        if (b === arm && w > 0) a = k; else if (b === collar && w > 0) c = k; else if (w === 0) free = k;
      }
      if (a < 0) continue;
      p.fromBufferAttribute(pos, i).applyMatrix4(T);
      const inward = (joint.x - p.x) * sign;   // how far on the body's side of the joint
      const give = ramp(-0.005, EASE, inward) * weight[i * 4 + a];
      if (give <= 0) continue;
      if (c < 0) { if (free < 0) continue; c = free; index[i * 4 + c] = collar; }
      weight[i * 4 + a] -= give;
      weight[i * 4 + c] += give;
    }
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
};
const EASE = 0.045;

// which way the thumbs lie on the fist's line, if the scan is read the wrong way round
const FIST_THUMB = { Left: 1, Right: 1 };

const setupAvatar = (gltf) => {
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  const bone = {};
  let skin = null;
  model.traverse((o) => {
    if (o.isBone) bone[o.name] = o;
    if (o.isSkinnedMesh && !skin) skin = o;
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      const m = o.material;
      if (m) {
        // skin and cloth: no metal, and a soft, broad sheen instead of the scan's wet shine
        m.metalness = 0;
        m.metalnessMap = null;
        m.roughnessMap = null;
        m.roughness = LOOK.rough;
        if (m.normalScale) m.normalScale.setScalar(LOOK.normal);
        m.envMapIntensity = LOOK.env;
        m.needsUpdate = true;
      }
    }
  });
  if (!skin || BONES.some((n) => !bone[n])) return;

  // how she stands in the file: every bone's place and turn in the room
  const rest = {};
  for (const n of BONES) {
    rest[n] = { p: bone[n].getWorldPosition(new THREE.Vector3()), q: bone[n].getWorldQuaternion(new THREE.Quaternion()), local: bone[n].quaternion.clone() };
  }
  const unit = bone.Hips.getWorldScale(new THREE.Vector3()).x;
  easeShoulders(skin, bone, rest);
  const fists = readFists(skin, bone, rest);
  if (!fists) return;
  const P = (n) => rest[n].p;
  const dist = (a, b) => P(a).distanceTo(P(b));
  const mid = (a, b) => P(a).clone().add(P(b)).multiplyScalar(0.5);
  const hipC = mid('LeftUpLeg', 'RightUpLeg'), armC = mid('LeftArm', 'RightArm');

  // her measures replace the jointed figure's, so the solver works with her body
  M.hip = dist('LeftUpLeg', 'RightUpLeg') / 2;
  M.shoulder = dist('LeftArm', 'RightArm') / 2;
  M.spine = armC.y - hipC.y;
  M.thigh = (dist('LeftUpLeg', 'LeftLeg') + dist('RightUpLeg', 'RightLeg')) / 2;
  M.shin = (dist('LeftLeg', 'LeftFoot') + dist('RightLeg', 'RightFoot')) / 2;
  M.upperArm = (dist('LeftArm', 'LeftForeArm') + dist('RightArm', 'RightForeArm')) / 2;
  M.forearm = (dist('LeftForeArm', 'LeftHand') + dist('RightForeArm', 'RightHand')) / 2 + 0.075;
  ANKLE.y = (P('LeftFoot').y + P('RightFoot').y) / 2;
  ANKLE.z = (P('LeftFoot').z - P('LeftToeBase').z + P('RightFoot').z - P('RightToeBase').z) / 2;

  // each limb's two parts as they lie in the file, and the plane the limb bends in there: the elbows point
  // back, the knees forward
  const limbs = [];
  for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
    const s = SIDES.find((x) => x.sign === sign);
    for (const [up, low, end, toward, arm] of [[side + 'Arm', side + 'ForeArm', side + 'Hand', new THREE.Vector3(0, 0, -1), true], [side + 'UpLeg', side + 'Leg', side + 'Foot', new THREE.Vector3(0, 0, 1), false]]) {
      const a0 = P(low).clone().sub(P(up)).normalize(), b0 = P(end).clone().sub(P(low)).normalize();
      const line = P(end).clone().sub(P(up)).normalize();
      const n0 = line.clone().cross(toward.clone().addScaledVector(line, -toward.dot(line)).normalize()).normalize();
      limbs.push({
        s, side, up, low, end, arm, fist: arm ? fists[side] : null,
        L1: dist(up, low), L2: dist(low, end),
        restUp: planeFrame(a0, n0, new THREE.Matrix4()).transpose(),
        restLow: planeFrame(b0, n0, new THREE.Matrix4()).transpose(),
        backup: toward.clone(),
        n: new THREE.Vector3(), pole: new THREE.Vector3(), f: new THREE.Vector3(), fp: new THREE.Vector3(), wT: new THREE.Vector3(),
        handQ: rest[end].q.clone(), warm: false, twist: 0, bend: 0,
      });
    }
  }

  const parent = {};
  for (const n of BONES) parent[n] = BONES.includes(bone[n].parent.name) ? bone[n].parent.name : null;
  const armature = bone.Hips.parent;
  const hipsOffset = P('Hips').clone().sub(hipC);

  // studio light for a real body: a soft room around her for light and reflections, and film-like tones
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LOOK.exposure;
  if (THREE.RoomEnvironment) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  }
  sky.intensity = LOOK.sky;
  key.intensity = LOOK.key;
  fill.intensity = LOOK.fill;
  rim.intensity = LOOK.rim;

  // the jointed figure steps aside; the stick, the bands and the foot loops stay
  for (const m of [...Object.values(body), ...SIDES.flatMap((x) => [x.shoulderBall, x.upperArm, x.elbowBall, x.forearm, x.fist, x.hipBall, x.thigh, x.kneeBall, x.shin, x.ankleBall, x.sole])]) m.visible = false;
  figure.add(model);
  model.updateMatrixWorld(true);

  avatar = {
    bone, rest, unit, limbs, parent, armature, hipsOffset, skin,
    wq: Object.fromEntries(BONES.map((n) => [n, new THREE.Quaternion()])),
    wp: Object.fromEntries(BONES.map((n) => [n, new THREE.Vector3()])),
    inv: new THREE.Matrix4(),
  };
  measureBands();
};

// a bone's place from its parent's place and turn, as it hangs in the file
const follow = (n) => {
  const A = avatar, pn = A.parent[n];
  A.wp[n].copy(A.bone[n].position).multiplyScalar(A.unit).applyQuaternion(A.wq[pn]).add(A.wp[pn]);
};

// a limb's two parts from its root to `target`, the middle joint pointing as the pose asks, or, when the limb
// lies straight along that way, the way it points in the file, turned with the body
// While she moves, the side the joint points to may only swing round the limb so fast (dt, once a frame):
// between two movements the pose's wish can jump from one side to the other, and the elbow must not.
const reach = (L, target, dt) => {
  const A = avatar, R = A.rest, wq = A.wq, wp = A.wp, root = wp[L.up];
  fA.subVectors(target, root).normalize();
  if (dt !== null) {
    fD.copy(L.arm ? L.s.armHint : L.s.legHint).normalize();
    const off = 1 - Math.abs(fD.dot(fA));
    if (off < 0.25) {
      fC.copy(L.backup).applyQuaternion(L.arm ? Q.chest : Q.pelvis);
      fD.lerp(fC, (0.25 - off) / 0.25).normalize();
    }
    fD.addScaledVector(fA, -fD.dot(fA)).normalize();
    L.pole.addScaledVector(fA, -L.pole.dot(fA));
    if (dt === undefined || L.pole.lengthSq() < 1e-6) L.pole.copy(fD);
    else {
      L.pole.normalize();
      const swing = Math.atan2(fC.crossVectors(L.pole, fD).dot(fA), L.pole.dot(fD)), most = dt * SWING;
      L.pole.applyAxisAngle(fA, Math.max(-most, Math.min(most, swing)));
    }
  }
  bend(root, target, L.L1, L.L2, L.pole, wp[L.low]);
  L.n.crossVectors(tA, tB).normalize();   // the plane the limb bends in: bend() leaves its line in tA, its side in tB
  fA.subVectors(wp[L.low], root).normalize();
  wq[L.up].setFromRotationMatrix(mA.multiplyMatrices(planeFrame(fA, L.n, mB), L.restUp)).multiply(R[L.up].q);
  L.f.subVectors(target, wp[L.low]).normalize();
  wq[L.low].setFromRotationMatrix(mA.multiplyMatrices(planeFrame(L.f, L.n, mB), L.restLow)).multiply(R[L.low].q);
  wp[L.end].copy(wp[L.low]).addScaledVector(L.f, L.L2);
};

// An arm: her fist closes on the stick, or on a band's loop. On the stick the fist's own line lies along the
// stick, the thumb to the side the grip asks for, and the fist turns about the stick until the wrist is as
// straight as it can be. A loop is soft: the wrist stays straight and the forearm unturned. The wrist goes
// where the fist, turned so, holds the target; the arm reaches there; a few rounds settle the two.
const gripArm = (L, dt) => {
  const A = avatar, R = A.rest, wq = A.wq, s = L.s, v = s.v, F = L.fist;
  const live = dt !== undefined && L.warm;
  const onStick = 1 - s.inHand;
  const sg = s.style > 0.33 ? -Math.sign(s.along || s.sign) : s.style < -0.33 ? Math.sign(s.along || s.sign) : (axis.y >= 0 ? 1 : -1);
  gA.copy(axis).multiplyScalar(sg);
  if (!live) {
    reach(L, v.hold, undefined);
    L.handQ.copy(wq[L.low]).multiply(R[L.end].local);
    L.fp.copy(L.f);
  }
  const ease = live ? 1 - Math.exp(-dt * 12) : 1;
  gW.copy(F.grip).applyQuaternion(L.handQ);
  L.wT.subVectors(v.hold, gW);
  reach(L, L.wT, live ? dt : undefined);
  for (let round = 0, rounds = live ? 5 : 14; round < rounds; round++) {
    gL.copy(wq[L.low]).multiply(R[L.end].local);
    if (onStick > 0.001) {
      gB.copy(L.f).addScaledVector(gA, -L.f.dot(gA));
      if (gB.lengthSq() < 0.03) gB.copy(L.fp).addScaledVector(gA, -L.fp.dot(gA));
      gB.normalize();
      L.fp.copy(gB);
      gS.setFromRotationMatrix(mA.multiplyMatrices(basis(gA, gB, mB), F.stickT));
      if (onStick < 0.999) gS.copy(gL).slerp(gQ.copy(gS), onStick);
    } else gS.copy(gL);
    gU.copy(L.handQ).slerp(gS, ease);
    gW.copy(F.grip).applyQuaternion(gU);
    gT.subVectors(v.hold, gW);
    if (round < rounds - 1) L.wT.lerp(gT, 0.6); else L.wT.copy(gT);
    reach(L, L.wT, null);
  }
  L.handQ.copy(gU);
  L.warm = true;
  // the hand's turn about the forearm is shared between the forearm and the wrist
  gL.copy(wq[L.low]).multiply(R[L.end].local).invert().premultiply(gU);   // from the unturned hand to the hand
  if (gL.w < 0) gL.set(-gL.x, -gL.y, -gL.z, -gL.w);
  let turn = 2 * Math.atan2(gL.x * L.f.x + gL.y * L.f.y + gL.z * L.f.z, gL.w);
  if (live) turn += 2 * Math.PI * Math.round((L.twist - turn) / (2 * Math.PI));
  L.twist = turn;
  // how far the wrist is bent, for the checks
  L.bend = Math.acos(Math.min(1, Math.abs(gC.copy(F.along).applyQuaternion(gU).dot(L.f))));
  wq[L.low].premultiply(fQ.setFromAxisAngle(L.f, turn * TWIST_SHARE));
  wq[L.end].copy(gU);
  // the fist opens to the size of what it holds
  const far = Math.abs(s.along);
  A.skin.morphTargetInfluences[L.side === 'Left' ? 0 : 1] = onStick * lerp(1, GRIP.rodShare, ramp(0.325, 0.385, far));
};

const poseAvatar = (dt) => {
  const A = avatar, R = A.rest, wq = A.wq, wp = A.wp;
  // the trunk turns as the solver's does; the turn builds up along the spine, the collarbones go with the chest
  wq.Hips.copy(Q.pelvis).multiply(R.Hips.q);
  wq.Spine02.copy(Q.waist).multiply(R.Spine02.q);
  fQ.copy(Q.waist).slerp(Q.chest, 0.5);
  wq.Spine01.copy(fQ).multiply(R.Spine01.q);
  wq.Spine.copy(Q.chest).multiply(R.Spine.q);
  fQ.copy(Q.chest).slerp(Q.head, 0.5);
  wq.neck.copy(fQ).multiply(R.neck.q);
  wq.Head.copy(Q.head).multiply(R.Head.q);
  wp.Hips.copy(A.hipsOffset).applyQuaternion(Q.pelvis).add(J.pelvis);
  for (const n of ['Spine02', 'Spine01', 'Spine', 'neck', 'Head', 'LeftShoulder', 'RightShoulder', 'LeftUpLeg', 'RightUpLeg']) follow(n);
  // the collarbones go with the chest, and rise with an arm that reaches above the shoulder, as a real
  // shoulder does: the arm itself then has less far to turn, and the skin over the shoulder keeps its shape
  for (const side of ['Left', 'Right']) {
    const sh = side + 'Shoulder', s = SIDES.find((x) => x.sign === (side === 'Left' ? 1 : -1));
    wq[sh].copy(Q.chest).multiply(R[sh].q);
    follow(side + 'Arm');
    fA.subVectors(s.v.hold, wp[side + 'Arm']).normalize();
    const rise = ramp(-0.15, 0.85, fA.dot(fB.copy(Y).applyQuaternion(Q.chest)));
    if (rise > 0) {
      fB.subVectors(wp[side + 'Arm'], wp[sh]).normalize();
      fQ.setFromUnitVectors(fB, fA);
      gQ.identity().slerp(fQ, SHRUG * rise);
      wq[sh].premultiply(gQ);
      follow(side + 'Arm');
    }
  }

  for (const L of A.limbs) {
    if (L.arm) gripArm(L, dt);
    else { reach(L, L.s.v.ankle, L.warm ? dt : undefined); L.warm = true; }
  }
  // the feet turn as the solver turns them
  for (const side of ['Left', 'Right']) {
    const s = SIDES.find((x) => x.sign === (side === 'Left' ? 1 : -1));
    wq[side + 'Foot'].copy(s.footQ).multiply(R[side + 'Foot'].q);
    wq[side + 'ToeBase'].copy(wq[side + 'Foot']).multiply(R[side + 'ToeBase'].local);
  }

  // into each bone's own terms: its turn against its parent's, and the hips' place inside the armature
  // While she moves, no joint may turn faster than a body can: where the pose leaps (a hand passing through
  // its own shoulder on the way from one movement to the next), the joint swings there over a few frames.
  const most = dt !== undefined && A.warm ? dt * TURN : Infinity;
  for (const n of BONES) {
    const pn = A.parent[n];
    if (pn) fQ.copy(wq[pn]).invert().multiply(wq[n]);
    else fQ.copy(wq[n]);
    A.bone[n].quaternion.rotateTowards(fQ, most);
  }
  A.warm = true;
  A.inv.copy(A.armature.matrixWorld).invert();
  A.bone.Hips.position.copy(wp.Hips).applyMatrix4(A.inv);
};

// she is loaded when the section comes near: the file itself over the web, or the same bytes as a script when
// the page is opened straight from the disk (where a page may not read files)
const addScript = (src) => new Promise((ok, fail) => {
  const el = document.createElement('script');
  el.src = src;
  el.onload = ok;
  el.onerror = fail;
  document.head.appendChild(el);
});
let avatarAsked = false;
const startAvatar = () => {
  if (avatarAsked) return;
  avatarAsked = true;
  const bytes = location.protocol === 'file:'
    ? addScript('avatar/avatar-glb.js?v=4').then(() => {
      const text = atob(window.GS_AVATAR_GLB || '');
      window.GS_AVATAR_GLB = null;
      const out = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
      return out.buffer;
    })
    : fetch('avatar/avatar.glb?v=4').then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
  Promise.all([addScript('vendor/gltf-loader.classic.js?v=2'), bytes])
    .then(([, buffer]) => new Promise((ok, fail) => new THREE.GLTFLoader().parse(buffer, '', ok, fail)))
    .then(setupAvatar)
    .then(() => { root.dataset.trainer = avatar ? 'ready' : 'unusable'; })
    .catch((e) => { root.dataset.trainer = 'failed'; /* the jointed figure stays */ });
};
root.loadTrainer = startAvatar;
// the works, for the checks that run outside the page
root.rig = () => ({ THREE, avatar, SIDES, MOVES, J, Q, axis, M, stick, solve, fit, place, poseAvatar, pose, lerp, smooth, scene, camera, renderer, key, floor });

measureBands();

// ---------- state and controls ----------
const picks = [...root.querySelectorAll('.moves3d__pick')];
const playBtn = root.querySelector('[data-moves3d-play]');
const slowBtn = root.querySelector('[data-moves3d-slow]');
const now = root.querySelector('[data-moves3d-now]');
const meter = root.querySelector('[data-moves3d-meter]');

const first = picks[0].dataset.move;
const state = {
  move: first, t: -0.4, playing: !calm, slow: false, fixed: calm ? 1 : null,
  from: null, blend: 1, shown: MOVES[first].pose(calm ? 1 : 0),
  yaw: MOVES[first].cam.yaw, yawGoal: MOVES[first].cam.yaw, pitch: 0.12, pitchGoal: 0.12,
  y: MOVES[first].cam.y, z: MOVES[first].cam.z, half: MOVES[first].cam.half,
  visible: false, w: 0, h: 0,
};

// where in the movement the clock is: going out, holding, coming back, resting
const phase = (move, t) => {
  const [go, hold, back, rest] = move.time;
  if (t < 0) return 0;
  t %= go + hold + back + rest;
  const ease = (x) => (1 - Math.cos(Math.PI * x)) / 2;
  if (t < go) return ease(t / go);
  if (t < go + hold) return 1;
  if (t < go + hold + back) return 1 - ease((t - go - hold) / back);
  return 0;
};

const describe = () => {
  const btn = picks.find((b) => b.dataset.move === state.move);
  const name = btn.querySelector('.moves3d__name').textContent;
  const how = btn.querySelector('.moves3d__how').textContent;
  picks.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
  now.textContent = how;
  canvas.setAttribute('aria-label', `דמות תלת־ממדית מדגימה: ${name}. ${how}`);
};
const showPlay = () => { playBtn.textContent = state.playing ? 'עצירה' : 'הפעלה'; };

const select = (id) => {
  if (!MOVES[id] || id === state.move) return;
  // the figure walks from the pose it is in to the start of the new movement
  state.from = { ...state.shown };
  state.blend = calm ? 1 : 0;
  state.move = id;
  state.t = -0.45;
  state.yawGoal = MOVES[id].cam.yaw;
  state.pitchGoal = 0.12;
  describe();
};
picks.forEach((b) => b.addEventListener('click', () => select(b.dataset.move)));

playBtn.addEventListener('click', () => {
  state.playing = !state.playing;
  if (state.playing) state.fixed = null;
  showPlay();
});
slowBtn.addEventListener('click', () => {
  state.slow = !state.slow;
  slowBtn.setAttribute('aria-pressed', String(state.slow));
});
root.querySelectorAll('[data-moves3d-view]').forEach((b) => b.addEventListener('click', () => {
  state.yawGoal = b.dataset.moves3dView === 'side' ? -Math.PI / 2 : 0;
  state.pitchGoal = 0.08;
  touched();
}));

const touched = () => root.classList.add('is-touched');
let drag = null;
canvas.addEventListener('pointerdown', (ev) => {
  drag = { x: ev.clientX, y: ev.clientY };
  canvas.setPointerCapture(ev.pointerId);
  canvas.classList.add('is-dragging');
  touched();
});
canvas.addEventListener('pointermove', (ev) => {
  if (!drag) return;
  state.yawGoal -= (ev.clientX - drag.x) * 0.0085;
  state.pitchGoal = Math.min(0.75, Math.max(-0.05, state.pitchGoal + (ev.clientY - drag.y) * 0.005));
  drag = { x: ev.clientX, y: ev.clientY };
});
const endDrag = () => { drag = null; canvas.classList.remove('is-dragging'); };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('keydown', (ev) => {
  const step = { ArrowLeft: [0.2, 0], ArrowRight: [-0.2, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[ev.key];
  if (!step) return;
  ev.preventDefault();
  touched();
  state.yawGoal += step[0];
  state.pitchGoal = Math.min(0.75, Math.max(-0.05, state.pitchGoal + step[1]));
});

// the stick takes the colour of the kit chosen on the page
const colourGoal = { rod: new THREE.Color(LEVELS.strong.rod), foam: new THREE.Color(LEVELS.strong.foam), band: new THREE.Color(LEVELS.strong.band) };
const setLevel = (id) => {
  const L = LEVELS[id];
  if (!L) return;
  colourGoal.rod.setHex(L.rod); colourGoal.foam.setHex(L.foam); colourGoal.band.setHex(L.band);
};
const kits = [...document.querySelectorAll('input[name="kit"]')];
kits.forEach((i) => i.addEventListener('change', () => i.checked && setLevel(i.value)));
const chosen = kits.find((i) => i.checked);
if (chosen) setLevel(chosen.value);
rodMat.color.copy(colourGoal.rod); foamMat.color.copy(colourGoal.foam); bandMat.color.copy(colourGoal.band);

// ---------- size ----------
const resize = () => {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h || (w === state.w && h === state.h)) return;
  state.w = w; state.h = h;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
};
new ResizeObserver(resize).observe(stage);

// ---------- the frame ----------
const clock = new THREE.Clock();
const frame = () => {
  requestAnimationFrame(frame);
  if (!state.visible || !state.w) return;
  const dt = Math.min(0.1, clock.getDelta());
  const k = calm ? 1 : 1 - Math.exp(-dt * 5);
  const move = MOVES[state.move];

  if (state.playing) state.t += dt * (state.slow ? 0.4 : 1);
  const target = move.pose(state.fixed === null ? phase(move, state.t) : state.fixed);
  if (state.blend < 1) {
    state.blend = Math.min(1, state.blend + dt / 0.55);
    const mix = smooth(state.blend);
    for (const key of Object.keys(target)) state.shown[key] = lerp(state.from[key], target[key], mix);
  } else {
    state.shown = target;
  }
  solve(fit(state.shown));
  place();
  if (avatar) poseAvatar(dt);

  // the camera turns about the figure and keeps the whole movement in the frame, on a wide stage or a tall one
  state.yaw += (state.yawGoal - state.yaw) * k;
  state.pitch += (state.pitchGoal - state.pitch) * k;
  state.y += (move.cam.y - state.y) * k;
  state.z += (move.cam.z - state.z) * k;
  state.half += (move.cam.half - state.half) * k;
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  const dist = Math.max(state.half / tan, 0.98 / (tan * camera.aspect));
  const cp = Math.cos(state.pitch);
  camera.position.set(dist * Math.sin(state.yaw) * cp, state.y + dist * Math.sin(state.pitch), state.z + dist * Math.cos(state.yaw) * cp);
  camera.lookAt(0, state.y, state.z);

  rodMat.color.lerp(colourGoal.rod, k); foamMat.color.lerp(colourGoal.foam, k); bandMat.color.lerp(colourGoal.band, k);
  const stretch = Math.min(1, Math.max(0, (bandLength() - move.band.min) / move.band.span));
  meter.style.transform = `scaleX(${(0.06 + 0.94 * stretch).toFixed(3)})`;

  renderer.render(scene, camera);
};

// for checking the trainer from the console: where her hands, ankles and knees really are against where the
// pose wants them, and how high the lowest of her joints is
root.checkPose = (id, u) => {
  if (!avatar) return null;
  if (MOVES[id]) {
    solve(fit(MOVES[id].pose(u)));
    place();
    poseAvatar();
  }
  figure.updateMatrixWorld(true);
  const at = (n) => avatar.bone[n].getWorldPosition(new THREE.Vector3());
  const out = {};
  for (const L of avatar.limbs) {
    const v = L.s.v;
    const end = at(L.end);
    if (L.arm) {
      const q = avatar.bone[L.end].getWorldQuaternion(new THREE.Quaternion());
      const fist = end.clone().add(L.fist.grip.clone().applyQuaternion(q));
      out[L.end] = +fist.distanceTo(v.hold).toFixed(3);
      out[L.end + 'Turn'] = +L.twist.toFixed(2);
      out[L.end + 'Bend'] = +L.bend.toFixed(2);
    } else {
      out[L.end] = +end.distanceTo(v.ankle).toFixed(3);
      out[L.low + 'Y'] = +at(L.low).y.toFixed(3);
    }
  }
  return out;
};
// a still of a pose, for checking the movements without watching them: root.snap('kick', 1, -1.2)
root.snap = (id, u, yaw, pitch = 0.12, look) => {
  const move = Object.assign({}, MOVES[id]);
  if (look) move.cam = Object.assign({}, move.cam, look);
  solve(fit(move.pose(u)));
  place();
  if (avatar) poseAvatar();
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  const dist = look && look.dist ? look.dist : Math.max(move.cam.half / tan, 0.98 / (tan * camera.aspect));
  const y = typeof yaw === 'number' ? yaw : move.cam.yaw, cp = Math.cos(pitch);
  const cx = (look && look.x) || 0;
  camera.position.set(cx + dist * Math.sin(y) * cp, move.cam.y + dist * Math.sin(pitch), move.cam.z + dist * Math.cos(y) * cp);
  camera.lookAt(cx, move.cam.y, move.cam.z);
  const bg = scene.background;
  scene.background = new THREE.Color(0xe9eaec);
  renderer.render(scene, camera);
  scene.background = bg;
  return canvas.toDataURL('image/jpeg', 0.86);
};
// for checking a pose by hand from the console: root.showPose('lunge', 1, -1.2)
root.showPose = (id, u, yaw) => {
  state.move = MOVES[id] ? id : state.move;
  state.fixed = u;
  state.playing = false;
  state.blend = 1;
  if (typeof yaw === 'number') state.yaw = state.yawGoal = yaw;
  describe();
  showPlay();
};

new IntersectionObserver((entries) => { state.visible = entries[0].isIntersecting; }, { rootMargin: '200px 0px' }).observe(stage);
new IntersectionObserver((entries) => { if (entries[0].isIntersecting) startAvatar(); }, { rootMargin: '900px 0px' }).observe(stage);
describe();
showPlay();
resize();
requestAnimationFrame(frame);
})();
