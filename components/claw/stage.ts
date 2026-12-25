/** Draws the current beat of the show. It never decides anything. */
import {
  Color,
  DirectionalLight,
  Euler,
  HemisphereLight,
  InstancedMesh,
  LinearToneMapping,
  type Material,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Quaternion,
  Scene,
  Sprite,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { ButtonMode } from "./button-state";
import { shotFor } from "./camera-shots";
import { LOOK } from "./look";
import {
  buildCabinet,
  buildClaw,
  buildConfetti,
  buildGround,
  buildPanel,
  buildPlinth,
  buildWinner,
  CONFETTI,
  joinParts,
} from "./machine-parts";
import { orcGeometry } from "./orc-geometry";
import type { OpenPicture, Picture, PictureOptions } from "./picture";
import { BOX, CHUTE, Pile } from "./pile";
import type { Room } from "./settings";
import type { Beat, Show } from "./show";
import type { ClawToy } from "./types";

const { clamp, damp, lerp, smoothstep } = MathUtils;
const vector = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const overshoot = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

/** Height of the claw while it travels. */
const TOP = 3.25;
const REACH_FROM_CAMERA = 9;
const UP = vector(0, 1, 0);

interface Layout {
  /** Where the button's desk stands. */
  desk: Vector3;
  /** Where the claw lets go. */
  exit: Vector3;
  home: Vector3;
  /** Height where the dropped toy ends its fall. */
  land: number;
  /** Where the toy comes from when it flies to the viewer. */
  out: Vector3;
  /** Height of the rail the cable hangs from. */
  rail: number;
  /** A longer cable sways less. */
  sway: number;
}

const CORNER = vector((CHUTE.x + BOX.x) / 2, TOP, (CHUTE.z + BOX.z) / 2);
const LAYOUTS: Record<Room, Layout> = {
  cabinet: {
    desk: vector(0, -1.32, 3.24),
    exit: CORNER,
    home: CORNER,
    land: -1.2,
    out: vector(2.3, -1.25, 3),
    rail: 4.95,
    sway: 1,
  },
  pit: {
    desk: vector(0, -1.55, 4.1),
    exit: vector(0, TOP, 3),
    home: vector(1.5, TOP, 0.3),
    land: 0.5,
    out: vector(0, 0.5, 3),
    rail: 11,
    sway: 0.26,
  },
};

interface StageOptions extends PictureOptions {
  room: Room;
}

interface Paper {
  position: Vector3;
  spin: Vector3;
  turn: Vector3;
  velocity: Vector3;
}

/** Mostly green, then blue, then yellow, as in the approved picture. */
function colorOf(slot: number, color: Color) {
  const { toys } = LOOK;
  return color.set(toys[(slot * 7 + Math.floor(slot / 4)) % toys.length]);
}

function disposeAll(scene: Scene) {
  scene.traverse((object) => {
    if (object instanceof Mesh || object instanceof Sprite) {
      const material = object.material as Material;
      object.geometry.dispose();
      if ("map" in material && material.map) {
        (material.map as { dispose: () => void }).dispose();
      }
      material.dispose();
    }
    if (object instanceof InstancedMesh || object instanceof DirectionalLight) {
      object.dispose();
    }
  });
}

class Stage implements Picture {
  readonly button: { isHovered: boolean; isPressed: boolean };
  /** How fast the claw really moves, for the motor's sound. */
  speed = 0;
  readonly pile: Pile;

  readonly #camera = new PerspectiveCamera(30, 16 / 9, 0.5, 80);
  readonly #claw: ReturnType<typeof buildClaw>;
  readonly #clawAt: Vector3;
  readonly #confetti: InstancedMesh;
  readonly #glowLight = new PointLight(LOOK.glow, 0, 7, 1.6);
  readonly #isLite: boolean;
  readonly #keyLight = new DirectionalLight(LOOK.white, 1.7);
  readonly #layout: Layout;
  readonly #lookAt = vector(0, 1.7, 0);
  readonly #panel: ReturnType<typeof buildPanel>;
  readonly #papers: Paper[];
  readonly #renderer: WebGLRenderer;
  readonly #room: Room;
  readonly #scene = new Scene();
  readonly #sign: ReturnType<typeof buildCabinet> | null;
  /** Which toy lies in which place of the pile. */
  readonly #slots: (string | null)[];
  readonly #studio: { dispose: () => void };
  readonly #toys: InstancedMesh;
  readonly #winner: ReturnType<typeof buildWinner>;

  // Kept between frames, so drawing makes no garbage.
  readonly #colorA = new Color();
  readonly #colorB = new Color();
  readonly #euler = new Euler();
  readonly #matrix = new Matrix4();
  readonly #one = vector(1, 1, 1);
  readonly #place = vector();
  readonly #quaternion = new Quaternion();
  readonly #scale = vector();
  readonly #spot = vector();

  #drawsLeft = 3;
  #free = 0.54;
  #freeWanted = 0.54;
  #from: Vector3 | null = null;
  #glow = 0;
  #grip = 0.35;
  #hasShadows: boolean;
  #height = 1;
  #hover = 0;
  #isCalm: boolean;
  #isCut: boolean;
  #lastDrive = { vx: 0, vz: 0, x: 0, z: 0 };
  #mode: ButtonMode = "idle";
  #press = 0;
  #quality = 1;
  /** Seconds since the reveal, or -1. */
  #revealed = -1;
  readonly #swing = { vx: 0, vz: 0, x: 0, z: 0 };
  readonly #target = vector();
  readonly #targetTurn = new Quaternion();
  #time = 0;
  #width = 1;
  #winnerSlot = -1;

  /** Throws when 3D is not available. */
  constructor(canvas: HTMLCanvasElement, options: StageOptions) {
    const { fonts, isLite, room, toys } = options;
    this.#isCalm = false;
    this.#isCut = true;
    this.button = { isHovered: false, isPressed: false };
    this.#isLite = isLite;
    this.#hasShadows = !isLite;
    this.#room = room;
    this.#layout = LAYOUTS[room];
    this.#renderer = new WebGLRenderer({
      antialias: true,
      canvas,
      powerPreference: "high-performance",
    });
    // Plastic toys want their exact colour, so no film curve.
    this.#renderer.toneMapping = LinearToneMapping;
    this.#renderer.toneMappingExposure = 0.76;
    this.#renderer.shadowMap.enabled = this.#hasShadows;
    this.#renderer.shadowMap.type = PCFShadowMap;
    this.#renderer.shadowMap.autoUpdate = false;

    const maker = new PMREMGenerator(this.#renderer);
    const studioRoom = new RoomEnvironment();
    const studio = maker.fromScene(studioRoom, 0.04);
    studioRoom.dispose();
    maker.dispose();
    this.#studio = studio;
    this.#scene.background = new Color(LOOK.background);
    this.#scene.environment = studio.texture;
    this.#scene.environmentIntensity = 0.5;
    this.#addLights();

    buildGround(this.#scene);
    const heap =
      room === "pit" ? { height: 2.8, x: isLite ? 2.3 : 3.3, z: 2.1 } : null;
    this.#sign = heap ? null : buildCabinet(this.#scene, fonts);
    if (heap) {
      buildPlinth(this.#scene, heap);
    }
    joinParts(this.#scene);
    this.#panel = buildPanel(this.#scene, this.#layout.desk, !heap, fonts);
    this.#claw = buildClaw(this.#scene, this.#layout.rail);
    this.#clawAt = this.#layout.home.clone();
    this.#lastDrive.x = this.#clawAt.x;
    this.#lastDrive.z = this.#clawAt.z;

    // The number on the counter is always right. Only the drawing is capped.
    const drawn = toys.slice(0, isLite ? 100 : 300);
    this.pile = new Pile(drawn.length, isLite ? 4 : 20, heap);
    this.#slots = Array.from(
      { length: this.pile.size },
      (_, i) => drawn[i]?.id ?? null
    );
    this.#toys = this.#buildToys(drawn.length > 90);
    this.#claw.claw.scale.setScalar(this.pile.radius);
    this.#claw.head.scale.setScalar(Math.max(1, 0.4 / this.pile.radius));

    this.#winner = buildWinner(this.#scene);
    this.#confetti = buildConfetti(this.#scene);
    this.#papers = Array.from({ length: CONFETTI }, () => ({
      position: vector(),
      spin: vector(),
      turn: vector(),
      velocity: vector(),
    }));
    this.#warmUp();
  }

  // ---- what the machine tells the stage --------------------------------------

  /** Frees the 3D context. A leftover one freezes the page when cleaned up. */
  dispose() {
    disposeAll(this.#scene);
    this.#studio.dispose();
    this.#renderer.dispose();
    this.#renderer.forceContextLoss();
  }

  resize(width: number, height: number) {
    this.#width = width;
    this.#height = height;
    // At most a 1080p picture: a stream encoder shrinks it anyway.
    const ratio = Math.min(
      window.devicePixelRatio || 1,
      this.#isLite ? 1.5 : 2,
      Math.sqrt(2_100_000 / (width * height))
    );
    this.#renderer.setPixelRatio(ratio * this.#quality);
    this.#renderer.setSize(width, height, false);
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
    this.#drawsLeft = 3;
  }

  /** Jumps to the next camera position instead of moving there. */
  cutCamera() {
    this.#isCut = true;
  }

  /** Fewer pixels, then no shadows. Returns false when nothing is left. */
  lowerQuality() {
    if (this.#quality <= 0.5) {
      return false;
    }
    if (this.#quality < 0.8) {
      this.#setShadows(false);
    }
    this.#quality = Math.max(0.5, this.#quality - 0.2);
    this.resize(this.#width, this.#height);
    return true;
  }

  /** Returns false when the picture is at its best already. */
  restoreQuality() {
    if (this.#quality === 1) {
      return false;
    }
    this.#quality = 1;
    this.#setShadows(!this.#isLite);
    this.resize(this.#width, this.#height);
    return true;
  }

  #setShadows(hasShadows: boolean) {
    this.#hasShadows = hasShadows;
    this.#keyLight.castShadow = hasShadows;
  }

  setButton(mode: ButtonMode, word: string) {
    this.#mode = mode;
    this.#panel.word.write(word);
  }

  setCounter(big: string, small: string) {
    this.#panel.counter?.write(big, small);
    this.#drawsLeft = Math.max(this.#drawsLeft, 2);
  }

  /** How much of the picture above the card is free, from 0 to 1. */
  setFree(share: number) {
    this.#freeWanted = share;
  }

  redrawText() {
    for (const text of [this.#sign, this.#panel.word, this.#panel.counter]) {
      text?.redraw();
    }
    this.#drawsLeft = 3;
  }

  /** Only now does the stage learn which toy to fetch. */
  setWinner(id: string) {
    const { pile } = this;
    let slot = this.#slots.indexOf(id);
    if (!this.#isInPile(slot)) {
      // Sent in a moment ago, or more projects than toys: another plain toy
      // stands for it. No name was on it, so nothing is swapped.
      slot = this.#standInFor(id);
    }
    this.#slots[slot] = id;
    this.#winnerSlot = slot;
    this.#from = this.#clawAt.clone();
    this.#target.fromArray(pile.position, slot * 3);
    this.#targetTurn.fromArray(pile.rotation, slot * 4);
    pile.held = slot;
    this.#glow = 0;

    const { painted, shell, shellMaterial, winner } = this.#winner;
    shellMaterial.color.copy(colorOf(slot, this.#colorA));
    shellMaterial.opacity = 1;
    shell.scale.setScalar(1);
    shell.visible = true;
    painted.visible = false;
    winner.scale.setScalar(pile.radius);
    winner.position.copy(this.#target);
    winner.quaternion.copy(this.#targetTurn);
    winner.visible = true;
    this.#placeToys();
  }

  reveal(isCalm: boolean) {
    if (this.#winnerSlot >= 0) {
      this.pile.remove(this.#winnerSlot);
      this.#slots[this.#winnerSlot] = null;
    }
    this.pile.pushers = [];
    this.#revealed = 0;
    this.#isCalm = isCalm;
    this.#winner.painted.visible = true;
    if (!isCalm) {
      this.#throwConfetti();
    }
    this.#placeToys();
  }

  /** The card is closed: back to the machine. */
  finish() {
    this.#revealed = -1;
    this.#winnerSlot = -1;
    this.#winner.winner.visible = false;
    this.#winner.haloMaterial.opacity = 0;
    this.#confetti.visible = false;
    this.#glowLight.intensity = 0;
    this.#drawsLeft = 3;
  }

  /** Between picks: new toys drop in, toys that left disappear. */
  sync(toys: readonly ClawToy[]) {
    const { pile } = this;
    const ids = new Set(toys.map((toy) => toy.id));
    for (const [i, id] of this.#slots.entries()) {
      if (id && !ids.has(id)) {
        if (!pile.isGone[i]) {
          pile.remove(i);
        }
        this.#slots[i] = null;
      }
    }
    const isPit = this.#room === "pit";
    const spread = isPit ? 0.4 : 1.2;
    for (const { id } of toys) {
      if (this.#slots.includes(id)) {
        continue;
      }
      const free = this.#slots.findIndex((slot, i) => !slot && pile.isGone[i]);
      if (free < 0) {
        break;
      }
      this.#slots[free] = id;
      pile.add(
        free,
        (pile.random() * 2 - 1) * spread - (isPit ? 0 : 0.6),
        4.3 + pile.radius * (free % 3),
        (pile.random() * 2 - 1) * 0.6 - (isPit ? 0 : 0.5)
      );
    }
    this.#placeToys();
  }

  /** Nothing moves, apart from the claw's breathing. */
  get isResting() {
    const { isHovered, isPressed } = this.button;
    return !(isHovered || isPressed) && this.pile.awake <= 0;
  }

  /** Where the button is on the page, so a real one can lie over it. */
  buttonBox() {
    const { button } = this.#panel;
    button.updateWorldMatrix(true, false);
    let left = Number.POSITIVE_INFINITY;
    let top = Number.POSITIVE_INFINITY;
    let right = Number.NEGATIVE_INFINITY;
    let bottom = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const edge = this.#place
        .set(Math.cos(angle) * 1.42, 0.2, Math.sin(angle) * 1.42)
        .applyMatrix4(button.matrixWorld)
        .project(this.#camera);
      const x = (edge.x / 2 + 0.5) * this.#width;
      const y = (0.5 - edge.y / 2) * this.#height;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const height = bottom - top;
    return {
      height: height * 1.12,
      left,
      top: top - height * 0.12,
      width: right - left,
    };
  }

  // ---- one frame -------------------------------------------------------------

  frame(delta: number, show: Show, isCalm: boolean) {
    this.#time += delta;
    const beat = show.state === "running" ? show.beat : null;
    this.#moveClaw(delta, beat, show, isCalm);
    this.#moveWinner(delta, beat, show, isCalm);
    if (this.pile.update(delta)) {
      this.#placeToys();
    }
    this.#moveButton(delta, show);
    this.#moveConfetti(delta);
    this.#moveCamera(delta, beat, isCalm);
    this.#moveCurtain(delta, beat, isCalm);
    if (beat || this.#revealed >= 0 || this.pile.awake > 0) {
      this.#drawsLeft = Math.max(this.#drawsLeft, 1);
    }
    if (this.#drawsLeft > 0) {
      this.#renderer.shadowMap.needsUpdate = this.#hasShadows;
      this.#drawsLeft -= 1;
    }
    this.#renderer.render(this.#scene, this.#camera);
  }

  #moveClaw(delta: number, beat: Beat | null, show: Show, isCalm: boolean) {
    const at = this.#clawAt;
    const before = this.#place.copy(at);
    const { gain, grip, tremble } = this.#poseClaw(delta, beat, show, isCalm);
    this.#grip = beat ? grip : damp(this.#grip, grip, 6, delta);
    this.speed = before.distanceTo(at) / Math.max(delta, 0.001);

    this.#swingClaw(delta);
    const { cable, claw, fingers, gantry, head, swing, trolley } = this.#claw;
    const { rail, sway } = this.#layout;
    const shake = tremble * Math.sin(this.#time * 61);
    swing.position.set(at.x, rail, at.z);
    swing.rotation.set(
      -this.#swing.z * gain * sway,
      0,
      (this.#swing.x * gain + shake) * sway
    );
    const length = rail - at.y;
    const top = (1.25 + 1.6 * head.scale.y) * this.pile.radius;
    claw.position.y = -length;
    cable.scale.y = Math.max(0.01, length - top);
    cable.position.y = -(length - top) / 2;
    gantry.position.x = at.x;
    trolley.position.set(at.x, rail - 0.05, at.z);
    for (const finger of fingers) {
      finger.rotation.z = lerp(0.62, 0.03, this.#grip);
    }
    this.#aimBeam(delta, beat, show.progress);
    this.#shoveToys(beat);
  }

  /** Moves the claw to where this beat wants it. Never slips, never teases. */
  #poseClaw(delta: number, beat: Beat | null, show: Show, isCalm: boolean) {
    const at = this.#clawAt;
    const target = this.#target;
    const { exit, home } = this.#layout;
    const p = show.progress;
    const pose = { gain: 1, grip: 0, tremble: 0 };
    switch (beat) {
      case "travel":
        this.#travel(p, show.seconds);
        pose.grip = lerp(0.35, 0, smoothstep(p, 0.6, 1));
        break;
      case "settle":
        at.set(target.x, TOP, target.z);
        pose.gain = 1 - p;
        break;
      case "drop": {
        const dive =
          p < 0.86
            ? 0.96 * easeInOut(p / 0.86) ** 1.05
            : lerp(0.96, 1, (p - 0.86) / 0.14);
        at.set(target.x, lerp(TOP, target.y, dive), target.z);
        pose.gain = 0;
        break;
      }
      case "grab":
        at.copy(target);
        pose.gain = 0;
        pose.grip = clamp(overshoot(clamp(p / 0.55, 0, 1)), 0, 1.06);
        break;
      case "lift": {
        // Heavy first, then it comes free.
        const rise =
          p < 0.38
            ? 0.1 * smoothstep(p / 0.38, 0, 1)
            : 0.1 + 0.9 * easeInOut((p - 0.38) / 0.62);
        at.set(target.x, lerp(target.y, TOP, rise), target.z);
        pose.gain = smoothstep(p, 0.4, 0.9);
        pose.grip = 1;
        pose.tremble = (1 - smoothstep(p, 0.3, 0.55)) * 0.014;
        break;
      }
      case "carry":
        at.set(target.x, TOP, target.z).lerp(exit, easeInOut(p));
        pose.grip = 1;
        break;
      case "release":
        at.copy(exit);
        pose.grip = lerp(1, 0, clamp(p / 0.18, 0, 1));
        break;
      case "arrive":
      case "open":
        if (!isCalm) {
          at.copy(exit);
        }
        pose.grip = 0.2;
        break;
      default:
        at.x = damp(at.x, home.x, 5, delta);
        at.y = damp(at.y, home.y, 5, delta);
        at.z = damp(at.z, home.z, 5, delta);
        pose.grip = this.#idleGrip(beat, show);
    }
    return pose;
  }

  #idleGrip(beat: Beat | null, show: Show) {
    if (show.isWaiting) {
      return 0.35 + 0.18 * Math.sin(this.#time * 5);
    }
    return beat === "wake"
      ? 0.35 - 0.35 * Math.sin(show.progress * Math.PI * 2)
      : 0.35 + 0.05 * Math.sin(this.#time * 1.4);
  }

  /** One sweep that never slows down over a toy it will not take. */
  #travel(progress: number, seconds: number) {
    this.#from ??= this.#clawAt.clone();
    const { x, z } = this.#from;
    const target = this.#target;
    const bend = Math.min(1, seconds / 2.4);
    const middleX = lerp((x + target.x) / 2, -1.9, bend * 0.75);
    const middleZ = lerp((z + target.z) / 2, -1.1, bend * 0.8);
    const t = easeInOut(progress);
    const s = 1 - t;
    this.#clawAt.set(
      s * s * x + 2 * s * t * middleX + t * t * target.x,
      TOP,
      s * s * z + 2 * s * t * middleZ + t * t * target.z
    );
  }

  /** A pendulum, driven by how hard the trolley really speeds up. */
  #swingClaw(delta: number) {
    const { x, z } = this.#clawAt;
    const last = this.#lastDrive;
    const swing = this.#swing;
    const time = Math.max(delta, 0.001);
    const vx = (x - last.x) / time;
    const vz = (z - last.z) / time;
    const pushX = clamp((vx - last.vx) / time, -30, 30) * 0.55;
    const pushZ = clamp((vz - last.vz) / time, -30, 30) * 0.55;
    this.#lastDrive = { vx, vz, x, z };
    const step = time / 4;
    for (let i = 0; i < 4; i += 1) {
      swing.vx += (-26 * swing.x - 2.6 * swing.vx - pushX) * step;
      swing.vz += (-26 * swing.z - 2.6 * swing.vz - pushZ) * step;
      swing.x = clamp(swing.x + swing.vx * step, -0.32, 0.32);
      swing.z = clamp(swing.z + swing.vz * step, -0.32, 0.32);
    }
  }

  #aimBeam(delta: number, beat: Beat | null, progress: number) {
    const { beam, beamMaterial } = this.#claw;
    const { x, y, z } = this.#clawAt;
    const isAiming = beat === "settle" || (beat === "drop" && progress < 0.5);
    beamMaterial.opacity = damp(
      beamMaterial.opacity,
      isAiming ? 0.3 : 0,
      12,
      delta
    );
    const height = Math.max(0.01, y - 0.1);
    const width = this.pile.radius * 1.6;
    beam.position.set(x, height / 2 + 0.1, z);
    beam.scale.set(width, height, width);
  }

  /** The pile makes room. The toy itself is held still, so nothing can slip. */
  #shoveToys(beat: Beat | null) {
    const { pile } = this;
    const { x, y, z } = this.#clawAt;
    const isInside =
      (beat === "drop" || beat === "grab" || beat === "lift") &&
      y < 2.6 + pile.radius;
    if (!isInside) {
      pile.pushers = [];
      return;
    }
    pile.pushers = [
      {
        radius: pile.radius * lerp(1.32, 1.12, this.#grip),
        top: y + pile.radius * 2.6,
        x,
        y: y - pile.radius * 0.15,
        z,
      },
    ];
    pile.wake(0.9);
  }

  #moveWinner(delta: number, beat: Beat | null, show: Show, isCalm: boolean) {
    if (this.#winnerSlot < 0) {
      return;
    }
    if (this.#revealed >= 0) {
      this.#showPaint(delta);
      this.#glow = 0.12;
    } else if (beat) {
      this.#carryWinner(beat, show.progress, isCalm);
    }
    this.#free = this.#nextFree(delta);

    const { halo, haloMaterial, shellMaterial, winner } = this.#winner;
    const glow = this.#glow;
    const isBig = this.#revealed >= 0 || beat === "open";
    shellMaterial.emissiveIntensity = glow * 0.3;
    this.#glowLight.position.copy(winner.position);
    this.#glowLight.intensity = glow * 6;
    halo.position.copy(winner.position);
    halo.scale.setScalar(winner.scale.x * (isBig ? 7 : 4.4));
    haloMaterial.opacity = damp(
      haloMaterial.opacity,
      isBig ? 0.7 : glow * 0.7,
      8,
      delta
    );
  }

  #nextFree(delta: number) {
    if (this.#revealed < 0) {
      return 0.54;
    }
    return this.#isCalm
      ? this.#freeWanted
      : damp(this.#free, this.#freeWanted, 9, delta);
  }

  #carryWinner(beat: Beat, p: number, isCalm: boolean) {
    const { winner } = this.#winner;
    const { exit, land, out } = this.#layout;
    if (beat === "grab") {
      this.#glow = 0.25 * smoothstep(p, 0.35, 1);
    } else if (beat === "release" && p >= 0.12) {
      const fall = clamp((p - 0.12) / 0.72, 0, 1);
      winner.position.set(exit.x, lerp(TOP, land, fall * fall), exit.z);
      winner.rotation.x = fall * 1.5;
    } else if (beat === "lift" || beat === "carry" || beat === "release") {
      this.#claw.claw.updateWorldMatrix(true, false);
      winner.position.setFromMatrixPosition(this.#claw.claw.matrixWorld);
      this.#glow = beat === "lift" ? 0.25 + 0.4 * p : 0.65;
      if (beat === "lift") {
        const upright = this.#quaternion.identity();
        const turn = smoothstep(p, 0.2, 0.9);
        winner.quaternion.slerpQuaternions(this.#targetTurn, upright, turn);
      }
    } else if (beat === "arrive") {
      const near = easeOut(p);
      winner.position.lerpVectors(out, this.#frontSpot(), near);
      winner.position.y += Math.sin(p * Math.PI) * 0.7;
      winner.scale.setScalar(lerp(this.pile.radius, this.#frontSize(), near));
      winner.quaternion
        .copy(this.#camera.quaternion)
        .multiply(this.#quaternion.setFromAxisAngle(UP, (near - 1) * 7));
    } else if (beat === "open" && !isCalm) {
      const shake = 0.1 * Math.sin(p * Math.PI * 5) * (1 - p);
      winner.position.copy(this.#frontSpot());
      winner.scale.setScalar(this.#frontSize() * (1 + shake));
      this.#glow = 0.65 + 0.6 * p;
    } else if (beat === "spotlight" || beat === "open") {
      this.#glow = beat === "open" ? 0.8 : 0.8 * smoothstep(p, 0.1, 0.8);
      winner.scale.setScalar(this.pile.radius * (1 + 0.12 * this.#glow));
    }
  }

  /** The plain shell pops off. The same toy is painted underneath. */
  #showPaint(delta: number) {
    this.#revealed += delta;
    const time = this.#revealed;
    const { shell, shellMaterial, winner } = this.#winner;
    const pop = clamp(time / 0.38, 0, 1);
    shell.visible = pop < 1;
    shell.scale.setScalar(1.02 + (this.#isCalm ? 0 : 0.55 * pop));
    shellMaterial.opacity = 1 - pop;
    winner.position.copy(this.#frontSpot());
    winner.quaternion.copy(this.#camera.quaternion);
    winner.scale.setScalar(this.#frontSize());
    if (!this.#isCalm) {
      const settle = 1 - easeOut(clamp(time / 0.55, 0, 1));
      const hop = Math.abs(Math.sin(Math.min(time, 0.9) * 3.5)) * 0.25;
      winner.position.y += hop * settle + Math.sin(time * 1.7) * 0.05;
      const turn = Math.sin(time * 0.9) * 0.35;
      winner.quaternion.multiply(this.#quaternion.setFromAxisAngle(UP, turn));
    }
  }

  /** The middle of the free part of the picture, close to the lens. */
  #frontSpot() {
    const { fov, position, quaternion } = this.#camera;
    const half = Math.tan((fov * Math.PI) / 360) * REACH_FROM_CAMERA;
    return this.#spot
      .set(0, half * (1 - this.#free), -REACH_FROM_CAMERA)
      .applyQuaternion(quaternion)
      .add(position);
  }

  /** A share of the picture height, so it holds up in a small stream. */
  #frontSize() {
    const half =
      Math.tan((this.#camera.fov * Math.PI) / 360) * REACH_FROM_CAMERA;
    return half * Math.min(0.27, 0.7 * this.#free);
  }

  #moveButton(delta: number, show: Show) {
    const { isHovered, isPressed } = this.button;
    const isRunning = show.state === "running";
    let press = isRunning ? 0.55 : 0;
    if (isPressed || (isRunning && show.beat === "press")) {
      press = 1;
    }
    this.#hover = damp(
      this.#hover,
      isHovered && show.canPress ? 1 : 0,
      16,
      delta
    );
    this.#press = damp(
      this.#press,
      press,
      press > this.#press ? 42 : 13,
      delta
    );
    const { cap, capMaterial, lights } = this.#panel;
    cap.position.y = 0.12 + 0.05 * this.#hover - 0.3 * this.#press;
    const tone = { busy: 0.62, empty: 0.42, error: 1, idle: 1 }[this.#mode];
    capMaterial.color.setScalar(damp(capMaterial.color.r, tone, 10, delta));

    const on = this.#mode === "error" ? LOOK.error : LOOK.yellow;
    for (let i = 0; i < lights.count; i += 1) {
      const color = this.#colorA.set(LOOK.lightOff);
      color.lerp(this.#colorB.set(on), this.#lightAt(i, lights.count));
      lights.setColorAt(i, color);
    }
    if (lights.instanceColor) {
      lights.instanceColor.needsUpdate = true;
    }
  }

  #lightAt(index: number, count: number) {
    switch (this.#mode) {
      case "busy": {
        const behind = MathUtils.euclideanModulo(
          this.#time * 26 - index,
          count
        );
        return Math.max(0, 1 - behind / 9);
      }
      case "empty":
        return 0;
      case "error":
        return 0.5 + 0.5 * Math.sin(this.#time * 5);
      default:
        return lerp(
          0.62 + 0.38 * Math.sin(this.#time * 2.4),
          1,
          Math.max(this.#hover, this.#press)
        );
    }
  }

  #throwConfetti() {
    this.#confetti.visible = true;
    const from = this.#frontSpot();
    const half = () => Math.random() * 9 - 4;
    for (const paper of this.#papers) {
      const angle = Math.random() * Math.PI * 2;
      const force = 2.5 + Math.random() * 5;
      paper.position.copy(from);
      paper.velocity.set(
        Math.cos(angle) * force,
        2 + Math.random() * 5.5,
        Math.sin(angle) * force * 0.5
      );
      paper.turn.random().multiplyScalar(6);
      paper.spin.set(half(), half(), half());
    }
  }

  #moveConfetti(delta: number) {
    if (!this.#confetti.visible) {
      return;
    }
    if (this.#revealed > 4) {
      this.#confetti.visible = false;
      return;
    }
    for (const [i, paper] of this.#papers.entries()) {
      paper.velocity.y -= 7 * delta;
      paper.velocity.multiplyScalar(1 - 1.1 * delta);
      paper.position.addScaledVector(paper.velocity, delta);
      paper.turn.addScaledVector(paper.spin, delta);
      this.#euler.setFromVector3(paper.turn);
      this.#quaternion.setFromEuler(this.#euler);
      this.#matrix.compose(paper.position, this.#quaternion, this.#one);
      this.#confetti.setMatrixAt(i, this.#matrix);
    }
    this.#confetti.instanceMatrix.needsUpdate = true;
  }

  #moveCurtain(delta: number, beat: Beat | null, isCalm: boolean) {
    const { curtain, curtainMaterial } = this.#winner;
    let wanted = beat === "open" && !isCalm ? 0.5 : 0;
    if (this.#revealed >= 0) {
      wanted = 0.8;
    }
    curtainMaterial.opacity = damp(curtainMaterial.opacity, wanted, 7, delta);
    curtain.visible = curtainMaterial.opacity > 0.01;
    curtain.quaternion.copy(this.#camera.quaternion);
    curtain.position
      .set(0, 0, -12)
      .applyQuaternion(this.#camera.quaternion)
      .add(this.#camera.position);
  }

  #moveCamera(delta: number, beat: Beat | null, isCalm: boolean) {
    const shot = shotFor(isCalm ? null : beat, {
      aspect: this.#camera.aspect,
      claw: this.#clawAt,
      exit: this.#layout.exit,
      isLite: this.#isLite,
      isPit: this.#room === "pit",
      isRevealed: this.#revealed >= 0 && !isCalm,
      radius: this.pile.radius,
      target: this.#target,
      yaw: isCalm ? 0 : 0.05 * Math.sin(this.#time * 0.22),
    });
    const half = Math.tan((this.#camera.fov * Math.PI) / 360);
    const distance =
      Math.max(
        shot.height / 2 / half,
        shot.width / 2 / (half * this.#camera.aspect)
      ) + 1.6;
    const lookAt = this.#place.set(...shot.at);
    const position = this.#spot
      .set(
        Math.sin(shot.yaw) * Math.cos(shot.pitch),
        Math.sin(shot.pitch),
        Math.cos(shot.yaw) * Math.cos(shot.pitch)
      )
      .multiplyScalar(distance)
      .add(lookAt);
    const share = this.#isCut ? 1 : 1 - Math.exp(-shot.speed * delta);
    this.#isCut = false;
    this.#camera.position.lerp(position, share);
    this.#lookAt.lerp(lookAt, share);
    this.#camera.lookAt(this.#lookAt);
    this.#camera.updateMatrixWorld();
  }

  // ---- building and helpers ----------------------------------------------------

  #addLights() {
    const sky = new HemisphereLight(LOOK.white, LOOK.white, 0.5);
    const key = this.#keyLight;
    key.position.set(-4, 11, 9);
    key.castShadow = this.#hasShadows;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, {
      bottom: -6,
      far: 26,
      left: -6,
      near: 2,
      right: 6,
      top: 8,
    });
    key.shadow.normalBias = 0.03;
    key.shadow.radius = 4;
    key.shadow.intensity = 0.6;
    const warm = new DirectionalLight("#fff0d2", 0.45);
    warm.position.set(7, 5, 6);
    const cool = new DirectionalLight("#dff0ff", 0.8);
    cool.position.set(6, 5, -7);
    this.#scene.add(sky, key, warm, cool, this.#glowLight);
  }

  #buildToys(isCrowded: boolean) {
    const toys = new InstancedMesh(
      orcGeometry(isCrowded ? "low" : "medium"),
      new MeshStandardMaterial({ roughness: 0.24 }),
      this.pile.size
    );
    toys.castShadow = true;
    toys.receiveShadow = true;
    toys.frustumCulled = false;
    for (let i = 0; i < this.pile.size; i += 1) {
      toys.setColorAt(i, colorOf(i, this.#colorA));
    }
    this.#scene.add(toys);
    return toys;
  }

  #placeToys() {
    const { isGone, position, radius, rotation, size } = this.pile;
    // Empty places at the end are not drawn at all.
    const used = isGone.lastIndexOf(0) + 1;
    this.#toys.count = Math.min(used, size);
    for (let i = 0; i < used; i += 1) {
      const isHidden = isGone[i] || i === this.#winnerSlot;
      this.#place.fromArray(position, i * 3);
      this.#quaternion.fromArray(rotation, i * 4);
      this.#scale.setScalar(isHidden ? 0 : radius);
      this.#matrix.compose(this.#place, this.#quaternion, this.#scale);
      this.#toys.setMatrixAt(i, this.#matrix);
    }
    this.#toys.instanceMatrix.needsUpdate = true;
    this.#drawsLeft = Math.max(this.#drawsLeft, 2);
  }

  /** There, and not still falling in from above. */
  #isInPile(slot: number) {
    const { isGone, position } = this.pile;
    return slot >= 0 && !isGone[slot] && position[slot * 3 + 1] <= 3;
  }

  /** Always finds a toy, even in an empty box. */
  #standInFor(id: string) {
    const { pile } = this;
    const here = [...this.#slots.keys()].filter((i) => this.#isInPile(i));
    if (here.length === 0) {
      pile.add(0, -0.5, pile.radius, 0.35);
      return 0;
    }
    let hash = 0;
    for (const letter of id) {
      hash = (hash * 31 + (letter.codePointAt(0) ?? 0)) % 4_294_967_291;
    }
    return here[hash % here.length];
  }

  /** Draws everything once, so nothing has to be prepared mid-pick. */
  #warmUp() {
    const { curtain, painted, winner } = this.#winner;
    const hidden = [this.#confetti, curtain, painted, winner];
    for (const object of hidden) {
      object.visible = true;
    }
    this.#placeToys();
    this.#renderer.shadowMap.needsUpdate = true;
    this.#renderer.render(this.#scene, this.#camera);
    for (const object of hidden) {
      object.visible = false;
    }
  }
}

export const openPicture: OpenPicture = (canvas, options) =>
  new Stage(canvas, { ...options, room: "cabinet" });
