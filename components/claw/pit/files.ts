/** Loads the rendered pictures, their distance maps and the models. */
import {
  DataTexture,
  DataUtils,
  EquirectangularReflectionMapping,
  type Group,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  PMREMGenerator,
  RedFormat,
  RGBAFormat,
  Texture,
  type WebGLRenderer,
} from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import base from "./files/base.webp";
import { type Box, SCENE, type ToyKind } from "./scene-data";

// The bundler gives every file an address with its content in it, so browsers
// keep it. It only finds files that are written out like this.
const TOYS: Record<ToyKind, string> = {
  capsule: new URL("./files/capsule.glb", import.meta.url).href,
  crochet_bomb: new URL("./files/crochet_bomb.glb", import.meta.url).href,
  plush_axe: new URL("./files/plush_axe.glb", import.meta.url).href,
  plush_orc: new URL("./files/plush_orc.glb", import.meta.url).href,
  plush_wolf: new URL("./files/plush_wolf.glb", import.meta.url).href,
  rubber_duck: new URL("./files/rubber_duck.glb", import.meta.url).href,
  vinyl_orc: new URL("./files/vinyl_orc.glb", import.meta.url).href,
};

/** One line per pick, in the order of the scene data. */
const PATCHES = [
  {
    gone: new URL("./files/0-gone.webp", import.meta.url).href,
    goneDepth: new URL("./files/0-gone-depth.webp", import.meta.url).href,
    pressed: new URL("./files/0-pressed.webp", import.meta.url).href,
    pressedDepth: new URL("./files/0-pressed-depth.webp", import.meta.url).href,
  },
  {
    gone: new URL("./files/1-gone.webp", import.meta.url).href,
    goneDepth: new URL("./files/1-gone-depth.webp", import.meta.url).href,
    pressed: new URL("./files/1-pressed.webp", import.meta.url).href,
    pressedDepth: new URL("./files/1-pressed-depth.webp", import.meta.url).href,
  },
  {
    gone: new URL("./files/2-gone.webp", import.meta.url).href,
    goneDepth: new URL("./files/2-gone-depth.webp", import.meta.url).href,
    pressed: new URL("./files/2-pressed.webp", import.meta.url).href,
    pressedDepth: new URL("./files/2-pressed-depth.webp", import.meta.url).href,
  },
  {
    gone: new URL("./files/3-gone.webp", import.meta.url).href,
    goneDepth: new URL("./files/3-gone-depth.webp", import.meta.url).href,
    pressed: new URL("./files/3-pressed.webp", import.meta.url).href,
    pressedDepth: new URL("./files/3-pressed-depth.webp", import.meta.url).href,
  },
  {
    gone: new URL("./files/4-gone.webp", import.meta.url).href,
    goneDepth: new URL("./files/4-gone-depth.webp", import.meta.url).href,
    pressed: new URL("./files/4-pressed.webp", import.meta.url).href,
    pressedDepth: new URL("./files/4-pressed-depth.webp", import.meta.url).href,
  },
  {
    gone: new URL("./files/5-gone.webp", import.meta.url).href,
    goneDepth: new URL("./files/5-gone-depth.webp", import.meta.url).href,
    pressed: new URL("./files/5-pressed.webp", import.meta.url).href,
    pressedDepth: new URL("./files/5-pressed-depth.webp", import.meta.url).href,
  },
  {
    gone: new URL("./files/6-gone.webp", import.meta.url).href,
    goneDepth: new URL("./files/6-gone-depth.webp", import.meta.url).href,
    pressed: new URL("./files/6-pressed.webp", import.meta.url).href,
    pressedDepth: new URL("./files/6-pressed-depth.webp", import.meta.url).href,
  },
  {
    gone: new URL("./files/7-gone.webp", import.meta.url).href,
    goneDepth: new URL("./files/7-gone-depth.webp", import.meta.url).href,
    pressed: new URL("./files/7-pressed.webp", import.meta.url).href,
    pressedDepth: new URL("./files/7-pressed-depth.webp", import.meta.url).href,
  },
] as const;

/** The whole machine. The page shows the same file while the rest loads. */
export const STILL_URL = base.src;

export interface DepthMap {
  height: number;
  /** Metres from the camera, per pixel. */
  metres: Float32Array;
  texture: DataTexture;
  /** The number of the toy in each pixel, plus 1. */
  toys: Uint8Array;
  width: number;
}

export interface Patch {
  depth: DepthMap;
  picture: Texture;
}

async function load(url: string) {
  const answer = await fetch(url);
  if (!answer.ok) {
    throw new Error(`${answer.status} for ${url}`);
  }
  return answer;
}

async function loadBitmap(url: string, isExact = false) {
  const answer = await load(url);
  return createImageBitmap(await answer.blob(), {
    colorSpaceConversion: isExact ? "none" : "default",
    premultiplyAlpha: "none",
  });
}

export async function loadPicture(url: string, hasMipmaps = false) {
  const picture = new Texture(await loadBitmap(url));
  picture.flipY = false;
  // Shown as it is: the film curve is in the picture already.
  picture.colorSpace = NoColorSpace;
  picture.generateMipmaps = hasMipmaps;
  picture.minFilter = hasMipmaps ? LinearMipmapLinearFilter : LinearFilter;
  picture.anisotropy = 4;
  picture.needsUpdate = true;
  return picture;
}

/** This toy number means: the same as on the map of the whole machine. */
const UNCHANGED = 255;

/** Red and green hold the distance in 12 bits, blue the number of the toy. */
async function loadDepth(url: string, whole?: DepthMap, box?: Box) {
  const bitmap = await loadBitmap(url, true);
  const { height, width } = bitmap;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    throw new Error("No 2D canvas");
  }
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { data } = context.getImageData(0, 0, width, height);
  const metres = new Float32Array(width * height);
  const toys = new Uint8Array(width * height);
  const pixels = new Uint16Array(width * height);
  const { far, near } = SCENE;
  for (let i = 0; i < pixels.length; i += 1) {
    const [high, low, toy] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    if (whole && box && toy === UNCHANGED) {
      const x = box[0] + (i % width);
      const from = (box[1] + Math.floor(i / width)) * whole.width + x;
      metres[i] = whole.metres[from];
      toys[i] = whole.toys[from];
    } else {
      metres[i] = near + ((far - near) * (high * 16 + low / 16)) / 4095;
      toys[i] = toy;
    }
    pixels[i] = DataUtils.toHalfFloat(metres[i]);
  }
  const texture = new DataTexture(
    pixels,
    width,
    height,
    RedFormat,
    HalfFloatType
  );
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return { height, metres, texture, toys, width } satisfies DepthMap;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function loadModel(url: string): Promise<Group> {
  const answer = await load(url);
  const { scene } = await loader.parseAsync(await answer.arrayBuffer(), "");
  return scene;
}

export const loadToyModel = (kind: ToyKind) => loadModel(TOYS[kind]);

/** The light in the pit, for everything that is drawn live. */
export async function loadLight(renderer: WebGLRenderer) {
  const answer = await load(new URL("./files/probe.hdr", import.meta.url).href);
  const image = new HDRLoader().parse(await answer.arrayBuffer());
  const probe = new DataTexture(
    image.data,
    image.width,
    image.height,
    RGBAFormat,
    image.type
  );
  probe.mapping = EquirectangularReflectionMapping;
  probe.flipY = true;
  probe.minFilter = LinearFilter;
  probe.magFilter = LinearFilter;
  probe.needsUpdate = true;
  const maker = new PMREMGenerator(renderer);
  const { texture } = maker.fromEquirectangular(probe);
  maker.dispose();
  probe.dispose();
  return texture;
}

/** Everything the resting machine needs. */
export async function loadMachine(renderer: WebGLRenderer) {
  const [still, glass, buttonDown, depth, claw, light] = await Promise.all([
    loadPicture(STILL_URL, true),
    loadPicture(new URL("./files/glass.webp", import.meta.url).href),
    loadPicture(new URL("./files/button-down.webp", import.meta.url).href),
    loadDepth(new URL("./files/depth.webp", import.meta.url).href),
    loadModel(new URL("./files/claw.glb", import.meta.url).href),
    loadLight(renderer),
  ]);
  return { buttonDown, claw, depth, glass, light, still };
}

export type MachineFiles = Awaited<ReturnType<typeof loadMachine>>;

/** The pictures around one toy: with the claw in, and with the toy out. */
export function loadPatches(index: number, whole: DepthMap) {
  const urls = PATCHES[index];
  const [pressed, gone] = SCENE.picks[index].states;
  const loadPatch = async (picture: string, depth: string, box: Box) => {
    const [first, second] = await Promise.all([
      loadPicture(picture),
      loadDepth(depth, whole, box),
    ]);
    return { depth: second, picture: first } satisfies Patch;
  };
  return Promise.all([
    loadPatch(urls.pressed, urls.pressedDepth, pressed.map),
    loadPatch(urls.gone, urls.goneDepth, gone.map),
  ]);
}

export type Patches = Awaited<ReturnType<typeof loadPatches>>;
