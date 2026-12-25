/** How far every pixel around the claw travels when the toys give way. */
import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Quaternion,
  RGBAFormat,
  Vector3,
} from "three";
import type { DepthMap } from "./files";
import type { Eyes } from "./plates";
import { type Box, type Pick, SCENE } from "./scene-data";

const FULL = DataUtils.toHalfFloat(1);
const ONE = new Vector3(1, 1, 1);

/** 0 resting, 1 pressed, 2 gone. */
type State = 0 | 1 | 2;

function placeOf(pick: Pick, state: State, toy: string) {
  const moved = state === 0 ? undefined : pick.states[state - 1].toys[toy];
  const { at, turn } = moved ?? SCENE.rest[toy];
  return new Matrix4().compose(
    new Vector3(...at),
    new Quaternion(...turn),
    ONE
  );
}

/** What moves a toy from one state to another, by its number on the map. */
function movesOf(pick: Pick, from: State, to: State) {
  const moves = new Map<number, Matrix4>();
  for (const toy of Object.keys(SCENE.rest)) {
    const start = placeOf(pick, from, toy);
    const end = placeOf(pick, to, toy);
    if (!start.equals(end)) {
      moves.set(Number(toy) + 1, end.multiply(start.invert()));
    }
  }
  return moves;
}

/** The soft edge of the fetched toy belongs to it as well. */
function widen(pixels: Uint16Array, width: number, height: number) {
  const isToy = new Uint8Array(width * height);
  for (let i = 0; i < isToy.length; i += 1) {
    isToy[i] = pixels[i * 4 + 2] ? 1 : 0;
  }
  const near = [1, 2, width, 2 * width].flatMap((step) => [step, -step]);
  for (let y = 2; y < height - 2; y += 1) {
    for (let x = 2; x < width - 2; x += 1) {
      const i = y * width + x;
      if (!isToy[i] && near.some((step) => isToy[i + step])) {
        pixels[i * 4 + 2] = FULL;
      }
    }
  }
}

export interface PathJob {
  /** On the distance map: the pressed and the gone patch together. */
  box: Box;
  eyes: Eyes;
  /** Resting, pressed and gone. */
  maps: readonly [DepthMap, DepthMap, DepthMap];
  pick: Pick;
}

/**
 * Red and green: the way on the picture. Blue: this pixel is the fetched toy.
 * Every toy is turned and moved as a whole, so its pixels keep their pattern.
 */
export function drawPath(
  { box, eyes, maps, pick }: PathJob,
  from: State,
  to: State
) {
  const [left, top, right, bottom] = box;
  const width = right - left;
  const height = bottom - top;
  const [rest] = maps;
  const pixels = new Uint16Array(width * height * 4);
  const moves = movesOf(pick, from, to);
  const patch = from === 0 ? null : pick.states[from - 1].map;

  const eye = eyes.eye.value;
  const ahead = eyes.ahead.value;
  const across = eyes.right.value;
  const up = eyes.up.value;
  const acrossSize = across.lengthSq();
  const upSize = up.lengthSq();
  const spot = new Vector3();

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const mapX = x + left;
      const mapY = y + top;
      const isInPatch =
        patch &&
        mapX >= patch[0] &&
        mapY >= patch[1] &&
        mapX < patch[2] &&
        mapY < patch[3];
      const map = isInPatch ? maps[from] : rest;
      const pixel = isInPatch
        ? (mapY - patch[1]) * map.width + mapX - patch[0]
        : mapY * map.width + mapX;
      const out = (y * width + x) * 4;
      const toy = map.toys[pixel];
      if (toy === pick.no + 1) {
        pixels[out + 2] = FULL;
      }
      const move = moves.get(toy);
      if (move) {
        const metres = map.metres[pixel];
        const viewX = ((mapX + 0.5) / rest.width) * 2 - 1;
        const viewY = 1 - ((mapY + 0.5) / rest.height) * 2;
        spot
          .copy(eye)
          .addScaledVector(ahead, metres)
          .addScaledVector(across, viewX * metres)
          .addScaledVector(up, viewY * metres)
          .applyMatrix4(move)
          .sub(eye);
        const far = spot.dot(ahead);
        const newX = spot.dot(across) / acrossSize / far;
        const newY = spot.dot(up) / upSize / far;
        pixels[out] = DataUtils.toHalfFloat((newX - viewX) / 2);
        pixels[out + 1] = DataUtils.toHalfFloat((viewY - newY) / 2);
      }
    }
  }
  if (from === 0) {
    widen(pixels, width, height);
  }
  const path = new DataTexture(
    pixels,
    width,
    height,
    RGBAFormat,
    HalfFloatType
  );
  path.minFilter = LinearFilter;
  path.magFilter = LinearFilter;
  path.needsUpdate = true;
  return path;
}
