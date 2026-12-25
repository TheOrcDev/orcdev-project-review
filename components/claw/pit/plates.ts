/** The rendered pictures, drawn with their distances so live parts fit in. */
import {
  AlwaysDepth,
  CustomBlending,
  DataTexture,
  FloatType,
  Mesh,
  NoBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OneMinusSrcColorFactor,
  type PerspectiveCamera,
  PlaneGeometry,
  RGBAFormat,
  type Scene,
  ShaderMaterial,
  SrcAlphaFactor,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  ZeroFactor,
} from "three";
import type { DepthMap, MachineFiles, Patches } from "./files";
import { drawPath, type PathJob } from "./paths";
import { type Box, PICTURE_ASPECT, SCENE } from "./scene-data";
import { FULL_SCREEN, GLASS, MOVING_PLATE, STILL_PLATE } from "./shaders";

const SHADE = 0.75;
/** So many milliseconds between two motion maps: no frame waits for them. */
const PAUSE_MS = 40;

/** What the shaders have to know about the camera of the pictures. */
export type Eyes = ReturnType<typeof eyesOf>;

function eyesOf(camera: PerspectiveCamera) {
  const [right, up, back] = [new Vector3(), new Vector3(), new Vector3()];
  camera.matrixWorld.extractBasis(right, up, back);
  const half = Math.tan((camera.fov * Math.PI) / 360);
  return {
    ahead: { value: back.negate() },
    clip: { value: new Vector2(camera.near, camera.far) },
    eye: { value: camera.position },
    right: { value: right.multiplyScalar(half * PICTURE_ASPECT) },
    up: { value: up.multiplyScalar(half) },
    /** The part of the picture on screen. */
    view: { value: new Vector4(0, 0, 1, 1) },
  };
}

const share = (
  [left, top, right, bottom]: Box,
  width: number,
  height: number
) => new Vector4(left / width, top / height, right / width, bottom / height);

/** A path that leads nowhere. */
function noPath() {
  const path = new DataTexture(
    new Float32Array(4),
    1,
    1,
    RGBAFormat,
    FloatType
  );
  path.needsUpdate = true;
  return path;
}

/** The surroundings of one toy that can be fetched. */
interface Hole {
  job: PathJob;
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  /** Rest to pressed and back, pressed to gone and back. */
  paths: (DataTexture | undefined)[];
  timers: ReturnType<typeof setTimeout>[];
}

const PATH_ENDS = [
  [0, 1],
  [1, 0],
  [1, 2],
  [2, 1],
] as const;

/** The motion maps are large, so they go as soon as nothing moves. */
function dropPaths(hole: Hole) {
  for (const timer of hole.timers) {
    clearTimeout(timer);
  }
  for (const path of hole.paths) {
    path?.dispose();
  }
  hole.timers = [];
  hole.paths = [];
}

function pathOf({ job, paths }: Hole, index: number) {
  const [from, to] = PATH_ENDS[index];
  paths[index] ??= drawPath(job, from, to);
  return paths[index];
}

export class Plates {
  readonly eyes: Eyes;
  /** Where the shadow map lies: left, back, width, depth. */
  readonly shadowBox = { value: new Vector4(0, 0, 0.62, 0.62) };

  readonly #above: Texture;
  readonly #button: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly #depth: DepthMap;
  readonly #holes = new Map<number, Hole>();
  readonly #noPath = noPath();
  readonly #scene: Scene;
  readonly #sheet = new PlaneGeometry(2, 2);
  readonly #shade = { value: SHADE };
  readonly #still: Texture;

  constructor(
    scene: Scene,
    camera: PerspectiveCamera,
    above: Texture,
    { buttonDown, depth, glass, still }: MachineFiles
  ) {
    this.#scene = scene;
    this.#above = above;
    this.#depth = depth;
    this.#still = still;
    this.eyes = eyesOf(camera);
    this.#addSheet(STILL_PLATE, -20, 0, {
      box: { value: new Vector4(0, 0, 1, 1) },
      deep: { value: depth.texture },
      map: { value: still },
      usesDepth: { value: 1 },
    });
    this.#button = this.#addSheet(STILL_PLATE, -18, 0.03, {
      box: { value: share(SCENE.button.px, SCENE.width, SCENE.height) },
      map: { value: buttonDown },
    });
    this.#button.material.depthWrite = false;
    const front = new Mesh(
      this.#sheet,
      new ShaderMaterial({
        blendDst: OneMinusSrcColorFactor,
        blending: CustomBlending,
        blendSrc: OneFactor,
        depthTest: false,
        depthWrite: false,
        fragmentShader: GLASS,
        transparent: true,
        uniforms: { map: { value: glass }, view: this.eyes.view },
        vertexShader: FULL_SCREEN,
      })
    );
    front.frustumCulled = false;
    front.renderOrder = 30;
    scene.add(front);
  }

  get hasShadows() {
    return this.#shade.value > 0;
  }

  set hasShadows(hasShadows: boolean) {
    this.#shade.value = hasShadows ? SHADE : 0;
  }

  /** How much of the pressed, lit button is seen, from 0 to 1. */
  setButton(lit: number) {
    this.#button.material.uniforms.alpha.value = lit;
  }

  #addSheet(
    fragmentShader: string,
    order: number,
    feather: number,
    uniforms: ShaderMaterial["uniforms"]
  ) {
    const mesh = new Mesh(
      this.#sheet,
      new ShaderMaterial({
        blendDst: OneMinusSrcAlphaFactor,
        blendDstAlpha: OneFactor,
        blending: feather > 0 ? CustomBlending : NoBlending,
        blendSrc: SrcAlphaFactor,
        blendSrcAlpha: ZeroFactor,
        depthFunc: AlwaysDepth,
        fragmentShader,
        // Not "transparent": it has to be drawn before the live toy.
        uniforms: {
          ...this.eyes,
          above: { value: this.#above },
          alpha: { value: 0 },
          casterBox: this.shadowBox,
          deep: { value: null },
          feather: { value: feather },
          range: { value: new Vector2(SCENE.near, SCENE.far) },
          shade: this.#shade,
          usesDepth: { value: 0 },
          ...uniforms,
        },
        vertexShader: FULL_SCREEN,
      })
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.#scene.add(mesh);
    return mesh;
  }

  // ---- the toys that give way ------------------------------------------------

  /** From now on this toy can be fetched. */
  addHole(index: number, [pressed, gone]: Patches) {
    const pick = SCENE.picks[index];
    const [{ map: a, px: pressedPx }, { map: b, px: gonePx }] = pick.states;
    const box: Box = [
      Math.min(a[0], b[0]),
      Math.min(a[1], b[1]),
      Math.max(a[2], b[2]),
      Math.max(a[3], b[3]),
    ];
    const { height, width } = this.#depth;
    const mesh = this.#addSheet(MOVING_PLATE, -19, 0.001, {
      alpha: { value: 1 },
      box: { value: share(box, width, height) },
      boxG: { value: share(gonePx, SCENE.width, SCENE.height) },
      boxP: { value: share(pressedPx, SCENE.width, SCENE.height) },
      deep: { value: this.#depth.texture },
      deepBoxG: { value: share(b, width, height) },
      deepBoxP: { value: share(a, width, height) },
      deepG: { value: gone.depth.texture },
      deepP: { value: pressed.depth.texture },
      done: { value: 0 },
      map: { value: this.#still },
      mapG: { value: gone.picture },
      mapP: { value: pressed.picture },
      move: { value: 0 },
      pathA: { value: this.#noPath },
      pathB: { value: this.#noPath },
      phase: { value: 0 },
      taken: { value: 0 },
      usesDepth: { value: 1 },
    });
    mesh.visible = false;
    this.#holes.set(index, {
      job: {
        box,
        eyes: this.eyes,
        maps: [this.#depth, pressed.depth, gone.depth],
        pick,
      },
      mesh,
      paths: [],
      timers: [],
    });
  }

  hasHole(index: number) {
    return this.#holes.has(index);
  }

  /** Draws the motion maps while the claw is still on its way. */
  prepare(index: number) {
    const hole = this.#holes.get(index);
    if (!hole) {
      return;
    }
    hole.mesh.visible = false;
    dropPaths(hole);
    hole.timers = [...PATH_ENDS.keys()].map((i) =>
      setTimeout(() => pathOf(hole, i), PAUSE_MS * (i + 1))
    );
  }

  /**
   * Phase 0 goes from resting to pressed, phase 1 from pressed to gone. `move`
   * runs from 0 to 1. `isTaken`: the live toy is drawn instead of the pictured.
   */
  give(index: number, phase: 0 | 1, move: number, isTaken: boolean) {
    const hole = this.#holes.get(index);
    if (!hole) {
      return;
    }
    const { uniforms } = hole.mesh.material;
    hole.mesh.visible = true;
    uniforms.done.value = 0;
    uniforms.move.value = move;
    uniforms.pathA.value = pathOf(hole, phase * 2);
    uniforms.pathB.value = pathOf(hole, phase * 2 + 1);
    uniforms.phase.value = phase;
    uniforms.taken.value = isTaken ? 1 : 0;
  }

  /** The toy is out and its neighbours lie still again. */
  leaveGap(index: number) {
    const hole = this.#holes.get(index);
    if (!hole) {
      return;
    }
    const { uniforms } = hole.mesh.material;
    hole.mesh.visible = true;
    uniforms.done.value = 1;
    uniforms.move.value = 1;
    uniforms.pathA.value = this.#noPath;
    uniforms.pathB.value = this.#noPath;
    uniforms.phase.value = 1;
    dropPaths(hole);
  }

  /** The toy lies in the pit again. */
  fillGap(index: number) {
    const hole = this.#holes.get(index);
    if (hole) {
      hole.mesh.visible = false;
      dropPaths(hole);
    }
  }

  dispose() {
    for (const hole of this.#holes.values()) {
      dropPaths(hole);
    }
  }
}
