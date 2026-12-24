/**
 * The pile of toys: a tiny solver that treats every toy as a ball. Decoration
 * only. It never learns who won, just "this one is held" and "push here".
 */

/** Half the inside of the cabinet. */
export const BOX = { x: 2.72, z: 1.62 };
/** The corner beyond this point belongs to the chute. */
export const CHUTE = { x: 1.42, z: 0.18 };

/** Half width, half depth and height of a heap without walls. */
export interface Heap {
  height: number;
  x: number;
  z: number;
}

/** A capsule that shoves toys aside: the claw. */
export interface Pusher {
  radius: number;
  top: number;
  x: number;
  y: number;
  z: number;
}

const STEP = 1 / 120;
const GRAVITY = -16;
const SETTLE_STEPS = 260;
const TINY = 1e-9;

function radiusFor(count: number, heap: Heap | null) {
  const floor = 4 * BOX.x * BOX.z - (BOX.x - CHUTE.x) * (BOX.z - CHUTE.z);
  const space = heap
    ? (Math.PI * heap.x * heap.z * heap.height * 0.82) / 3
    : floor * 1.75;
  const radius = Math.cbrt((0.6 * space) / (Math.max(count, 1) * 4.19));
  return Math.min(0.56, Math.max(0.2, radius));
}

/** The same pile on every load. */
function seededRandom(start: number) {
  let seed = start;
  return () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
}

export class Pile {
  /** Seconds of movement left. The pile sleeps at 0. */
  awake = 0;
  /** Loudest knock since it was last read, for the sound. */
  knock = 0;
  held = -1;
  pushers: Pusher[] = [];
  readonly isGone: Uint8Array;
  readonly position: Float32Array;
  readonly radius: number;
  readonly random: () => number;
  readonly rotation: Float32Array;
  readonly size: number;

  readonly #before: Float32Array;
  readonly #heap: Heap | null;
  #leftover = 0;

  /** `spare` places start empty, for toys that come in later. */
  constructor(count: number, spare: number, heap: Heap | null) {
    this.size = count + spare;
    this.radius = radiusFor(count, heap);
    this.random = seededRandom(7 + count);
    this.position = new Float32Array(this.size * 3);
    this.#before = new Float32Array(this.size * 3);
    this.rotation = new Float32Array(this.size * 4);
    this.isGone = new Uint8Array(this.size).fill(1, count);
    this.#heap = heap;

    for (let i = 0; i < this.size; i += 1) {
      if (i < count) {
        this.position.set(this.#startOf(i, count), i * 3);
      }
      this.rotation.set(this.#tumble(), i * 4);
    }
    this.#before.set(this.position);
    for (let step = 0; step < SETTLE_STEPS; step += 1) {
      this.#step(1 / 60);
    }
    this.#before.set(this.position);
    this.knock = 0;
  }

  wake(seconds = 1.2) {
    this.awake = Math.max(this.awake, seconds);
  }

  remove(index: number) {
    this.isGone[index] = 1;
    if (this.held === index) {
      this.held = -1;
    }
    this.wake();
  }

  /** Drops a toy into an empty place. */
  add(index: number, x: number, y: number, z: number) {
    this.position.set([x, y, z], index * 3);
    this.#before.set([x, y, z], index * 3);
    this.isGone[index] = 0;
    this.wake(3);
  }

  /** Returns true when something moved. */
  update(delta: number): boolean {
    if (this.awake <= 0) {
      return false;
    }
    this.awake -= delta;
    this.#leftover = Math.min(this.#leftover + delta, 0.05);
    const hasStep = this.#leftover >= STEP;
    while (this.#leftover >= STEP) {
      this.#step(STEP);
      this.#roll();
      this.#leftover -= STEP;
    }
    return hasStep;
  }

  #startOf(index: number, count: number): [number, number, number] {
    const { radius, random } = this;
    if (count === 1) {
      return [-0.5, radius, 0.35];
    }
    if (this.#heap) {
      const { height, x, z } = this.#heap;
      const low = Math.cbrt(random());
      const angle = random() * Math.PI * 2;
      const out = Math.sqrt(random()) * low;
      return [
        Math.cos(angle) * out * (x - radius),
        radius + height * (1 - low),
        Math.sin(angle) * out * (z - radius),
      ];
    }
    let x = 0;
    let z = 0;
    do {
      x = (random() * 2 - 1) * (BOX.x - radius);
      z = (random() * 2 - 1) * (BOX.z - radius);
    } while (x > CHUTE.x - radius && z > CHUTE.z - radius);
    return [x, radius * (1 + index * 0.22), z];
  }

  #tumble() {
    const { random } = this;
    const turn = [0, 0, 0, 0].map(() => random() + random() + random() - 1.5);
    const length = Math.hypot(...turn) || 1;
    return turn.map((value) => value / length);
  }

  #isMoving(index: number) {
    return !this.isGone[index] && index !== this.held;
  }

  #step(delta: number) {
    this.#fall(delta);
    for (let pass = 0; pass < 4; pass += 1) {
      for (let i = 0; i < this.size; i += 1) {
        if (this.isGone[i]) {
          continue;
        }
        this.#separate(i);
        if (i !== this.held) {
          for (const pusher of this.pushers) {
            this.#shove(i * 3, pusher);
          }
          this.#keepInside(i * 3);
        }
      }
    }
  }

  #fall(delta: number) {
    const { position, radius } = this;
    const before = this.#before;
    const drop = GRAVITY * delta * delta;
    const most = radius * 0.35;
    // Little lift: a knocked toy rolls aside, it is not thrown into the air.
    const mostUp = radius * 0.035;
    for (let i = 0; i < this.size; i += 1) {
      if (!this.#isMoving(i)) {
        continue;
      }
      for (let axis = 0; axis < 3; axis += 1) {
        const at = i * 3 + axis;
        const speed = (position[at] - before[at]) * 0.975;
        before[at] = position[at];
        position[at] += Math.max(
          -most,
          Math.min(axis === 1 ? mostUp : most, speed)
        );
      }
      position[i * 3 + 1] += drop;
    }
  }

  /** Pushes toy `i` and every later toy apart where they overlap. */
  #separate(i: number) {
    const { held, isGone, position } = this;
    const reach = 2 * this.radius;
    const a = i * 3;
    for (let j = i + 1; j < this.size; j += 1) {
      const b = j * 3;
      const dy = position[b + 1] - position[a + 1];
      const dx = position[b] - position[a];
      const dz = position[b + 2] - position[a + 2];
      const square = dx * dx + dy * dy + dz * dz;
      if (isGone[j] || square >= reach * reach || square < TINY) {
        continue;
      }
      const distance = Math.sqrt(square);
      const push = (reach - distance) / distance;
      let share = 0.5;
      if (i === held) {
        share = 0;
      } else if (j === held) {
        share = 1;
      }
      const near = push * share;
      const far = push - near;
      position[a] -= dx * near;
      position[a + 1] -= dy * near;
      position[a + 2] -= dz * near;
      position[b] += dx * far;
      position[b + 1] += dy * far;
      position[b + 2] += dz * far;
    }
  }

  #shove(at: number, pusher: Pusher) {
    const { position, radius } = this;
    const y = Math.max(pusher.y, Math.min(pusher.top, position[at + 1]));
    const dx = position[at] - pusher.x;
    const dy = position[at + 1] - y;
    const dz = position[at + 2] - pusher.z;
    const reach = pusher.radius + radius;
    const distance = Math.hypot(dx, dy, dz);
    if (distance >= reach || distance < TINY) {
      return;
    }
    const push = ((reach - distance) / distance) * 0.3;
    position[at] += dx * push;
    position[at + 1] += dy * push;
    position[at + 2] += dz * push;
    this.knock = Math.max(this.knock, reach - distance);
  }

  #keepInside(at: number) {
    const { position, radius } = this;
    const before = this.#before;
    if (position[at + 1] < radius) {
      position[at + 1] = radius;
      before[at] += (position[at] - before[at]) * 0.12;
      before[at + 2] += (position[at + 2] - before[at + 2]) * 0.12;
    }
    if (this.#heap) {
      this.#keepOnHeap(at, this.#heap);
    } else {
      this.#keepInCabinet(at);
    }
  }

  /** The higher up, the closer to the middle. */
  #keepOnHeap(at: number, heap: Heap) {
    const { position, radius } = this;
    const width = Math.max(0.1, 1 - (position[at + 1] - radius) / heap.height);
    const out = Math.hypot(
      position[at] / ((heap.x - radius) * width),
      position[at + 2] / ((heap.z - radius) * width)
    );
    if (out > 1) {
      position[at] /= out;
      position[at + 2] /= out;
    }
  }

  #keepInCabinet(at: number) {
    const { position, radius } = this;
    const x = BOX.x - radius;
    const z = BOX.z - radius;
    position[at] = Math.max(-x, Math.min(x, position[at]));
    position[at + 2] = Math.max(-z, Math.min(z, position[at + 2]));
    // A little wider than the chute, so the claw's fingers have room.
    const overX = position[at] - (CHUTE.x - radius * 1.35);
    const overZ = position[at + 2] - (CHUTE.z - radius * 1.35);
    if (overX > 0 && overZ > 0) {
      if (overX < overZ) {
        position[at] -= overX;
      } else {
        position[at + 2] -= overZ;
      }
    }
  }

  /** Turns every toy a little in the direction it moved. */
  #roll() {
    const { position, radius, rotation } = this;
    const before = this.#before;
    const rate = 0.2 / radius;
    for (let i = 0; i < this.size; i += 1) {
      const dx = position[i * 3] - before[i * 3];
      const dz = position[i * 3 + 2] - before[i * 3 + 2];
      if (!this.#isMoving(i) || dx * dx + dz * dz < 1e-8) {
        continue;
      }
      const at = i * 4;
      const [x, y, z, w] = rotation.subarray(at, at + 4);
      const turnX = dz * rate;
      const turnZ = -dx * rate;
      const next = [
        x + turnX * w - turnZ * y,
        y + turnZ * x - turnX * z,
        z + turnZ * w + turnX * y,
        w - turnX * x - turnZ * z,
      ];
      const length = Math.hypot(...next);
      for (let k = 0; k < 4; k += 1) {
        rotation[at + k] = next[k] / length;
      }
    }
  }
}
