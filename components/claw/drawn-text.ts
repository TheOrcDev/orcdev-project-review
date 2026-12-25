import { CanvasTexture, SRGBColorSpace } from "three";

type Paint = (
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  words: readonly string[]
) => void;

/** A picture used as a texture. Remembers its words, so it can be redrawn. */
export class DrawnText {
  readonly texture: CanvasTexture;
  readonly #context: CanvasRenderingContext2D;
  readonly #paint: Paint;
  #words: readonly string[];

  constructor(
    width: number,
    height: number,
    words: readonly string[],
    paint: Paint
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("This browser cannot draw text for the claw");
    }
    this.#context = context;
    this.#paint = paint;
    this.#words = words;
    this.texture = new CanvasTexture(canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.redraw();
  }

  write(...words: string[]) {
    if (words.join() !== this.#words.join()) {
      this.#words = words;
      this.redraw();
    }
  }

  /** Also called when the font arrives after the first drawing. */
  redraw() {
    const { height, width } = this.#context.canvas;
    this.#context.clearRect(0, 0, width, height);
    this.#paint(this.#context, width, height, this.#words);
    this.texture.needsUpdate = true;
  }
}
