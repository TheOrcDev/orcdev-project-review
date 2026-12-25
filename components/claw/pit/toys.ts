/** The live toys: fabric, plastic and the cardboard tag with the name. */
import {
  CanvasTexture,
  Color,
  CustomBlending,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  OneFactor,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  ZeroFactor,
} from "three";
import { loadToyModel } from "./files";
import { type Body, DENT, DENT_HEAD, type FingerUniforms } from "./fingers";
import type { ToyKind } from "./scene-data";
import { addGrade, patch, type Shader } from "./shaders";

const CARDBOARD = "#d8d2c4";
const CARDBOARD_IN_PIT = "#8f8a7e";
/** Hard toys stop a finger at once, cloth lets it sink in. Metres. */
const SOFT_SQUEEZE = 0.009;
const SQUEEZE: Partial<Record<ToyKind, number>> = {
  capsule: 0.0004,
  rubber_duck: 0.002,
  vinyl_orc: 0.0004,
};
const FABRIC = /^(?:plush|crochet)/;
const FUR = /_fur/;
const SOLID = /_hero|_fur|clear/;
const TAG = /_tag/;
/** Nothing lies around the toy: no shade from below. */
const NO_COVER = -10;

export interface Toy extends Body {
  /** Height of the pile around it, and how bright it is there. */
  cover: { value: Vector2 };
  fur: Object3D[];
  group: Group;
  tag: Mesh<Mesh["geometry"], MeshStandardMaterial> | null;
  tints: { value: Color }[];
}

function tagMaterial() {
  const material = new MeshStandardMaterial({
    color: CARDBOARD,
    roughness: 0.8,
    side: DoubleSide,
  });
  material.onBeforeCompile = addGrade;
  return material;
}

/** Clear plastic mirrors the room, most of all at its edge. */
function clearPlastic(from: MeshPhysicalMaterial) {
  const material = new MeshPhysicalMaterial({
    color: "#eef3f4",
    depthWrite: false,
    ior: 1.5,
    normalMap: from.normalMap,
    opacity: 0.05,
    roughness: 0.07,
    transparent: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = patch(
      shader.fragmentShader,
      "opaque_fragment",
      /* glsl */ `
vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
float most = max(shine.r, max(shine.g, shine.b));
float edge = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 4.0);
diffuseColor.a = clamp(diffuseColor.a + most * 0.9 + 0.22 * edge, 0.0, 1.0);
outgoingLight = mix(outgoingLight, shine / max(most, 0.001), 0.8);
$&`
    );
    addGrade(shader);
  };
  material.customProgramCacheKey = () => "pit-clear";
  return material;
}

interface BodyLook {
  cover: Toy["cover"];
  dye: { value: Color };
  fingers: FingerUniforms;
  isFabric: boolean;
}

function patchBody(shader: Shader, look: BodyLook, hasDyeMap: boolean) {
  const { cover, dye, fingers, isFabric } = look;
  Object.assign(shader.uniforms, fingers, {
    cover,
    dye,
    richness: { value: isFabric ? 1.1 : 1.35 },
  });
  shader.vertexShader = patch(
    patch(
      shader.vertexShader,
      "common",
      `$&\nvarying float vHigh;\n${DENT_HEAD}`
    ),
    "begin_vertex",
    `$&\n${DENT}\nvHigh = (modelMatrix * vec4(position, 1.0)).y;`
  );
  let fragment = patch(
    shader.fragmentShader,
    "common",
    "$&\nuniform vec3 dye;\nuniform vec2 cover;\nuniform float richness;\nvarying float vHigh, vPress;"
  );
  // The blue channel of the rough map says where the dyed fabric is.
  fragment = patch(
    fragment,
    "map_fragment",
    /* glsl */ `$&
float dyed = ${hasDyeMap ? "texture2D(roughnessMap, vRoughnessMapUv).b" : "0.0"};
diffuseColor.rgb *= mix(vec3(1.0), dye, dyed);
float grey = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
float rich = mix(1.0 + (richness - 1.0) * 0.55, richness, dyed);
diffuseColor.rgb = max(vec3(0.0), mix(vec3(grey), diffuseColor.rgb, rich));`
  );
  // Its neighbours keep the light away while it lies in the pile.
  fragment = patch(
    fragment,
    "lights_fragment_end",
    /* glsl */ `$&
float above = smoothstep(cover.x - 0.16, cover.x + 0.12, vHigh) * 0.62 + 0.38;
float open = cover.y * mix(1.0, above, step(-5.0, cover.x)) * (1.0 - 0.5 * vPress);
reflectedLight.directDiffuse *= open;
reflectedLight.indirectDiffuse *= open;
reflectedLight.directSpecular *= open;
reflectedLight.indirectSpecular *= open;`
  );
  shader.fragmentShader = fragment;
  addGrade(shader);
}

function bodyMaterial(
  from: MeshPhysicalMaterial,
  look: BodyLook,
  isFur: boolean
) {
  const material = new MeshPhysicalMaterial();
  MeshStandardMaterial.prototype.copy.call(material, from);
  // The copy drops PHYSICAL, and with it specularIntensity: a grey veil.
  material.defines = { PHYSICAL: "", STANDARD: "" };
  if (isFur) {
    // Tufts get soft edges without sorting, and the canvas stays opaque.
    material.alphaToCoverage = true;
    material.blending = CustomBlending;
    material.blendDst = ZeroFactor;
    material.blendDstAlpha = OneFactor;
    material.blendSrc = OneFactor;
    material.blendSrcAlpha = ZeroFactor;
  }
  // Fabric swallows light between its fibres: hardly any shine.
  material.specularIntensity = look.isFabric ? 0.12 : 0.9;
  const hasDyeMap = Boolean(material.metalnessMap);
  if (hasDyeMap) {
    material.metalness = 0;
  }
  for (const texture of [material.map, material.normalMap]) {
    if (texture) {
      texture.anisotropy = 8;
    }
  }
  material.onBeforeCompile = (shader) => patchBody(shader, look, hasDyeMap);
  material.customProgramCacheKey = () => `pit-body-${hasDyeMap}`;
  return material;
}

/** Every corner that a finger can touch. */
function pointsOf(scene: Object3D) {
  const points: number[] = [];
  const corner = new Vector3();
  scene.traverse((part) => {
    if (!(part instanceof Mesh && SOLID.test(part.name))) {
      return;
    }
    // Under the tufts there is a body with the same shape.
    const isDouble =
      FUR.test(part.name) &&
      scene.getObjectByName(part.name.replace("_fur", "_hero"));
    if (isDouble) {
      return;
    }
    const { position } = part.geometry.attributes;
    for (let i = 0; i < position.count; i += 1) {
      corner.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
      points.push(corner.x, corner.y, corner.z);
    }
  });
  return new Float32Array(points);
}

export async function loadToy(
  kind: ToyKind,
  fingers: FingerUniforms
): Promise<Toy> {
  const scene = await loadToyModel(kind);
  const isFabric = FABRIC.test(kind);
  const cover = { value: new Vector2(NO_COVER, 1) };
  const fur: Object3D[] = [];
  const tints: Toy["tints"] = [];
  let tag: Toy["tag"] = null;
  scene.traverse((part) => {
    if (!(part instanceof Mesh)) {
      return;
    }
    const from: Material = part.material;
    const isFur = FUR.test(part.name);
    if (isFur) {
      fur.push(part);
    }
    if (TAG.test(part.name)) {
      part.material = tagMaterial();
      tag = part;
    } else if (from.transparent) {
      part.material = clearPlastic(from as MeshPhysicalMaterial);
    } else {
      const dye = { value: new Color(1, 1, 1) };
      const look = { cover, dye, fingers, isFabric };
      part.material = bodyMaterial(from as MeshPhysicalMaterial, look, isFur);
      if (part.material.metalnessMap) {
        tints.push(dye);
      }
    }
  });
  const group = new Group();
  group.add(scene);
  group.updateMatrixWorld(true);
  return {
    cover,
    fur,
    group,
    points: pointsOf(scene),
    squeeze: SQUEEZE[kind] ?? SOFT_SQUEEZE,
    tag,
    tints,
  };
}

export function texturesOf(group: Object3D) {
  const textures = new Set<Texture>();
  group.traverse((part) => {
    if (part instanceof Mesh) {
      for (const value of Object.values(part.material)) {
        if (value instanceof Texture) {
          textures.add(value);
        }
      }
    }
  });
  return textures;
}

/** The light for a toy at this height in the pile. */
export function layInPile({ cover, tag }: Toy, height: number, light: number) {
  cover.value.set(height, light);
  if (tag) {
    tag.material.map?.dispose();
    tag.material.map = null;
    tag.material.color.set(CARDBOARD_IN_PIT);
    tag.material.needsUpdate = true;
  }
}

export function takeOut({ cover, tag }: Toy) {
  cover.value.set(NO_COVER, 0.9);
  tag?.material.color.set(CARDBOARD);
}

/** Prints the name on the tag, as big as it fits. */
export function printName({ tag }: Toy, name: string, font: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 724;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  if (!(tag && context)) {
    return;
  }
  context.fillStyle = "#f3eee0";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#1a1a18";
  context.textAlign = "center";
  context.textBaseline = "middle";
  let size = 204;
  do {
    size -= 4;
    context.font = `${size}px ${font}`;
  } while (context.measureText(name).width > 640 && size > 40);
  context.fillText(name, 362, 318, 680);
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  tag.material.map?.dispose();
  tag.material.map = texture;
  tag.material.needsUpdate = true;
}
