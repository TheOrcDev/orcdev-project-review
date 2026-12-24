import type { ComponentType } from "react";

/** Where the whole still lies inside the claw's parent, cropped parts included. */
export interface StillBox {
  height: number;
  /** The upright phone picture of the pile, taken with its own camera. */
  isTall: boolean;
  left: number;
  top: number;
  width: number;
}

/** Toys in the still: 0 to 5 exactly, about 9, about 20, or a full pile. */
export type ToysShown = number | "pile";

/** What the landing page gives the live claw, and what it expects back. */
export interface IdleClawProps {
  /** No WebGL, a lost context or any other error: the still comes back. */
  onFail: () => void;
  /** The first real frame is drawn, so the still can fade out. */
  onReady: () => void;
  /** Off screen or in a hidden tab: stop drawing, keep the scene. */
  paused: boolean;
  /** In CSS pixels. Changes with the window. */
  still: StillBox;
  /** What the still shows. Can change while mounted. */
  toys: ToysShown;
}

/**
 * The switch for the live claw on the landing page. While this is null the
 * page shows the still and loads no 3D. To turn it on, return the import of a
 * component that fills its parent and takes IdleClawProps.
 */
export const loadLiveClaw:
  | (() => Promise<{ default: ComponentType<IdleClawProps> }>)
  | null = null;
