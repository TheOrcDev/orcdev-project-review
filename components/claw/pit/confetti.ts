/** Bits of paper around a revealed toy. */
import {
  Color,
  DoubleSide,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  type Scene,
  Vector3,
} from "three";
import { addGrade } from "./shaders";

const COUNT = 140;
const COLORS = ["#e0a11a", "#c22a1c", "#e9e4d8", "#3b7d2c", "#23539e"];
const LASTS_SECONDS = 4.5;
const ONE = new Vector3(1, 1, 1);
const { random } = Math;

export class Confetti {
  #age = 0;
  readonly #bits = Array.from({ length: COUNT }, () => ({
    place: new Vector3(),
    speed: new Vector3(),
    spin: new Vector3(),
    turn: new Vector3(),
  }));
  readonly #matrix = new Matrix4();
  readonly #mesh: InstancedMesh;
  readonly #turn = new Quaternion();
  readonly #turnAngles = new Euler();

  constructor(scene: Scene) {
    const paper = new MeshStandardMaterial({
      metalness: 0.45,
      roughness: 0.32,
      side: DoubleSide,
    });
    paper.onBeforeCompile = addGrade;
    this.#mesh = new InstancedMesh(
      new PlaneGeometry(0.0062, 0.0105),
      paper,
      COUNT
    );
    this.#mesh.frustumCulled = false;
    this.#mesh.renderOrder = 8;
    this.#mesh.visible = false;
    const color = new Color();
    for (let i = 0; i < COUNT; i += 1) {
      this.#mesh.setColorAt(i, color.set(COLORS[i % COLORS.length]));
    }
    scene.add(this.#mesh);
  }

  throw(from: Vector3) {
    this.#age = 0;
    this.#mesh.visible = true;
    for (const { place, speed, spin, turn } of this.#bits) {
      const angle = random() * Math.PI * 2;
      const push = 0.15 + random() * 0.42;
      place.copy(from);
      speed.set(
        Math.cos(angle) * push,
        0.12 + random() * 0.42,
        Math.sin(angle) * push * 0.6
      );
      spin.randomDirection().multiplyScalar(6);
      turn.set(random() * 6, random() * 6, random() * 6);
    }
  }

  hide() {
    this.#mesh.visible = false;
  }

  move(delta: number) {
    if (!this.#mesh.visible) {
      return;
    }
    this.#age += delta;
    if (this.#age > LASTS_SECONDS) {
      this.hide();
      return;
    }
    for (const [i, { place, speed, spin, turn }] of this.#bits.entries()) {
      speed.y -= 0.42 * delta;
      speed.multiplyScalar(1 - 1.5 * delta);
      place.addScaledVector(speed, delta);
      place.x += Math.sin(turn.x) * 0.02 * delta;
      turn.addScaledVector(spin, delta);
      this.#turn.setFromEuler(this.#turnAngles.setFromVector3(turn));
      this.#mesh.setMatrixAt(i, this.#matrix.compose(place, this.#turn, ONE));
    }
    this.#mesh.instanceMatrix.needsUpdate = true;
  }
}
