/**
 * The camera of the pictures. It stands still, and only turns and zooms, as a
 * person with a zoom lens would: so every view is an exact piece of the picture.
 */
import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import type { Beat } from "../show";
import { PICTURE_ASPECT, SCENE } from "./scene-data";

const { clamp } = MathUtils;
/** The upper edge of the sign, with some air. */
const SIGN_TOP = 0.02;
/** Where the toy falls down the chute. */
const CHUTE = new Vector3(0.6, 0.42, 0.25);
/** On a phone the claw may go this far from the middle of the view. */
const LEASH = 0.28;
/** The picture is cut from a very large one, so the cut is exact. */
const CUT = 10_000;

/** Middle and size of the view, as a share of the picture. */
interface View {
  size: number;
  speed: number;
  x: number;
  y: number;
}

export interface Shot {
  beat: Beat | null;
  claw: Vector3;
  isCalm: boolean;
  isRevealed: boolean;
  target: Vector3;
}

export class Lens {
  readonly camera: PerspectiveCamera;

  #aspect = PICTURE_ASPECT;
  #isCut: boolean;
  readonly #now = { size: 1, x: 0.5, y: 0.5 };
  readonly #spot = new Vector3();
  #time = 0;
  #view = { height: 1, left: 0, top: 0, width: 1 };

  constructor() {
    const { at, fov, look } = SCENE.camera;
    this.#isCut = true;
    this.camera = new PerspectiveCamera(fov, PICTURE_ASPECT, 0.4, 12);
    this.camera.position.set(...at);
    this.camera.lookAt(...look);
    this.camera.updateMatrixWorld();
  }

  get view() {
    return this.#view;
  }

  resize(aspect: number) {
    this.#aspect = aspect;
  }

  cut() {
    this.#isCut = true;
  }

  /** A place in the pit, as a share of the picture from its top left. */
  #find(place: Vector3) {
    this.camera.clearViewOffset();
    const { x, y } = this.#spot.copy(place).project(this.camera);
    return { x: x / 2 + 0.5, y: 0.5 - y / 2 };
  }

  #follow(place: Vector3, size: number, lower: number, speed: number): View {
    const { x, y } = this.#find(place);
    return { size, speed, x, y: y + lower };
  }

  /** The whole machine. In a wide window the sign and the button both fit. */
  #whole(speed: number): View {
    const isWide = this.#widest > 1;
    const y = isWide ? 0.5075 : 0.53;
    return { size: this.#widest, speed, x: 0.5, y };
  }

  /** A little of the dark room at the sides may be mirrored, see shaders.ts. */
  get #widest() {
    return clamp((this.#aspect / PICTURE_ASPECT) * 0.975, 1, 1.24);
  }

  #want({ beat, claw, isCalm, isRevealed, target }: Shot): View {
    if (isCalm) {
      return this.#whole(3);
    }
    const isNarrow = this.#aspect < PICTURE_ASPECT;
    switch (beat) {
      case "wake":
      case "travel": {
        // The button is not needed now, so the view can rise to the sign.
        const size = isNarrow ? 0.9 : this.#widest * 0.9;
        const height = isNarrow ? size : (size * PICTURE_ASPECT) / this.#aspect;
        const { x } = this.#find(claw);
        return {
          size,
          speed: 2.6,
          x: 0.5 + (x - 0.5) * (isNarrow ? 1 : 0.35),
          y: SIGN_TOP + height / 2,
        };
      }
      case "settle":
        return this.#follow(target, 0.62, -0.12, 3.2);
      case "drop":
        return this.#follow(target, 0.44, -0.05, 2.6);
      case "grab":
        return this.#follow(target, 0.44, -0.05, 4);
      case "lift":
        return this.#follow(claw, 0.46, -0.02, 5);
      case "carry":
        return this.#follow(claw, 0.6, 0.02, 3.4);
      case "release":
        return this.#follow(CHUTE, 0.55, 0, 5);
      default: {
        const view = this.#whole(beat || isRevealed ? 3.5 : 3);
        if (!(beat || isRevealed)) {
          // Held by hand: never quite still.
          const isWide = this.#widest > 1;
          view.size = isWide ? view.size : 0.985;
          view.x += 0.004 * Math.sin(this.#time * 0.31);
          view.y += (isWide ? 0.001 : 0.003) * Math.sin(this.#time * 0.23);
        }
        return view;
      }
    }
  }

  move(delta: number, shot: Shot) {
    this.#time += delta;
    const want = this.#want(shot);
    const step = this.#isCut ? 1 : 1 - Math.exp(-want.speed * delta);
    this.#isCut = false;
    const now = this.#now;
    now.size += (want.size - now.size) * step;
    now.x += (want.x - now.x) * step;
    now.y += (want.y - now.y) * step;

    const shape = this.#aspect / PICTURE_ASPECT;
    let width = Math.min(now.size, this.#widest);
    let height = width / shape;
    if (shape < 1 || height > 1) {
      height = shape < 1 ? Math.min(1, now.size) : 1;
      width = height * shape;
    }
    const { beat, claw } = shot;
    if (
      shape < 1 &&
      (beat === "travel" || beat === "lift" || beat === "carry")
    ) {
      const { x, y } = this.#find(claw);
      now.x = clamp(now.x, x - LEASH * width, x + LEASH * width);
      now.y = clamp(now.y, y - LEASH * height, y + LEASH * height);
    }
    const left =
      width > 1 ? 0.5 - width / 2 : clamp(now.x - width / 2, 0, 1 - width);
    const top = clamp(now.y - height / 2, 0, 1 - height);
    this.#view = { height, left, top, width };
    this.camera.setViewOffset(
      CUT * PICTURE_ASPECT,
      CUT,
      left * CUT * PICTURE_ASPECT,
      top * CUT,
      width * CUT * PICTURE_ASPECT,
      height * CUT
    );
  }
}
