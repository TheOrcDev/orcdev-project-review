/** Joins the show, the picture and the sound, and drives them every frame. */
import { buttonState } from "./button-state";
import type { OpenPicture, Picture } from "./picture";
import { INSIDES, type Pace, type Room, type SoundSet } from "./settings";
import {
  type AskForWinner,
  type Beat,
  CALM_CUT,
  longCut,
  SHORT_CUT,
  Show,
  type ShowEvent,
  type ShowState,
} from "./show";
import { Sound } from "./sound";
import type { ClawToy, ClawWinner } from "./types";

export interface MachineSettings {
  pace: Pace;
  pool: readonly ClawToy[];
  seconds: number;
  sounds: SoundSet;
}

export interface MachineView {
  isMuted: boolean;
  /** "plain" is the version without 3D. */
  picture: "3d" | "loading" | "plain";
  refusal: string;
  state: ShowState;
  /** 0 to 100. */
  volume: number;
  winner: ClawWinner | null;
}

export const FIRST_VIEW: MachineView = {
  isMuted: false,
  picture: "loading",
  refusal: "",
  state: "idle",
  volume: 85,
  winner: null,
};

interface Elements {
  button: HTMLButtonElement;
  /** The 3D canvas is added to this. */
  picture: HTMLElement;
  root: HTMLElement;
}

interface Handlers {
  onChange: (view: MachineView) => void;
  onDone: (winner: ClawWinner) => void;
  /** The card of a winner given to `present` is on screen. */
  onPresent: (winner: ClawWinner) => void;
  onReveal: (winner: ClawWinner) => void;
  onStart: AskForWinner;
}

const STORAGE_KEY = "orc-machine-sound";
const LOAD_TIMEOUT_MS = 10_000;
/** The audio engine sleeps this long after a reveal. */
const REST_AFTER_MS = 5000;
/** A lost 3D picture is built again after this long, a few times per visit. */
const COME_BACK_MS = 1000;
const MAX_COME_BACKS = 5;
/** Smooth picks before a lowered quality goes up again: 2, then 4, then 8. */
const FIRST_GOOD_PICKS = 2;
const MAX_GOOD_PICKS = 8;
const MOVING: readonly (Beat | null)[] = ["travel", "drop", "lift", "carry"];
const TYPING = "textarea, select, [contenteditable], input:not([type=range])";

/** Storage can be blocked. Then the choice lasts until the page closes. */
function readSoundChoice() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    const volume = Number(saved.volume ?? FIRST_VIEW.volume);
    return {
      isMuted: saved.isMuted === true,
      volume: volume >= 0 && volume <= 100 ? volume : FIRST_VIEW.volume,
    };
  } catch {
    return { isMuted: false, volume: FIRST_VIEW.volume };
  }
}

function saveSoundChoice({ isMuted, volume }: MachineView) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ isMuted, volume }));
  } catch {
    // Blocked storage is fine.
  }
}

export class Machine {
  #canvas: HTMLCanvasElement | null = null;
  #card: HTMLElement | null = null;
  #comeBacks = 0;
  readonly #elements: Elements;
  #frame = 0;
  #goodPicks = 0;
  #goodPicksNeeded = FIRST_GOOD_PICKS;
  readonly #handlers: Handlers;
  #isClosed: boolean;
  #isOnScreen = true;
  /** A picture is loading. A second one would load the same files again. */
  #isOpening: boolean;
  #isSkippedFrame: boolean;
  #lastFrame = 0;
  readonly #listeners = new AbortController();
  /** When the 3D was lost, or 0. */
  #lostAt = 0;
  readonly #observers: { disconnect: () => void }[] = [];
  #openPicture: OpenPicture | null = null;
  #picks = 0;
  /** Shown as soon as the picture is there. */
  #early: ClawWinner | null = null;
  readonly #reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  #restTimer: ReturnType<typeof setTimeout> | undefined;
  readonly #room: Room;
  #settings: MachineSettings;
  readonly #show: Show;
  #slowFrames = 0;
  readonly #sound = new Sound();
  #stage: Picture | null = null;
  #view: MachineView;

  constructor(
    elements: Elements,
    room: Room,
    settings: MachineSettings,
    handlers: Handlers
  ) {
    this.#isClosed = false;
    this.#isOpening = false;
    this.#isSkippedFrame = false;
    this.#elements = elements;
    this.#room = room;
    this.#settings = settings;
    this.#handlers = handlers;
    this.#show = new Show(handlers.onStart, (event) => this.#onShow(event));
    this.#view = { ...FIRST_VIEW, ...readSoundChoice() };
    this.#sound.setLevel(this.#level);
    this.#sound.set = settings.sounds;
    this.#handlers.onChange(this.#view);
    this.#listen();
    this.#load();
    this.#tick(performance.now());
  }

  close() {
    this.#isClosed = true;
    cancelAnimationFrame(this.#frame);
    clearTimeout(this.#restTimer);
    this.#listeners.abort();
    for (const observer of this.#observers) {
      observer.disconnect();
    }
    this.#show.stop();
    this.#sound.close();
    this.#dropPicture();
  }

  update(settings: MachineSettings) {
    this.#settings = settings;
    this.#sound.set = settings.sounds;
    if (this.#show.state === "idle") {
      this.#stage?.sync(settings.pool);
    }
    this.#label();
  }

  // ---- what people do --------------------------------------------------------

  press() {
    this.#sound.unlock();
    clearTimeout(this.#restTimer);
    const { state } = this.#show;
    const isEmpty = this.#settings.pool.length === 0 && state !== "error";
    if (isEmpty || !this.#show.press(this.#cut())) {
      this.#sound.refuse();
    }
  }

  buttonDown() {
    this.#sound.unlock();
    const isEmpty = this.#settings.pool.length === 0;
    if (this.#show.canPress && !isEmpty) {
      this.#elements.button.dataset.down = "true";
      if (this.#stage) {
        this.#stage.button.isPressed = true;
      }
      this.#sound.buttonDown();
    }
  }

  buttonUp() {
    const { dataset } = this.#elements.button;
    if (dataset.down) {
      this.#elements.button.removeAttribute("data-down");
      this.#sound.buttonUp();
    }
    if (this.#stage) {
      this.#stage.button.isPressed = false;
    }
  }

  hover(isHovered: boolean) {
    if (this.#stage) {
      this.#stage.button.isHovered = isHovered;
    }
    if (isHovered) {
      this.#sound.hover();
    }
  }

  skip() {
    this.#show.skip();
  }

  dismiss() {
    this.#early = null;
    this.#show.dismiss();
  }

  /** Opens the card at once: no claw, no sound, no `onReveal`. */
  present(winner: ClawWinner) {
    if (this.#view.picture === "loading") {
      this.#early = winner;
    } else {
      this.#show.present(winner);
    }
  }

  setMuted(isMuted: boolean) {
    this.#changeSound({ isMuted });
  }

  setVolume(volume: number) {
    this.#changeSound({ isMuted: false, volume });
  }

  /** The toy keeps to the part of the picture that the card leaves free. */
  setCard(card: HTMLElement | null) {
    this.#card = card;
    if (card) {
      const { clientHeight } = this.#elements.picture;
      this.#stage?.setFree(card.offsetTop / Math.max(1, clientHeight));
    }
  }

  // ---- the show ----------------------------------------------------------------

  #onShow(event: ShowEvent) {
    switch (event.type) {
      case "beat":
        if (event.beat === "travel" || event.beat === "spotlight") {
          this.#stage?.setWinner(this.#show.winner?.id ?? "");
        }
        this.#sound.beat(event.beat, event.seconds);
        break;
      case "skip":
        this.#sound.cut();
        break;
      case "reveal":
        this.#reveal(event.winner, event.skipped);
        break;
      case "done":
        this.#stage?.finish();
        this.#handlers.onDone(event.winner);
        this.#stage?.sync(this.#settings.pool);
        this.#restoreQuality();
        break;
      case "present":
        this.#stage?.setWinner(event.winner.id);
        this.#stage?.reveal(true, event.winner);
        this.#handlers.onPresent(event.winner);
        break;
      case "empty":
        this.#sound.cut();
        this.#stage?.sync(this.#settings.pool);
        break;
      case "error":
        this.#sound.cut();
        this.#sound.error();
        break;
      default:
        this.#change({
          refusal: this.#show.refusal,
          state: this.#show.state,
          winner: this.#show.state === "reveal" ? this.#show.winner : null,
        });
        this.#label();
    }
  }

  #reveal(winner: ClawWinner, isSkipped: boolean) {
    this.#picks += 1;
    if (isSkipped) {
      this.#stage?.setWinner(winner.id);
    } else {
      this.#goodPicks += 1;
    }
    this.#stage?.reveal(this.#isCalm, winner);
    this.#sound.win(this.#isCalm);
    this.#restTimer = setTimeout(() => this.#sound.rest(), REST_AFTER_MS);
    this.#handlers.onReveal(winner);
  }

  #cut() {
    const { pace, seconds } = this.#settings;
    if (this.#isCalm || !this.#stage) {
      return CALM_CUT;
    }
    const isShort = pace === "short" || (pace === "auto" && this.#picks > 0);
    return isShort ? SHORT_CUT : longCut(seconds);
  }

  get #isCalm() {
    return this.#reducedMotion.matches;
  }

  get #level() {
    const { isMuted, volume } = this.#view;
    return isMuted ? 0 : (volume / 100) ** 1.6;
  }

  #change(change: Partial<MachineView>) {
    this.#view = { ...this.#view, ...change };
    this.#handlers.onChange(this.#view);
  }

  #changeSound(change: Partial<MachineView>) {
    this.#change(change);
    this.#sound.setLevel(this.#level);
    saveSoundChoice(this.#view);
  }

  /** The word on the 3D button and the number on the counter. */
  #label() {
    const { state } = this.#show;
    const count = this.#settings.pool.length;
    const inside = INSIDES[this.#room];
    const { mode, word } = buttonState(state, count, inside);
    this.#stage?.setButton(mode, word);
    if (state === "running") {
      this.#stage?.setCounter("•••", "PICKING");
    } else if (state === "error") {
      this.#stage?.setCounter(
        "RETRY",
        this.#show.refusal ? "NO PICK" : "NO ANSWER"
      );
    } else {
      this.#stage?.setCounter(String(count), `IN THE ${inside.toUpperCase()}`);
    }
  }

  // ---- loading and drawing -----------------------------------------------------

  /** The 3D code is a download of its own, so it only loads on this page. */
  async #load() {
    const timer = setTimeout(() => {
      // It may still come, and then it is shown between two picks.
      this.#lostAt = performance.now();
      this.#goPlain();
    }, LOAD_TIMEOUT_MS);
    try {
      const { openPicture } = await (this.#room === "pit"
        ? import("./pit/stage")
        : import("./stage"));
      this.#openPicture = openPicture;
      if (!this.#isClosed && this.#view.picture === "loading") {
        await this.#showPicture(openPicture);
      }
    } catch {
      this.#goPlain();
    } finally {
      clearTimeout(timer);
    }
    this.#sound.prepare();
  }

  /** Loading can take a while. Until then nothing about the machine changes. */
  async #showPicture(openPicture: OpenPicture) {
    const { picture, root } = this.#elements;
    const canvas = document.createElement("canvas");
    canvas.ariaHidden = "true";
    picture.prepend(canvas);
    this.#canvas = canvas;
    canvas.addEventListener("webglcontextlost", () => {
      if (this.#canvas === canvas) {
        this.#lostAt = performance.now();
        this.#goPlain();
      }
    });

    const style = getComputedStyle(root);
    const display = style.getPropertyValue("--claw-display");
    const isSmallTouch =
      matchMedia("(pointer: coarse)").matches &&
      Math.min(screen.width, screen.height) < 600;
    let stage: Picture;
    this.#isOpening = true;
    try {
      stage = await openPicture(canvas, {
        fonts: { display, text: style.fontFamily },
        isLite: isSmallTouch || picture.clientWidth < 560,
        toys: this.#settings.pool,
      });
    } catch (error) {
      // Too late to matter: the page goes on without this one already.
      if (this.#canvas !== canvas) {
        return;
      }
      throw error;
    } finally {
      this.#isOpening = false;
    }
    // The page was closed, or it went on without 3D.
    if (this.#canvas !== canvas) {
      stage.dispose();
      return;
    }
    // A pick without 3D is on its way: the picture comes back after it.
    if (this.#show.state === "running") {
      this.#lostAt = performance.now();
      this.#dropPicture();
      stage.dispose();
      return;
    }
    this.#stage = stage;
    this.#label();
    this.#resize();
    const { state, winner } = this.#show;
    if (state === "reveal" && winner) {
      stage.setWinner(winner.id);
      stage.reveal(true, winner);
    }
    this.#change({ picture: "3d" });
    this.#showEarly();
    // Text in the picture is drawn again once the font is there.
    document.fonts
      .load(`40px ${display}`)
      .then(() => this.#stage?.redrawText())
      .catch(() => undefined);
  }

  /** No 3D, or it broke mid-pick: the same pick goes on without a picture. */
  #goPlain() {
    if (!this.#isClosed) {
      this.#dropPicture();
      this.#change({ picture: "plain" });
      this.#showEarly();
    }
  }

  /** Sleep or a driver reset takes the 3D away. It returns between two picks. */
  async #comeBack(now: number) {
    const openPicture = this.#openPicture;
    const isDue = this.#lostAt > 0 && now > this.#lostAt + COME_BACK_MS;
    const isBusy = this.#isOpening || this.#show.state === "running";
    if (!(isDue && openPicture) || isBusy) {
      return;
    }
    this.#comeBacks += 1;
    this.#lostAt = 0;
    if (this.#comeBacks >= MAX_COME_BACKS) {
      this.#openPicture = null;
    }
    try {
      await this.#showPicture(openPicture);
    } catch {
      this.#lostAt = performance.now();
      this.#goPlain();
    }
  }

  #showEarly() {
    const winner = this.#early;
    this.#early = null;
    if (winner) {
      this.#show.present(winner);
    }
  }

  #dropPicture() {
    this.#stage?.dispose();
    this.#stage = null;
    this.#canvas?.remove();
    this.#canvas = null;
  }

  #resize() {
    const { clientHeight, clientWidth } = this.#elements.picture;
    if (clientHeight && clientWidth) {
      this.#stage?.resize(clientWidth, clientHeight);
      this.#stage?.cutCamera();
      this.setCard(this.#card);
      // A new size empties the canvas: draw at once, or it blinks.
      this.#stage?.frame(0.001, this.#show, this.#isCalm);
    }
  }

  #listen() {
    const { picture, root } = this.#elements;
    const { signal } = this.#listeners;
    root.addEventListener("keydown", (event) => this.#onKey(event), { signal });
    for (const type of ["pointerup", "pointercancel"]) {
      window.addEventListener(type, () => this.buttonUp(), { signal });
    }
    // A hidden tab pauses the show. It goes on where it was.
    document.addEventListener(
      "visibilitychange",
      () => {
        this.#lastFrame = performance.now();
      },
      { signal }
    );
    root.addEventListener(
      "fullscreenchange",
      () =>
        root.toggleAttribute("data-full", document.fullscreenElement === root),
      { signal }
    );
    const size = new ResizeObserver(() => this.#resize());
    size.observe(picture);
    const sight = new IntersectionObserver(([entry]) => {
      this.#isOnScreen = entry.isIntersecting;
    });
    sight.observe(root);
    this.#observers.push(size, sight);
  }

  #onKey(event: KeyboardEvent) {
    const hasModifier = event.ctrlKey || event.metaKey || event.altKey;
    const { target } = event;
    const isTyping = target instanceof Element && target.closest(TYPING);
    if (event.key === "Escape" && !event.repeat) {
      // One step per press: a skipped pick still shows its card.
      if (this.#show.state === "running") {
        this.skip();
      } else {
        // Not `dismiss`: a card that waits for the picture still has to come.
        this.#show.dismiss();
      }
    } else if (
      event.key.toLowerCase() === "m" &&
      !(isTyping || hasModifier || event.repeat)
    ) {
      this.setMuted(!this.#view.isMuted);
    }
  }

  #tick(now: number) {
    this.#frame = requestAnimationFrame((time) => this.#tick(time));
    // A frame's own time can lie just before the last event.
    const gap = Math.max(0, now - this.#lastFrame);
    const isRunning = this.#show.state === "running";
    this.#comeBack(now);
    const stage = this.#stage;
    if (stage && !(isRunning || this.#isOnScreen)) {
      this.#lastFrame = now;
      return;
    }
    // Half the frame rate while nothing happens.
    const isIdle = this.#show.state === "idle" && stage?.isResting;
    this.#isSkippedFrame = Boolean(isIdle) && !this.#isSkippedFrame;
    if (this.#isSkippedFrame) {
      return;
    }
    this.#lastFrame = now;
    // The show keeps to the clock down to 2 frames a second, so a slow computer
    // does not stretch a pick. The scene takes smaller steps.
    this.#show.update(Math.min(gap / 1000, 0.5));
    const delta = Math.min(gap / 1000, 0.1);
    const isMoving = MOVING.includes(this.#show.beat);
    this.#sound.motor(stage && isMoving ? stage.speed : 0);
    if (stage) {
      // Before the frame: another size empties the canvas.
      this.#keepUp(stage, gap, isRunning);
      stage.frame(delta, this.#show, this.#isCalm);
      this.#playKnock(stage);
      this.#placeButton(stage);
    }
  }

  #playKnock({ pile }: Picture) {
    if (pile.knock > 0.004) {
      this.#sound.knock((pile.knock / pile.radius) * 4);
      pile.knock = 0;
    }
  }

  /** The real button follows the drawn one. */
  #placeButton(stage: Picture) {
    const { height, left, top, width } = stage.buttonBox();
    const { style } = this.#elements.button;
    style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    style.width = `${Math.round(width)}px`;
    style.height = `${Math.round(height)}px`;
  }

  /** Lowers the quality when the computer cannot keep up with a pick. */
  #keepUp(stage: Picture, gap: number, isRunning: boolean) {
    const isSlow = isRunning && gap > 24;
    this.#slowFrames = Math.max(0, this.#slowFrames + (isSlow ? 1 : -0.5));
    if (this.#slowFrames > 25) {
      this.#slowFrames = 0;
      // The reveal of this pick makes it 0.
      this.#goodPicks = -1;
      stage.lowerQuality();
    }
  }

  /** One busy minute must not blur the rest of a stream. */
  #restoreQuality() {
    const isDue = this.#goodPicks >= this.#goodPicksNeeded;
    if (isDue && this.#stage?.restoreQuality()) {
      this.#goodPicks = 0;
      this.#goodPicksNeeded = Math.min(
        MAX_GOOD_PICKS,
        this.#goodPicksNeeded * 2
      );
    }
  }
}
