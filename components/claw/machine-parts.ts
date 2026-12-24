/** Builds every part of the machine from code. No model files. */
import {
  type BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { DrawnText } from "./drawn-text";
import { LOOK } from "./look";
import { orcGeometry } from "./orc-geometry";
import { BOX, CHUTE, type Heap } from "./pile";

type Point = readonly [x: number, y: number, z: number];

export interface Fonts {
  display: string;
  text: string;
}

const QUARTER = Math.PI / 2;
const TURN = Math.PI * 2;
const RING_LIGHTS = 28;
export const CONFETTI = 120;
const MACHINE_NAME = "THE ORC MACHINE";

const plastic = (color: string, roughness = 0.35, metalness = 0) =>
  new MeshStandardMaterial({ color, metalness, roughness });

const box = (x: number, y: number, z: number, radius: number) =>
  new RoundedBoxGeometry(x, y, z, 3, radius);

interface Placing {
  cast?: boolean;
  receive?: boolean;
}

function place(
  parent: Object3D,
  geometry: BufferGeometry,
  material: Material,
  [x, y, z]: Point,
  { cast = true, receive = true }: Placing = {}
) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

const GHOST: Placing = { cast: false, receive: false };

/** Joins parts that never move apart, one mesh per material. */
export function joinParts(parent: Object3D) {
  const groups = new Map<string, Mesh<BufferGeometry, Material>[]>();
  for (const child of parent.children) {
    if (!(child instanceof Mesh) || child instanceof InstancedMesh) {
      continue;
    }
    const mesh = child as Mesh<BufferGeometry, Material>;
    const { material } = mesh;
    if (material.transparent || ("map" in material && material.map)) {
      continue;
    }
    const key = `${material.uuid}${mesh.castShadow}`;
    groups.set(key, [...(groups.get(key) ?? []), mesh]);
  }
  for (const meshes of groups.values()) {
    if (meshes.length < 2) {
      continue;
    }
    const parts = meshes.map((mesh) => {
      mesh.updateMatrix();
      const { geometry } = mesh;
      const copy = geometry.index ? geometry.toNonIndexed() : geometry.clone();
      return copy.applyMatrix4(mesh.matrix);
    });
    place(parent, mergeGeometries(parts), meshes[0].material, [0, 0, 0], {
      cast: meshes[0].castShadow,
    });
    parent.remove(...meshes);
    for (const geometry of new Set([
      ...parts,
      ...meshes.map((mesh) => mesh.geometry),
    ])) {
      geometry.dispose();
    }
  }
}

function softCircle(inner: number, color: string, clear: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context) {
    const fade = context.createRadialGradient(128, 128, inner, 128, 128, 128);
    fade.addColorStop(0, color);
    fade.addColorStop(1, clear);
    context.fillStyle = fade;
    context.fillRect(0, 0, 256, 256);
  }
  return new CanvasTexture(canvas);
}

/** A floor in the background colour, with one soft painted shadow. */
export function buildGround(scene: Object3D) {
  const floor = place(
    scene,
    new CircleGeometry(40, 48),
    new MeshBasicMaterial({ color: LOOK.background, toneMapped: false }),
    [0, -2.76, 0],
    GHOST
  );
  const shadow = place(
    scene,
    new PlaneGeometry(12.5, 10),
    new MeshBasicMaterial({
      depthWrite: false,
      map: softCircle(51, "rgba(58,84,102,.42)", "rgba(58,84,102,0)"),
      toneMapped: false,
      transparent: true,
    }),
    [0, -2.75, 1],
    GHOST
  );
  floor.rotation.x = -QUARTER;
  shadow.rotation.x = -QUARTER;
}

/** Open pit: a low round stage with a rim. */
export function buildPlinth(scene: Object3D, { x, z }: Heap) {
  const body = place(
    scene,
    new CylinderGeometry(1, 1.05, 2.7, 72),
    plastic(LOOK.yellow, 0.35, 0.05),
    [0, -1.4, 0]
  );
  body.scale.set(x + 0.4, 1, z + 0.4);
  const top = place(
    scene,
    new CylinderGeometry(1, 1, 0.06, 72),
    plastic(LOOK.wall, 0.7),
    [0, -0.03, 0],
    { cast: false }
  );
  top.scale.set(x + 0.3, 1, z + 0.3);
  const rim = place(
    scene,
    new TorusGeometry(1, 0.035, 10, 72),
    plastic(LOOK.white, 0.3, 0.1),
    [0, 0.02, 0],
    { cast: false }
  );
  rim.rotation.x = QUARTER;
  rim.scale.set(x + 0.36, z + 0.36, 2.2);
}

function buildGlass(scene: Object3D) {
  const glass = new MeshStandardMaterial({
    color: LOOK.white,
    depthWrite: false,
    envMapIntensity: 1.6,
    opacity: 0.07,
    roughness: 0.05,
    transparent: true,
  });
  place(scene, new PlaneGeometry(6.2, 5.1), glass, [0, 2.6, 2.12], GHOST);
  for (const side of [-1, 1]) {
    const pane = place(
      scene,
      new PlaneGeometry(4.1, 5.1),
      glass,
      [3.2 * side, 2.6, 0],
      GHOST
    );
    pane.rotation.y = side * QUARTER;
  }
}

function buildChute(scene: Object3D, trim: Material) {
  const width = BOX.x - CHUTE.x + 0.3;
  const depth = BOX.z - CHUTE.z + 0.3;
  const height = 1.95;
  const middleX = CHUTE.x + width / 2;
  const middleZ = CHUTE.z + depth / 2;
  const clear = new MeshStandardMaterial({
    color: LOOK.chute,
    depthWrite: false,
    opacity: 0.26,
    roughness: 0.1,
    side: DoubleSide,
    transparent: true,
  });
  const side = place(
    scene,
    new PlaneGeometry(depth, height),
    clear,
    [CHUTE.x, height / 2, middleZ],
    GHOST
  );
  side.rotation.y = QUARTER;
  place(
    scene,
    new PlaneGeometry(width, height),
    clear,
    [middleX, height / 2, CHUTE.z],
    GHOST
  );
  const isFlat = { cast: false };
  place(
    scene,
    box(width, 0.08, 0.08, 0.03),
    trim,
    [middleX, height, CHUTE.z],
    isFlat
  );
  place(
    scene,
    box(0.08, 0.08, depth, 0.03),
    trim,
    [CHUTE.x, height, middleZ],
    isFlat
  );
  const hole = place(
    scene,
    new PlaneGeometry(width, depth),
    new MeshBasicMaterial({ color: "#0b0b0d" }),
    [middleX, 0.03, middleZ],
    GHOST
  );
  hole.rotation.x = -QUARTER;
}

/** Returns the sign, so its text can be redrawn. */
export function buildCabinet(scene: Object3D, fonts: Fonts) {
  const body = plastic(LOOK.yellow, 0.32, 0.05);
  const white = plastic(LOOK.white, 0.3, 0.1);
  const isFlat = { cast: false };
  place(scene, box(6.9, 2.7, 4.7, 0.12), body, [0, -1.4, 0]);
  place(scene, box(6.9, 1.35, 4.7, 0.2), body, [0, 5.85, 0]);
  place(
    scene,
    box(6.5, 0.12, 4.3, 0.05),
    plastic(LOOK.white, 0.7),
    [0, -0.05, 0],
    isFlat
  );
  place(
    scene,
    new PlaneGeometry(6.4, 5.4),
    plastic(LOOK.wall, 0.8),
    [0, 2.6, -2.1],
    isFlat
  );
  for (const x of [-3.2, 3.2]) {
    for (const z of [-2.1, 2.1]) {
      place(scene, box(0.24, 5.4, 0.24, 0.06), white, [x, 2.6, z]);
    }
  }
  for (const y of [0.02, 5.16]) {
    place(scene, box(6.95, 0.14, 4.75, 0.06), white, [0, y, 0], isFlat);
  }
  buildGlass(scene);
  buildChute(scene, white);

  const sign = new DrawnText(1024, 176, [MACHINE_NAME], (context, w, h) => {
    context.fillStyle = LOOK.ink;
    context.fillRect(0, 0, w, h);
    context.fillStyle = LOOK.white;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.letterSpacing = "8px";
    let size = 130;
    context.font = `${size}px ${fonts.display}`;
    while (context.measureText(MACHINE_NAME).width > w * 0.92) {
      size -= 1;
      context.font = `${size}px ${fonts.display}`;
    }
    context.fillText(MACHINE_NAME, w / 2 + 4, h / 2 + 6);
  });
  place(
    scene,
    box(6.1, 1.06, 0.2, 0.08),
    new MeshBasicMaterial({ color: LOOK.ink, toneMapped: false }),
    [0, 5.86, 2.36]
  );
  place(
    scene,
    new PlaneGeometry(5.7, 0.98),
    new MeshBasicMaterial({ map: sign.texture, toneMapped: false }),
    [0, 5.86, 2.47],
    GHOST
  );
  return sign;
}

function domeGeometry() {
  const outline = [
    [1, -0.3],
    [1, 0.12],
    [0.94, 0.28],
    [0.8, 0.42],
    [0.58, 0.53],
    [0.3, 0.6],
    [0, 0.62],
  ];
  const dome = new LatheGeometry(
    [[0, -0.3], ...outline].map(([x, y]) => new Vector2(x, y)),
    56
  );
  // The word is printed on it from above.
  const { position, uv } = dome.attributes;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, position.getX(i) / 2 + 0.5, 0.5 - position.getZ(i) / 2);
  }
  return dome;
}

function buildCounter(panel: Object3D, frame: Material, fonts: Fonts) {
  const counter = new DrawnText(
    384,
    256,
    ["", ""],
    (context, w, h, [big, small]) => {
      context.fillStyle = LOOK.red;
      context.fillRect(0, 0, w, h);
      context.fillStyle = LOOK.white;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.font = `${big.length > 4 ? 82 : 150}px ${fonts.display}`;
      context.fillText(big, w / 2, 104);
      context.font = `700 40px ${fonts.text}`;
      context.fillText(small, w / 2, 212);
    }
  );
  place(panel, box(1.62, 0.16, 1.14, 0.06), frame, [-2.4, 0.02, 0]);
  const screen = place(
    panel,
    new PlaneGeometry(1.44, 0.96),
    new MeshBasicMaterial({ map: counter.texture, toneMapped: false }),
    [-2.4, 0.11, 0],
    GHOST
  );
  screen.rotation.x = -QUARTER;
  return counter;
}

function buildHatch(panel: Object3D, frame: Material) {
  const rim = place(
    panel,
    new TorusGeometry(0.66, 0.1, 12, 40),
    frame,
    [2.4, 0.03, 0]
  );
  rim.rotation.x = QUARTER;
  const hole = place(
    panel,
    new CircleGeometry(0.64, 32),
    new MeshBasicMaterial({ color: "#0b0b0d" }),
    [2.4, 0.02, 0],
    GHOST
  );
  hole.rotation.x = -QUARTER;
}

/** The desk with the big button. In the open pit it stands on its own foot. */
export function buildPanel(
  scene: Object3D,
  position: Vector3,
  hasCabinet: boolean,
  fonts: Fonts
) {
  const panel = new Group();
  panel.position.copy(position);
  panel.rotation.x = 0.92;
  scene.add(panel);
  const desk = plastic(LOOK.yellow, 0.35, 0.05);
  const dark = plastic(LOOK.ink, 0.25);
  let counter: DrawnText | null = null;
  if (hasCabinet) {
    place(panel, box(6.9, 1.2, 2.9, 0.14), desk, [0, -0.6, 0]);
    place(
      scene,
      box(6.6, 0.4, 1.9, 0.08),
      plastic(LOOK.white, 0.4, 0.1),
      [0, -2.62, 3.05]
    );
    counter = buildCounter(panel, dark, fonts);
    buildHatch(panel, dark);
  } else {
    place(
      panel,
      new CylinderGeometry(1.62, 1.72, 0.5, 56),
      desk,
      [0, -0.26, 0]
    );
    const foot = place(
      panel,
      new CylinderGeometry(0.75, 1.1, 1.6, 32),
      desk,
      [0, -0.95, 0.55]
    );
    foot.rotation.x = -0.92;
  }

  const button = new Group();
  panel.add(button);
  const collar = [
    [1.08, 0],
    [1.42, 0],
    [1.42, 0.1],
    [1.32, 0.2],
    [1.12, 0.2],
    [1.08, 0.12],
  ].map(([x, y]) => new Vector2(x, y));
  place(button, new LatheGeometry(collar, 56), dark, [0, 0, 0]);

  const lights = new InstancedMesh(
    new SphereGeometry(0.055, 8, 6),
    new MeshBasicMaterial({ toneMapped: false }),
    RING_LIGHTS
  );
  const spot = new Matrix4();
  for (let i = 0; i < RING_LIGHTS; i += 1) {
    const angle = (i / RING_LIGHTS) * TURN;
    spot.makeTranslation(Math.cos(angle) * 1.22, 0.21, Math.sin(angle) * 1.22);
    lights.setMatrixAt(i, spot);
    lights.setColorAt(i, new Color(LOOK.yellow));
  }
  button.add(lights);

  const word = new DrawnText(512, 512, ["PICK"], (context, w, h, [text]) => {
    context.fillStyle = LOOK.red;
    context.fillRect(0, 0, w, h);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `${text.length > 4 ? 122 : 172}px ${fonts.display}`;
    context.fillStyle = LOOK.redShade;
    context.fillText(text, w / 2, h / 2 + 61);
    context.fillStyle = LOOK.white;
    context.fillText(text, w / 2, h / 2 + 56);
  });
  const capMaterial = new MeshStandardMaterial({
    map: word.texture,
    roughness: 0.16,
  });
  const cap = place(button, domeGeometry(), capMaterial, [0, 0.12, 0]);
  joinParts(panel);
  return { button, cap, capMaterial, counter, lights, word };
}

const HOOK = [
  [0.42, 1.62],
  [0.95, 1.46],
  [1.42, 0.85],
  [1.52, 0.1],
  [1.3, -0.6],
  [0.55, -1.16],
  [1.08, -0.38],
  [1.2, 0.2],
  [1.05, 0.78],
  [0.72, 1.12],
  [0.4, 1.2],
].map(([x, y]) => new Vector2(x, y));

function buildFingers(
  claw: Object3D,
  shell: Material,
  joint: Material,
  spike: Material,
  cone: BufferGeometry
) {
  const hook = new ExtrudeGeometry(new Shape(HOOK), {
    bevelSegments: 1,
    bevelSize: 0.045,
    bevelThickness: 0.06,
    depth: 0.34,
  });
  hook.translate(-0.5, -1.4, -0.17);
  return [0, 1, 2].map((i) => {
    const turn = new Group();
    turn.rotation.y = (i / 3) * TURN + Math.PI / 6;
    const finger = new Group();
    finger.position.set(0.5, 1.4, 0);
    turn.add(finger);
    claw.add(turn);
    place(finger, hook, shell, [0, 0, 0]);
    const pin = new CylinderGeometry(0.17, 0.17, 0.56, 12);
    place(finger, pin, joint, [0.02, 0, 0]).rotation.x = QUARTER;
    const elbow = new CylinderGeometry(0.15, 0.15, 0.52, 12);
    place(finger, elbow, joint, [0.78, -0.52, 0]).rotation.x = QUARTER;
    place(finger, cone, spike, [1.12, -1, 0]).rotation.z = -QUARTER;
    return finger;
  });
}

/** Built around a toy of radius 1 at the origin, then scaled to the toys. */
export function buildClaw(scene: Object3D, rail: number) {
  const shell = plastic(LOOK.claw, 0.2);
  const joint = plastic(LOOK.joint);
  const spike = plastic(LOOK.spike, 0.4);
  const gantry = place(
    scene,
    new RoundedBoxGeometry(0.34, 0.2, 4.1, 2, 0.05),
    plastic(LOOK.steel, 0.35, 0.5),
    [0, rail + 0.08, 0],
    { cast: false }
  );
  const trolley = place(
    scene,
    new RoundedBoxGeometry(0.85, 0.3, 0.7, 2, 0.08),
    joint,
    [0, rail - 0.05, 0]
  );
  const swing = new Group();
  scene.add(swing);
  const cable = place(
    swing,
    new CylinderGeometry(0.045, 0.045, 1, 8),
    plastic(LOOK.cable, 0.3, 0.8),
    [0, 0, 0]
  );
  const claw = new Group();
  swing.add(claw);
  const head = new Group();
  head.position.y = 1.25;
  claw.add(head);
  const drum = (
    top: number,
    bottom: number,
    height: number,
    y: number,
    material: Material
  ) => {
    const geometry = new CylinderGeometry(top, bottom, height, 10);
    place(head, geometry, material, [0, y, 0]);
  };
  drum(0.42, 0.5, 0.36, 0.14, joint);
  drum(0.72, 0.62, 0.42, 0.52, shell);
  drum(0.6, 0.66, 0.86, 1.12, shell);
  drum(0.72, 0.72, 0.16, 1.52, joint);
  drum(0.7, 0.7, 0.13, 0.78, joint);
  const cone = new ConeGeometry(0.15, 0.56, 6);
  const up = new Vector3(0, 1, 0);
  for (const [y, radius, size] of [
    [1.14, 0.78, 1],
    [0.52, 0.82, 0.7],
  ]) {
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * TURN + 0.3;
      const out = new Vector3(Math.cos(angle), 0, Math.sin(angle));
      const mesh = place(head, cone.clone(), spike, [
        out.x * radius,
        y,
        out.z * radius,
      ]);
      mesh.scale.setScalar(size);
      mesh.quaternion.setFromUnitVectors(up, out);
    }
  }
  joinParts(head);
  const fingers = buildFingers(claw, shell, joint, spike, cone);
  // A pool of light under the claw while it takes aim.
  const beamMaterial = new MeshBasicMaterial({
    color: LOOK.glow,
    depthWrite: false,
    opacity: 0,
    side: DoubleSide,
    transparent: true,
  });
  const beam = place(
    scene,
    new CylinderGeometry(0.35, 1.5, 1, 32, 1, true),
    beamMaterial,
    [0, 0, 0],
    GHOST
  );
  return {
    beam,
    beamMaterial,
    cable,
    claw,
    fingers,
    gantry,
    head,
    swing,
    trolley,
  };
}

/** The picked toy: a plain shell that pops off, with the paint underneath. */
export function buildWinner(scene: Object3D) {
  const winner = new Group();
  winner.visible = false;
  scene.add(winner);
  const shellMaterial = new MeshStandardMaterial({
    emissive: LOOK.glow,
    emissiveIntensity: 0,
    roughness: 0.24,
    transparent: true,
  });
  const paint = new MeshStandardMaterial({
    roughness: 0.26,
    transparent: true,
    vertexColors: true,
  });
  const origin: Point = [0, 0, 0];
  const shell = place(winner, orcGeometry("high"), shellMaterial, origin);
  const painted = place(winner, orcGeometry("high", true), paint, origin);
  painted.visible = false;

  const haloMaterial = new SpriteMaterial({
    color: LOOK.halo,
    depthTest: false,
    depthWrite: false,
    map: softCircle(0, "rgba(255,255,255,.9)", "rgba(255,255,255,0)"),
    opacity: 0,
    transparent: true,
  });
  const halo = new Sprite(haloMaterial);
  scene.add(halo);
  // Between the toy and the machine, so the reveal is one clear picture.
  const curtainMaterial = new MeshBasicMaterial({
    color: LOOK.background,
    depthTest: false,
    depthWrite: false,
    opacity: 0,
    toneMapped: false,
    transparent: true,
  });
  const curtain = new Mesh(new PlaneGeometry(40, 30), curtainMaterial);
  scene.add(curtain);
  // The shell comes last, or its depth would hide the paint while it fades.
  for (const [order, object] of [curtain, halo, painted, shell].entries()) {
    object.renderOrder = 5 + order;
  }
  return {
    curtain,
    curtainMaterial,
    halo,
    haloMaterial,
    painted,
    shell,
    shellMaterial,
    winner,
  };
}

export function buildConfetti(scene: Object3D) {
  const confetti = new InstancedMesh(
    new PlaneGeometry(0.13, 0.2),
    new MeshBasicMaterial({
      side: DoubleSide,
      toneMapped: false,
      transparent: true,
    }),
    CONFETTI
  );
  for (let i = 0; i < CONFETTI; i += 1) {
    const color = LOOK.confetti[i % LOOK.confetti.length];
    confetti.setColorAt(i, new Color(color));
  }
  confetti.frustumCulled = false;
  confetti.renderOrder = 9;
  confetti.visible = false;
  scene.add(confetti);
  return confetti;
}
