/** Where a finger of the claw touches a toy, and how it dents the fabric. */
import { Matrix4, Vector2 } from "three";

/** The inner side of a finger from its hinge, out and up, as in the model. */
const CORNERS = [
  [0, 0.006],
  [0.029, -0.004],
  [0.08, -0.03],
  [0.1135, -0.085],
  [0.1095, -0.15],
  [0.08, -0.2],
  [0.0435, -0.236],
  [0.0135, -0.2545],
] as const;

/** A round line through four points, halfway between the middle two. */
function between(index: number, axis: 0 | 1) {
  const last = CORNERS.length - 1;
  const [a, b, c, d] = [-1, 0, 1, 2].map(
    (step) => CORNERS[Math.min(last, Math.max(0, index + step))][axis]
  );
  return (9 * (b + c) - a - d) / 16;
}

const INNER = CORNERS.flatMap(([x, y], i) =>
  i === CORNERS.length - 1
    ? [[x, y] as const]
    : [[x, y] as const, [between(i, 0), between(i, 1)] as const]
);

/** The angle at which the finger tips meet, and the widest one. */
export const SHUT = -0.17;
export const OPEN = 0.62;

/** How far a point is behind the inner side of a closed finger. Below 0: free. */
function depthBehind(x: number, y: number) {
  for (let i = 0; i < INNER.length - 1; i += 1) {
    const [x0, y0] = INNER[i];
    const [x1, y1] = INNER[i + 1];
    if (y <= y0 && y > y1) {
      const slope = (x1 - x0) / (y1 - y0);
      return (x - x0 - slope * (y - y0)) / Math.hypot(1, slope);
    }
  }
  return -1;
}

export interface Body {
  /** Every corner of the toy: x, y, z. */
  points: Float32Array;
  /** How far a finger sinks in before it stops, in metres. */
  squeeze: number;
}

/**
 * The angle at which one finger stops. `toHinge` brings the toy to the hinge,
 * where a closing finger only turns.
 */
export function stopOf({ points, squeeze }: Body, toHinge: Matrix4) {
  const e = toHinge.elements;
  const near: number[] = [];
  for (let i = 0; i < points.length; i += 3) {
    const [x, y, z] = [points[i], points[i + 1], points[i + 2]];
    const beside = e[2] * x + e[6] * y + e[10] * z + e[14];
    const out = e[0] * x + e[4] * y + e[8] * z + e[12];
    if (Math.abs(beside) <= 0.011 && out > -0.04) {
      near.push(out, e[1] * x + e[5] * y + e[9] * z + e[13]);
    }
  }
  // A few loose corners, for example of a tuft, do not hold up steel.
  const spare = (near.length / 2) * (squeeze > 0.005 ? 0.008 : 0.002);
  const isStopped = (angle: number) => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    let inside = 0;
    for (let i = 0; i < near.length && inside <= spare; i += 2) {
      const [x, y] = [near[i], near[i + 1]];
      if (depthBehind(x * cos + y * sin, y * cos - x * sin) > squeeze) {
        inside += 1;
      }
    }
    return inside > spare;
  };
  if (!isStopped(SHUT)) {
    return SHUT;
  }
  let [low, high] = [SHUT, OPEN];
  for (let i = 0; i < 7; i += 1) {
    const middle = (low + high) / 2;
    if (isStopped(middle)) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return high;
}

/** Shared by the material of every toy. */
export const fingerUniforms = () => ({
  finger: { value: [new Matrix4(), new Matrix4(), new Matrix4()] },
  inner: { value: INNER.map(([x, y]) => new Vector2(x, y)) },
  intoFinger: { value: [new Matrix4(), new Matrix4(), new Matrix4()] },
  pressed: { value: 0 },
});

export type FingerUniforms = ReturnType<typeof fingerUniforms>;

/**
 * Whatever lies behind a finger is pressed back to it. Next to the finger the
 * cloth comes up again softly.
 */
export const DENT_HEAD = /* glsl */ `
uniform mat4 finger[3], intoFinger[3];
uniform vec2 inner[${INNER.length}];
uniform float pressed;
varying float vPress;

vec4 dent(vec3 w) {
  vec3 sum = vec3(0.0);
  float near = 0.0;
  for (int i = 0; i < 3; i++) {
    vec3 q = (intoFinger[i] * vec4(w, 1.0)).xyz;
    float side = abs(q.z);
    if (side > 0.034 || q.x < 0.0) continue;
    for (int k = 0; k < ${INNER.length - 1}; k++) {
      vec2 a = inner[k], b = inner[k + 1];
      if (q.y > a.y || q.y <= b.y) continue;
      float m = (b.x - a.x) / (b.y - a.y), len = sqrt(1.0 + m * m);
      float deep = (q.x - a.x - m * (q.y - a.y)) / len + 0.0012;
      if (deep > 0.05) break; // on the outer side of the finger
      float beside = max(0.0, side - 0.0085);
      float p = deep - beside * beside * 42.0 - beside * 0.18;
      float push = 0.5 * (p + sqrt(p * p + 0.0000025)) * smoothstep(0.05, 0.03, deep);
      sum += mat3(finger[i]) * (vec3(-1.0, m, 0.0) / len * push);
      near = max(near, smoothstep(-0.006, 0.002, deep) * (1.0 - smoothstep(0.006, 0.022, side)));
      break;
    }
  }
  return vec4(sum, near) * pressed;
}`;

export const DENT = /* glsl */ `
{
  vec3 w0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vec4 d0 = dent(w0);
  vPress = d0.a;
  if (dot(d0.xyz, d0.xyz) > 1e-9) {
    vec3 n = normalize(mat3(modelMatrix) * objectNormal);
    vec3 t = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 p0 = w0 + d0.xyz, p1 = w0 + t * 0.003, p2 = w0 + cross(n, t) * 0.003;
    p1 += dent(p1).xyz;
    p2 += dent(p2).xyz;
    vec3 turned = cross(p1 - p0, p2 - p0);
    if (dot(turned, turned) > 1e-14) {
      vNormal = normalize(mat3(viewMatrix) * mix(n, normalize(turned), 0.8));
    }
    transformed += inverse(mat3(modelMatrix)) * d0.xyz;
  }
}`;
