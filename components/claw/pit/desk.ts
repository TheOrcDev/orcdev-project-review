/** The word on the button and the number on the counter. */
import {
  AdditiveBlending,
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  type Scene,
  SRGBColorSpace,
} from "three";
import type { Fonts } from "../picture";
import { type Pose, SCENE } from "./scene-data";
import { addGlowGrade, addGrade } from "./shaders";

function paper(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("No 2D canvas");
  }
  context.textAlign = "center";
  context.textBaseline = "middle";
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.colorSpace = SRGBColorSpace;
  return { context, texture };
}

/** The word is printed on the round button, so it bends with it. */
function domeShape() {
  const shape = new PlaneGeometry(0.128, 0.05, 16, 8);
  const { position } = shape.attributes;
  const { radius } = SCENE.button;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i) - 0.009;
    const out = Math.min(1, Math.hypot(x, y) / radius);
    position.setXYZ(i, x, 0.0188 + Math.sqrt(1 - out * out) * 0.032, -y);
  }
  shape.computeVertexNormals();
  return shape;
}

function placeOnDesk(scene: Scene, { at, turn }: Pose, mesh: Mesh) {
  const place = new Group();
  place.position.set(...at);
  place.quaternion.set(...turn);
  mesh.renderOrder = -10;
  place.add(mesh);
  scene.add(place);
}

export class Desk {
  readonly #counter = paper(900, 420);
  readonly #fonts: Fonts;
  readonly #label: Mesh<PlaneGeometry, MeshStandardMaterial>;
  #numbers = ["", ""];
  readonly #print = paper(768, 300);
  #word = "";

  constructor(scene: Scene, fonts: Fonts) {
    this.#fonts = fonts;
    this.#label = new Mesh(
      domeShape(),
      new MeshStandardMaterial({
        depthTest: false,
        depthWrite: false,
        map: this.#print.texture,
        roughness: 0.35,
        side: DoubleSide,
        transparent: true,
      })
    );
    this.#label.material.onBeforeCompile = addGrade;
    placeOnDesk(scene, SCENE.button, this.#label);

    const { size } = SCENE.display;
    const glow = new MeshBasicMaterial({
      blending: AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      map: this.#counter.texture,
      toneMapped: false,
      transparent: true,
    });
    glow.onBeforeCompile = addGlowGrade;
    const lights = new Mesh(new PlaneGeometry(...size), glow);
    lights.rotation.x = -Math.PI / 2;
    lights.position.y = 0.0025;
    placeOnDesk(scene, SCENE.display, lights);
  }

  /** How far the button is down, from 0 to 1, and whether it can be pressed. */
  pose(press: number, isBusy: boolean) {
    this.#label.position.y = -0.016 * press;
    this.#label.material.opacity = isBusy ? 0.55 : 1;
  }

  writeButton(word: string) {
    this.#word = word;
    this.#drawButton();
  }

  writeCounter(big: string, small: string) {
    this.#numbers = [big, small];
    this.#drawCounter();
  }

  redraw() {
    this.#drawButton();
    this.#drawCounter();
  }

  #drawButton() {
    const { context, texture } = this.#print;
    context.clearRect(0, 0, 768, 300);
    context.fillStyle = "#fff";
    const size = this.#word.length > 4 ? 190 : 236;
    context.font = `${size}px ${this.#fonts.display}`;
    context.fillText(this.#word, 384, 158);
    texture.needsUpdate = true;
  }

  /** Lights in a grid: the letters are cut into dots with a faint glow. */
  #drawCounter() {
    const { context, texture } = this.#counter;
    const [big, small] = this.#numbers;
    context.fillStyle = "#000";
    context.fillRect(0, 0, 900, 420);
    context.fillStyle = "#ff3a12";
    context.shadowBlur = 34;
    context.shadowColor = "#ff2a08";
    context.font = `700 ${big.length > 4 ? 170 : 236}px ${this.#fonts.text}`;
    context.fillText(big, 450, 168);
    context.font = `700 74px ${this.#fonts.text}`;
    context.fillText(small, 450, 342);
    context.shadowBlur = 0;
    context.fillStyle = "#000";
    for (let x = 0; x < 900; x += 10) {
      context.fillRect(x, 0, 2.6, 420);
    }
    for (let y = 0; y < 420; y += 10) {
      context.fillRect(0, y, 900, 2.6);
    }
    texture.needsUpdate = true;
  }
}
