/** The toy: a small orc, about 480 triangles in the pile. */
import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PAINT } from "./look";

type Point = readonly [x: number, y: number, z: number];

const UP = new Vector3(0, 1, 0);
const SIDES = [-1, 1];

/** Points are written with z up and the face towards -y, feet at 0. */
const at = ([x, y, z]: Point) => new Vector3(x, z - 0.6, -y);

/** Around the body, across it, and around the arms and legs. */
const DETAIL = {
  high: { across: 16, around: 24, cap: 6, limb: 16, spike: 12 },
  low: { across: 6, around: 8, cap: 2, limb: 6, spike: 4 },
  medium: { across: 7, around: 10, cap: 2, limb: 8, spike: 4 },
};

class OrcBuilder {
  readonly #detail: (typeof DETAIL)["high"];
  readonly #isPainted: boolean;
  readonly #parts: BufferGeometry[] = [];

  constructor(detail: keyof typeof DETAIL, isPainted: boolean) {
    this.#detail = DETAIL[detail];
    this.#isPainted = isPainted;
  }

  ball(center: Point, [x, y, z]: Point, color: string) {
    const { across, around } = this.#detail;
    const geometry = new SphereGeometry(1, around, across).scale(x, z, y);
    geometry.translate(...at(center).toArray());
    this.#add(geometry, color);
  }

  block(center: Point, [x, y, z]: Point, turn: number, color: string) {
    const geometry = new BoxGeometry(x, z, y).rotateY(turn);
    geometry.translate(...at(center).toArray());
    this.#add(geometry, color);
  }

  limb(from: Point, to: Point, radius: number, color: string) {
    const length = at(from).distanceTo(at(to));
    const { cap, limb } = this.#detail;
    const geometry = new CapsuleGeometry(radius, length, cap, limb);
    this.#between(geometry, from, to, color);
  }

  spike(from: Point, to: Point, wide: number, thin: number, color: string) {
    const length = at(from).distanceTo(at(to));
    const { spike } = this.#detail;
    const geometry = new CylinderGeometry(thin, wide, length, spike);
    this.#between(geometry, from, to, color);
  }

  /** A little larger than the ball it moves as, so a pile looks full. */
  build() {
    return mergeGeometries(this.#parts).scale(1.85, 1.85, 1.85);
  }

  #between(geometry: BufferGeometry, from: Point, to: Point, color: string) {
    const start = at(from);
    const end = at(to);
    const middle = start.clone().add(end).multiplyScalar(0.5);
    const direction = end.sub(start).normalize();
    geometry.applyQuaternion(
      new Quaternion().setFromUnitVectors(UP, direction)
    );
    geometry.translate(...middle.toArray());
    this.#add(geometry, color);
  }

  #add(geometry: BufferGeometry, color: string) {
    if (this.#isPainted) {
      const { count } = geometry.attributes.position;
      const paint = new Color(color).toArray();
      const colors = new Float32Array(count * 3).map((_, i) => paint[i % 3]);
      geometry.setAttribute("color", new BufferAttribute(colors, 3));
    }
    this.#parts.push(geometry);
  }
}

function addPaintedParts(orc: OrcBuilder) {
  for (const side of SIDES) {
    orc.ball([side * 0.17, -0.06, 0.05], [0.12, 0.17, 0.075], PAINT.boots);
    orc.ball([side * 0.415, -0.16, 0.27], [0.1, 0.105, 0.095], PAINT.skin);
    orc.spike(
      [side * 0.1, -0.21, 0.77],
      [side * 0.115, -0.24, 0.865],
      0.026,
      0.005,
      PAINT.tusks
    );
    const turn = side * 0.16;
    const eye = side * 0.1;
    orc.block([eye, -0.215, 0.945], [0.17, 0.05, 0.105], turn, PAINT.frame);
    orc.block([eye, -0.238, 0.945], [0.128, 0.03, 0.066], turn, PAINT.lens);
    orc.block(
      [side * 0.19, -0.12, 0.955],
      [0.02, 0.2, 0.03],
      side * 0.2,
      PAINT.frame
    );
    orc.spike(
      [side * 0.08, -0.15, 0.76],
      [side * 0.07, -0.2, 0.56],
      0.09,
      0.02,
      PAINT.beard
    );
  }
  orc.ball([0, -0.215, 0.85], [0.04, 0.04, 0.035], PAINT.skin);
  orc.ball([0, -0.115, 0.755], [0.185, 0.12, 0.06], PAINT.beard);
  orc.spike([0, -0.15, 0.76], [0, -0.21, 0.5], 0.1, 0.02, PAINT.beard);
  orc.ball([0, -0.01, 0.335], [0.262, 0.2, 0.045], PAINT.boots);
}

/** Plain: one colour, for the pile. Painted: what is under the shell. */
export function orcGeometry(
  detail: keyof typeof DETAIL,
  isPainted = false
): BufferGeometry {
  const orc = new OrcBuilder(detail, isPainted);
  const arm = isPainted ? 0.088 : 0.115;
  const leg = isPainted ? 0.11 : 0.13;
  orc.ball([0, 0, 0.48], [0.265, 0.19, 0.27], PAINT.vest);
  orc.ball([0, -0.02, 0.87], [0.22, 0.2, 0.23], PAINT.skin);
  for (const side of SIDES) {
    orc.limb([side * 0.27, 0, 0.6], [side * 0.41, -0.13, 0.3], arm, PAINT.skin);
    orc.limb(
      [side * 0.13, 0, 0.3],
      [side * 0.165, -0.03, 0.09],
      leg,
      PAINT.trousers
    );
    orc.spike(
      [side * 0.16, 0.02, 0.9],
      [side * 0.45, 0.06, 1.01],
      0.085,
      0.012,
      PAINT.skin
    );
  }
  for (const i of [0, 1, 2]) {
    orc.spike(
      [0, -0.08 + 0.1 * i, 1.04],
      [0, -0.05 + 0.12 * i, 1.24 - 0.03 * i],
      0.055,
      0.014,
      PAINT.hair
    );
  }
  if (isPainted) {
    addPaintedParts(orc);
  }
  return orc.build();
}
