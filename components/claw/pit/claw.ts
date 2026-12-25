/** The steel claw on its rope, and how its fingers hold a toy. */
import {
  BufferAttribute,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  MeshStandardMaterial,
  type Object3D,
  TubeGeometry,
  Vector3,
} from "three";
import {
  type Body,
  type FingerUniforms,
  fingerUniforms,
  SHUT,
  stopOf,
} from "./fingers";
import { SCENE } from "./scene-data";
import { addGrade, patch } from "./shaders";

/** From the middle of a held toy up to the rope. */
const CLAW_TOP = 0.315;
const FINGERS = [0, 1, 2] as const;

function steel(options: MeshPhysicalMaterialParameters) {
  const material = new MeshPhysicalMaterial({
    color: "#97938d",
    metalness: 1,
    roughness: 0.3,
    vertexColors: true,
    ...options,
  });
  material.onBeforeCompile = addGrade;
  return material;
}

/** Fine lines tilt the surface a little, and hands have dulled it. */
function brushedSteel(line: string) {
  const material = steel({ color: "#a5a19b", roughness: 0.27 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = patch(
      patch(shader.vertexShader, "common", "$&\nvarying vec3 vOwn;"),
      "begin_vertex",
      "$&\nvOwn = position;"
    );
    let fragment = patch(
      shader.fragmentShader,
      "common",
      /* glsl */ `$&
varying vec3 vOwn;
float speck(float n) {
  return fract(sin(n * 127.1) * 43758.5453);
}
float line(float x) {
  float i = floor(x), f = fract(x);
  return mix(speck(i), speck(i + 1.0), f * f * (3.0 - 2.0 * f));
}
float cloud(vec3 p) {
  return 0.5 + 0.25 * (sin(p.x * 3.1 + 1.7 * sin(p.y * 2.3))
    + sin(p.y * 2.7 + p.z * 3.7 + 1.3 * sin(p.x * 1.9)));
}`
    );
    fragment = patch(
      fragment,
      "roughnessmap_fragment",
      /* glsl */ `$&
float along = (${line}) * 2600.0;
float lines = line(along) * 0.6 + line(along * 0.37) * 0.4;
float seen = clamp(1.0 - fwidth(along) * 0.35, 0.0, 1.0);
roughnessFactor = clamp(roughnessFactor + (lines - 0.5) * 0.16 * seen
  + (cloud(vOwn * 46.0) - 0.5) * 0.16, 0.08, 1.0);
diffuseColor.rgb *= 0.9 + 0.12 * lines * seen + 0.1 * (cloud(vOwn * 31.0 + 4.0) - 0.5);`
    );
    shader.fragmentShader = patch(
      fragment,
      "normal_fragment_maps",
      /* glsl */ `$&
normal = normalize(normal + vec3(
  (lines - 0.5) * 0.16 * seen, (line(along * 0.21 + 9.0) - 0.5) * 0.05, 0.0));`
    );
    addGrade(shader);
  };
  material.customProgramCacheKey = () => `pit-brushed-${line}`;
  return material;
}

/** By the names of the materials in the model. */
const steelLooks = () =>
  new Map([
    ["brushed steel x", brushedSteel("vOwn.y")],
    ["brushed steel z", brushedSteel("vOwn.x + vOwn.z * 1.3")],
    ["chrome", steel({ color: "#dad8d4", roughness: 0.08 })],
    ["rubber", steel({ color: "#1d1d1e", metalness: 0, roughness: 0.62 })],
    [
      "red button plastic",
      steel({
        clearcoat: 0.6,
        color: "#560403",
        metalness: 0,
        roughness: 0.24,
      }),
    ],
    [
      "white laminate",
      steel({ color: "#d2d0cb", metalness: 0, roughness: 0.36 }),
    ],
  ]);

/**
 * The small file stores whole numbers and a scale, but the brushed lines are
 * drawn in metres.
 */
function toMetres(model: Group) {
  const corner = new Vector3();
  const parts: Object3D[] = [];
  model.traverse((part) => {
    const isPart = part.name.startsWith("claw_");
    const hasMesh =
      part instanceof Mesh || part.children.some((one) => one instanceof Mesh);
    if (isPart && hasMesh) {
      parts.push(part);
    }
  });
  for (const part of parts) {
    part.updateMatrix();
    // One mesh, or a group with one mesh per material.
    for (const mesh of part instanceof Mesh ? [part] : part.children) {
      const { geometry } = mesh as Mesh;
      const { position } = geometry.attributes;
      const metres = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i += 1) {
        corner
          .fromBufferAttribute(position, i)
          .applyMatrix4(part.matrix)
          .toArray(metres, i * 3);
      }
      geometry.setAttribute("position", new BufferAttribute(metres, 3));
      geometry.computeBoundingSphere();
    }
    part.position.set(0, 0, 0);
    part.quaternion.identity();
    part.scale.setScalar(1);
  }
}

/** The curly cord around the rope, one metre long: 21 turns. */
function curlyCord() {
  const steps = 21 * 16;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / 16) * Math.PI * 2;
    return new Vector3(
      Math.cos(angle) * 0.0115,
      -i / steps,
      Math.sin(angle) * 0.0115
    );
  });
  return new TubeGeometry(new CatmullRomCurve3(points), 640, 0.0024, 7);
}

interface Finger {
  /** Keeps the finger where it was when it touches the toy. */
  hinge: Object3D;
  link: Object3D;
}

export interface ClawPose {
  /** From 0 shut to 0.62 wide open. */
  angle: number;
  at: Vector3;
  swing: { x: number; z: number };
  turn: number;
}

export class Claw {
  readonly beam: Object3D;
  /** Its middle is where a held toy hangs. */
  readonly body = new Group();
  readonly fingers: FingerUniforms = fingerUniforms();
  /** The rope and everything on it. */
  readonly hang = new Group();
  readonly trolley: Object3D;

  #angle = 0;
  readonly #cord: Mesh;
  readonly #matrix = new Matrix4();
  readonly #parts: Finger[];
  readonly #rope: Mesh;
  readonly #stops = [SHUT, SHUT, SHUT];

  constructor(model: Group) {
    toMetres(model);
    const looks = steelLooks();
    model.traverse((part) => {
      if (part instanceof Mesh) {
        part.material = looks.get(part.material.name) ?? looks.get("chrome");
      }
    });
    const take = (name: string) => {
      const part =
        model.getObjectByName(name) ?? model.getObjectByName(`claw_${name}`);
      if (!part) {
        throw new Error(`The claw has no ${name}`);
      }
      part.removeFromParent();
      return part;
    };
    this.body.add(take("head"));
    const prong = take("prong");
    const link = take("link");
    this.#parts = FINGERS.map((i) => {
      const side = new Group();
      const finger = { hinge: prong.clone(), link: link.clone() };
      side.rotation.y = (i * 2 * Math.PI) / 3 + 0.35;
      side.add(finger.hinge, finger.link);
      side.updateMatrix();
      this.body.add(side);
      return finger;
    });
    this.trolley = take("trolley");
    this.beam = take("beam");

    const wire = new CylinderGeometry(0.0016, 0.0016, 1, 8);
    wire.translate(0, -0.5, 0);
    this.#rope = new Mesh(wire, steel({ roughness: 0.4, vertexColors: false }));
    const cordLook = new MeshStandardMaterial({
      color: new Color("#cfcdc6"),
      roughness: 0.42,
    });
    cordLook.onBeforeCompile = addGrade;
    this.#cord = new Mesh(curlyCord(), cordLook);
    this.hang.add(this.body, this.#rope, this.#cord);
  }

  pose({ angle, at, swing, turn }: ClawPose) {
    const { rail } = SCENE;
    const length = rail - at.y;
    this.hang.position.set(at.x, rail, at.z);
    this.hang.rotation.set(-swing.z, 0, swing.x);
    this.body.position.y = -length;
    this.body.rotation.y = turn;
    const rope = Math.max(0.01, length - CLAW_TOP);
    this.#rope.scale.y = rope;
    this.#cord.scale.y = rope;
    this.beam.position.set(0, rail, at.z);
    this.trolley.position.set(at.x, rail, at.z);
    this.#angle = angle;
    this.#turnFingers();
    this.fingers.pressed.value = 0;
  }

  #turnFingers(stops?: readonly number[]) {
    for (const [i, { hinge, link }] of this.#parts.entries()) {
      const angle = Math.max(this.#angle, stops?.[i] ?? SHUT);
      hinge.rotation.z = angle;
      link.rotation.z = angle * 0.55;
      link.position.y = 0.109 + angle * 0.02;
    }
  }

  /** Where each finger stops for a toy that lies like this in the claw. */
  #findStops(toy: Body, inClaw: Matrix4) {
    const move = new Matrix4();
    for (const [i, { hinge }] of this.#parts.entries()) {
      const side = hinge.parent ?? hinge;
      this.#matrix
        .copy(side.matrix)
        .multiply(move.setPosition(hinge.position))
        .invert()
        .multiply(inClaw);
      this.#stops[i] = stopOf(toy, this.#matrix);
    }
    return this.#stops;
  }

  /** Every finger closes until it lies against this toy as it hangs now. */
  hold(toy: Body & { group: Object3D }) {
    this.hang.updateWorldMatrix(true, true);
    toy.group.updateMatrixWorld();
    const inClaw = this.body.matrixWorld
      .clone()
      .invert()
      .multiply(toy.group.matrixWorld);
    this.#turnFingers(this.#findStops(toy, inClaw));
    this.hang.updateWorldMatrix(false, true);
    const { finger, intoFinger, pressed } = this.fingers;
    for (const [i, { hinge }] of this.#parts.entries()) {
      finger.value[i].copy(hinge.matrixWorld);
      intoFinger.value[i].copy(hinge.matrixWorld).invert();
    }
    pressed.value = 1;
  }

  /**
   * A toy smaller than the claw does not float in it: it slips down until all
   * three fingers carry it, with the middle of its lower half between them.
   */
  slipOf({ points, squeeze }: Body) {
    const low = new Vector3().setScalar(Number.POSITIVE_INFINITY);
    const high = new Vector3().setScalar(Number.NEGATIVE_INFINITY);
    const corner = new Vector3();
    for (let i = 0; i < points.length; i += 3) {
      if (points[i + 1] < 0.2) {
        corner.fromArray(points, i);
        low.min(corner);
        high.max(corner);
      }
    }
    const slip = low.add(high).multiplyScalar(-SCENE.unit / 2);
    slip.y = 0;
    const firm = { points, squeeze: Math.min(squeeze, 0.003) };
    const inClaw = new Matrix4();
    while (slip.y > -0.06) {
      inClaw
        .makeScale(SCENE.unit, SCENE.unit, SCENE.unit)
        .setPosition(slip.x, slip.y, slip.z);
      if (this.#findStops(firm, inClaw).every((stop) => stop > SHUT + 0.015)) {
        break;
      }
      slip.y -= 0.002;
    }
    return slip;
  }
}
