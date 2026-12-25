/** Places and sizes from the rendered scene. Metres, Y up. */
import data from "./files/scene.json";

/** Left, top, right, bottom. */
export type Box = readonly [number, number, number, number];
export type Triple = readonly [number, number, number];
export type Turn = readonly [number, number, number, number];

export type ToyKind =
  | "capsule"
  | "crochet_bomb"
  | "plush_axe"
  | "plush_orc"
  | "plush_wolf"
  | "rubber_duck"
  | "vinyl_orc";

export interface Pose {
  at: Triple;
  turn: Turn;
}

/** A piece of the picture in which the toys around the claw lie differently. */
export interface PatchPlace {
  /** On the distance map, in its pixels. */
  map: Box;
  /** On the big picture, in its pixels. */
  px: Box;
  /** Where the moved toys lie, by their number. */
  toys: Partial<Record<string, Pose>>;
}

/** A toy the claw can fetch. */
export interface Pick extends Pose {
  /** Picks that cannot be fetched while this one is gone. Goes both ways. */
  clash: readonly number[];
  /** How bright it is where the toy lies. */
  light: number;
  /** Its number on the distance map. */
  no: number;
  /** How far the claw has to open to get down to it. */
  open: number;
  /** The claw is in, and the toy is out. */
  states: readonly [pressed: PatchPlace, gone: PatchPlace];
  tint: Triple;
  toy: ToyKind;
}

interface SceneData {
  button: Pose & { px: Box; radius: number };
  camera: { at: Triple; fov: number; look: Triple };
  display: Pose & { size: readonly [number, number] };
  far: number;
  height: number;
  near: number;
  picks: readonly Pick[];
  rail: number;
  rest: Record<string, Pose>;
  /** Size of a toy in the pit. */
  unit: number;
  width: number;
}

// JSON has no tuples, so TypeScript cannot check this by itself.
export const SCENE = data as unknown as SceneData;
/** Width of the rendered picture for a height of 1. */
export const PICTURE_ASPECT = 1.6;
