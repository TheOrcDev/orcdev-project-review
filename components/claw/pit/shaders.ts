/** The drawing code of the pit that three.js does not have. */
import {
  AgXToneMapping,
  SRGBColorSpace,
  type WebGLProgramParametersWithUniforms,
} from "three";

export type Shader = WebGLProgramParametersWithUniforms;

/** The film curve of the rendered pictures. */
export const FILM_CURVE = AgXToneMapping;

/** Changes one line of a three.js shader. */
export function patch(source: string, line: string, code: string) {
  const include = `#include <${line}>`;
  if (!source.includes(include)) {
    throw new Error(`No ${line} in this shader`);
  }
  return source.replace(include, code.replace("$&", include));
}

/** The same small colour grade on the pictures and on everything live. */
const grade = (color: string) => `
  ${color} = mix(vec3(dot(${color}, vec3(0.2126, 0.7152, 0.0722))), ${color}, 1.22);
  ${color} = clamp((${color} - 0.46) * 1.07 + 0.46, 0.0, 1.0);`;

/** For what glows by itself: without the film curve. */
export function addGlowGrade(shader: Shader) {
  // three.js leaves this step out of a picture that is blurred later. Then the
  // claw would change its brightness in the moment the blur starts or ends.
  shader.outputColorSpace = SRGBColorSpace;
  shader.fragmentShader = patch(
    shader.fragmentShader,
    "colorspace_fragment",
    `$&\n${grade("gl_FragColor.rgb")}`
  );
}

export function addGrade(shader: Shader) {
  // Left out in the same way.
  shader.toneMapping = FILM_CURVE;
  addGlowGrade(shader);
}

export const FULL_SCREEN = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Where this pixel is on the whole picture. */
const LOOK_AT = /* glsl */ `
  vec2 at = mix(view.xy, view.zw, vUv);
  // A window wider than the picture sees the dark room at the sides mirrored.
  at.x = 1.0 - abs(1.0 - abs(at.x));`;

const STILL = /* glsl */ `
  vec4 seen = texture2D(map, own);
  vec3 color = seen.rgb;
  float far = usesDepth > 0.5 ? texture2D(deep, own).r : range.y;`;

/**
 * The toys next to the claw, in three pictures: resting, pressed (the claw is
 * in) and gone (its toy is out and the rest has settled). In between, every
 * pixel travels from where its toy was to where it will be, see paths.ts.
 */
const MOVING_HEAD = /* glsl */ `
uniform sampler2D mapP, mapG, deepP, deepG, pathA, pathB;
uniform vec4 boxP, boxG, deepBoxP, deepBoxG;
uniform float phase, move, taken, done;

vec2 inBox(vec2 p, vec4 b) {
  return (p - b.xy) / (b.zw - b.xy);
}

float within(vec2 q) {
  vec2 e = step(vec2(0.0), q) * step(q, vec2(1.0));
  return e.x * e.y;
}

vec4 patchAt(sampler2D m, vec4 b, vec2 p, vec2 dx, vec2 dy) {
  vec2 q = inBox(p, b), k = b.zw - b.xy;
  return textureGrad(m, q, dx / k, dy / k) * vec4(1.0, 1.0, 1.0, within(q));
}

float farthest(sampler2D m, vec2 q) {
  vec2 e = 1.0 / vec2(textureSize(m, 0));
  float x = max(texture2D(m, q + vec2(e.x, 0.0)).r, texture2D(m, q - vec2(e.x, 0.0)).r);
  float y = max(texture2D(m, q + vec2(0.0, e.y)).r, texture2D(m, q - vec2(0.0, e.y)).r);
  return max(texture2D(m, q).r, max(x, y));
}

// Colour and distance in picture n: 0 resting, 1 pressed, 2 gone.
vec4 state(float n, vec2 p, vec2 dx, vec2 dy) {
  vec4 o = vec4(textureGrad(map, p, dx, dy).rgb, texture2D(deep, p).r);
  if (n > 1.5) {
    vec4 c = patchAt(mapG, boxG, p, dx, dy);
    vec2 q = inBox(p, deepBoxG);
    return vec4(mix(o.rgb, c.rgb, c.a), mix(o.a, texture2D(deepG, q).r, within(q)));
  }
  if (n > 0.5) {
    vec4 c = patchAt(mapP, boxP, p, dx, dy);
    vec2 q = inBox(p, deepBoxP);
    return vec4(mix(o.rgb, c.rgb, c.a), mix(o.a, farthest(deepP, q), within(q)));
  }
  return o;
}`;

const MOVING = /* glsl */ `
  vec2 dx = dFdx(at), dy = dFdy(at), size = box.zw - box.xy;
  float cover = max(
    patchAt(mapP, boxP, at, dx, dy).a * (1.0 - done),
    patchAt(mapG, boxG, at, dx, dy).a * step(0.5, phase)
  );
  vec2 a = own, b = own;
  if (done < 0.5) {
    for (int i = 0; i < 4; i++) {
      a = own - move * texture2D(pathA, a).xy / size;
      b = own - (1.0 - move) * texture2D(pathB, b).xy / size;
    }
  }
  if (cover < 0.02) discard;
  vec4 from = done > 0.5 ? vec4(0.0) : state(phase, box.xy + a * size, dx, dy);
  vec4 to = state(phase + 1.0, box.xy + b * size, dx, dy);
  // Where the fetched toy lay, the live one is drawn now.
  float k = done > 0.5 ? 1.0 : max(smoothstep(0.0, 1.0, move), taken * texture2D(pathA, a).z);
  vec4 seen = vec4(mix(from.rgb, to.rgb, k), cover);
  vec3 color = seen.rgb;
  float far = mix(from.a, to.a, k);`;

const plate = (head: string, look: string) => /* glsl */ `
precision highp float;
precision highp sampler2D;
varying vec2 vUv;
uniform sampler2D map, deep, above;
uniform vec4 view, box, casterBox;
uniform vec3 eye, right, up, ahead;
uniform vec2 range, clip;
uniform float alpha, shade, usesDepth, feather;
${head}
float hash(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

// The light comes from the ceiling: whatever hangs above a spot darkens it,
// softer the higher it hangs.
float shadow(vec3 spot) {
  vec2 c = (spot.xz - casterBox.xy) / casterBox.zw;
  if (c.x < -0.3 || c.y < -0.3 || c.x > 1.3 || c.y > 1.3) return 0.0;
  float sum = 0.0, turn = hash(gl_FragCoord.xy) * 0.7;
  for (int i = 0; i < 32; i++) {
    float r = sqrt((float(i) + 0.5) / 32.0) * 0.24, a = float(i) * 2.39996 + turn;
    float h = texture2D(above, c + vec2(cos(a), sin(a)) * r).r;
    float gap = h - spot.y, reach = 0.05 + gap * 1.1;
    sum += step(0.001, h) * smoothstep(0.004, 0.03, gap)
      * (1.0 - smoothstep(reach, reach * 1.5, r)) / (1.0 + gap * 5.0);
  }
  return min(1.0, sum / 32.0 * 1.35);
}

void main() {
  ${LOOK_AT}
  vec2 own = (at - box.xy) / (box.zw - box.xy);
  if (own.x < 0.0 || own.y < 0.0 || own.x > 1.0 || own.y > 1.0) discard;
  ${look}
  if (shade > 0.0 && usesDepth > 0.5) {
    vec3 ray = ahead + right * (at.x * 2.0 - 1.0) + up * (1.0 - at.y * 2.0);
    color *= 1.0 - shade * shadow(eye + ray * far);
  }
  ${grade("color")}
  vec2 e = smoothstep(vec2(0.0), vec2(feather), own)
    * smoothstep(vec2(0.0), vec2(feather), 1.0 - own);
  gl_FragColor = vec4(color, feather > 0.0 ? alpha * e.x * e.y * seen.a : 1.0);
  float d = max(far, clip.x * 1.01);
  gl_FragDepth = clamp((clip.y / (clip.y - clip.x)) * (1.0 - clip.x / d), 0.0, 1.0);
}`;

export const STILL_PLATE = plate("", STILL);
export const MOVING_PLATE = plate(MOVING_HEAD, MOVING);

/** The front glass only adds its reflections. */
export const GLASS = /* glsl */ `
varying vec2 vUv;
uniform sampler2D map;
uniform vec4 view;
void main() {
  ${LOOK_AT}
  gl_FragColor = vec4(texture2D(map, at).rgb, 0.0);
}`;

/** The pit out of focus, behind a toy in front of the lens. */
export const BLUR = /* glsl */ `
varying vec2 vUv;
uniform sampler2D map;
uniform float blur;
uniform vec2 size;
void main() {
  vec3 sum = vec3(0.0);
  float all = 0.0;
  for (int i = 0; i < 24; i++) {
    float r = sqrt((float(i) + 0.5) / 24.0) * blur, a = float(i) * 2.39996;
    vec2 q = vUv + vec2(cos(a), sin(a)) * r / size;
    vec3 c = textureLod(map, q, log2(1.0 + blur * 0.35)).rgb;
    float w = 1.0 + 2.0 * dot(c, c); // bright spots spread, as in a lens
    sum += c * w;
    all += w;
  }
  vec2 q = vUv - vec2(0.5, 0.62);
  float dim = 0.68 * (1.0 - 1.1 * dot(q, q));
  gl_FragColor = vec4(sum / all * mix(1.0, dim, clamp(blur / 10.0, 0.0, 1.0)), 1.0);
}`;

/** How high the lowest thing over each spot hangs. */
export const HEIGHT_VERTEX = /* glsl */ `
varying float y;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  y = w.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const HEIGHT_FRAGMENT = /* glsl */ `
varying float y;
void main() {
  gl_FragColor = vec4(y, 0.0, 0.0, 1.0);
}`;
