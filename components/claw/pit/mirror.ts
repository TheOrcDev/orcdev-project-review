/** The back glass mirrors the claw and its toy, faintly. */
import { Group, type Material, Mesh, type Object3D, type Scene } from "three";

/** Where the glass stands, twice. */
const BEHIND = -0.958;
/** Tufts are too fine to be seen in the mirror. */
const TOO_FINE = /_fur/;

function dimmed(from: Material) {
  const material = from.clone();
  material.onBeforeCompile = from.onBeforeCompile;
  material.customProgramCacheKey = from.customProgramCacheKey;
  // Clear plastic leaves no trace in the mirror.
  material.colorWrite = !from.transparent;
  material.depthWrite = false;
  material.opacity = 0.11;
  material.transparent = true;
  return material;
}

type Pair = readonly [from: Object3D, to: Object3D];

interface Reflection {
  copy: Object3D;
  pairs: Pair[];
}

export class Mirror {
  readonly #glass = new Group();
  #pairs: Pair[] = [];
  /** Kept, because new materials would need new shaders in every pick. */
  readonly #reflections = new Map<Object3D, Reflection>();

  constructor(scene: Scene) {
    this.#glass.position.z = BEHIND;
    this.#glass.scale.z = -1;
    scene.add(this.#glass);
  }

  /** The dim copy, not in the mirror yet. */
  copyOf(original: Object3D) {
    const known = this.#reflections.get(original);
    if (known) {
      return known;
    }
    const copy = original.clone();
    const [from, to]: [Object3D[], Object3D[]] = [[], []];
    original.traverse((part) => from.push(part));
    copy.traverse((part) => to.push(part));
    const looks = new Map<Material, Material>();
    for (const part of to) {
      if (part instanceof Mesh) {
        const look = looks.get(part.material) ?? dimmed(part.material);
        looks.set(part.material, look);
        part.material = look;
      }
    }
    for (const part of to) {
      if (TOO_FINE.test(part.name)) {
        part.removeFromParent();
      }
    }
    const pairs = from.map((part, i) => [part, to[i]] as const);
    const reflection: Reflection = { copy, pairs };
    this.#reflections.set(original, reflection);
    return reflection;
  }

  /** The copy follows the original. Call the result to end it. */
  reflect(original: Object3D) {
    const { copy, pairs } = this.copyOf(original);
    this.#glass.add(copy);
    this.#pairs.push(...pairs);
    return () => {
      copy.removeFromParent();
      this.#pairs = this.#pairs.filter((pair) => !pairs.includes(pair));
    };
  }

  /** Nothing that stands in front of the lens is in the mirror. */
  follow(front: Object3D) {
    for (const [from, to] of this.#pairs) {
      to.position.copy(from.position);
      to.quaternion.copy(from.quaternion);
      to.scale.copy(from.scale);
      to.visible = from.visible && from.parent !== front;
    }
  }
}
