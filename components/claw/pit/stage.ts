/**
 * The open pit. The machine and its pile are rendered pictures with distances.
 * Live are only the claw, the toy it fetches, and the confetti. It draws the
 * current beat of the show and never decides anything.
 */
import {
  type Camera,
  DirectionalLight,
  DoubleSide,
  Euler,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  type Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RedFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import type { ButtonMode } from "../button-state";
import type { OpenPicture, Picture, PictureOptions } from "../picture";
import type { Beat, Show } from "../show";
import type { ClawWinner } from "../types";
import { Claw } from "./claw";
import { Confetti } from "./confetti";
import { Desk } from "./desk";
import {
  loadMachine,
  loadPatches,
  type MachineFiles,
  type Patches,
} from "./files";
import { OPEN, SHUT } from "./fingers";
import { Lens } from "./lens";
import { Mirror } from "./mirror";
import { Plates } from "./plates";
import { type Pick, SCENE, type ToyKind } from "./scene-data";
import {
  BLUR,
  FILM_CURVE,
  FULL_SCREEN,
  HEIGHT_FRAGMENT,
  HEIGHT_VERTEX,
} from "./shaders";
import {
  layInPile,
  loadToy,
  printName,
  type Toy,
  takeOut,
  texturesOf,
} from "./toys";

const { clamp, damp, degToRad, lerp, smoothstep } = MathUtils;
const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2;
const overshoot = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

/** Height of a toy's middle while the claw is up. */
const TOP = 0.7;
const HOME = new Vector3(0.36, TOP, 0.06);
const EXIT = new Vector3(0.72, TOP, 0.25);
/** The bottom of the chute. */
const LAND = 0.02;
/** A toy in the air has more light around it than one in the pile. */
const LIGHT_IN_AIR = 0.6;
/** The sound knows the speed of the drawn machine, which is larger. */
const SOUND_SCALE = 0.23;
const LENS_ANGLE = 24;
const LENS_HEIGHT = Math.tan(degToRad(LENS_ANGLE / 2));
/** At most so many gaps. Then the oldest toy is put back, out of focus. */
const MAX_GAPS = 3;
/**
 * The smallest toy comes with the machine, so the first press always finds one.
 * The others follow one after the other, small ones first.
 */
const [FIRST_PICK, ...LATER_PICKS] = [4, 7, 5, 6, 3, 2, 0, 1];

const HELD: readonly (Beat | null)[] = ["grab", "lift", "carry"];
const STILL_LYING: readonly (Beat | null)[] = [
  "press",
  "wake",
  "travel",
  "settle",
];

/** Lets the browser draw and answer between two pieces of work. */
const pause = () => new Promise<void>((resolve) => setTimeout(resolve));

/** The number on the counter changes, but the pile is always full. */
const keepPile = () => undefined;

/** The toy that is being fetched. */
interface Fetch {
  from: Vector3 | null;
  id: string;
  index: number;
  pick: Pick;
  place: Vector3;
  slip: Vector3 | null;
  toy: Toy;
  turn: Quaternion;
  unmirror: () => void;
}

class PitStage implements Picture {
  readonly button: Picture["button"] = { isHovered: false, isPressed: false };
  /** The pile lies still, so nothing knocks. */
  readonly pile = { knock: 0, radius: 1 };
  speed = 0;

  readonly #above = new WebGLRenderTarget(96, 96, {
    format: RedFormat,
    type: HalfFloatType,
  });
  readonly #aboveCamera = new OrthographicCamera(
    -0.31,
    0.31,
    0.31,
    -0.31,
    0.01,
    1.6
  );
  readonly #back = new WebGLRenderTarget(1280, 800, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    samples: 4,
  });
  #blur = 0;
  readonly #blurLook: ShaderMaterial;
  readonly #blurScene = new Scene();
  readonly #claw: Claw;
  readonly #clawAt = HOME.clone();
  readonly #confetti: Confetti;
  readonly #desk: Desk;
  readonly #drive = { speedX: 0, speedZ: 0, x: HOME.x, z: HOME.z };
  #fetch: Fetch | null = null;
  readonly #files: MachineFiles;
  readonly #fonts;
  /** How much of the picture above the card is free: now, and wanted. */
  #free = 0.54;
  #freeWanted = 0.54;
  readonly #front = new Scene();
  readonly #frontCamera = new PerspectiveCamera(LENS_ANGLE, 1.6, 0.1, 20);
  /** The oldest first. */
  #gaps: number[] = [];
  #grip = 0.3;
  #hasFur: boolean;
  readonly #heightLook = new ShaderMaterial({
    fragmentShader: HEIGHT_FRAGMENT,
    side: DoubleSide,
    vertexShader: HEIGHT_VERTEX,
  });
  #height = 1;
  readonly #inside = new Scene();
  #isCalm: boolean;
  #isDisposed: boolean;
  readonly #isLite: boolean;
  readonly #lens = new Lens();
  readonly #mirror: Mirror;
  #mode: ButtonMode = "idle";
  readonly #plates: Plates;
  readonly #press = { down: 0, hover: 0 };
  #quality = 1;
  readonly #renderer: WebGLRenderer;
  /** Seconds since the reveal, or -1. */
  #revealed = -1;
  readonly #screen = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly #spot = new Vector3();
  readonly #sway = { speedX: 0, speedZ: 0, x: 0, z: 0 };
  readonly #swing = new Euler();
  #time = 0;
  readonly #toys = new Map<ToyKind, Toy>();
  readonly #target = HOME.clone();
  #width = 1;

  constructor(
    renderer: WebGLRenderer,
    files: MachineFiles,
    { fonts, isLite }: PictureOptions
  ) {
    this.#hasFur = true;
    this.#isCalm = false;
    this.#isDisposed = false;
    this.#renderer = renderer;
    this.#files = files;
    this.#fonts = fonts;
    this.#isLite = isLite;
    for (const scene of [this.#inside, this.#front]) {
      scene.environment = files.light;
      scene.environmentRotation.y = Math.PI / 2;
    }
    this.#aboveCamera.up.set(0, 0, -1);
    this.#above.texture.minFilter = LinearFilter;
    this.#plates = new Plates(
      this.#inside,
      this.#lens.camera,
      this.#above.texture,
      files
    );
    this.#desk = new Desk(this.#inside, fonts);
    this.#claw = new Claw(files.claw);
    const { beam, hang, trolley } = this.#claw;
    this.#inside.add(hang, trolley, beam);
    this.#mirror = new Mirror(this.#inside);
    this.#mirror.reflect(hang);
    this.#confetti = new Confetti(this.#front);
    this.#addLights();

    this.#blurLook = new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      fragmentShader: BLUR,
      uniforms: {
        blur: { value: 0 },
        map: { value: this.#back.texture },
        size: { value: new Vector2() },
      },
      vertexShader: FULL_SCREEN,
    });
    const sheet = new Mesh(new PlaneGeometry(2, 2), this.#blurLook);
    sheet.frustumCulled = false;
    this.#blurScene.add(sheet);
  }

  #addLights() {
    // The strips in the ceiling, for the shine that runs over the steel.
    const strips = new DirectionalLight("#fff2e0", 0.18);
    strips.position.set(-0.4, 3, 1.2);
    this.#inside.add(strips);
    // In front of the lens: one lamp from the left, one that draws the edge.
    this.#front.environmentIntensity = 0.3;
    const key = new DirectionalLight("#fff0dc", 0.8);
    key.position.set(-2.2, 2.2, 1.6);
    const edge = new DirectionalLight("#fff0e0", 0.8);
    edge.position.set(1.6, 1.8, -2.2);
    this.#front.add(key, edge);
  }

  // ---- loading ---------------------------------------------------------------

  /** One more toy that can be fetched, with the pictures around it. */
  async loadPick(index: number) {
    const kind = SCENE.picks[index].toy;
    const [toy, patches] = await Promise.all([
      this.#toys.get(kind) ?? loadToy(kind, this.#claw.fingers),
      loadPatches(index, this.#files.depth),
    ]);
    if (this.#isDisposed) {
      return;
    }
    for (const { depth, picture } of patches) {
      this.#renderer.initTexture(picture);
      this.#renderer.initTexture(depth.texture);
    }
    if (!this.#toys.has(kind)) {
      this.#showFur(toy);
      await this.#warmUp(toy);
    }
    this.#addPick(index, toy, patches);
  }

  #addPick(index: number, toy: Toy, patches: Patches) {
    if (!this.#isDisposed) {
      // The quality may have changed while its shaders were built.
      this.#showFur(toy);
      this.#toys.set(SCENE.picks[index].toy, toy);
      this.#plates.addHole(index, patches);
    }
  }

  /** A shader that is built on first use holds up that frame of the pick. */
  async #compile(
    part: Object3D,
    camera: Camera,
    scene: Scene,
    target: WebGLRenderTarget | null = null
  ) {
    if (this.#isDisposed) {
      return;
    }
    const renderer = this.#renderer;
    const isParallel = renderer.extensions.has("KHR_parallel_shader_compile");
    renderer.setRenderTarget(target);
    // Without this extension three.js warns, and the page stands still
    // meanwhile: so one step at a time.
    const ready = isParallel
      ? renderer.compileAsync(part, camera, scene)
      : renderer.compile(part, camera, scene);
    renderer.setRenderTarget(null);
    await (isParallel ? ready : pause());
  }

  /** In the pit and its mirror, sharp and out of focus. */
  async #compileInside(part: Object3D) {
    const { camera } = this.#lens;
    await this.#compile(part, camera, this.#inside);
    await this.#compile(part, camera, this.#inside, this.#back);
  }

  /** Every way this toy is drawn, also in front of the lens with its name. */
  async #warmUp(toy: Toy) {
    const { group } = toy;
    for (const texture of texturesOf(group)) {
      this.#renderer.initTexture(texture);
    }
    await pause();
    layInPile(toy, 0, 1);
    await this.#compileInside(group);
    await this.#compileInside(this.#mirror.copyOf(group).copy);
    await this.#compile(group, this.#frontCamera, this.#front);
    if (!this.#isDisposed) {
      printName(toy, "", this.#fonts.display);
      await this.#compile(group, this.#frontCamera, this.#front);
      // Without the empty name again.
      layInPile(toy, 0, 1);
    }
  }

  /** The machine itself, with one toy that gives way. */
  async warmUp() {
    await this.#compileInside(this.#inside);
    await this.#compile(this.#front, this.#frontCamera, this.#front);
    await this.#compile(this.#blurScene, this.#screen, this.#blurScene);
  }

  /** One after the other. A toy that does not arrive is never fetched. */
  async loadPicks([index, ...later]: readonly number[]) {
    if (index === undefined || this.#isDisposed) {
      return;
    }
    await this.loadPick(index).catch(() => undefined);
    await this.loadPicks(later);
  }

  dispose() {
    this.#isDisposed = true;
    this.#plates.dispose();
    this.#renderer.dispose();
    this.#renderer.forceContextLoss();
  }

  // ---- what the machine tells the picture ------------------------------------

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
    this.#lens.resize(width / height);
    this.#frontCamera.aspect = width / height;
    this.#frontCamera.updateProjectionMatrix();
    const share = Math.min(1, 1280 / width);
    this.#back.setSize(Math.round(width * share), Math.round(height * share));
  }

  cutCamera() {
    this.#lens.cut();
  }

  /** First the tufts of the fur, then pixels, then the shadow. */
  lowerQuality() {
    if (this.#hasFur) {
      this.#setFur(false);
      return true;
    }
    if (this.#quality <= 0.5) {
      return false;
    }
    if (this.#quality < 0.8) {
      this.#plates.hasShadows = false;
    }
    this.#quality = Math.max(0.5, this.#quality - 0.2);
    this.resize(this.#width, this.#height);
    return true;
  }

  restoreQuality() {
    if (this.#hasFur) {
      return false;
    }
    this.#setFur(true);
    this.#plates.hasShadows = true;
    this.#quality = 1;
    this.resize(this.#width, this.#height);
    return true;
  }

  #setFur(hasFur: boolean) {
    this.#hasFur = hasFur;
    for (const toy of this.#toys.values()) {
      this.#showFur(toy);
    }
  }

  #showFur({ fur }: Toy) {
    for (const part of fur) {
      part.visible = this.#hasFur;
    }
  }

  setButton(mode: ButtonMode, word: string) {
    this.#mode = mode;
    this.#desk.writeButton(word);
  }

  setCounter(big: string, small: string) {
    this.#desk.writeCounter(big, small);
  }

  setFree(share: number) {
    this.#freeWanted = share;
  }

  redrawText() {
    this.#desk.redraw();
  }

  readonly sync = keepPile;

  /** Not gone, loaded, and nothing around it was moved by a gap. */
  #choices() {
    const isLoaded = (i: number) => this.#plates.hasHole(i);
    const all = [...SCENE.picks.keys()].filter(isLoaded);
    const left = all.filter((i) => !this.#gaps.includes(i));
    const shut = new Set(this.#gaps.flatMap((i) => SCENE.picks[i].clash));
    const free = left.filter((i) => !shut.has(i));
    return [free, left, all].find((some) => some.length > 0) ?? [];
  }

  /** Which toy stands for a project depends only on its id and the pile. */
  setWinner(id: string) {
    const before = this.#fetch?.id === id ? this.#fetch.index : undefined;
    this.#endFetch();
    const choices = this.#choices();
    let hash = 0;
    for (const letter of id) {
      hash = (hash * 31 + (letter.codePointAt(0) ?? 0)) % 4_294_967_296;
    }
    // A skipped pick asks again: more toys may be there by now, but the claw
    // holds this one already.
    const index = before ?? choices[hash % choices.length];
    const pick = SCENE.picks[index];
    const toy = this.#toys.get(pick.toy);
    if (!toy) {
      return;
    }
    // While few toys are loaded, it may lie in a gap or next to one.
    for (const gap of this.#gaps) {
      if (gap === index || SCENE.picks[gap].clash.includes(index)) {
        this.#fillGap(gap);
      }
    }
    this.#plates.prepare(index);
    const { group } = toy;
    const place = new Vector3(...pick.at);
    const turn = new Quaternion(...pick.turn);
    layInPile(toy, place.y, pick.light);
    for (const { value } of toy.tints) {
      value.setRGB(...pick.tint);
    }
    group.visible = false;
    group.position.copy(place);
    group.quaternion.copy(turn);
    group.scale.setScalar(SCENE.unit);
    this.#inside.add(group);
    this.#target.copy(place);
    this.#fetch = {
      from: null,
      id,
      index,
      pick,
      place,
      slip: null,
      toy,
      turn,
      unmirror: this.#mirror.reflect(group),
    };
  }

  #endFetch() {
    if (!this.#fetch) {
      return;
    }
    const { index, toy, unmirror } = this.#fetch;
    unmirror();
    toy.group.removeFromParent();
    // It never came out, so its neighbours lie down again.
    if (!this.#gaps.includes(index)) {
      this.#plates.fillGap(index);
    }
    this.#fetch = null;
  }

  #fillGap(index: number) {
    this.#gaps = this.#gaps.filter((gap) => gap !== index);
    this.#plates.fillGap(index);
  }

  reveal(isCalm: boolean, { name }: ClawWinner) {
    this.#revealed = 0;
    this.#isCalm = isCalm;
    if (this.#fetch) {
      const { index, toy } = this.#fetch;
      printName(toy, name, this.#fonts.display);
      this.#plates.leaveGap(index);
      this.#gaps = [...this.#gaps.filter((gap) => gap !== index), index];
      this.#refill();
    }
    if (!isCalm) {
      this.#confetti.throw(this.#frontSpot());
    }
  }

  /** The room is out of focus now: old toys go back, so it never runs dry. */
  #refill() {
    const isFull = () => {
      const shut = this.#gaps.flatMap((i) => [i, ...SCENE.picks[i].clash]);
      const left = SCENE.picks.length - new Set(shut).size;
      return this.#gaps.length > MAX_GAPS || left < 3;
    };
    while (this.#gaps.length > 1 && isFull()) {
      this.#fillGap(this.#gaps[0]);
    }
  }

  finish() {
    this.#revealed = -1;
    this.#confetti.hide();
    this.#endFetch();
  }

  get isResting() {
    const { isHovered, isPressed } = this.button;
    return !(isHovered || isPressed) && this.#blur === 0;
  }

  buttonBox() {
    const [left, top, right, bottom] = SCENE.button.px;
    const { view } = this.#lens;
    const x = (pixel: number) =>
      ((pixel / SCENE.width - view.left) / view.width) * this.#width;
    const y = (pixel: number) =>
      ((pixel / SCENE.height - view.top) / view.height) * this.#height;
    return {
      height: y(bottom) - y(top),
      left: x(left),
      top: y(top),
      width: x(right) - x(left),
    };
  }

  // ---- one frame -------------------------------------------------------------

  frame(delta: number, show: Show, isCalm: boolean) {
    this.#time += delta;
    const beat = show.state === "running" ? show.beat : null;
    this.#moveClaw(delta, beat, show, isCalm);
    this.#moveNeighbours(beat, show.progress, isCalm);
    this.#moveToy(delta, beat, show.progress, isCalm);
    this.#moveButton(delta, show);
    this.#confetti.move(delta);
    this.#lens.move(delta, {
      beat,
      claw: this.#clawAt,
      isCalm,
      isRevealed: this.#revealed >= 0,
      target: this.#target,
    });
    const { height, left, top, width } = this.#lens.view;
    this.#plates.eyes.view.value.set(left, top + height, left + width, top);
    this.#mirror.follow(this.#front);
    this.#draw(delta, beat, isCalm);
  }

  #draw(delta: number, beat: Beat | null, isCalm: boolean) {
    const renderer = this.#renderer;
    if (this.#plates.hasShadows) {
      this.#drawShadow(beat);
    }
    const isOpening = beat === "arrive" || (beat === "open" && !isCalm);
    let want = isOpening ? 13 : 0;
    if (this.#revealed >= 0) {
      want = 15;
    }
    this.#blur = damp(this.#blur, want, want ? 6 : 9, delta);
    if (isCalm && want) {
      this.#blur = want;
    } else if (this.#blur < 0.15 && !want) {
      this.#blur = 0;
    }
    if (this.#blur === 0) {
      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(this.#inside, this.#lens.camera);
      return;
    }
    // Out of focus behind a toy in front of the lens.
    const { height, width } = this.#back;
    const { blur, size } = this.#blurLook.uniforms;
    blur.value = this.#blur * (width / 1280);
    size.value.set(width, height);
    renderer.setRenderTarget(this.#back);
    renderer.clear();
    renderer.render(this.#inside, this.#lens.camera);
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(this.#blurScene, this.#screen);
    renderer.clearDepth();
    renderer.render(this.#front, this.#frontCamera);
  }

  /** What hangs over the pile, seen from the ceiling. */
  #drawShadow(beat: Beat | null) {
    const { x, z } = this.#clawAt;
    this.#plates.shadowBox.value.set(x - 0.31, z - 0.31, 0.62, 0.62);
    this.#aboveCamera.position.set(x, 1.5, z);
    this.#aboveCamera.lookAt(x, 0, z);
    const toy = this.#fetch?.toy.group;
    const isToyUp = beat !== "drop" && beat !== "grab";
    const hidden = this.#inside.children.filter(
      (part) =>
        part.visible && part !== this.#claw.hang && !(part === toy && isToyUp)
    );
    for (const part of hidden) {
      part.visible = false;
    }
    this.#inside.overrideMaterial = this.#heightLook;
    this.#renderer.setRenderTarget(this.#above);
    this.#renderer.setClearColor(0, 0);
    this.#renderer.clear();
    this.#renderer.render(this.#inside, this.#aboveCamera);
    this.#inside.overrideMaterial = null;
    for (const part of hidden) {
      part.visible = true;
    }
  }

  // ---- the claw --------------------------------------------------------------

  #moveClaw(delta: number, beat: Beat | null, show: Show, isCalm: boolean) {
    const at = this.#clawAt;
    const before = this.#spot.copy(at);
    const { grip, swing } = this.#clawBeat(delta, beat, show, isCalm);
    this.#grip = beat ? grip : damp(this.#grip, grip, 6, delta);
    const step = Math.max(delta, 0.001);
    this.speed = before.distanceTo(at) / step / SOUND_SCALE;
    this.#swingRope(step);

    const { progress } = show;
    const isHolding =
      HELD.includes(beat) || (beat === "release" && progress < 0.12);
    const shut = isHolding || beat === "release" ? SHUT : 0;
    const length = SCENE.rail - at.y;
    // A longer rope sways less.
    const slack = 0.45 / (0.45 + length);
    const tremble =
      beat === "lift" ? (1 - smoothstep(progress, 0.3, 0.55)) * 0.014 : 0;
    this.#claw.pose({
      angle: lerp(OPEN, shut, this.#grip),
      at,
      swing: {
        x: (this.#sway.x * swing + tremble * Math.sin(this.#time * 61)) * slack,
        z: this.#sway.z * swing * slack,
      },
      turn: (0.25 * Math.sin(this.#time * 0.35) + this.#sway.x * 0.8) * swing,
    });
  }

  /** Moves the claw, and says how shut it is and how freely it swings. */
  #clawBeat(delta: number, beat: Beat | null, show: Show, isCalm: boolean) {
    const { isWaiting, progress: p, seconds } = show;
    const at = this.#clawAt;
    const target = this.#target;
    // Just wide enough to get past the toys around it.
    const narrow = 0.95 - (this.#fetch?.pick.open ?? OPEN) / OPEN;
    switch (beat) {
      case "travel":
        this.#travel(p, seconds);
        return { grip: lerp(0.3, 0, smoothstep(p, 0.6, 1)), swing: 1 };
      case "settle":
        at.set(target.x, TOP, target.z);
        return { grip: 0, swing: 1 - p };
      case "drop": {
        const share =
          p < 0.86
            ? 0.96 * easeInOut(p / 0.86) ** 1.05
            : lerp(0.96, 1, (p - 0.86) / 0.14);
        at.set(target.x, lerp(TOP, target.y, share), target.z);
        return { grip: narrow * smoothstep(p, 0.1, 0.62), swing: 0 };
      }
      case "grab": {
        at.copy(target);
        const share = overshoot(clamp(p / 0.55, 0, 1));
        return { grip: clamp(lerp(narrow, 1, share), 0, 1.04), swing: 0 };
      }
      case "lift": {
        // Heavy first, then it comes free.
        const share =
          p < 0.38
            ? 0.1 * smoothstep(p / 0.38, 0, 1)
            : 0.1 + 0.9 * easeInOut((p - 0.38) / 0.62);
        at.set(target.x, lerp(target.y, TOP, share), target.z);
        return { grip: 1, swing: smoothstep(p, 0.4, 0.9) };
      }
      case "carry":
        at.set(target.x, TOP, target.z).lerp(EXIT, easeInOut(p));
        return { grip: 1, swing: 1 };
      case "release":
        at.copy(EXIT);
        return { grip: 1 - clamp(p / 0.18, 0, 1), swing: 1 };
      case "arrive":
      case "open":
        if (!isCalm) {
          at.copy(EXIT);
        }
        return { grip: 0.2, swing: 1 };
      default: {
        for (const axis of ["x", "y", "z"] as const) {
          at[axis] = damp(at[axis], HOME[axis], 5, delta);
        }
        let grip = 0.3 + 0.03 * Math.sin(this.#time * 1.4);
        if (isWaiting) {
          // Waiting for the server: visibly alive.
          grip = 0.3 + 0.18 * Math.sin(this.#time * 5);
        } else if (beat === "wake") {
          grip = 0.3 - 0.3 * Math.sin(p * Math.PI * 2);
        }
        return { grip, swing: 1 };
      }
    }
  }

  /** One sweep that never slows over a toy it will not take. */
  #travel(progress: number, seconds: number) {
    if (!this.#fetch) {
      return;
    }
    this.#fetch.from ??= this.#clawAt.clone();
    const { from } = this.#fetch;
    const target = this.#target;
    const bend = Math.min(1, seconds / 2.4);
    const viaX = lerp((from.x + target.x) / 2, -0.62, bend * 0.75);
    const viaZ = lerp((from.z + target.z) / 2, -0.24, bend * 0.8);
    const b = easeInOut(progress);
    const a = 1 - b;
    this.#clawAt.set(
      a * a * from.x + 2 * a * b * viaX + b * b * target.x,
      TOP,
      a * a * from.z + 2 * a * b * viaZ + b * b * target.z
    );
  }

  /** A pendulum, pushed by the way the trolley really moves. */
  #swingRope(delta: number) {
    const { x, z } = this.#clawAt;
    const drive = this.#drive;
    const sway = this.#sway;
    const speedX = (x - drive.x) / delta;
    const speedZ = (z - drive.z) / delta;
    const pushX = clamp((speedX - drive.speedX) / delta, -9, 9) * 1.5;
    const pushZ = clamp((speedZ - drive.speedZ) / delta, -9, 9) * 1.5;
    Object.assign(drive, { speedX, speedZ, x, z });
    const step = delta / 4;
    for (let i = 0; i < 4; i += 1) {
      sway.speedX += (-30 * sway.x - 2.4 * sway.speedX - pushX) * step;
      sway.x += sway.speedX * step;
      sway.speedZ += (-30 * sway.z - 2.4 * sway.speedZ - pushZ) * step;
      sway.z += sway.speedZ * step;
    }
    sway.x = clamp(sway.x, -0.3, 0.3);
    sway.z = clamp(sway.z, -0.3, 0.3);
  }

  // ---- the toy ---------------------------------------------------------------

  /** They give way while the claw goes in, and settle once its toy is out. */
  #moveNeighbours(beat: Beat | null, p: number, isCalm: boolean) {
    if (!this.#fetch) {
      return;
    }
    const { index } = this.#fetch;
    const plates = this.#plates;
    if (beat === "spotlight" || (beat === "open" && isCalm)) {
      plates.give(index, 0, 0, true);
    } else if (beat === "drop" && p > 0.5) {
      plates.give(index, 0, smoothstep(p, 0.5, 0.95), true);
    } else if (beat === "grab") {
      plates.give(index, 0, 1, true);
    } else if (beat === "lift") {
      plates.give(index, 1, smoothstep(p, 0.1, 0.52) ** 1.4, true);
    } else if (beat === "carry" || beat === "release" || beat === "arrive") {
      plates.leaveGap(index);
    }
  }

  #moveToy(delta: number, beat: Beat | null, p: number, isCalm: boolean) {
    let free = 0.54;
    if (this.#revealed >= 0) {
      free = this.#isCalm
        ? this.#freeWanted
        : damp(this.#free, this.#freeWanted, 9, delta);
      this.#revealed += delta;
    }
    this.#free = free;
    if (!this.#fetch) {
      return;
    }
    const { group } = this.#fetch.toy;
    const isInFront =
      beat === "arrive" || (beat === "open" && !isCalm) || this.#revealed >= 0;
    if (isInFront) {
      if (group.parent !== this.#front) {
        this.#front.add(group);
        takeOut(this.#fetch.toy);
      }
      group.visible = true;
      if (beat === "arrive") {
        this.#flyIn(group, p);
      } else {
        this.#showOff(group, isCalm || this.#isCalm);
      }
      return;
    }
    // Until the claw is near, the toy in the picture is enough.
    const isPictured =
      !beat || STILL_LYING.includes(beat) || (beat === "drop" && p <= 0.5);
    group.visible = !(isPictured || (beat === "release" && p > 0.9));
    if (group.visible) {
      this.#moveInPit(this.#fetch, beat, p);
    }
  }

  #moveInPit(fetch: Fetch, beat: Beat | null, p: number) {
    const { pick, place, toy, turn } = fetch;
    const { cover, group } = toy;
    const { hang } = this.#claw;
    if (beat === "release" && p >= 0.12) {
      const fall = clamp((p - 0.12) / 0.6, 0, 1);
      group.position.set(EXIT.x, lerp(TOP, LAND, fall * fall), EXIT.z);
      group.rotation.set(fall * 1.3, 0, fall * 0.4);
      return;
    }
    switch (beat) {
      case "spotlight":
      case "open": {
        // Reduced motion: it lights up where it lies.
        const share = beat === "open" ? 1 : smoothstep(p, 0, 1);
        cover.value.y = pick.light * (1 + 1.8 * share);
        break;
      }
      case "drop":
        // The claw pushes it down a little.
        group.position.copy(place).y -= 0.006 * smoothstep(p, 0.82, 1);
        break;
      case "grab":
        group.position.copy(place).y -= 0.006 * (1 - p);
        this.#claw.hold(toy);
        break;
      case "lift":
        this.#hangToy(fetch, smoothstep(p, 0.02, 0.4));
        // Out of the shade of its neighbours, and upright by its own weight.
        cover.value.y = lerp(
          pick.light,
          LIGHT_IN_AIR,
          smoothstep(p, 0.2, 0.75)
        );
        group.quaternion
          .copy(turn)
          .slerp(new Quaternion(), smoothstep(p, 0.2, 0.9));
        this.#claw.hold(toy);
        break;
      default:
        this.#hangToy(fetch, 1);
        cover.value.y = LIGHT_IN_AIR;
        group.setRotationFromEuler(
          this.#swing.set(
            hang.rotation.x * 1.6,
            this.#claw.body.rotation.y * 0.6,
            hang.rotation.z * 1.6
          )
        );
        this.#claw.hold(toy);
    }
  }

  /** From where it was gripped to where it hangs between the fingers. */
  #hangToy(fetch: Fetch, share: number) {
    const { body } = this.#claw;
    body.updateWorldMatrix(true, false);
    fetch.slip ??= this.#claw.slipOf(fetch.toy);
    fetch.toy.group.position
      .copy(fetch.slip)
      .multiplyScalar(share)
      .applyMatrix4(body.matrixWorld);
  }

  /** The middle of what the card leaves free, one metre from the lens. */
  #frontSpot() {
    return this.#spot.set(0, LENS_HEIGHT * (1 - this.#free), -1);
  }

  get #frontSize() {
    return LENS_HEIGHT * Math.min(0.29, 0.74 * this.#free);
  }

  #flyIn(group: Toy["group"], p: number) {
    const left = (1 - p) ** 3;
    const spot = this.#frontSpot();
    group.position.set(
      lerp(spot.x, 0.12, left),
      lerp(spot.y, -0.34, left) + Math.sin(p * Math.PI) * 0.05,
      lerp(spot.z, -1.3, left)
    );
    group.rotation.set(0, left * -5, left * 0.5);
    group.scale.setScalar(this.#frontSize * (1 - left * 0.4));
  }

  /** Held in front of the lens like a real toy: it sways and turns a little. */
  #showOff(group: Toy["group"], isStill: boolean) {
    group.position.copy(this.#frontSpot());
    group.scale.setScalar(this.#frontSize);
    if (isStill) {
      group.rotation.set(0, 0.25, 0);
      return;
    }
    const t = Math.max(0, this.#revealed);
    const settle = 0.18 * Math.exp(-t * 2.2) * Math.sin(t * 9);
    group.position.y += Math.sin(t * 1.7) * 0.0016;
    group.rotation.set(
      0.05 * Math.sin(t * 1.9) + settle,
      0.3 + Math.sin(t * 0.8) * 0.42,
      0.035 * Math.sin(t * 1.3)
    );
  }

  // ---- the button ------------------------------------------------------------

  #moveButton(delta: number, show: Show) {
    const { isHovered, isPressed } = this.button;
    const isDown = isPressed || show.beat === "press";
    const press = this.#press;
    press.hover = damp(
      press.hover,
      isHovered && show.canPress ? 1 : 0,
      16,
      delta
    );
    press.down = damp(press.down, isDown ? 1 : 0, isDown ? 60 : 18, delta);
    this.#plates.setButton(Math.max(press.down, this.#glow * 0.6));
    this.#desk.pose(press.down, this.#mode === "busy");
  }

  /** How bright the lamp in the button is, from 0 to 1. */
  get #glow() {
    const time = this.#time;
    switch (this.#mode) {
      case "busy":
        return 0.55 + 0.25 * Math.sin(time * 6);
      case "error":
        return 0.4 + 0.4 * Math.sin(time * 5);
      case "empty":
        return 0;
      default:
        return 0.18 + 0.12 * Math.sin(time * 2.4) + 0.3 * this.#press.hover;
    }
  }
}

export const openPicture: OpenPicture = async (canvas, options) => {
  const renderer = new WebGLRenderer({
    antialias: true,
    canvas,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = FILM_CURVE;
  renderer.autoClear = false;
  try {
    const stage = new PitStage(renderer, await loadMachine(renderer), options);
    await stage.loadPick(FIRST_PICK);
    await stage.warmUp();
    stage.loadPicks(LATER_PICKS);
    return stage;
  } catch (error) {
    renderer.dispose();
    renderer.forceContextLoss();
    throw error;
  }
};
